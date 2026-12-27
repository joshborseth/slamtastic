/** Kits: what arrives from strangers, what everybody hears about them, and when a changed one counts. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { Hall } from '../server/hall.ts'
import { Person, type Wire } from '../server/person.ts'
import { Store } from '../server/store.ts'
import { Arsenal } from '../shared/arsenal.ts'
import { Core } from '../shared/core.ts'
import { anyKit, kitsFor, partInfo, partOf, partsFor, SLOTS, tidyKit, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS } from '../shared/modes.ts'
import { packCommands, readCommands, readSnapshot, type Command, type ToClient } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, G = L.Gun
const kit = (sight: number, muzzle = 0, grip = 0, magazine = 0) => sight | (muzzle << 4) | (grip << 8) | (magazine << 12)
/** A gun with these parts, whatever they cost. */
const holding = (gun: number, k: number) => ({ ...armed(gun), kit: k })
const idle = (seq: number, keys = 0): Command[] => readCommands(packCommands([{ seq, keys, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]))!

test('only what fits stays on a gun, whatever was sent', () => {
  for (const x of [null, undefined, 'x', -1, 1.5, NaN, 1e99, 65536, {}, []]) expect(tidyKit(0, x)).toBe(0)
  expect(tidyKit(L.SIDEARM, 0x1111)).toBe(0x1010); expect(tidyKit('x', 0x1111)).toBe(0); expect(tidyKit(0, 0x3333)).toBe(0x3333)
  // Parts nobody has heard of, and a scope for the shotgun, go. The rest stays.
  expect(tidyKit(0, kit(4, 9, 1, 15))).toBe(kit(0, 0, 1, 0)); expect(tidyKit(5, kit(3, 2, 1, 1))).toBe(kit(0, 0, 0, 1)); expect(tidyKit(2, kit(1, 3, 2, 3))).toBe(kit(1, 0, 2, 3))
  for (const gun of MAINS) {
    const all = kitsFor(gun); expect(new Set(all).size).toBe(all.length); expect(all[0]).toBe(0); expect(all.length).toBeGreaterThan(50)
    for (const k of all) expect(tidyKit(gun, k)).toBe(k)
    for (let i = 0; i < 20; i++) expect(all).toContain(anyKit(gun))
    SLOTS.forEach((_, slot) => { for (const part of partsFor(gun, slot)) { const p = partInfo(gun, slot, part); expect(p.name && p.gives).toBeTruthy(); expect(!!p.takes).toBe(part > 0); expect(partOf(withPart(0x1111, slot, part), slot)).toBe(part) } })
  }
})

test('every part a gun takes changes something about it, for better and for worse', () => {
  // Two things no number says: a suppressor keeps one off the radar, and everybody sees the dot of a laser.
  const guns = new Arsenal(Core.now(rules)), better = [G.near, G.far, G.range_a, G.range_b, G.mag, G.zoom, G.aim_by], worse = [G.reload, G.ads, G.hip, G.kick_p, G.kick_y]
  for (const gun of MAINS) for (const slot of SLOTS.keys()) for (const part of partsFor(gun, slot).slice(1)) {
    const was = guns.of(gun), now = guns.of(gun, withPart(0, slot, part)), up = better.some(k => now[k] > was[k]) || worse.some(k => now[k] < was[k]), down = better.some(k => now[k] < was[k]) || worse.some(k => now[k] > was[k])
    expect([gun, slot, part, up, down]).toEqual([gun, slot, part, !(slot === 1 && part === 1), !(slot === 2 && part === 3)])
  }
})

test('a changed class counts from the next life, and everybody hears what is really in the hands', () => {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')), look = () => { const s = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer); return { own: s.own, him: s.seen.find(x => x.seat === 1)! } }
  let seq = 0; const step = (n: number, keys = 0) => { for (let i = 0; i < n; i++) { sim.input(0, idle(++seq)); sim.input(1, idle(seq, keys)); sim.tick() } }
  sim.sit(0, 0, holding(0, kit(1, 1, 1, 1)), false); sim.sit(1, 1, holding(0, kit(0, 1, 0, 1)), false); sim.start(L.M_FUSE, 6, 100, 7); step(2)
  expect(look().own[P.kit]).toBe(kit(1, 1, 1, 1)); expect(look().own[P.ammo_a]).toBe(sim.arsenal.of(0, kit(0, 0, 0, 1))[G.mag]); expect(look().him.kit).toBe(kit(0, 1, 0, 1))
  // Before the start at once, and what does not fit is left off.
  sim.arm(1, armed(5, kit(3, 3, 3, 1))); step(1); expect([look().him.gun, look().him.kit, sim.player(1, 'ammo_a')]).toEqual([5, kit(0, 3, 3, 1), 8])
  while (sim.get('phase') === 0) step(1)
  step(30); sim.arm(1, armed(1, kit(2))); step(30); expect([look().him.gun, look().him.kit]).toEqual([5, kit(0, 3, 3, 1)])
  // The pistol has nothing on it.
  step(1, L.SWAP); step(1); expect([look().him.gun, look().him.kit]).toEqual([L.SIDEARM, 0])
  // Whoever lives through a round has the new gun in the next one.
  sim.stand(0); while (sim.get('phase') === 1) step(1)
  while (sim.get('phase') === 2) step(1)
  step(2); expect([sim.get('phase'), sim.player(1, 'main'), sim.player(1, 'kit')]).toEqual([0, 1, kit(2)])
})

test('the server tells everybody about kits, and drops what does not fit', () => {
  const h = new Hall(new Store(':memory:'), rules), come = () => { const heard: ToClient[] = [], line: Wire = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }, p = new Person(line); h.people.set(p.key, p); return Object.assign(p, { heard }) }
  const a = come(), b = come(); a.load = armed(7, kit(1, 3)); h.host(a); const l = (a.heard.at(-1) as Extract<ToClient, { t: 'lobby' }>).lobby
  expect([l.people[0].gun, l.people[0].kit]).toEqual([7, kit(1, 3)])
  h.join(b, l.code); h.start(a)
  const m = b.heard.find(x => x.t === 'match')!; expect(m.who.find(w => w.seat === a.seat)).toMatchObject({ gun: 7, kit: kit(1, 3) })
  expect(a.arena!.sim.player(a.seat, 'kit')).toBe(kit(1, 3))
})

