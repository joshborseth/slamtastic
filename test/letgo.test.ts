/** What a match leaves behind once it is over: nothing. */
import { expect, test } from 'bun:test'
import { wayAhead } from '../client/match/entrance.ts'
import type { Game } from '../client/game.ts'

test('a match whose way in was looked for ahead of time is let go of with it, also when nobody ever saw that way in', async () => {
  const own = { f: new Float32Array(64) }, map = { bounds: [-10, -10, 10, 10], solids: [], props: [] }
  const look = async () => { const g = { map, rules: { own }, cast: (_: unknown, __: unknown, far: number) => far } as unknown as Game; for (const _ of wayAhead(g)); return new WeakRef(g) }
  const gone = await look()
  // The engine takes its time to see that nobody holds it any more: a fifth of a second here.
  for (let i = 0; i < 300 && gone.deref(); i++) { await Bun.sleep(5); Bun.gc(true) }
  expect(gone.deref()).toBeUndefined()
})
