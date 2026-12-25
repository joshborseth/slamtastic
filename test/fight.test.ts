/** What a hand feels: from the key to the effect, in steps, by the real rules. The tables behind it come from `bun tools/feel.ts`. */
import { beforeEach, expect, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { Sim } from '../shared/sim.ts'
import { Settle } from '../client/match/settle.ts'
import { V } from '../client/match/util.ts'
import { Feet, floor, handling } from '../tools/feel.ts'

const P = L.Player, G = L.Gun, { SPRINT, FIRE, ADS, RELOAD, SWAP } = L, GUNS = [0, 1, 2, 3, 4, 5, 6]
const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), p = new Feet(Core.now(rules)), shot = (q: Feet) => q.heard.includes(L.E_SHOT)
beforeEach(() => { p.fresh() })

test('a shot asked for in a run comes as soon as the gun is up, however short the press', () => {
  for (const id of GUNS) {
    const h = handling(p, id), out = Math.ceil(p.gun(id).f[G.out] * 60)
    expect(h['sprint to a shot, trigger tapped']).toBe(h['sprint to a shot, trigger held'])
    expect(h['sprint to a shot, trigger tapped']).toBeWithin(1, out + 2)
  }
})
test('the rounds count once the magazine is in, and what is left of the move can be cut off', () => {
  for (const id of GUNS.filter(g => !p.gun(g).u[G.each])) {
    const g = p.gun(id), mag = g.u[G.mag], k = id === L.SIDEARM ? P.ammo_b : P.ammo_a, full = Math.round(g.f[G.reload] * 60)
    p.fresh(id).u[k] = 3
    const inside = p.until(q => q.u[k] === mag, n => (n < 3 ? RELOAD : 0))
    expect(Math.abs(inside / full - g.f[G.seat])).toBeLessThan(0.03); expect(p.f[P.reload_t]).toBeGreaterThan(0)
    // From here on a shot goes off at once, and before it none does.
    expect(p.until(shot, FIRE)).toBeLessThan(3)
    p.fresh(id).u[k] = 0
    expect(p.until(q => q.u[k] === mag, 0) / full).toBeGreaterThan(g.f[G.seat] + 0.04)
  }
  // Asked for while the bolt still works, it comes as soon as that is done.
  for (const id of [2, 5]) { p.fresh(id).step(FIRE); p.run(4); expect(p.until(q => q.f[P.reload_t] > 0, n => (n < 3 ? RELOAD : 0))).toBeWithin(1, Math.ceil(p.gun(id).f[G.gap] * 60) + 1) }
  // Changing guns keeps what is in, and loses what is not.
  p.fresh(0).u[P.ammo_a] = 3; p.run(2, RELOAD).run(85).run(2, SWAP); expect(p.u[P.ammo_a]).toBe(32)
  p.fresh(0).u[P.ammo_a] = 3; p.run(2, RELOAD).run(60).run(2, SWAP); expect(p.u[P.ammo_a]).toBe(3)
})
test('the kick of a gun is the same every time: up first, then it hangs and drifts', () => {
  for (const id of [0, 1, 6]) {
    const spray = (keys: number) => { p.fresh(id).run(40, keys); const up: number[] = [], side: number[] = []; for (let n = 0; up.length < 16 && n < 400; n++) { p.step(keys | FIRE); if (shot(p)) { up.push(p.f[P.kick_p]); side.push(p.f[P.kick_y]) } } return { up, side } }
    const a = spray(0), again = spray(0), aimed = spray(ADS), deg = 180 / Math.PI
    expect(again).toEqual(a)
    expect(a.up[4]).toBeGreaterThan(a.up[0] * 1.8); expect(Math.abs(a.side[3])).toBeLessThan(a.up[3] * 0.2)
    // Once it is up it stays about there, and wanders to a side instead.
    expect(Math.max(...a.up.slice(8)) / Math.min(...a.up.slice(8))).toBeLessThan(1.6); expect(Math.max(...a.side.map(Math.abs)) * deg).toBeGreaterThan(0.3)
    expect(aimed.up[8] / a.up[8]).toBeCloseTo(0.7, 1)
  }
})
test('letting go of the trigger is enough to run on, and taps do not bring the gun down in between', () => {
  p.fresh(0).run(30, SPRINT, 0, 1)
  let least = 1; for (let n = 0; n < 90; n++) { p.step(SPRINT | (n % 9 < 3 ? FIRE : 0), 0, 1); if (n > 20) least = Math.min(least, 1 - p.f[P.sprint]) }
  expect(least).toBe(1)
  expect(p.until(q => q.f[P.sprint] >= 1, SPRINT, 0, 1)).toBeLessThan(22)
  p.fresh(0).run(30, SPRINT | ADS, 0, 1); expect(p.until(q => q.f[P.sprint] > 0, SPRINT, 0, 1)).toBe(1)
})
test('the trigger of an empty gun neither stops a run nor fires by itself later', () => {
  p.fresh(0).run(40, SPRINT, 0, 1); p.u[P.ammo_a] = 0; let shots = 0
  for (let n = 0; n < 90; n++) { p.step(SPRINT | (n % 20 < 3 ? FIRE : 0), 0, 1); expect(p.f[P.sprint]).toBe(1); shots += +shot(p) }
  for (let n = 0; n < 60; n++) { p.step(SPRINT, 0, 1); shots += +shot(p) }
  expect(p.u[P.ammo_a]).toBe(32); expect(shots).toBe(0)
})
test('the pistol is what one reaches for with an empty rifle', () => { expect(handling(p, L.SIDEARM)['swap to it, to a shot']).toBeLessThan(handling(p, 0)['reload, rounds in after'] / 4) })
test('a grenade burns from the pull, is held for as long as the key, and leaves an open hand', () => {
  const { NADE } = L, gone = (q: Feet) => q.heard.includes(L.E_THROW)
  // A tap: out of the hand at once, that is five steps after letting go.
  expect(p.fresh().until(gone, n => (n < 2 ? NADE : 0))).toBeWithin(5, 9)
  p.fresh().run(60, NADE); expect(p.f[P.cook]).toBeCloseTo(L.FUSE - 1, 1); expect(p.u[P.nades]).toBe(0); expect(p.until(gone)).toBeWithin(4, 7); expect(p.f[P.cook]).toBe(0)
  // Nobody shoots or changes guns with one in the hand, and too long is too long.
  p.fresh().run(4, NADE); expect(p.until(q => gone(q) || shot(q) || q.u[P.slot] === 1, n => NADE | (n % 9 < 3 ? FIRE | SWAP : 0))).toBeWithin(L.FUSE * 60 - 8, L.FUSE * 60 + 1); expect(gone(p)).toBe(true)
})
test('nobody climbs who did not jump, or who aims', () => {
  const up = (keys: number | ((n: number) => number), y = 0) => { p.fresh(0, -20, -0.5); p.f[P.y] = y; p.u[P.ground] = +!y; return p.until(q => q.f[P.y] > 1.49 && q.u[P.ground] === 1, keys, 0, 1, 150) }
  expect(up(L.JUMP)).toBeGreaterThan(0); expect(up(n => (n > 8 && n < 12 ? L.JUMP : 0))).toBeGreaterThan(0)
  expect(up(n => (n < 200 && n % 40 > 30 ? L.JUMP | ADS : ADS))).toBe(-1)
  // Dropping past a ledge with forward held.
  expect(up(0, 1.2)).toBe(-1); expect(up(0)).toBe(-1)
})
test('a wall run lasts wherever one looks, for as long as one wants on', () => {
  const ride = () => { p.fresh(0, 19.4, 60).run(30, SPRINT, 0, 1).run(5, L.JUMP, 0.35, 1); p.until(q => q.u[P.wall] > 0, 0, 0.3, 1, 60); expect(p.u[P.wall]).toBeGreaterThan(0); return p }
  const lasts = (yaw: number, mx: number, my: number) => { ride().yaw = yaw; return p.until(q => q.u[P.wall] === 0, 0, mx, my, 200) }
  const whole = lasts(0, 0, 1); expect(whole).toBeGreaterThan(80)
  // Looking across the street and stepping sideways, looking back and walking backward, looking anywhere with forward held.
  expect(lasts(Math.PI / 2, 1, 0)).toBe(whole); expect(lasts(Math.PI, 0, -1)).toBe(whole); expect(lasts(Math.PI / 2, 0, 1)).toBe(whole)
  expect(lasts(0, 0, 0)).toBe(1); expect(lasts(0, 0, -1)).toBe(1); expect(lasts(Math.PI / 2, -1, 0)).toBe(1)
})

