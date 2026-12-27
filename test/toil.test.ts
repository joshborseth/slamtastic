/** Planting and defusing over a bad line: whoever starts it on the run stands in the same step on their screen and on the server, and a line that wavers does not make them begin again. */
import { expect, test } from 'bun:test'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Command, Snapshot } from '../shared/net.ts'
import { table, type Kind, type Page } from '../tools/line.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, M = L.Match
const b = new Builder(); b.box('concrete', -60, -1, -60, 60, 0, 60).spot(3, 0, [0, 0, 0], [6, 3, 6]).spot(3, 0, [40, 0, 0], [6, 3, 6]); for (let i = 0; i < 4; i++) b.spot(6, 0, [i * 2 - 3, 0, 14], [1, 1, 1]).spot(6, 1, [i * 2 - 3, 0, -20], [1, 1, 1])
const field = { ...wholeMap('foundry'), id: 'field', solids: b.solids, props: [], spots: b.spots, bounds: [-60, -60, 60, 60], ground: undefined, water: undefined } as GameMap
/** The attackers fetch the bomb and run to A, the first of the others runs to it once it is down. Both press on the run and keep running with their legs, and hold it for good. */
const goes = (seat: number): Page['brain'] => ({ think: (s: Snapshot): Command => {
  const f = new Float32Array(s.own.buffer), m = s.match, mf = new Float32Array(m.buffer), attack = s.own[P.team] === m[M.attack], down = m[M.thing] === 3, has = m[M.thing] === 1 && m[M.thing_by] === seat
  const to = has ? [0, 0] : attack && m[M.thing] === 2 ? [mf[M.thing_x], mf[M.thing_z]] : !attack && seat < 2 && down ? [mf[M.thing_x], mf[M.thing_z]] : null, dx = to ? to[0] - f[P.x] : 0, dz = to ? to[1] - f[P.z] : 0
  const near = to && Math.hypot(dx, dz) < (has ? 4 : 1.4) && (has || down); return { seq: s.ack + 1, keys: near ? L.USE : to ? L.SPRINT : 0, mx: 0, my: to ? 1 : 0, yaw: Math.atan2(-dx, -dz), pitch: 0, view: s.tick }
} })
/** Seconds from the first press to the bomb down and to the bomb dead, and how far anybody was put back. `gap` is for how many ms nobody hears anything while the bomb is being defused. */
function round(kind: Kind, seed: number, gap = 0) {
  const t = table(rules, { map: field }, L.M_FUSE, [kind], seed, Array.from({ length: 8 }, (_, i) => goes(i))); let cut = false, first = 0, plant = 0, second = 0, dead = 0
  for (let n = 0; n < 2600 && !dead; n++) { t.run(1000 / 60); const thing = t.sim.get('thing'), work = [0, 1, 2, 3, 4, 5, 6, 7].some(i => t.sim.player(i, 'work') > 0); if (work && !first) first = t.now; if (thing === 3 && !plant) plant = t.now; if (plant && work && !second) second = t.now; if (gap && second && t.now > second + 2000 && !cut) { cut = true; for (const p of t.pages) p.stall(gap) } if (thing === 4) dead = t.now }
  return { plant: (plant - first) / 1000, defuse: (dead - second) / 1000, pulls: t.pages.flatMap(p => p.told.pulls) }
}
for (const line of [{ trip: 60, jitter: 10, loss: 0.01 }, { trip: 150, jitter: 40, loss: 0.05 }] as Kind[]) test(`the bomb over ${line.trip} ms with ${line.loss * 100} % lost`, () => {
  for (const seed of [1, 2]) {
    const r = round(line, seed); if (process.env.SHOW) console.log(line.trip, r.plant.toFixed(2), r.defuse.toFixed(2), r.pulls.map(x => +x.toFixed(2)).join(' '))
    expect(r.plant).toBeWithin(4.9, 5.3); expect(r.defuse).toBeWithin(7.4, 7.9); // Whose moves come a sixth of a second late begins so much later for the server too.
    expect(Math.max(0, ...r.pulls)).toBeLessThan(line.trip < 100 ? 0.15 : 1)
  }
})
test('a gap in the line does not make anybody begin again', () => { const r = round({ trip: 60, jitter: 6, loss: 0 }, 1, 800); if (process.env.SHOW) console.log('gap', r); expect(r.defuse).toBeWithin(7.4, 7.9) })
