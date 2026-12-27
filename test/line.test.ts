/** Play over a real line: moves that come late, in lumps or not at all, and what that does to both ends. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { Clock } from '../client/match/clock.ts'
import { Hits } from '../client/match/hits.ts'
import { Own } from '../client/match/own.ts'
import { Rules } from '../client/match/rules.ts'
import { floats, V } from '../client/match/util.ts'
import { around, Walk } from '../client/match/walk.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, TICK, type Command, type Seen, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { table } from '../tools/line.ts'
import { dice, ground, rules } from './field.ts'

const P = L.Player
dice()
/** An open field: our player at one end, the other one a few metres ahead. */
const field = (() => {
  const b = new Builder(); b.box('concrete', -30, -1, -30, 30, 0, 30).spawn(0, 0, 20, 0).spawn(1, 0, -4, 0).spot(2, 0, [25, 1, 25], [1, 1, 1]).spot(4, 0, [25, 3, 25], [1, 1, 1]).spot(4, 1, [-25, 3, 25], [1, 1, 1]).spot(5, 0, [25, 1, -25], [1, 1, 1])
  return { ...wholeMap('foundry'), solids: b.solids, props: [], spots: b.spots, bounds: [-30, -30, 30, 30], ground: undefined, water: undefined } as GameMap
})()

/** Two at a match that has begun. The first runs in bends, and `line` says which of their moves arrive in each step. The other only looks. */
function runner(steps: number, line: (n: number, made: Command[]) => Command[], bend = (n: number) => Math.sin(n * 0.04) * 0.5) {
  const sim = new Sim(Core.now(rules), field); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7)
  for (let n = 0; n < 400; n++) sim.tick()
  const turn = sim.player(0, 'yaw'), seen: Snapshot[] = [], own: Snapshot[] = [], made: Command[] = []
  for (let n = 1; n <= steps; n++) {
    made.push({ seq: n, keys: L.SPRINT, mx: 0, my: 1, yaw: turn + bend(n), pitch: 0, view: 0 }); sim.input(0, line(n, made.splice(0)).filter(c => (c.seq > n ? made.push(c) : 1)))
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

/** An open field with one enemy a few metres ahead, who stands still. `keys` says what our player does from step to step, `gap` when their moves wait. Returns what came of it, what was told of it, and for how many steps the core lay about without a throw. */
function deed(mode: number, gun: number, keys: (n: number) => number, late: (n: number) => boolean, ready: (f: Float32Array, u: Uint32Array, sim: Sim) => void = () => {}) {
  const sim = new Sim(Core.now(rules), field); sim.sit(0, 0, armed(gun), false); sim.sit(1, 1, armed(0), false); sim.start(mode, 200, 480, 7)
  const { f, u } = (sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }).ps, W = L.PlayerWords, kept: Command[] = [], told: Record<number, number> = {}; let hurt = 0, stray = 0
  for (let n = 1; n < 400; n++) sim.tick()
  f[P.x] = f[P.y] = 0; f[P.z] = 9; ready(f, u, sim)
  for (let n = 1; n < 420; n++) {
    f[W + P.x] = f[W + P.y] = f[W + P.z] = f[W + P.vx] = f[W + P.vy] = f[W + P.vz] = f[W + P.safe_t] = 0; const had = f[W + P.hp]
    kept.push({ seq: n, keys: keys(n), mx: 0, my: n < 30 && keys(n) & L.SPRINT ? 1 : 0, yaw: 0, pitch: -0.05, view: 1e6 }); if (!late(n)) sim.input(0, kept.splice(0))
    sim.tick(); hurt += Math.max(0, had - f[W + P.hp]); for (const e of sim.events) told[e.kind] = (told[e.kind] ?? 0) + 1
    if (sim.get('thing') === 2 && !told[L.E_TOSS]) stray++
  }
  return { hurt: Math.round(hurt), stray, told: [L.E_SHOT, L.E_HIT, L.E_KILL, L.E_THROW, L.E_BLAST, L.E_MELEE, L.E_TOSS].map(k => told[k] ?? 0), left: [u[P.ammo_a], u[P.nades]] }
}
const lumps = (size: number) => (n: number) => n % size !== 0, gap = (from: number, steps: number) => (n: number) => n >= from && n < from + steps
test('what somebody does is done once, however late their moves are: a grenade held, a shot out of a run, a blow asked for early', () => {
  const nade = (n: number) => (n >= 20 && n < 150 ? L.NADE : 0), whole = deed(L.M_ZONE, 0, nade, () => false); expect(whole.told.slice(3, 5)).toEqual([1, 1])
  for (const size of [2, 3, 5, 6, 7, 8, 10, 12, 15]) { const { told, left } = deed(L.M_ZONE, 0, nade, lumps(size)); expect([size, ...told.slice(3, 5), left[1]]).toEqual([size, 1, 1, 0]) }
  // The line is dead while the fuse burns down: it bursts in the hand once they are here again, or once everybody has given up waiting.
  for (const steps of [15, 40, 90, 300]) expect([steps, ...deed(L.M_ZONE, 0, n => (n >= 20 ? L.NADE : 0), gap(170, steps)).told.slice(3, 5)]).toEqual([steps, 1, 1])
  for (const gun of [0, 1, 3, 5]) {
    const tap = (n: number) => (n < 80 ? L.SPRINT : 0) | (n >= 30 && n < 33 ? L.FIRE : 0), step = (f: Float32Array) => { f[P.z] = 6 }, clean = deed(L.M_ZONE, gun, tap, () => false, step); expect(clean.told[1]).toBeGreaterThan(0)
    for (const steps of [6, 8, 10, 12, 15]) expect([gun, steps, deed(L.M_ZONE, gun, tap, gap(31, steps), step)]).toEqual([gun, steps, clean])
  }
  const near = (f: Float32Array) => { f[P.z] = 1.6 }, twice = (n: number) => (n === 10 || n === 40 ? L.MELEE : 0), blows = deed(L.M_ZONE, 0, twice, () => false, near); expect(blows.told[5]).toBe(2)
  for (const steps of [6, 10, 15]) expect([steps, deed(L.M_ZONE, 0, twice, gap(41, steps), near)]).toEqual([steps, blows])
})

