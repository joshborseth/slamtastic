/** What we throw at our own feet throws ourselves in our own step: the server has nothing to put right afterwards, on any line. */
import { expect, test } from 'bun:test'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Command, Snapshot } from '../shared/net.ts'
import { table, type Kind, type Page } from '../tools/line.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, W = L.PlayerWords
const b = new Builder(); b.box('concrete', -60, -1, -60, 60, 0, 60).spot(2, 0, [50, 1, 50], [1, 1, 1]); for (let i = 0; i < 4; i++) b.spawn(0, -45 + i * 30, 30, 0).spawn(1, -45 + i * 30, -30, 0)
const field = { ...wholeMap('foundry'), id: 'field', solids: b.solids, props: [], spots: b.spots, bounds: [-60, -60, 60, 60], ground: undefined, water: undefined } as GameMap
/** Eight people, far from one another, who run in circles and drop something at their feet every four seconds. */
function feet(kind: Kind, lethal: number, key: number, hold: number, secs = Number(process.env.SECS ?? 13)) {
  const brain = (seat: number): Page['brain'] => ({ think: (s: Snapshot): Command => { const n = s.ack + seat * 17, t = n % 230; return { seq: s.ack + 1, keys: (t < hold ? key : 0) | L.SPRINT | (n % 250 < 6 ? L.JUMP : 0), mx: 0, my: 0.4, yaw: n * 0.05, pitch: t < hold + 30 ? -1.5 : 0, view: s.tick } } })
  const t = table(rules, { map: field }, L.M_ZONE, [kind], 3, Array.from({ length: 8 }, (_, i) => brain(i))), ps = (t.sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }).ps
  for (let i = 0; i < 8; i++) { ps.u[i * W + P.lethal] = lethal; ps.u[i * W + P.tac] = L.STUN; ps.u[i * W + P.perks] = 0 }
  for (let n = 0; n < secs * 10; n++) { t.run(100); for (let i = 0; i < 8; i++) { ps.f[i * W + P.hp] = 900; ps.u[i * W + P.nades] = ps.u[i * W + P.tacs] = 2 } }
  const mine = t.pages.flatMap(p => p.told.mine); return { mine, pulls: t.pages.flatMap(p => p.told.pulls), felt: t.pages.reduce((n, p) => n + p.felt, 0), most: Math.max(0, ...mine) }
}
for (const line of [{ trip: 30, jitter: 0, loss: 0 }, { trip: 60, jitter: 15, loss: 0.02 }, { trip: 150, jitter: 40, loss: 0.05 }] as Kind[]) for (const [name, lethal, key, hold] of [['frag', L.FRAG, L.NADE, 80], ['semtex', L.SEMTEX, L.NADE, 14], ['stun', L.FRAG, L.TAC, 14]] as const) test(`one's own ${name} over ${line.trip} ms with ${line.loss * 100} % lost`, () => {
  const { mine, pulls, felt, most } = feet(line, lethal, key, hold)
  if (process.env.SHOW) console.log(line.trip, name, { felt, put: mine.length, most: +most.toFixed(3), others: pulls.length, sum: +mine.reduce((a, b) => a + b, 0).toFixed(2) })
  expect(felt).toBeGreaterThan(8); expect([...mine, ...pulls].filter(x => x > 0.1).length).toBeLessThan(2)
})
