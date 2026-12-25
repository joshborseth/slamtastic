/** Play over a real line: moves that come late, in lumps or not at all, and what that does to both ends. */
import { beforeEach, expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Command, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Ground } from '../tools/brain.ts'
import { table } from '../tools/line.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player
let dice = 1
Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
beforeEach(() => { dice = Number(process.env.SEED ?? 7) * 7919 })

/** Two at a match that has begun. The first runs in bends, and `line` says which of their moves arrive in each step. The other only looks. */
function runner(steps: number, line: (n: number, made: Command[]) => Command[]) {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')); sim.sit(0, 0, 0, false); sim.sit(1, 1, 0, false); sim.start(L.M_ZONE, 200, 480, 7)
  for (let n = 0; n < 400; n++) sim.tick()
  const turn = sim.player(0, 'yaw'), seen: Snapshot[] = [], own: Snapshot[] = [], made: Command[] = []
  for (let n = 1; n <= steps; n++) {
    made.push({ seq: n, keys: L.SPRINT, mx: 0, my: 1, yaw: turn + Math.sin(n * 0.04) * 0.5, pitch: 0, view: 0 }); sim.input(0, line(n, made.splice(0)).filter(c => (c.seq > n ? made.push(c) : 1)))
    sim.tick(); for (const [i, d] of sim.news()) (i ? seen : own).push(readSnapshot(d.buffer as ArrayBuffer))
  }
  return { sim, own, steps: seen.slice(1).map((s, i) => { const a = seen[i].seen[0], b = s.seen[0]; return Math.hypot(b.x - a.x, b.z - a.z) }) }
}
/** Holds back what is made from one step to another, then lets it through at once. */
const held = (from: number, to: number) => { const kept: Command[] = []; return (n: number, made: Command[]) => { kept.push(...made); return n >= from && n < to ? [] : kept.splice(0) } }

test('moves that come late and in a lump: the others see one run on, and the server ends up where the runner is', () => {
  const good = runner(120, (_, m) => m), bad = runner(120, held(60, 72)), at = (s: Snapshot) => new Float32Array(s.own.buffer).slice(P.x, P.z + 1)
  expect(at(bad.own.at(-1)!)).toEqual(at(good.own.at(-1)!))
  // Before the lump comes, the runner's own page only hears of moves it has made.
  for (const s of bad.own.slice(60, 70)) { expect(s.ack).toBe(59); expect(at(s)).toEqual(at(bad.own[58])) }
  const run = good.steps[55]; for (const d of bad.steps.slice(50, 90)) expect(d).toBeWithin(run * 0.5, run * 2.2)
})

test('after a stall nobody plays on behind everybody else', () => {
  for (const gap of [30, 60, 200]) { const { own } = runner(260 + gap, held(60, 60 + gap)), end = own.at(-1)!; expect(own[60 + gap + 8].queued).toBeLessThan(7); expect(end.queued).toBe(0); expect(end.owed).toBeLessThan(2); expect(end.ack).toBe(260 + gap) }
})

test('whoever is hurt or falls while their moves are late is hurt and falls all the same', () => {
  const { sim, own } = runner(70, held(60, 999)), hp = () => new Float32Array(readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer).own.buffer)[P.hp]
  expect(own.at(-1)!.owed).toBeGreaterThan(5)
  const inner = sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }; inner.ps.f[P.hp] = 40; inner.ps.f[P.regen_t] = 4; sim.tick(); expect(hp()).toBeCloseTo(40)
  inner.ps.u[P.alive] = 0; inner.ps.f[P.spawn_t] = 3; sim.tick(); expect(readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer).own[P.alive]).toBe(0)
})

test('nobody is moved by the server but by a blast, at the start, back in play or on a bad line', () => {
  const t = table(rules, new Ground(Core.now(rules), 'drydock'), L.M_ZONE, [{ trip: 60, jitter: 10, loss: 0.005 }, { trip: 150, jitter: 20, loss: 0.01 }]); t.run(36000)
  const pulls = t.pages.flatMap(p => p.told.pulls); expect(t.pages.reduce((n, p) => n + p.told.cover.length, 0)).toBeGreaterThan(5)
  expect(pulls.length).toBeLessThan(6); expect(Math.max(0, ...pulls)).toBeLessThan(0.4)
}, 60000)