test('the core is thrown once, and is nobody\'s before the real throw', () => {
  const take = (f: Float32Array, u: Uint32Array, sim: Sim) => { const m = (sim as unknown as { m: { u: Uint32Array } }).m; u[P.carry] = 1; f[P.swap_t] = 0.3; m.u[L.Match.thing] = 1; m.u[L.Match.thing_by] = 0 }
  for (const steps of [0, 8, 12, 15]) { const { stray, told } = deed(L.M_DUNK, 0, n => (n === 14 ? L.FIRE : 0), gap(15, steps), take); expect([steps, stray, told[6]]).toEqual([steps, 0, 1]) }
})

test('nobody is moved by the server but by a blast, at the start, back in play or on a bad line', () => {
  const t = table(rules, ground('drydock'), L.M_ZONE, [{ trip: 60, jitter: 10, loss: 0.005 }, { trip: 150, jitter: 20, loss: 0.01 }]); t.run(36000)
  const pulls = t.pages.flatMap(p => p.told.pulls); expect(t.pages.reduce((n, p) => n + p.told.cover.length, 0)).toBeGreaterThan(5)
  expect(pulls.length).toBeLessThan(6); expect(Math.max(0, ...pulls)).toBeLessThan(0.4)
}, 60000)

test('whoever turns round while their moves are late comes over to the right place, but does not leap there', () => {
  const back = (n: number) => (n > 62 ? Math.PI : 0), good = runner(120, (_, m) => m, back), bad = runner(120, held(60, 72), back), run = good.steps[55]
  for (const d of bad.steps.slice(50, 110)) expect(d).toBeLessThan(run * 3.5)
  const at = (r: typeof good) => { const s = readSnapshot([...r.sim.news()][1][1].buffer as ArrayBuffer).seen[0]; return [s.x, s.z] }, a = at(good), b = at(bad)
  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.03)
})

