/** What is sewn on a soldier's back: who they play for, not whether they are friend or foe. */
import { afterAll, expect, test } from 'bun:test'
import { tidyLook } from '../shared/look.ts'
import { teamsOf, TEAMS } from '../shared/modes.ts'

let said: string[] = []
const before = { document: globalThis.document, Path2D: globalThis.Path2D }, g = new Proxy({ fillText: (s: string) => { said.push(s) } } as Record<string | symbol, unknown>, { get: (o, k) => (k in o ? o[k] : () => g), set: () => true })
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => g }) }, Path2D: class {} })
const { Badge } = await import('../client/gfx/soldier/badge.ts')
afterAll(() => { Object.assign(globalThis, before) })
const look = (tag = '') => ({ ...tidyLook({}), tag }), says = (f: (b: InstanceType<typeof Badge>) => void) => { said = []; f(new Badge()); return said }

test('whoever plays for Redline has Redline on the backs beside them, though they are blue', () => {
  expect(says(b => b.draw(look(), true, TEAMS[1]))).toEqual(['REDLINE']); expect(says(b => b.draw(look(), false, TEAMS[0]))).toEqual(['VANGUARD'])
  // Without a match, as in the menus, blue is Vanguard.
  expect(says(b => b.draw(look(), true))).toEqual(['VANGUARD'])
})
test('a side the host has named wears its name, and a tag of one\'s own comes before both', () => {
  const [a, b] = teamsOf(['Night Shift', '']); expect(says(x => { x.draw(look(), true, a); x.draw(look(), true, a); x.draw(look(), true, b) })).toEqual(['NIGHT SHIFT', 'REDLINE']); expect(says(x => x.draw(look('ACE'), true, b))).toEqual(['ACE'])
})
