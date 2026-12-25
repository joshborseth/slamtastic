/** Kits: what arrives from strangers, what everybody hears about them, and when a changed one counts. */
import { expect, test } from 'bun:test'
import { Hall, Person, type Line } from '../server/arena.ts'
import { Store } from '../server/store.ts'
import { Arsenal } from '../shared/arsenal.ts'
import { Core } from '../shared/core.ts'
import { anyKit, kitsFor, partInfo, partOf, partsFor, SLOTS, tidyKit, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAINS, mapOf } from '../shared/modes.ts'
import { packCommands, readCommands, readSnapshot, type Command, type ToClient } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), P = L.Player, G = L.Gun
const kit = (sight: number, muzzle = 0, grip = 0, magazine = 0) => sight | (muzzle << 4) | (grip << 8) | (magazine << 12)
const idle = (seq: number, keys = 0): Command[] => readCommands(packCommands([{ seq, keys, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }]))!

test('only what fits stays on a gun, whatever was sent', () => {
  for (const x of [null, undefined, 'x', -1, 1.5, NaN, 1e99, 65536, {}, []]) expect(tidyKit(0, x)).toBe(0)
  expect(tidyKit(L.SIDEARM, 0x1111)).toBe(0); expect(tidyKit('x', 0x1111)).toBe(0); expect(tidyKit(0, 0x3333)).toBe(0x3333)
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
  const guns = new Arsenal(Core.now(rules)), better = [G.near, G.far, G.range_a, G.range_b, G.mag, G.zoom], worse = [G.reload, G.ads, G.hip, G.kick_p, G.kick_y, G.drag]
  for (const gun of MAINS) for (const slot of SLOTS.keys()) for (const part of partsFor(gun, slot).slice(1)) {
    const was = guns.of(gun), now = guns.of(gun, withPart(0, slot, part)), up = better.some(k => now[k] > was[k]) || worse.some(k => now[k] < was[k]), down = better.some(k => now[k] < was[k]) || worse.some(k => now[k] > was[k])
    expect([gun, slot, part, up, down]).toEqual([gun, slot, part, !(slot === 1 && part === 1), !(slot === 2 && part === 3)])
  }
})

test('a changed class counts from the next life, and everybody hears what is really in the hands', () => {
  const sim = new Sim(Core.now(rules), mapOf('foundry')), look = () => { const s = readSnapshot([...sim.news()][0][1].buffer as ArrayBuffer); return { own: s.own, him: s.seen.find(x => x.seat === 1)! } }
  let seq = 0; const step = (n: number, keys = 0) => { for (let i = 0; i < n; i++) { sim.input(0, idle(++seq)); sim.input(1, idle(seq, keys)); sim.tick() } }
  sim.sit(0, 0, 0, false, kit(1, 1, 1, 1)); sim.sit(1, 1, 0, false, kit(0, 1, 0, 1)); sim.start(L.M_FUSE, 6, 100, 7); step(2)
  expect(look().own[P.kit]).toBe(kit(1, 1, 1, 1)); expect(look().own[P.ammo_a]).toBe(sim.arsenal.of(0, kit(0, 0, 0, 1))[G.mag]); expect(look().him.kit).toBe(kit(0, 1, 0, 1))
  // Before the start at once, and what does not fit is left off.
  sim.gun(1, 5, kit(3, 3, 3, 1)); step(1); expect([look().him.gun, look().him.kit, sim.player(1, 'ammo_a')]).toEqual([5, kit(0, 3, 3, 1), 8])
  while (sim.get('phase') === 0) step(1)
  step(30); sim.gun(1, 1, kit(2)); step(30); expect([look().him.gun, look().him.kit]).toEqual([5, kit(0, 3, 3, 1)])
  // The pistol has nothing on it.
  step(1, L.SWAP); step(1); expect([look().him.gun, look().him.kit]).toEqual([L.SIDEARM, 0])
  // Whoever lives through a round has the new gun in the next one.
  sim.stand(0); while (sim.get('phase') === 1) step(1)
  while (sim.get('phase') === 2) step(1)
  step(2); expect([sim.get('phase'), sim.player(1, 'main'), sim.player(1, 'kit')]).toEqual([0, 1, kit(2)])
})

test('the server tells everybody about kits, and drops what does not fit', () => {
  const h = new Hall(new Store(':memory:'), rules), come = () => { const heard: ToClient[] = [], line: Line = { send: x => { if (typeof x === 'string') heard.push(JSON.parse(x)) }, full: () => false, close() {} }, p = new Person(line); h.people.set(p.key, p); return Object.assign(p, { heard }) }
  const a = come(), b = come(); a.gun = 5; a.kit = kit(1, 3); h.host(a); const l = (a.heard.at(-1) as Extract<ToClient, { t: 'lobby' }>).lobby
  expect([l.people[0].gun, l.people[0].kit]).toEqual([5, kit(1, 3)])
  h.join(b, l.code); h.start(a)
  const m = b.heard.find(x => x.t === 'match')!; expect(m.who.find(w => w.seat === a.seat)).toMatchObject({ gun: 5, kit: kit(1, 3) })
  expect(a.arena!.sim.player(a.seat, 'kit')).toBe(kit(1, 3))
})