/** What a page shows in the frames of `secs` seconds when the piece of news for step n comes in at `when(n)` seconds. */
function clock(secs: number, when: (n: number) => number) {
  const c = new Clock(), out: { t: number; tick: number }[] = []
  for (let f = 0, n = 0, last = 0; f < secs * 144; f++) { const t = f / 144; for (; Math.max(last, when(n)) <= t; n++) { last = Math.max(last, when(n)); c.heard({ tick: n, match: new Uint32Array(L.MatchWords) } as Snapshot, t) } c.frame(t, 1 / 144); out.push({ t, tick: c.tick }) }
  return out
}
test('the picture stays close behind the news, goes on evenly over a line that wavers, and never backwards', () => {
  let s = 9; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, come = Array.from({ length: 1300 }, (_, n) => n * TICK + 0.05 + rnd() ** 2 * 0.012 + (rnd() < 0.01 ? 0.15 : 0))
  const l = clock(20, n => come[n]).filter(x => x.t > 4), speed = l.slice(1).map((x, i) => (x.tick - l[i].tick) * TICK * 144)
  expect(Math.min(...speed)).toBeGreaterThan(0.8); expect(Math.max(...speed)).toBeLessThan(1.2)
  // Two steps and what the line itself takes.
  for (const x of l) expect(x.t - x.tick * TICK).toBeWithin(0.055, 0.115)
})
test('a second after a stall the picture is where it was before', () => {
  for (const gap of [0.5, 1, 3]) for (const skip of [false, true]) {
    // What was held back comes in a lump, or the server has left it out.
    const l = clock(16, n => { const t = n * TICK + 0.05; return t < 6 || t > 6 + gap ? t : skip ? 1e9 : 6 + gap }), late = (t: number) => { const x = l[Math.round(t * 144)]; return x.t - x.tick * TICK }
    expect(Math.abs(late(7 + gap) - late(5.9))).toBeLessThan(0.02)
    for (let i = 1; i < l.length; i++) expect(l[i].tick).toBeGreaterThanOrEqual(l[i - 1].tick)
  }
})

test('a new start of the server costs the picture half a second, however long it was away and however much it forgot', () => {
  for (const [away, lost] of [[4, 0], [10, 0], [4, 600]]) {
    const c = new Clock(); let tick = 1000, right = -1
    for (let f = 0; f < 60 * 20 && right < 0; f++) { const t = f / 60; if (t < 5 || t > 5 + away) { if (tick === 1300) tick -= lost; tick++; c.heard({ tick, match: new Uint32Array(L.MatchWords) } as Snapshot, t) } c.frame(t, 1 / 60); if (t > 5 + away && Math.abs(tick - c.tick) < 6) right = t - 5 - away }
    expect(right).toBeWithin(0, 0.6)
  }
})

test('a page knows to the step when each round begins, long before it hears so', () => {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')), c = new Clock(), rounds: number[] = [], inner = sim as unknown as { m: { f: Float32Array } }; let said = 0
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_FUSE, 6, 100, 5)
  for (let n = 1; n < 60 * 45; n++) {
    if (sim.get('phase') === 1) inner.m.f[L.Match.clock] = 0
    sim.input(0, [{ seq: n, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]); sim.tick(); const s = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer); c.heard(s, n * TICK)
    if (sim.events.some(e => e.kind === L.E_LIVE)) rounds.push(s.tick - said)
    if (s.match[L.Match.phase] === 0) for (said = s.tick; c.held(s.ack + 1 + said - s.tick);) said++
  }
  expect(rounds.length).toBeGreaterThan(2); expect(rounds).toEqual(rounds.map(() => 0))
})