/** Two people on the empty floor ten metres apart, looking at each other, in a round that is on. With `wall` they have one between them that ends where x is 0. */
function pair(seats = [0, 1], wall = false) {
  const b = new Builder(); b.solids.push(...floor.solids); if (wall) b.box('concrete', -6, 0, -1, 0, 4, 1)
  const sim = new Sim(Core.now(rules), { ...floor, solids: b.solids, spots: [0, 1].flatMap(t => [0, 1, 2, 3].map(i => ({ ...floor.spots[0], team: t, at: [i * 3, 0, t ? -40 : 40] as [number, number, number] }))).concat(floor.spots.filter(s => s.kind !== 1) as never) })
  seats.forEach((s, i) => sim.sit(s, i, 3, false)); sim.start(L.M_ZONE, 999, 999, 5); while (sim.get('phase') !== 1) sim.tick()
  const { f, u } = (sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }).ps, at = (i: number) => seats[i] * L.PlayerWords
  let seq = u[P.seq] + 1000
  const put = (i: number, x = 0, z = i ? -5 : 5) => { const o = at(i); u[o + P.alive] = 1; f[o + P.x] = x; f[o + P.y] = 0; f[o + P.z] = z; f[o + P.vx] = f[o + P.vz] = 0; f[o + P.hp] = 100; f[o + P.safe_t] = f[o + P.fire_cd] = f[o + P.swap_t] = f[o + P.kick_p] = f[o + P.kick_y] = 0; u[o + P.ammo_a] = 12 }
  put(0); put(1)
  /** One step with these keys. `view` is the step their screens show, `mx` which way they walk. */
  const step = (keys: [number, number] = [0, 0], view = 3, mx = [0, 0]) => { seq++; for (const i of [0, 1]) sim.input(seats[i], [{ seq, keys: keys[i], mx: mx[i], my: 0, yaw: i ? Math.PI : 0, pitch: -0.05, view: sim.get('tick') - view }]); sim.tick(); return sim.events }
  return { sim, f, u, at, put, step }
}
test('two who shoot each other down in the same step both fall, whatever their seats', () => {
  for (const seats of [[0, 1], [5, 2]]) {
    const { sim, f, at, step } = pair(seats)
    for (let n = 0; n < 25; n++) step([ADS, ADS])
    f[at(0) + P.hp] = f[at(1) + P.hp] = 10
    const told = [...step([ADS | FIRE, ADS | FIRE])].filter(e => e.kind === L.E_KILL).map(e => e.a).sort()
    expect(told).toEqual([...seats].sort()); for (const s of seats) { expect(sim.player(s, 'alive')).toBe(0); expect(sim.player(s, 'kills')).toBe(1) }
    // And that was the last thing they did.
    for (let n = 0; n < 30; n++) expect(step([FIRE, FIRE]).some(e => e.kind === L.E_SHOT)).toBe(false)
  }
})
test('of any two seats each goes first equally often', () => {
  const { sim } = pair(), order: number[][] = []; (sim as unknown as { move(i: number, s: object): void }).move = i => { order.at(-1)!.push(i) }
  for (let s = 0; s < 8; s++) if (!(s < 2)) sim.sit(s, s & 1, 0, false)
  for (let n = 0; n < 160; n++) { order.push([]); sim.tick() }
  for (let a = 0; a < 8; a++) for (let b = 0; b < a; b++) expect(order.filter(o => o.indexOf(a) < o.indexOf(b)).length).toBeWithin(70, 91)
})
test('coming back one is safe for a moment, but not while aiming, shooting, throwing or cutting', () => {
  for (const keys of [0, ADS, FIRE, L.NADE, L.MELEE]) {
    const { sim, f, at, step } = pair(); for (let n = 0; n < 25; n++) step([ADS, 0])
    f[at(1) + P.safe_t] = 0.6; step([ADS, keys]); step([ADS, keys])
    const e = step([ADS | FIRE, keys]); expect(e.some(x => x.kind === L.E_SAFE && x.a === 0 && x.b === 1)).toBe(!keys); expect(sim.player(1, 'hp') < 100).toBe(!!keys)
  }
})
test('a late shot still counts, but not round a corner somebody has been behind for a fifth of a second', () => {
  /** What is left of somebody who walks behind the wall, when a shot aimed at where they were `late` steps ago arrives `after` steps after they went. */
  const left = (late: number, after: number) => {
    const { f, at, put, step, sim } = pair([0, 1], true); put(0, 1.2, 5); put(1, 1.2, -5); for (let n = 0; n < 40; n++) step([ADS, 0])
    f[at(1) + P.x] = -3; for (let n = 0; n < after; n++) step([ADS, 0]); step([ADS | FIRE, 0], late); return sim.player(1, 'hp')
  }
  expect(left(3, 0)).toBeLessThan(100); expect(left(10, 6)).toBeLessThan(100); expect(left(20, 6)).toBeLessThan(100); expect(left(24, 16)).toBe(100)
})
test('a sight held down against the kick stays where it was held, and one left alone comes back', () => {
  /** Fires `shots` with a hand that takes `much` of the kick off, and then keeps still. How far off the sight is in the end, and how much it moved from the eighth step on, in degrees. */
  const after = (id: number, shots: number, much: number, turned = 0) => {
    p.fresh(id).run(40, ADS); const back = new Settle(), deg = 180 / Math.PI, auto = !!p.gun(id).u[G.auto]; let hand = 0, side = 0, fired = 0, most = 0, stop = -1, seen = 0
    for (let n = 0; n < 400; n++) {
      const was = [p.f[P.kick_p], p.f[P.kick_y]] as const
      if (stop < 0) { hand = -was[0] * much; side = -was[1] * much } else if (n === stop + 8) hand += turned
      const keys = fired < shots && (auto || n % 2) ? ADS | FIRE : ADS; p.yaw = side; p.pitch = hand; p.step(keys); fired += +shot(p); if (fired === shots && stop < 0) stop = n + 1
      back.step(side, hand, was, [p.f[P.kick_p], p.f[P.kick_y]], !auto || !(keys & FIRE)); hand += back.up; side += back.side
      if (stop > 0 && n === stop + 8) seen = hand + p.f[P.kick_p]
      if (stop > 0 && n > stop + 8) most = Math.max(most, Math.abs(hand + p.f[P.kick_p] - seen))
    }
    return { off: hand * deg, side: side * deg, most: most * deg }
  }
  for (const id of GUNS) for (const shots of [1, 12]) {
    const kept = after(id, shots, 1), left = after(id, shots, 0), half = after(id, shots, 0.5)
    for (const o of [kept, left, half]) { expect(Math.abs(o.off)).toBeLessThan(0.04); expect(Math.abs(o.side)).toBeLessThan(0.04) }
    // Whoever looks down at something else in the meantime stays on that.
    expect(after(id, shots, 0, -0.2).most).toBeLessThan(0.02)
  }
})
test('a blow that met somebody lets go of the hands sooner than one into the air', () => {
  const again = (z: number) => { const { put, step } = pair(); put(0); put(1, 0, z); for (let n = 0; n < 3; n++) step(); let first = -1; for (let n = 0; n < 80; n++) { if (step([n % 4 < 2 ? L.MELEE : 0, 0]).some(e => e.kind === L.E_MELEE)) { if (first >= 0) return n - first; first = n } } return -1 }
  expect(again(3.4)).toBeWithin(27, 31); expect(again(-5)).toBeWithin(37, 41)
})
test('a gun picked while alive is there with the next round, and when the match begins after the warm-up', () => {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')), run = (n: number) => { for (let i = 0; i < n; i++) sim.tick() }
  sim.sit(0, 0, 0, false); sim.sit(1, 1, 0, false); sim.start(L.M_FUSE, 4, 90, 7); run(420); sim.gun(0, 5); run(10); expect(sim.player(0, 'main')).toBe(0)
  for (let n = 0; n < 6600 && sim.get('round') < 1; n++) sim.tick(); run(1); expect(sim.player(0, 'main')).toBe(5)
  sim.start(L.M_ZONE, 1e6, 5999, 7); run(420); sim.gun(0, 1); run(10); expect(sim.player(0, 'main')).toBe(5); sim.start(L.M_ZONE, 200, 480, 8); expect(sim.player(0, 'main')).toBe(1)
})
test('nobody can say they see a match that is older than their line makes it', () => {
  // Somebody runs past at 7 m/s. The shot goes where they were `back` steps ago, and says that this is what the picture shows.
  const hit = (back: number, trip: number) => {
    const sim = new Sim(Core.now(rules), wholeMap('foundry')), { f } = (sim as unknown as { ps: { f: Float32Array } }).ps, W = L.PlayerWords; sim.sit(0, 0, 2, false); sim.sit(1, 1, 0, false); sim.start(L.M_ZONE, 200, 480, 7); sim.line(0, trip); for (let n = 0; n < 400; n++) sim.tick()
    const y = f[P.yaw], at: V[] = []; f[P.safe_t] = f[W + P.safe_t] = 0; f[W + P.hp] = 1000; let got = false
    for (let n = 1; n <= 80; n++) {
      const s = ((n - 60 + back) / 60) * 7; at[n] = new V(f[P.x] - Math.sin(y) * 6 + Math.cos(y) * s, f[P.y], f[P.z] - Math.cos(y) * 6 - Math.sin(y) * s); f[W + P.x] = at[n].x; f[W + P.y] = at[n].y; f[W + P.z] = at[n].z; f[W + P.vx] = f[W + P.vz] = 0
      const o = at[Math.max(1, n - back)]; sim.input(0, [{ seq: n, keys: L.ADS | (n === 60 ? L.FIRE : 0), mx: 0, my: 0, yaw: Math.atan2(f[P.x] - o.x, f[P.z] - o.z), pitch: -0.02, view: sim.get('tick') - back }]); sim.tick()
      got ||= sim.events.some(e => e.kind === L.E_HIT && e.a === 0)
    }
    return got
  }
  expect(hit(3, 0)).toBe(true); expect(hit(14, 100)).toBe(true); expect(hit(25, 0)).toBe(false); expect(hit(25, 60)).toBe(false)
})
