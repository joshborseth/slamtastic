/** The tutorial: a step that was done stays done. */
import { expect, test } from 'bun:test'
import type { Alone } from '../client/match/alone.ts'
import { Lesson } from '../client/match/lesson.ts'
import type { Game } from '../client/game.ts'

test('three slides in a row count, also when we stop right after the third', () => {
  const played: string[] = [], rhythm = { speed: 8, chain: 0 }
  const g = { input: { using: 'keys' }, rules: { own: { u: new Uint32Array(400) } }, sound: { play: (n: string) => played.push(n) }, map: { spots: [{ kind: 3, at: [0, 0, 0], size: [1, 1, 1] }] } }
  const l = new Lesson(g as unknown as Game, { rhythm, bench: { u: () => 0 }, at: { x: 9, y: 0, z: 9 } } as unknown as Alone, () => {}, () => null)
  for (let i = 0; i < 3; i++) l.skip()
  expect(l.told!.title).toBe('Three in a row')
  const run = (secs: number) => { for (let t = 0; t < secs; t += 1 / 60) l.frame(1 / 60) }
  rhythm.chain = 2; run(2); expect(l.told!.part).toBeCloseTo(2 / 3)
  // Whoever stands still loses the chain a second after the last slide began: before the step is over.
  rhythm.chain = 3; run(0.8); rhythm.chain = 0; run(0.05)
  expect(l.told!.part).toBe(1)
  run(0.2)
  expect(l.told!.title).toBe('Aim'); expect(played).toEqual(['objective'])
})