test('between two rounds everybody may walk, and nothing they do with their gun happens on the page alone', () => {
  const core = Core.now(rules), map = wholeMap('foundry'), sim = new Sim(core, map), page = new Rules(core, map), c = new Clock(), inner = sim as unknown as { m: { f: Float32Array } }, P = L.Player, went = (a: Snapshot, b: Snapshot) => { const f = floats(a.own), g = floats(b.own); return Math.hypot(f[P.x] - g[P.x], f[P.z] - g[P.z]) }
  sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_FUSE, 6, 100, 5); let before: Snapshot | null = null, after: Snapshot | null = null, steps = 0, most = 0; const seen: number[] = []
  for (let n = 1; n < 60 * 25 && !(before && after!.match[L.Match.phase] !== 2); n++) {
    if (sim.get('phase') === 1) inner.m.f[L.Match.clock] = 0
    const on = sim.get('phase') === 2, cmd = { seq: n, keys: on ? L.FIRE | (n % 40 < 20 ? L.NADE | L.MELEE : L.TAC) : 0, mx: 0, my: on ? 1 : 0, yaw: 0, pitch: 0, view: 0 }
    if (on) { steps++; if (!before) page.own.u.set((before = after!).own); for (let k = 0, m = page.step(cmd, 0, c.held(n)); k < m; k++) seen.push(page.ev.u[k * L.EventWords]) }
    sim.input(0, [cmd]); sim.tick(); after = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer); c.heard(after, n * TICK)
    if (on && after.match[L.Match.phase] === 2) { for (const e of sim.events) seen.push(e.kind); for (const k of [P.ammo_a, P.nades, P.tacs]) for (const own of [after.own, page.own.u]) expect(own[k]).toBe(before!.own[k]); most = Math.max(most, went(after, before!)) }
  }
  expect(steps).toBeGreaterThan(300); expect(most).toBeGreaterThan(2); for (const kind of [L.E_SHOT, L.E_THROW, L.E_MELEE]) expect(seen).not.toContain(kind)
})

/** Somebody who runs at 6 m/s along z and at `turn` goes off along x, as a page shows them that hears nothing between two steps. */
function walk(from: number, to: number, turn: number, cast?: (o: V, d: V, max: number, n: V) => number) {
  const w = new Walk(), out: V[] = [], all = Array.from({ length: 120 }, (_, tick) => ({ tick, seen: { x: Math.max(0, tick - turn) * 0.1, y: 0, z: Math.min(tick, turn) * 0.1, vx: tick >= turn ? 6 : 0, vy: 0, vz: tick >= turn ? 0 : 6, h: 1.76, alive: true, ground: true } as Seen }))
  for (let f = 0; f < 240; f++) { const t = 4 + f * 0.4, [a, b, k, over] = around(all.filter(s => s.tick <= t + 2 && (s.tick <= from || t + 2 >= to)).slice(-50), t); out.push(w.go(a.seen, b.seen, k, over, TICK * 0.4, cast).clone()) }
  return out
}
test('nobody stands still while the news is late, or leaps when it comes', () => {
  for (const turn of [999, 46]) {
    const l = walk(40, 52, turn), step = l.slice(1).map((v, i) => v.distanceTo(l[i]))
    expect(Math.min(...step)).toBeGreaterThan(0.015); expect(Math.max(...step)).toBeLessThan(0.1); expect(l.at(-1)!.distanceTo(walk(999, 0, turn).at(-1)!)).toBeLessThan(0.01)
  }
})
test('a guess does not lead through a wall', () => {
  const l = walk(40, 60, 42, (o, d) => (d.z > 0.9 ? 4.3 - o.z : 1e9)); expect(Math.max(...l.map(v => v.z))).toBeLessThan(4.31)
})

test('a step is climbed and not leapt, and a slope is walked as it is', () => {
  const go = (high: (n: number) => number) => { const w = new Walk(), at = (n: number) => ({ x: 0, y: high(n), z: n * 0.1, vx: 0, vy: 0, vz: 6, h: 1.8, ground: true, alive: true }) as unknown as Seen; return Array.from({ length: 50 }, (_, i) => { const t = 10 + i * 0.6; return w.go(at(Math.floor(t)), at(Math.floor(t) + 1), t % 1, 0, 0.01).y }) }
  const most = (l: number[]) => Math.max(...l.slice(1).map((y, i) => Math.abs(y - l[i])))
  for (const [from, to] of [[0, 0.35], [0.35, 0]]) { const l = go(n => (n > 20 ? to : from)); expect(l[0]).toBe(from); expect(most(l)).toBeLessThan(0.12); expect(l[33]).toBeCloseTo(to, 1); expect(l.at(-1)).toBeCloseTo(to, 2) }
  go(n => n * 0.06).forEach((y, i) => expect(y).toBeCloseTo((10 + i * 0.6) * 0.06, 6))
})

