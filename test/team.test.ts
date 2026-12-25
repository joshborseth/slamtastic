/** Team Deathmatch: whole matches with test players, for what nobody can see from one place. */
import { expect, setDefaultTimeout, test } from 'bun:test'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { PLAY_MAPS } from '../shared/modes.ts'
import { Ground } from '../tools/brain.ts'
import { play, sum } from '../tools/spawns.ts'

setDefaultTimeout(240000)
const rules = new WebAssembly.Module(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())
const grounds = PLAY_MAPS.map(id => new Ground(Core.now(rules), id))

test('people come back where they have a chance: out of sight, and not down again at once', () => {
  const all = grounds.flatMap(g => [7, 8].map(seed => play(rules, g, L.M_TEAM, seed))), s = sum(all)
  expect(s.lives).toBeGreaterThan(300)
  // Measured over 30 matches: 0.1 in a hundred before somebody's eyes, 1.8 down within three seconds.
  expect(s.seen).toBeLessThan(1); expect(s.dead3).toBeLessThan(5); expect(s.behind).toBeLessThan(5); expect(s.pinned).toBeLessThan(3)
  for (const m of all) { expect(Math.max(...m.score)).toBeGreaterThanOrEqual(m.overtime ? 1 : 50); expect(m.score[0]).not.toBe(m.score[1]) }
})
