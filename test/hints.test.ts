/** What the player is taught, and when: only in peace, briefly, and not again once it is known. */
import { expect, test } from 'bun:test'
import { LESSONS, Teacher } from '../client/hud/hints.ts'

const run = (t: Teacher, secs: number, calm: boolean | ((at: number) => boolean)) => { let said = 0; for (let i = 0; i < secs * 60; i++) if (t.frame(1 / 60, typeof calm === 'function' ? calm(i / 60) : calm)) said++; return said }

test('nothing is taught in a fight', () => {
  const t = new Teacher([]); expect(run(t, 120, false)).toBe(0)
  // A moment of quiet between two shots is no peace.
  expect(run(t, 120, at => at % 3 < 2)).toBe(0)
})
test('a hint goes at once when a fight begins, and after a few seconds by itself', () => {
  const t = new Teacher([]); while (!t.frame(1 / 60, true));
  t.frame(1 / 60, false); expect(t.now).toBe('')
  const u = new Teacher([]); while (!u.frame(1 / 60, true)); run(u, 5.1, true); expect(u.now).toBe('')
})
test('what was done is not said again, also in the next match', () => {
  const t = new Teacher([]); while (!t.frame(1 / 60, true)); const first = t.now as keyof typeof LESSONS
  expect(t.did(first)).toBe(true); expect(t.now).toBe(''); expect(t.did(first)).toBe(false)
  const next = new Teacher(JSON.parse(JSON.stringify(t.kept))), said = new Set<string>(); for (let i = 0; i < 600 * 60; i++) if (next.frame(1 / 60, true)) said.add(next.now)
  expect(said.has(first)).toBe(false); expect(said.size).toBe(Object.keys(LESSONS).length - 1)
})
test('nobody is told the same more than twice, and hints do not come one after the other', () => {
  const t = new Teacher([]); expect(run(t, 3600, true)).toBe(2 * Object.keys(LESSONS).length); expect(run(new Teacher([]), 60, true)).toBeLessThanOrEqual(3)
})
test('what an earlier version kept still counts', () => { const t = new Teacher(Object.keys(LESSONS)); expect(run(t, 600, true)).toBe(0) })