test('whoever has been behind cover for a sixth of a second is safe there, however long the line, and the page of whoever shoots knows it', () => {
  const b = new Builder(); b.box('concrete', -20, -1, -20, 20, 0, 20).box('concrete', 0, 0, -2, 9, 3, -1.6).spawn(0, 0, 8, 0).spawn(1, -1, -4, 0).spot(2, 0, [15, 1, 15], [1, 1, 1])
  const map: GameMap = { id: 'cover', name: '', place: '', sky: 'dawn', sun: [0.5, 0.5, 0.5], sunColor: [1, 1, 1], skyPower: 1, haze: 0, hazeFar: 300, exposure: 1, bounds: [-20, -20, 20, 20], zones: [''], sites: ['A', 'B'], solids: b.solids, props: [], lights: [], spots: b.spots, signs: [] }
  const counted: number[] = [], shown: number[] = []
  for (let line = 2; line <= 20; line++) {
    const sim = new Sim(Core.now(rules), map); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7)
    const inner = sim as unknown as { ps: { f: Float32Array } }, snaps: Snapshot[] = [], page = new Rules(Core.now(rules), map), there = 520, look = { mx: 0, my: 0, yaw: Math.atan2(1, 12), pitch: Math.atan2(-0.4, 12) }
    // They step behind the wall at once. The shot leaves the gun when the picture still shows them outside, and gets to the server as many steps later as the line is long.
    const shot = there + 2 + line
    for (let n = 1; n <= shot; n++) {
      for (const [x, z, at] of [[0, 8, 0], [n >= there ? 1.5 : -1, -4, 1]]) { const f = inner.ps.f, o = at * L.PlayerWords; f[o + P.x] = x; f[o + P.y] = 0; f[o + P.z] = z; f[o + P.vx] = f[o + P.vy] = f[o + P.vz] = 0 }
      const c: Command = { seq: n, keys: L.ADS | (n === shot ? L.FIRE : 0), ...look, view: n === shot ? there - 1 : n }
      if (n === shot) {
        const g = { me: 0, team: 0, tick: there - 1, snaps: snaps.filter(s => s.tick <= there + 1), rules: page, alive: true } as Record<string, unknown> & { snaps: Snapshot[] }; g.last = g.snaps.at(-1); page.own.u.set(g.snaps.at(-1)!.own)
        for (let k = 0, m = page.step(c, 0, 0, new Hits(g as never).aim(n)); k < m; k++) if (page.ev.u[k * L.EventWords] === L.E_HIT) shown.push(line)
      }
      sim.input(0, [c]); sim.input(1, [{ ...c, keys: 0 }]); sim.tick(); snaps.push(readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer))
      if (n === shot && sim.events.some(e => e.kind === L.E_HIT)) counted.push(line)
    }
  }
    expect(counted.length).toBeGreaterThan(5); expect(counted.at(-1)).toBeLessThan(10); expect(shown).toEqual(counted)
})

test('a grenade leaves the hand in the step in which it is thrown, flies as the one on the server does, and gives way to it', () => {
  const map = wholeMap('foundry'), LINE = 9; let bounces = 0, both = 0, worst = 0
  for (const cooked of [2, 40]) {
    const sim = new Sim(Core.now(rules), map); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 200, 480, 7); for (let n = 0; n < 400; n++) sim.tick()
    const page = new Rules(Core.now(rules), map), g = { rules: page, me: 0, self: { behind: 0 }, news: { shown: () => { bounces++ } } }, own = new Own(g as never), up: Command[] = [], down: Snapshot[] = [], mine = new Map<number, V>(), at = new V(), yaw = sim.player(0, 'yaw')
    const tell = () => { const l = [...sim.news()].map(([, d]) => readSnapshot(d.buffer as ArrayBuffer))[0]; return l }; page.own.u.set(tell().own); let thrown = 0
    for (let n = 1; n < 260; n++) {
      const c: Command = { seq: n, keys: L.SPRINT | (n >= 5 && n < 5 + cooked ? L.NADE : 0), mx: 0, my: n < 60 ? 1 : 0, yaw, pitch: 0.2, view: 0 }, cook = page.own.f[P.cook]; let threw = 0
      for (let k = 0, m = page.step(c, 0, 0); k < m; k++) if (page.ev.u[k * L.EventWords] === L.E_THROW) { threw = page.ev.u[k * L.EventWords + 2]; thrown = n }
      own.step(threw, cook, ''); for (const _ of own.all(at)) mine.set(n, at.clone())
      up.push(c); if (up.length > LINE) sim.input(0, [up.shift()!]); sim.tick(); down.push(tell()); if (down.length <= LINE) continue
      const s = down.shift()!; own.heard(s); for (const q of s.nades) { expect(own.has(q.k)).toBe(true); const p = mine.get(s.ack); if (p) { both++; worst = Math.max(worst, p.distanceTo(new V(q.x, q.y, q.z))) } }
      if (thrown && !s.nades.length && s.ack > thrown + 5) expect([...own.all(at)].length).toBe(0)
    }
    expect(mine.keys().next().value).toBe(thrown)
  }
  expect(both).toBeGreaterThan(150); expect(worst).toBeLessThan(0.02); expect(bounces).toBeGreaterThan(1)
})

