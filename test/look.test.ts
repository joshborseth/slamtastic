/** Looks come from old saves and from strangers: whatever arrives has to end up as something to wear. */
import { expect, test } from 'bun:test'
import { anyLook, FACES, HEADS, KITS, MASKS, operatorOf, OPERATORS, PACKS, PATCHES, plain, tidyLook, WINS } from '../shared/look.ts'

test('a look saved before faces and kits still loads', () => {
  const l = tidyLook({ build: 0.4, skin: 5, jaw: 0.5, nose: 0.5, brow: 0.5, eyes: 0, hair: 1, hairColor: 1, beard: 1, hat: 5, mask: 3, cloth: '#7a2430', vest: '#22262a', gear: '#22262a', camo: 3, gun: '#c98a2b', gunCamo: 2, tag: 'RAVEN' })
  expect([FACES[l.face], HEADS[l.head], MASKS[l.mask]]).toEqual(['Rook', 'Visor helmet', 'Goggles'])
  expect([l.cloth, l.camo, l.gunCamo, l.tag, l.build, l.kit]).toEqual(['#7a2430', 3, 2, 'RAVEN', 0.4, plain().kit])
})
test('a soldier drawn at random has something over the face', () => {
  for (let i = 0; i < 500; i++) { const l = anyLook(i / 500); expect(l.mask > 0 || HEADS[l.head] === 'Visor helmet').toBe(true) }
})
test('who is dressed by chance, and who is new, is one of the whole soldiers', () => {
  const seen = new Set<number>()
  for (let i = 0; i < 500; i++) { const at = operatorOf(anyLook(i / 500)); expect(at).toBeGreaterThanOrEqual(0); seen.add(at) }
  expect(seen.size).toBe(OPERATORS.length); expect(operatorOf(plain())).toBe(0); expect(new Set(OPERATORS.map(o => o.name)).size).toBe(OPERATORS.length)
  for (const { wear } of OPERATORS) { expect(wear.head < HEADS.length && wear.mask < MASKS.length && wear.kit < KITS.length && wear.pack < PACKS.length).toBe(true); expect(operatorOf({ ...wear, camo: wear.camo + 1 })).toBe(-1) }
})
test('nonsense becomes a plain soldier, and a tidy look stays as it is', () => {
  for (const x of [null, undefined, 7, 'no', [], {}]) expect(tidyLook(x)).toEqual(plain())
  const wild = tidyLook({ face: 1e9, head: -4, patch: 'x', win: NaN, cloth: 'red', tag: 'far too long' })
  expect([wild.face, wild.head, wild.patch, wild.win, wild.cloth, wild.tag]).toEqual([FACES.length - 1, 0, plain().patch, plain().win, plain().cloth, 'far t'])
  for (let i = 0; i < 200; i++) { const l = anyLook(i / 200); expect(tidyLook(JSON.parse(JSON.stringify(l)))).toEqual(l) }
  expect(PATCHES.length).toBeGreaterThanOrEqual(24); expect(WINS.length).toBeGreaterThanOrEqual(6)
})
