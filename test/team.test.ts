/** Team Deathmatch: whole matches with test players, for what nobody can see from one place. */
import { expect, setDefaultTimeout, test } from 'bun:test'
import * as L from '../shared/layout.ts'
import { PLAY_MAPS } from '../shared/modes.ts'
import { match } from '../tools/match.ts'
import { sum } from '../tools/spawns.ts'
import { ground, rules } from './field.ts'

setDefaultTimeout(240000)
test('people come back where they have a chance: out of sight, and not down again at once', () => {
  const all = PLAY_MAPS.map(id => match(rules, ground(id), L.M_TEAM, 7)), s = sum(all)
  expect(s.lives).toBeGreaterThan(200)
  // Measured over 30 matches: 0.1 in a hundred before somebody's eyes, 1.8 down within three seconds.
  expect(s.seen).toBeLessThan(1); expect(s.dead3).toBeLessThan(5); expect(s.behind).toBeLessThan(5); expect(s.pinned).toBeLessThan(3)
  for (const m of all) { expect(m.over).toBe(true); expect(m.score[0]).not.toBe(m.score[1]) }
})
