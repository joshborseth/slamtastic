/** A line that breaks off for a moment, or for so long that the page makes a new one: whoever ran is not put back to where it broke. */
import { expect, test } from 'bun:test'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Command, Snapshot } from '../shared/net.ts'
import { table, type Kind, type Page } from '../tools/line.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player
const b = new Builder(); b.box('concrete', -90, -1, -90, 90, 0, 90).spot(2, 0, [80, 1, 80], [1, 1, 1]); for (let i = 0; i < 4; i++) b.spawn(0, -60 + i * 40, 40, 0).spawn(1, -60 + i * 40, -40, 0)
const field = { ...wholeMap('foundry'), id: 'field', solids: b.solids, props: [], spots: b.spots, bounds: [-90, -90, 90, 90], ground: undefined, water: undefined } as GameMap
/** Everybody runs in a circle and shoots all the while. */
const runs = (seat: number): Page['brain'] => ({ think: (s: Snapshot): Command => ({ seq: s.ack + 1, keys: (seat & 1 ? L.FIRE : L.SPRINT) | (s.ack % 90 < 8 ? L.CROUCH : 0), mx: 0, my: 1, yaw: (s.ack + seat * 40) * 0.012, pitch: 0, view: s.tick }) })
const people = (kind: Kind) => { const t = table(rules, { map: field }, L.M_ZONE, [kind], 4, Array.from({ length: 8 }, (_, i) => runs(i))); t.run(9000); return t }
for (const ms of [500, 900, 3000, 10000]) test(`nothing gets through for ${ms / 1000} s`, () => {
  const t = people({ trip: 60, jitter: 8, loss: 0.001 }), l = t.pages; for (const p of l) { p.told.pulls.length = 0; p.stall(ms) }
  t.run(ms + 100); const at = l.map(p => [...p.rules.own.f.slice(P.x, P.z + 1)]), put = l.map(p => Math.max(0, ...p.told.pulls)); t.run(1500)
  if (process.env.SHOW) console.log(ms, put.map(x => +x.toFixed(2)).join(' '))
  // After a second the server has given up on what the line kept, and where they ran on for a step more than it did they are put right by that much.
  expect(Math.max(...put)).toBeLessThan(ms < 1000 ? 0.1 : 1.2)
  // They are back in it: they go on, the server hears them again, and keeps no moves waiting.
  l.forEach((p, i) => { expect(Math.hypot(p.rules.own.f[P.x] - at[i][0], p.rules.own.f[P.z] - at[i][2])).toBeGreaterThan(3); expect(p.last!.queued).toBeLessThan(4) })
})
for (const lost of [0, 6]) test(`a new start of the server that forgets the last ${lost} s`, () => {
  const t = people({ trip: 60, jitter: 8, loss: 0.001 }), { sim } = t, l = t.pages, tick = sim.tick.bind(sim), note = structuredClone(sim.save()); t.run(lost * 1000)
  // Nobody is there for four seconds. Then everybody finds their seat again, and the match stands still for five.
  sim.tick = () => {}; for (const p of l) p.stall(4000); t.run(3900); sim.load(note)
  sim.tick = tick; sim.still = true; t.run(200); for (const p of l) p.still = true; t.run(4800); sim.still = false; for (const p of l) { p.still = false; p.told.pulls.length = 0 }
  // Once it goes on everybody stands where the server has them, on their own screen and on those of the others.
  const off = () => Math.max(...l.flatMap(p => [...p.shown].map(([seat, v]) => Math.hypot(v.x - sim.player(seat, 'x'), v.z - sim.player(seat, 'z')))))
  expect(off()).toBeLessThan(0.1); t.run(1500); expect(off()).toBeLessThan(1.6); expect(Math.max(0, ...l.flatMap(p => p.told.pulls))).toBeLessThan(0.1)
  l.forEach((p, i) => { expect(Math.hypot(p.rules.own.f[P.vx], p.rules.own.f[P.vz])).toBeGreaterThan(3); expect(Math.hypot(p.rules.own.f[P.x] - sim.player(i, 'x'), p.rules.own.f[P.z] - sim.player(i, 'z'))).toBeLessThan(1.2) })
})
test('a line that only wavers stops nobody', () => {
  const t = people({ trip: 150, jitter: 40, loss: 0.02 }); let slow = 0; for (let n = 0; n < 1200; n++) { t.run(17); for (const p of t.pages) if (Math.hypot(p.rules.own.f[P.vx], p.rules.own.f[P.vz]) < 2) slow++ }
  if (process.env.SHOW) console.log('slow', slow / 1200 / 8); expect(slow / 1200 / 8).toBeLessThan(0.01)
})