test('the core leaves the hands in the step in which it is thrown, and is ours to fly until somebody has it', () => {
  const map = wholeMap('foundry'), LINE = 9, sim = new Sim(Core.now(rules), map), at = new V(); sim.sit(0, 0, armed(0), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_DUNK, 5, 480, 7); for (let n = 0; n < 400; n++) sim.tick()
  const inner = sim as unknown as { m: { u: Uint32Array }; ps: { u: Uint32Array } }, tell = () => [...sim.news()].map(([, d]) => readSnapshot(d.buffer as ArrayBuffer))[0]; inner.m.u[L.Match.thing] = 1; inner.m.u[L.Match.thing_by] = 0; inner.ps.u[P.carry] = 1; sim.tick()
  const page = new Rules(Core.now(rules), map), own = new Own({ rules: page, me: 0, self: { behind: 0 }, news: { shown() {} } } as never), up: Command[] = [], down: Snapshot[] = [], mine = new Map<number, V>(), yaw = sim.player(0, 'yaw'); page.own.u.set(tell().own); expect(page.own.u[P.carry]).toBe(1)
  let both = 0, worst = 0, kept = 0
  for (let n = 1; n < 200; n++) {
    const c: Command = { seq: n, keys: n === 30 ? L.FIRE : 0, mx: 0, my: 1, yaw, pitch: 0.4, view: 0 }; let threw = false
    for (let k = 0, m = page.step(c, 0, 0); k < m; k++) if (page.ev.u[k * L.EventWords] === L.E_TOSS) threw = true
    if (n === 30) { expect(threw).toBe(true); expect(page.own.u[P.carry]).toBe(0) }
    own.step(0, 0, threw ? 'toss' : ''); if (own.core(at)) mine.set(n, at.clone())
    // Later somebody else has it.
    if (n === 120) { inner.m.u[L.Match.thing] = 1; inner.m.u[L.Match.thing_by] = 1; inner.ps.u[L.PlayerWords + P.carry] = 1 }
    up.push(c); if (up.length > LINE) sim.input(0, [up.shift()!]); sim.tick(); down.push(tell()); if (down.length <= LINE) continue
    const s = down.shift()!, f = new Float32Array(s.match.buffer), p = mine.get(s.ack); own.heard(s)
    if (s.match[L.Match.thing] === 2 && p) { both++; worst = Math.max(worst, p.distanceTo(new V(f[L.Match.thing_x], f[L.Match.thing_y], f[L.Match.thing_z]))) }
    if (s.match[L.Match.thing] === 1 && s.match[L.Match.thing_by] === 1) { kept++; expect(own.core(at)).toBe(false) }
  }
  expect(mine.keys().next().value).toBe(30); expect(both).toBeGreaterThan(50); expect(worst).toBeLessThan(0.02); expect(kept).toBeGreaterThan(20)
})

