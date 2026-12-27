/** The five classes: what comes over from before there were any, and what strange saves and strangers' messages turn into. */
import { expect, test } from 'bun:test'
import { allowed, armed, banned, className, CLASS_NAME, cost, inHand, leavable, leftOut, partsOn, POINTS, READY, roomFor, strict, tidyClasses, tidyLoad, within, type Class, type Load } from '../shared/classes.ts'
import { bits, DANGER, GREED, GUNFIGHTER, OVERKILL, PERKS, SECOND_GUNFIGHTER } from '../shared/gear.ts'
import { GRIP, kitsFor, LASER, partOf, SLOTS, tidyKit, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { cmPerTurn } from '../client/input/aim.ts'
import { MAINS } from '../shared/modes.ts'

let seed = 3; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, upTo = (n: number) => Math.floor(rnd() * n)
/** Anything at all in the places of a class. */
const wild = (): Load => ({ gun: [...MAINS, L.NO_GUN, 4, 77][upTo(MAINS.length + 3)], kit: upTo(65536), second: [L.SIDEARM, ...MAINS, L.NO_GUN][upTo(MAINS.length + 2)], kit2: upTo(65536), perks: upTo(4096), lethal: upTo(4), lethals: upTo(4), tac: upTo(5), tacs: upTo(4), wild: upTo(128) })
/** Whether a class keeps to every rule there is. */
function sound(l: Load) {
  const room = roomFor(l); expect(cost(l)).toBeLessThanOrEqual(POINTS); expect(l.gun === L.NO_GUN && l.second === L.NO_GUN).toBe(false)
  expect(partsOn(l.kit)).toBeLessThanOrEqual(room.kit); expect(partsOn(l.kit2)).toBeLessThanOrEqual(room.kit2); expect(l.lethals).toBeLessThanOrEqual(room.lethals); expect(l.tacs).toBeLessThanOrEqual(room.tacs)
  for (const [g, k] of [[l.gun, l.kit], [l.second, l.kit2]]) if (g !== L.NO_GUN) expect(tidyKit(g, k)).toBe(k); else expect(k).toBe(0)
  for (const place of [0, 1, 2]) expect(bits(l.perks).filter(i => i >> 2 === place).length).toBeLessThanOrEqual(room.perks(place))
  if (l.second !== L.NO_GUN && l.second !== L.SIDEARM) { expect(l.wild & OVERKILL).toBeTruthy(); expect(l.second).not.toBe(l.gun) }
  expect(!!l.lethal).toBe(l.lethals > 0); expect(!!l.tac).toBe(l.tacs > 0); expect(bits(l.wild).length).toBeLessThanOrEqual(3)
}

test('a first visit finds five ready classes within ten points, each with a hand full of its own', () => {
  const c = tidyClasses(null)
  expect(c.at).toBe(0); expect(c.list).toHaveLength(5); expect(new Set(c.list.map(className)).size).toBe(5)
  for (const x of c.list) { sound(x); expect(cost(x)).toBeGreaterThan(POINTS - 2); expect(tidyLoad(x)).toEqual((({ name: _, ...l }) => l)(x)) }
  c.list[0].name = 'Mine'; expect(READY[0].name).toBe(''); expect(tidyClasses(null).list[0].name).toBe('')
})
test('whatever is sent, a class keeps to ten points, one gun at least, and what its wildcards allow', () => {
  for (let n = 0; n < 4000; n++) { const l = tidyLoad(wild()); sound(l); expect(tidyLoad(l)).toEqual(l); expect(within(l)).toEqual(l) }
  for (const odd of [null, undefined, 7, 'x', [], {}, { gun: 'x', perks: -1, wild: 1e99 }]) sound(tidyLoad(odd))
})
test('every wildcard makes the room it promises, and nothing makes it without one', () => {
  const four = 0x1111, base: Load = { ...armed(0), kit: 0, perks: 0, lethal: 0, lethals: 0, tac: 0, tacs: 0 }
  expect(partsOn(within({ ...base, kit: four }).kit)).toBe(3); expect(partsOn(within({ ...base, kit: four, wild: GUNFIGHTER }).kit)).toBe(4)
  expect(partsOn(within({ ...base, wild: SECOND_GUNFIGHTER, kit2: 0x1310 }).kit2)).toBeGreaterThanOrEqual(partsOn(within({ ...base, kit2: 0x1310 }).kit2))
  expect(within({ ...base, second: 1 }).second).toBe(L.SIDEARM); expect(within({ ...base, second: 1, wild: OVERKILL }).second).toBe(1); expect(within({ ...base, second: 0, wild: OVERKILL }).second).toBe(L.SIDEARM)
  expect(within({ ...base, lethal: L.FRAG, lethals: 2 }).lethals).toBe(1); expect(within({ ...base, lethal: L.FRAG, lethals: 2, wild: DANGER }).lethals).toBe(2); expect(within({ ...base, tac: L.STUN, tacs: 2 }).tacs).toBe(2)
  for (const place of [0, 1, 2]) { const two = 3 << (place * 4); expect(bits(within({ ...base, perks: two }).perks)).toHaveLength(1); expect(within({ ...base, perks: two, wild: GREED << place }).perks).toBe(two) }
})
test('ranked takes out what is banned and leaves a class one can fight with', () => {
  for (let n = 0; n < 4000; n++) { const l = strict(tidyLoad(wild())); sound(l); expect(banned(l)).toEqual([]); expect([5, 6]).not.toContain(inHand(l).gun); expect(partOf(l.kit, GRIP)).not.toBe(LASER); expect(l.perks & L.PK_RESTOCK).toBe(0) }
  expect(banned({ ...armed(6), kit: 0x0300, perks: L.PK_RESTOCK })).toEqual(['Mauler', PERKS[6].name])
  for (const gun of [7, 8]) expect(strict(armed(gun)).gun).toBe(gun)
})
test('what two teams agree to leave out is in no class, whatever it was, and the nearest gun takes its place', () => {
  for (let n = 0; n < 4000; n++) {
    const pro = !!upTo(2), out = { guns: upTo(512), lethals: upTo(8), tacs: upTo(16) }, l = allowed(tidyLoad(wild()), pro, out); sound(l); expect(allowed(l, pro, out)).toEqual(l); if (pro) expect(banned(l)).toEqual([])
    for (const g of [l.gun, l.second]) if (g !== L.NO_GUN && g !== L.SIDEARM) expect((out.guns >> g) & 1).toBe(0)
    if (l.lethal) expect((out.lethals >> l.lethal) & 1).toBe(0); if (l.tac) expect((out.tacs >> l.tac) & 1).toBe(0)
  }
  const none = { guns: 0, lethals: 0, tacs: 0 }, only = (guns: number) => ({ ...none, guns }); expect(allowed(armed(5), false, none)).toEqual(armed(5)); expect(allowed(armed(1), true, only(1 << 1)).gun).toBe(8); expect(allowed(armed(1), true, only(1 << 1 | 1 << 8)).gun).toBe(0)
  expect(inHand(allowed(armed(0), true, only(511))).gun).toBe(L.SIDEARM); expect(leftOut(true, { guns: 1 << 1 | 1 << 5, lethals: 2, tacs: 4 })).toEqual(['Hornet', 'Frag', 'Smoke']); expect(leavable(false)).toHaveLength(MAINS.length + 5)
})
test('who only had a gun keeps it, first and in hand', () => {
  for (const gun of MAINS) {
    const c = tidyClasses(undefined, gun)
    expect(c.at).toBe(0); expect(c.list[0]).toEqual({ name: '', ...armed(gun) }); expect(c.list).toHaveLength(5)
  }
  for (const odd of [4, 99, -1, 'x', null, NaN]) expect(tidyClasses(null, odd).list[0].gun).toBe(0)
  // A class from before there were ten points gets the usual things around its gun.
  expect(tidyClasses({ at: 1, list: [{ name: 'Old', gun: 6, kit: 0x1111 }] }).list[0]).toEqual({ name: 'Old', ...armed(6, 0x1111) })
})
test('five sound classes come out of anything, and sound ones stay as they are', () => {
  for (const x of [null, undefined, 7, 'no', [], {}, { list: 'x' }]) expect(tidyClasses(x)).toEqual(tidyClasses(null))
  const { at, list } = tidyClasses({ at: 9, list: [null, { gun: 4, kit: 5 }, { ...armed(2), kit: 0xffff, name: 'far too long for a plate' }, { ...armed(5), kit: -3, name: 7 }, { gun: '1', kit: '1' }, armed(1)] })
  expect(at).toBe(0); expect(list).toHaveLength(5); expect(list[0]).toEqual(READY[0]); expect(list[1]).toMatchObject({ gun: 0, name: '' })
  expect(list[2]).toMatchObject({ gun: 2, kit: 0, name: 'far too long for a plate'.slice(0, CLASS_NAME).trim() }); expect(list[3]).toMatchObject({ gun: 5, kit: 0, name: '' }); expect(list[4]).toMatchObject({ gun: 0, kit: 0, name: '' })
  // Fewer than five are filled up with the ready ones.
  expect(tidyClasses({ at: 1, list: [{ name: 'Lone', ...armed(6) }] })).toEqual({ at: 1, list: [{ name: 'Lone', ...armed(6) }, ...READY.slice(1)] })
  for (const gun of MAINS) for (const kit of kitsFor(gun)) { const mine: Class = { name: 'Night Shift', ...tidyLoad({ ...armed(gun), kit, tac: 0 }) }, c = { at: 3, list: READY.map(() => mine) }; expect(tidyClasses(JSON.parse(JSON.stringify(c)))).toEqual(c) }
})
test('a new gun keeps the parts that fit it and drops the others', () => {
  const all = SLOTS.reduce((k, _, slot) => withPart(k, slot, 3), 0), bolt = tidyKit(2, all)
  expect(partOf(bolt, 0)).toBe(0); expect(partOf(bolt, 1)).toBe(0); expect(partOf(bolt, 2)).toBe(3); expect(partOf(bolt, 3)).toBe(3)
})
test('a class is called after its gun until somebody names it', () => {
  expect(MAINS.map(gun => className({ name: '', ...armed(gun) }))).toEqual(['Anchor', 'Flex', 'Entry', 'Slayer', 'Marksman', 'Sniper', 'Breacher', 'Gunner'])
  expect(className({ name: 'Doorbell', ...armed(5) })).toBe('Doorbell')
})
test('this browser: a save from before there were classes keeps its gun and paint, and the gun is always that of the class in hand', async () => {
  const kept = new Map<string, string>(), was = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } })
  const camos = [1, 2, 3, 4, 5, 6, 7, 8, 9], load = async (save: unknown) => { kept.set('slamtastic', JSON.stringify(save)); return import(`../client/settings.ts?${Math.random()}`) as Promise<typeof import('../client/settings.ts')> }
  try {
    const old = await load({ name: 'Sable', gun: 2, camos, look: { gunCamo: 9 } })
    expect([old.settings.gun, old.settings.kit, old.settings.look.gunCamo, old.settings.classes.at, old.settings.classes.list[0].gun]).toEqual([2, 0, 3, 0, 2])
    old.hold({ ...old.settings.classes, at: 1 }); old.save()
    expect([old.settings.gun, old.settings.kit, old.settings.look.gunCamo]).toEqual([READY[0].gun, READY[0].kit, camos[READY[0].gun]])
    const next = await load(JSON.parse(kept.get('slamtastic')!)); expect(next.settings.classes).toEqual(old.settings.classes); expect(next.settings.gun).toBe(old.settings.gun); expect(next.settings.name).toBe('Sable')
    // A gun that does not go with the class in hand is only a leftover.
    expect((await load({ gun: 6, kit: 77, classes: { at: 1, list: READY } })).settings).toMatchObject({ gun: READY[1].gun, kit: READY[1].kit })
    expect((await load({})).settings.classes).toEqual(tidyClasses(null)); expect((await load({ classes: 'x', gun: {} })).settings.classes.list).toHaveLength(5)
    // The mouse: whoever is new begins with 6.7 on the scale of today, as fast as the 2 of before. Whoever has settings keeps scale and number.
    const hand = async (save?: unknown) => { if (save === undefined) kept.delete('slamtastic'); const { settings: s } = save === undefined ? await import(`../client/settings.ts?${Math.random()}`) as typeof import('../client/settings.ts') : await load(save); return [s.sens, s.sensScale] }
    const [sens, scale] = await hand(); expect(scale).toBe(1); expect(sens * (0.022 / 0.0066)).toBeCloseTo(6.7, 9); expect(cmPerTurn(sens, 800) / cmPerTurn(2, 800)).toBeWithin(0.99, 1.01)
    expect([await hand({ sens: 2 }), await hand({ sens: 3.45 }), await hand({ sens: 2, sensScale: 0 }), await hand({ sens: 1.8, sensScale: 1 })]).toEqual([[2, 0], [3.45, 0], [2, 0], [1.8, 1]])
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: was }) }
})