test('with every kind of kit the page plays ahead to the very same body and the very same shots', () => {
  // One who strafes, aims, shoots, reloads and swaps at random, with another kit each time.
  let seed = 5; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, floats = new Set<number>(L.PlayerFloats), shots = { page: 0, server: 0 }
  // What only the server knows: what others did, and the clocks of the match.
  const theirs = new Set<number>([P.hp, P.regen_t, P.alive, P.spawn_t, P.safe_t, P.hurt_by, P.kills, P.deaths, P.assists, P.score, P.damage, P.run, P.carry, P.work, P.back_t])
  for (const gun of MAINS) for (let turn = 0; turn < 6; turn++) {
    const k = anyKit(gun, rnd), map = wholeMap('foundry'), sim = new Sim(Core.now(rules), map), core = Core.now(rules), w = core.world(map), own = core.room(L.PlayerWords), cmd = core.room(L.CmdWords), ev = core.room(L.EventWords * 32), log = core.room(1), told: string[] = []
    sim.sit(0, 0, holding(gun, k), false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 1e6, 6000, 7); while (sim.get('phase') === 0) sim.tick()
    let keys = 0, mx = 0, yaw = 0
    for (let n = 0; n < 420; n++) {
      if (n % 12 === 0) { keys = (rnd() < 0.6 ? L.ADS : 0) | (rnd() < 0.6 ? L.FIRE : 0) | (rnd() < 0.12 ? L.RELOAD : 0) | (rnd() < 0.06 ? L.SWAP : 0); mx = Math.round(rnd() * 2 - 1); yaw = rnd() * 6 }
      own.u.set(readSnapshot([...sim.news()].find(([s]) => s === 0)![1].buffer as ArrayBuffer).own); expect(own.u[P.kit]).toBe(k)
      const c = readCommands(packCommands([{ seq: n + 1, keys: n % 3 ? keys : keys & ~L.FIRE, mx, my: 0, yaw, pitch: 0, view: sim.get('tick') }]))![0]
      sim.input(0, [c]); sim.tick(); told.length = 0
      cmd.u[0] = c.seq; cmd.u[1] = c.keys; cmd.f[2] = c.mx; cmd.f[3] = c.my; cmd.f[4] = c.yaw; cmd.f[5] = c.pitch; cmd.f[6] = c.view; log.u[0] = 0
      core.call.slam_predict(own.at, 1, w.at, w.count, cmd.at, 1, 0, 0, 0, 0, ev.at, 32, log.at, 1)
      const mine = Array.from({ length: log.u[0] }, (_, i) => i * L.EventWords).filter(o => ev.u[o] === L.E_SHOT || ev.u[o] === L.E_PELLET).map(o => [ev.u[o + 3], ev.f[o + 4], ev.f[o + 5], ev.f[o + 6]]), real = sim.events.filter(e => e.a === 0 && (e.kind === L.E_SHOT || e.kind === L.E_PELLET)).map(e => [e.v, e.x, e.y, e.z])
      shots.page += mine.length; shots.server += real.length; expect(mine).toEqual(real)
      for (const [name, i] of Object.entries(P)) if (!theirs.has(i)) { const got = floats.has(i) ? own.f[i] : own.u[i], is = sim.player(0, name as keyof typeof P); if (got !== is) throw new Error(`${name} with gun ${gun} and kit ${k.toString(16)} in step ${n}: page ${got}, server ${is}`) }
    }
  }
  expect(shots.page).toBe(shots.server); expect(shots.page).toBeGreaterThan(1000)
}, 60000)