test('a pass leaves the hands at once too, flies as the server lets it, and gives way when the server gives it to somebody else', () => {
  const map = wholeMap('foundry'), LINE = 9
  for (const other of [false, true]) {
    const sim = new Sim(Core.now(rules), map), at = new V(), inner = sim as unknown as { m: { u: Uint32Array }; ps: { u: Uint32Array; f: Float32Array } }, { f } = inner.ps, tell = () => readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer), W = L.PlayerWords
    for (const [i, team] of [0, 1, 0, 0].entries()) sim.sit(i, team, armed(0), false); sim.start(L.M_DUNK, 5, 480, 7); for (let n = 0; n < 400; n++) sim.tick()
    const yaw = sim.player(0, 'yaw'), put = (seat: number, ahead: number, side: number) => { f[seat * W + P.x] = f[P.x] - Math.sin(yaw) * ahead + Math.cos(yaw) * side; f[seat * W + P.y] = f[P.y]; f[seat * W + P.z] = f[P.z] - Math.cos(yaw) * ahead - Math.sin(yaw) * side }
    put(2, 5, 0); put(3, 5, 1.2); inner.m.u[L.Match.thing] = 1; inner.m.u[L.Match.thing_by] = 0; inner.ps.u[P.carry] = 1; sim.tick()
    const first = tell(), page = new Rules(Core.now(rules), map), g = { rules: page, me: 0, last: first, self: { behind: 0 }, news: { shown() {} } }, own = new Own(g as never), up: Command[] = [], down: Snapshot[] = [], mine = new Map<number, V>(); page.own.u.set(first.own)
    let both = 0, worst = 0, late = 0
    for (let n = 1; n < 70; n++) {
      const c: Command = { seq: n, keys: n >= 12 && n < 18 ? L.ADS : 0, mx: 0, my: 0, yaw, pitch: 0, view: 0 }; let how: '' | 'toss' | 'pass' = ''
      for (let k = 0, m = page.step(c, 0, 0); k < m; k++) { const o = k * L.EventWords; if (page.ev.u[o] === L.E_TOSS) how = page.ev.u[o + 2] ? 'pass' : 'toss' }
      expect(how).toBe(n === 12 ? 'pass' : ''); expect(page.own.u[P.carry]).toBe(n < 12 ? 1 : 0)
      // By the time the server makes the pass, whom we meant has fallen.
      if (other && n === 15) { inner.ps.u[2 * W + P.alive] = 0; put(3, 5, 0) }
      own.step(0, 0, how); if (own.core(at)) mine.set(n, at.clone())
      up.push(c); if (up.length > LINE) sim.input(0, [up.shift()!]); sim.tick(); down.push(tell()); if (down.length <= LINE) continue
      const s = down.shift()!, w = new Float32Array(s.match.buffer), p = mine.get(s.ack); g.last = s; own.heard(s); if (s.match[L.Match.thing] !== 2) continue
      if (other) { if (own.core(at)) late++ } else if (p) { both++; worst = Math.max(worst, p.distanceTo(new V(w[L.Match.thing_x], w[L.Match.thing_y], w[L.Match.thing_z]))) }
    }
    expect(mine.keys().next().value).toBe(12); if (other) expect(late).toBe(0); else { expect(both).toBeGreaterThan(3); expect(worst).toBeLessThan(0.02) }
  }
})

test('after a stall of the whole line one is put right once, not to and fro', () => {
  const forth = { think: (s: Snapshot): Command => ({ seq: s.ack + 1, keys: L.SPRINT, mx: 0, my: 1, yaw: turn, pitch: 0, view: 0 }) }, still = { think: (s: Snapshot): Command => ({ seq: s.ack + 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }) }
  let turn = 0
  const t = table(rules, ground('foundry'), L.M_ZONE, [{ trip: 100, jitter: 5, loss: 0 }], 3, [forth, still]), me = t.pages[0], f = me.rules.own.f; t.run(5000)
  // The way that is free the longest, as wide as a body.
  let far = 0; for (let y = 0; y < 6.2; y += 0.1) { const d = Math.min(...[-0.4, 0, 0.4].map(a => me.rules.cast(new V(f[P.x] + Math.cos(y) * a, f[P.y] + 0.5, f[P.z] - Math.sin(y) * a), new V(-Math.sin(y), 0, -Math.cos(y)), 60, new V()))); if (d > far && d < 1e8) { far = d; turn = y } }
  t.run(1500)
  // Half a second into the run, for a second and a half.
  const jumps: number[] = []; let x = f[P.x], z = f[P.z]
  for (let n = 0; n < 260; n++) { if (n === 20) for (const w of [me.up, me.down]) w.stall(t.now + 1500); t.run(1000 / 60); const by = Math.hypot(f[P.x] - x, f[P.z] - z); if (by > 0.35) jumps.push(by); x = f[P.x]; z = f[P.z] }
  expect(jumps.length).toBe(1)
})
