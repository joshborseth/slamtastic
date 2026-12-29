/** Benny: what a cat does to a fight, how he gets into a class, and when he comes along. */
import { expect, test } from 'bun:test'
import { allowed, armed, className, cost, tidyClasses, tidyLoad } from '../shared/classes.ts'
import { callsBenny, codeOf, fromCode } from '../shared/code.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { Builder, type GameMap } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { readSnapshot, type Happening, type Snapshot } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { OVERKILL } from '../shared/gear.ts'
import { wish } from '../shared/pieces.ts'
import { cardOf } from '../shared/practice/list.ts'
import { pack } from '../shared/practice/tape.ts'
import { tapeFrom } from '../server/practice.ts'
import { Alone } from '../client/match/alone.ts'
import { board, shelf } from '../client/ui/loadout/slots.ts'
import { hall, rules, type Known } from './stage.ts'

const P = L.Player, W = L.PlayerWords, b = new Builder(); b.box('concrete', -40, -1, -40, 40, 0, 40).box('concrete', -6, 0, -21, 6, 4, -20).spot(2, 0, [30, 1, 30], [1, 1, 1]); for (let i = 0; i < 4; i++) b.spawn(0, -30 + i * 5, 30, 0).spawn(1, -30 + i * 5, -30, 0)
const field = { ...wholeMap('foundry'), id: 'field', solids: b.solids, props: [], spots: b.spots, bounds: [-40, -40, 40, 40], ground: undefined, water: undefined } as GameMap
const cat = { ...armed(0), gun: L.BENNY, kit: 0, perks: 0 }
/** The one with the cat stands at the south end and looks north. `at` is where the others are: the second of them is a friend. */
function fight(at: [number, number][], ff = false) {
  const sim = new Sim(Core.now(rules), field), { f, u } = (sim as unknown as { ps: { f: Float32Array; u: Uint32Array } }).ps, all: Happening[] = []; let seq = 0, last: Snapshot | null = null
  const told = () => { for (const [seat, d] of sim.news()) if (!seat) return readSnapshot(d.buffer as ArrayBuffer); return null }
  sim.sit(0, 0, cat, false); at.forEach((_, i) => sim.sit(i + 1, i === 1 ? 0 : 1, { ...armed(0), perks: 0 }, false)); sim.start(L.M_TEAM, 99, 999, 5, ff); while (sim.get('phase') !== 1) sim.tick()
  const put = (s: number, x: number, z: number) => { f[s * W + P.x] = x; f[s * W + P.y] = 0; f[s * W + P.z] = z; for (const k of [P.vx, P.vy, P.vz]) f[s * W + k] = 0 }
  const step = (keys = 0, n = 1, pitch = 0) => { for (let i = 0; i < n; i++) { sim.input(0, [{ seq: ++seq, keys, mx: 0, my: 0, yaw: 0, pitch, view: sim.get('tick') }]); sim.tick(); const s = told(); if (s) { all.push(...s.events); last = s } } }
  put(0, 0, 0); at.forEach(([x, z], i) => put(i + 1, x, z)); step(0, 2); for (let i = 0; i <= at.length; i++) f[i * W + P.hp] = 100; f[P.swap_t] = f[P.fire_cd] = 0; at.forEach(([x, z], i) => put(i + 1, x, z)); put(0, 0, 0)
  return { sim, f, u, step, put, all, get last() { return last! }, hp: (s: number) => (u[s * W + P.alive] ? f[s * W + P.hp] : 0) }
}

