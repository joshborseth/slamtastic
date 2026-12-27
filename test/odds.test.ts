/** The balance report says so when the end one begins at decides the match, also where the points look even. */
import { expect, test } from 'bun:test'
import { matchesWon } from '../tools/report.ts'

const played = (v: number, r: number, level = 0) => matchesWon([...Array(v).fill({ score: [250, 228] }), ...Array(r).fill({ score: [228, 250] }), ...Array(level).fill({ score: [3, 3] })])

test('matches won are judged, not only points', () => {
  // Hardpoint on Halden and Lowtown on 26 December: 46 and 53 % of the points.
  expect([played(35, 83), played(87, 38)].map(w => w.mark)).toEqual(['!!', '!!'])
  // Outside of 42 to 58, but chance could do it.
  expect(played(80, 49).mark).toBe('?')
  expect([played(56, 68), played(61, 57), played(0, 0), played(2, 0), played(6, 3)].map(w => w.mark)).toEqual(['', '', '', '', ''])
  expect(played(0, 12).mark).toBe('!!')
  expect(played(3, 5, 4)).toMatchObject({ v: 3, r: 5 })
})
