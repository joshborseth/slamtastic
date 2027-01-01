/** Which play is shown at the end of a match. */
import { expect, test } from 'bun:test'
import { Tape } from '../client/match/tape.ts'
import * as L from '../shared/layout.ts'
import type { Happening } from '../shared/net.ts'

/** Runs a tape over `steps`, with kills `[tick, by, to]`. Each step's record holds its own number. */
function film(steps: number, kills: [number, number, number, boolean?][]) {
  const t = new Tape()
  for (let i = 0; i < steps; i++) {
    t.add(new Uint32Array([i]).buffer, i)
    for (const [tick, a, b, head] of kills) if (tick === i) t.note({ kind: L.E_KILL, a, b, v: 0, x: 0, y: 0, z: 0, nx: head ? 2 : 0, ny: 0, nz: 10 } as Happening, i, side)
  }
  return t
}
const side = (seat: number) => (seat < 4 ? 0 : 1), steps = (raw: ArrayBuffer[]) => raw.map(r => new Uint32Array(r)[0])

test('three kills close together beat four that are far apart', () => {
  const t = film(4000, [[300, 1, 5], [420, 1, 6], [560, 1, 7], [1200, 5, 1], [1700, 5, 2], [2200, 5, 3], [2700, 5, 1]]), p = t.play()!
  expect(p.deeds.map(d => [d.by, d.to])).toEqual([[1, 5], [1, 6], [1, 7]])
  // Four seconds before the first, so that a throw is there from the hand on.
  const s = steps(p.raw); expect(s[0]).toBe(60); expect(s.at(-1)).toBe(635)
})
test('a play ends when whoever makes it falls, before one sees that', () => {
  const t = film(1200, [[300, 1, 5], [400, 1, 6], [430, 7, 1], [700, 1, 7]]), p = t.play()!
  expect(p.deeds.length).toBe(2); expect(steps(p.raw).at(-1)).toBeLessThan(430)
})
test('one kill is no play, and the last seconds of a match count', () => {
  expect(film(900, [[300, 1, 5], [800, 2, 5]]).play()).toBeNull()
  expect(film(900, [[790, 2, 5], [850, 2, 6, true]]).play()!.deeds.length).toBe(2)
})
test('one of ours taken down is nothing to show, but it ends what they were in the middle of', () => {
  expect(film(900, [[300, 1, 2], [360, 1, 3], [420, 1, 1]]).play()).toBeNull(); expect(film(900, [[300, 1, 2]]).final(0)).toBeNull()
  // The round was won with the kill before it.
  expect(film(900, [[300, 1, 5], [500, 1, 2]]).final(0)!.deed.to).toBe(5)
  for (const by of [2, 1]) expect(steps(film(900, [[300, 1, 5], [400, 1, 6], [430, by, 1]]).play()!.raw).at(-1)).toBeLessThan(430)
})
test('a goal belongs to the team that is told with it', () => {
  for (const team of [0, 1]) {
    const t = film(100, []); t.note({ kind: L.E_SCORE, a: team, b: team ? 6 : 2, v: 1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 } as Happening, 99, side)
    t.note({ kind: L.E_SCORE, a: 1 - team, b: team ? 1 : 5, v: 1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 } as Happening, 99, side); expect(t.final(team)!.deed.by).toBe(team ? 6 : 2)
  }
})
test('a round won at the bomb is told by whoever made it safe, and a kill long before its end did not win it', () => {
  const t = new Tape(), at = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 }, say = (kind: number, a: number, b: number, tick: number) => t.note({ kind, a, b, v: 2, ...at } as Happening, tick, side)
  say(L.E_KILL, 1, 5, 100); say(L.E_KILL, 5, 1, 700); say(L.E_DEFUSE, 2, 0, 900); say(L.E_SCORE, 0, 99, 900)
  const won = t.final(0)!.deed, lost = t.final(1)!.deed
  expect([won.kind, won.by]).toEqual(['safe', 2]); expect(t.wins(won)).toBe(true); expect([lost.kind, t.wins(lost)]).toEqual(['kill', false])
  say(L.E_KILL, 6, 2, 1500); say(L.E_SCORE, 1, 99, 1501); expect(t.wins(t.final(1)!.deed)).toBe(true)
})
test('a round in which nobody fell has no kill to show, and one of the others is still better than one from the round before', () => {
  const t = new Tape(), say = (kind: number, a: number, b: number, tick: number) => t.note({ kind, a, b, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 } as Happening, tick, side)
  say(L.E_LIVE, 0, 0, 50); say(L.E_KILL, 1, 5, 100); expect(t.final(0, t.began)!.deed.tick).toBe(100)
  say(L.E_LIVE, 1, 0, 900); expect(t.soon(0, t.began)).toBeNull(); expect(t.last(0, t.began)).toBeUndefined(); expect(t.final(0, t.began)).toBeNull(); expect(t.final(0)!.deed.tick).toBe(100)
  say(L.E_KILL, 6, 2, 1000); expect(t.soon(0, t.began)!.deed.by).toBe(6); expect(t.final(0, t.began)!.deed.by).toBe(6); expect(t.final(0)!.deed.by).toBe(1)
})