test('his laser takes one of them down, hurts who stands beside it, and spares friends and whoever carries him', () => {
  const t = fight([[0, -10], [1.4, -10], [-1.6, -10], [12, -10]]), ammo = t.u[P.ammo_a]; t.step(L.FIRE); t.step(0, 6)
  expect(t.hp(1)).toBe(0); expect(t.hp(2)).toBe(100); expect(t.hp(3)).toBeWithin(1, 100); expect(t.hp(4)).toBe(100); expect(t.hp(0)).toBe(100)
  expect(t.u[P.ammo_a]).toBe(ammo - 1); const [m] = t.all.filter(e => e.kind === L.E_MEOW); expect([m.a, !!m.b]).toEqual([0, false]); expect(m.z).toBeWithin(-10, -9)
})
test('a deep breath takes three of his nine lives, reaches farther, and leaves a fire that burns out', () => {
  const t = fight([[3.4, -19], [0, 12]]); expect(t.u[P.ammo_a]).toBe(9); t.step(L.ADS, 60); expect(t.f[P.ads]).toBe(1); t.step(L.ADS | L.FIRE); t.step(0, 4)
  expect(t.u[P.ammo_a]).toBe(6); expect(t.f[P.ads]).toBeLessThan(0.3); expect(t.hp(1)).toBeLessThan(100); expect(t.all.some(e => e.kind === L.E_MEOW && !!e.b)).toBe(true)
  const fires = () => t.last.nades.filter(n => n.kind === L.T_FIRE)
  const [fire] = fires(); expect(fire.left).toBeWithin(3.5, 4.6); expect([fire.vx, fire.vy, fire.vz]).toEqual([0, 0, 0]); expect(fire.y).toBeWithin(-0.1, 0.3)
  // Whoever walks into it burns. Whoever lit it does not.
  t.f[W + P.hp] = 100; t.put(1, fire.x, fire.z + 1); t.step(0, 13); expect(t.hp(1)).toBeWithin(60, 95); t.put(1, 20, 20); t.put(0, fire.x, fire.z + 1); t.step(0, 40); expect(t.hp(0)).toBe(100)
  t.step(0, 300); expect(fires()).toEqual([])
})
test('a blast at his feet lifts whoever carries him, and his claws need one blow', () => {
  const t = fight([[30, -30]]); t.step(L.FIRE, 1, -1.4); t.step(0, 1); expect(t.f[P.vy] + t.f[P.y] * 60).toBeGreaterThan(1); expect(t.hp(0)).toBe(100)
  const u = fight([[0, -1.4]]); u.step(L.MELEE); u.step(0, 30); expect(u.hp(1)).toBe(0)
})
test('one word where codes go calls him, and no code ever gives him away', () => {
  for (const t of ['benny', 'BENNY', ' Benny ']) expect(callsBenny(t)).toBe(true); for (const t of ['', 'benn', 'bennys', codeOf(armed(0))]) expect(callsBenny(t)).toBe(false)
  expect(fromCode('benny')).toBeNull(); expect(codeOf({ ...armed(0), gun: L.BENNY, kit: 0 })).toBe(codeOf(armed(0)))
})
test('he takes the whole place of the first gun: one point, nothing on him, and never second', () => {
  const had = armed(0, 0x0111), l = tidyLoad(wish(had, { gun: L.BENNY, kit: 0 })); expect([l.gun, l.kit]).toEqual([L.BENNY, 0]); expect(cost(l)).toBe(cost(had) - 3); expect(tidyLoad({ ...l, kit: 0x0111 }).kit).toBe(0)
  const [first] = board(l); expect(first.slots.map(s => [s.thing?.name, s.free])).toEqual([['Benny', 'No primary'], ...first.slots.slice(1).map(() => [undefined, ''])]); expect(shelf(l, 0).flatMap(r => r.things).some(t => t.gun === L.BENNY)).toBe(false)
  expect(tidyLoad({ ...armed(0), second: L.BENNY }).second).not.toBe(L.BENNY); expect(className({ name: '', ...l })).toBe('Cat person')
  // Kept with the class, and in ranked too. Another gun sends him home, also the one from the second place.
  expect(tidyClasses({ at: 0, list: [{ name: 'Mine', ...l }] }).list[0].gun).toBe(L.BENNY); expect(allowed(l, true, { guns: 0, lethals: 0, tacs: 0 }).gun).toBe(L.BENNY)
  expect(wish(l, { gun: 1, kit: 0 }).gun).toBe(1); const two = wish({ ...l, second: 1, wild: OVERKILL }, { gun: 1, kit: 0 }); expect([two.gun, two.second]).toEqual([1, L.SIDEARM])
})
test('he comes to every kind of match with his class', async () => {
  const { h, who: [a, b, c, d], run } = await hall('A', 'B', 'C', 'D'), holds = (p: Known) => p.arena!.sim.player(p.seat, 'main'); a.load = c.load = tidyLoad(cat)
  h.host(a); h.join(b, a.lobby!.code); h.side(b, 1); h.start(a); run(1); expect(holds(a)).toBe(L.BENNY); expect(holds(b)).not.toBe(L.BENNY)
  // Nobody gets nine new lives by taking the class again in the middle of a fight.
  const { sim } = a.arena!, u = (sim as unknown as { ps: { u: Uint32Array } }).ps.u; for (let i = 0; i < 60 && sim.get('phase') !== 1; i++) run(1); expect(sim.get('phase')).toBe(1); u[a.seat * W + P.ammo_a] = 2; for (const l of [armed(0), tidyLoad(cat)]) { a.load = l; a.arena!.arm(a) } expect(holds(a)).toBe(L.BENNY); expect(sim.player(a.seat, 'ammo_a')).toBe(2); h.stop(a)
  h.set(a, { pro: false }); h.start(a); run(1); expect(holds(a)).toBe(L.BENNY)
  h.quick(c, 0); h.quick(d, 0); run(1); expect(holds(c)).toBe(L.BENNY); expect(holds(d)).not.toBe(L.BENNY)
})
test('on the range he waits while a drill counts, and comes back after it. No run with him is taken', () => {
  const range = wholeMap('range'), t = new Alone(Core.now(rules), range, tidyLoad(cat)), main = () => t.bench.u(0, P.main); expect(main()).toBe(L.BENNY)
  t.begin(cardOf('lap')!, 1); expect([main(), t.run!.tape.load.gun]).toEqual([0, 0]); t.end(); expect([main(), t.load.gun]).toEqual([L.BENNY, L.BENNY]); t.arm(armed(1)); expect(main()).toBe(1)
  expect(tapeFrom({ card: 'lap', seed: 1, tick: 1, moves: Buffer.from(pack([{ seq: 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }])).toString('base64'), load: cat })!.tape.load.gun).toBe(0)
})
