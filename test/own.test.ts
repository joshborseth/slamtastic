/** What we throw is ours to show at once: a semtex stays on whom it touches in the step in which it does, not when word of it comes back. */
import { expect, test } from 'bun:test'
import { Own } from '../client/match/own.ts'
import { Rules } from '../client/match/rules.ts'
import { stood } from '../client/match/hits.ts'
import { Self } from '../client/match/self.ts'
import { V } from '../client/match/util.ts'
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Command, type Seen, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player
/** One throws a semtex at somebody ahead who walks aside at `walk`, over a line of `line` steps each way. Says in which steps the page and the server had it stick, and whether it still showed one in the end. */
function throwAt(walk: number, yaw: number, line = 6, team = 1, ff = false, meets = 0) {
  const b = new Builder(); b.box('concrete', -30, -1, -30, 30, 0, 30).spawn(0, 0, 20, 0).spawn(1, 0, -4, 0).spot(2, 0, [25, 1, 25], [1, 1, 1])
  const field = { ...wholeMap('foundry'), solids: b.solids, props: [], spots: b.spots, bounds: [-30, -30, 30, 30], ground: undefined, zips: [], water: undefined } as GameMap, sim = new Sim(Core.now(rules), field), load = { ...armed(0), lethal: L.SEMTEX }
  sim.sit(0, 0, load, false); sim.sit(1, team, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7, ff); for (let n = 0; n < 400; n++) sim.tick()
  const { f } = (sim as unknown as { ps: { f: Float32Array } }).ps, W = L.PlayerWords, tell = () => readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer); f[P.x] = f[P.y] = 0; f[P.z] = 9; f[W + P.x] = 0; f[W + P.y] = 0; f[W + P.z] = 0; f[P.safe_t] = f[W + P.safe_t] = 0
  const page = new Rules(Core.now(rules), field), shown: { n: number; seat: number }[] = [], g = { rules: page, me: 0, last: tell(), self: { behind: 0 }, news: { shown: (e: { kind: number; b: number }) => { if (e.kind === L.E_STUCK) shown.push({ n: now, seat: e.b }) } } }, own = new Own(g as never), up: Command[] = [], down: Snapshot[] = []; page.own.u.set(g.last.own)
  let now = 0, theirs = -1, told = false; const at = new V()
  for (let n = 1; n < 150; n++) {
    now = n; const c: Command = { seq: n, keys: n >= 5 && n < 8 ? L.NADE : 0, mx: 0, my: 0, yaw, pitch: 0.02, view: 0 }, cook = page.own.f[P.cook]; let threw = 0
    for (let k = 0, m = page.step(c, 0, 0); k < m; k++) if (page.ev.u[k * L.EventWords] === L.E_THROW) threw = page.ev.u[k * L.EventWords + 2]
    own.step(threw, cook, '');
    if (theirs < 0) { f[W + P.vx] = walk; f[W + P.x] = (walk * (n - meets - line)) / 60 } up.push(c); if (up.length > line) sim.input(0, [up.shift()!]); sim.input(1, [{ seq: n, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]); sim.tick(); down.push(tell()); if (down.length <= line) continue
    const s = down.shift()!; own.heard(s); g.last = s; page.own.f[P.z] = 9; for (const e of s.events) if (e.kind === L.E_STUCK) { theirs = s.ack; told = !!e.told }
  }
  return { shown, theirs, told, left: [...own.all(at)].length }
}
test('a semtex sticks at once to whom it touches, standing or walking', () => {
  const meets = throwAt(0, 0).theirs
  for (const walk of [0, 4.6]) for (const line of [1, 4, 7]) { const r = throwAt(walk, 0, line, 1, false, meets); expect(r.theirs).toBeGreaterThan(0); expect(r.shown.length).toBe(1); expect(r.shown[0].seat).toBe(1); expect(Math.abs(r.shown[0].n - r.theirs)).toBeLessThan(2); expect(r.told).toBe(true); expect(r.left).toBe(0) }
})
test('one that goes past sticks to nobody, and neither does one that meets a friend, but for matches in which bullets ask nobody', () => {
  expect(throwAt(0, 0.4)).toMatchObject({ shown: [], theirs: -1, left: 0 }); expect(throwAt(0, 0, 6, 0)).toMatchObject({ shown: [], theirs: -1, left: 0 }); expect(throwAt(0, 0, 6, 0, true).shown.length).toBe(1)
})
test('friends can be hit where bullets do not ask', () => {
  const s = { tick: 1, seen: [0, 0, 1].map((team, seat) => ({ seat, team, alive: true, x: seat, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 1.76, ground: true } as Seen)) } as Snapshot, out = new Float32Array(8 * L.PoseWords), tall = () => [0, 1, 2].map(i => out[i * L.PoseWords + L.Pose.h] > 0)
  stood(out, [s], 1, 0, () => true); expect(tall()).toEqual([false, false, true]); stood(out, [s], 1, -1, x => x.seat !== 0); expect(tall()).toEqual([false, true, true])
})
test('a swap that has just begun has all of its time left in the very first picture, whenever that falls between two steps', () => {
  // As the page has it: `own` after the step that began it, f0 and f1 the two before. A key press takes its step early, and the picture is behind by up to two.
  for (const acc of [-1, -0.5, 0, 0.4, 0.99].map(x => x / 60)) {
    const own = { f: new Float32Array(L.PlayerWords) }, self = Object.assign(Object.create(Self.prototype), { own, f0: new Float32Array(L.PlayerWords), f1: new Float32Array(L.PlayerWords), acc }) as Self
    own.f[P.swap_t] = 0.15; expect(self.remains(P.swap_t)).toBeGreaterThanOrEqual(0.15); expect(self.remains(P.swap_t)).toBeLessThan(0.15 + 2.01 / 60)
    own.f[P.swap_t] = 0; expect(self.remains(P.swap_t)).toBe(0)
  }
})
