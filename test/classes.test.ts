/** The five classes: what comes over from before there were any, and what strange saves and strangers' messages turn into. */
import { expect, test } from 'bun:test'
import { className, CLASS_NAME, READY, tidyClasses, type Classes } from '../shared/classes.ts'
import { kitsFor, partOf, SLOTS, tidyKit, withPart } from '../shared/kits.ts'
import { MAINS } from '../shared/modes.ts'

test('a first visit finds five ready classes, each with a gun of its own and only parts that fit', () => {
  const c = tidyClasses(null)
  expect(c.at).toBe(0); expect(c.list).toHaveLength(5); expect(new Set(c.list.map(x => x.gun)).size).toBe(5); expect(new Set(c.list.map(className)).size).toBe(5)
  for (const x of c.list) { expect(MAINS).toContain(x.gun); expect(tidyKit(x.gun, x.kit)).toBe(x.kit) }
  c.list[0].name = 'Mine'; expect(READY[0].name).toBe(''); expect(tidyClasses(null).list[0].name).toBe('')
})
test('who only had a gun keeps it as it was, first and in hand', () => {
  for (const gun of MAINS) {
    const c = tidyClasses(undefined, gun)
    expect([c.at, c.list[0]]).toEqual([0, { name: '', gun, kit: 0 }]); expect(c.list).toHaveLength(5); expect(new Set(c.list.map(x => x.gun)).size).toBe(5)
  }
  for (const odd of [4, 99, -1, 'x', null, NaN]) expect(tidyClasses(null, odd).list[0]).toEqual({ name: '', gun: 0, kit: 0 })
})
test('five sound classes come out of anything, and sound ones stay as they are', () => {
  for (const x of [null, undefined, 7, 'no', [], {}, { list: 'x' }]) expect(tidyClasses(x)).toEqual(tidyClasses(null))
  const { at, list } = tidyClasses({ at: 9, list: [null, { gun: 4, kit: 5 }, { gun: 2, kit: 0xffff, name: 'far too long for a plate' }, { gun: 5, kit: -3, name: 7 }, { gun: '1', kit: '1' }, { gun: 1, kit: 0 }] })
  expect(at).toBe(0); expect(list).toHaveLength(5); expect(list[0]).toEqual(READY[0]); expect(list[1]).toMatchObject({ gun: 0, name: '' })
  expect(list[2]).toEqual({ gun: 2, kit: 0, name: 'far too long for a plate'.slice(0, CLASS_NAME).trim() }); expect(list[3]).toEqual({ gun: 5, kit: 0, name: '' }); expect(list[4]).toEqual({ gun: 0, kit: 0, name: '' })
  // Fewer than five are filled up with the ready ones.
  expect(tidyClasses({ at: 1, list: [{ name: 'Lone', gun: 6, kit: 0 }] })).toEqual({ at: 1, list: [{ name: 'Lone', gun: 6, kit: 0 }, ...READY.slice(1)] } as Classes)
  for (const gun of MAINS) for (const kit of kitsFor(gun)) { const c: Classes = { at: 3, list: READY.map(() => ({ name: 'Night Shift', gun, kit })) }; expect(tidyClasses(JSON.parse(JSON.stringify(c)))).toEqual(c) }
})
test('a new gun keeps the parts that fit it and drops the others', () => {
  const all = SLOTS.reduce((k, _, slot) => withPart(k, slot, 3), 0), bolt = tidyKit(2, all)
  expect(partOf(bolt, 0)).toBe(0); expect(partOf(bolt, 1)).toBe(0); expect(partOf(bolt, 2)).toBe(3); expect(partOf(bolt, 3)).toBe(3)
})
test('a class is called after its gun until somebody names it', () => {
  expect(MAINS.map(gun => className({ name: '', gun, kit: 0 }))).toEqual(['Assault', 'Runner', 'Breacher', 'Sniper', 'Marksman', 'Gunner'])
  expect(className({ name: 'Doorbell', gun: 5, kit: 0 })).toBe('Doorbell')
})
test('this browser: a save from before there were classes keeps its gun and paint, and the gun is always that of the class in hand', async () => {
  const kept = new Map<string, string>(), was = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } })
  const camos = [1, 2, 3, 4, 5, 6, 7], load = async (save: unknown) => { kept.set('slamtastic', JSON.stringify(save)); return import(`../client/settings.ts?${Math.random()}`) as Promise<typeof import('../client/settings.ts')> }
  try {
    const old = await load({ name: 'Sable', gun: 2, camos, look: { gunCamo: 9 } })
    expect([old.settings.gun, old.settings.kit, old.settings.look.gunCamo, old.settings.classes.at, old.settings.classes.list[0].gun]).toEqual([2, 0, 3, 0, 2])
    old.hold({ ...old.settings.classes, at: 1 }); old.save()
    expect([old.settings.gun, old.settings.kit, old.settings.look.gunCamo]).toEqual([READY[0].gun, READY[0].kit, camos[READY[0].gun]])
    const next = await load(JSON.parse(kept.get('slamtastic')!)); expect(next.settings.classes).toEqual(old.settings.classes); expect(next.settings.gun).toBe(old.settings.gun); expect(next.settings.name).toBe('Sable')
    // A gun that does not go with the class in hand is only a leftover.
    expect((await load({ gun: 6, kit: 77, classes: { at: 1, list: READY } })).settings).toMatchObject({ gun: READY[1].gun, kit: READY[1].kit })
    expect((await load({})).settings.classes).toEqual(tidyClasses(null)); expect((await load({ classes: 'x', gun: {} })).settings.classes.list).toHaveLength(5)
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: was }) }
})
