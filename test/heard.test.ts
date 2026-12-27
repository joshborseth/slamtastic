/** Sound for the eyes: a mark stands on the side the sound came from, and the announcer's words are drawn while they are said and gone after. */
import { afterAll, expect, test } from 'bun:test'
import { Heard } from '../client/hud/heard.ts'
import type { Ink } from '../client/hud/ink.ts'

let now = 0
const clock = performance.now
performance.now = () => now
afterAll(() => { performance.now = clock })
/** Notes where signs and words are drawn instead of drawing them. */
const paper = () => {
  const signs: [string, number, number][] = [], words: [string, number, number][] = []
  const d = { W: 1600, H: 900, E: 20, wide: (_: string, s: string) => s.length * 10, slab() {}, arc() {}, sign: (what: string, x: number, y: number) => { if (what !== 'disc') signs.push([what, x - 800, y - 450]) }, text: (_: string, s: string, _x: number, y: number, _c: number, a: number) => { words.push([s, y, a]) } }
  return { d: d as unknown as Ink, signs, words }
}

test('a mark stands on the side of its sound, also after turning', () => {
  const h = new Heard(), side = (from: number, look: number) => { h.clear(); h.cue('step', from, 0.6); const p = paper(); h.around(p.d, look); const [, x, y] = p.signs[0]; return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y < 0 ? 'ahead' : 'behind' }
  const quarter = Math.PI / 2
  expect([0, quarter, 2 * quarter, 3 * quarter].map(from => side(from, 0))).toEqual(['ahead', 'left', 'behind', 'right'])
  expect(side(quarter, quarter)).toBe('ahead')
})

test('a shot is not covered by a step from the same side, and a mark goes', () => {
  const h = new Heard(); h.cue('shot', 0, 1); now += 200; h.cue('step', 0, 0.3)
  const p = paper(); h.around(p.d, 0); expect(p.signs.map(s => s[0])).toEqual(['shot'])
  now += 2000; const q = paper(); h.around(q.d, 0); expect(q.signs).toEqual([])
})

test('the words stand while they are said and long enough to read, inside the picture', () => {
  const h = new Heard(); h.line('Bomb planted. A.', 1.5)
  for (const [later, seen] of [[150, 1], [1500, 1], [900, 1], [500, 0]]) { now += later; const p = paper(); h.spoken(p.d); expect(p.words.length).toBe(seen); if (seen) { const [s, y, a] = p.words[0]; expect(s).toBe('Bomb planted. A.'); expect(y).toBeGreaterThan(450); expect(y).toBeLessThan(880); expect(a).toBeGreaterThan(0.9) } }
})
