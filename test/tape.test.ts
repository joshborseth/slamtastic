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
/** A tape to which one tells what happens, a line for each. */
function told() { const t = new Tape(); return { t, say: (kind: number, a: number, b: number, tick: number, v = 0) => t.note({ kind, a, b, v, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 } as Happening, tick, side) } }
const nothing = (t: Tape) => { for (const team of [0, 1]) { expect(t.last(team)).toBeUndefined(); expect(t.soon(team)).toBeNull(); expect(t.final(team)).toBeNull() } }

test('a round in which nobody fell has no kill to show, and one of the others is still better than one from the round before', () => {
  const { t, say } = told()
  say(L.E_ROUND, 0, 0, 10); say(L.E_LIVE, 0, 0, 50); say(L.E_KILL, 1, 5, 100); expect(t.final(0)!.deed.tick).toBe(100)
  say(L.E_ROUND, 1, 1, 700); nothing(t); say(L.E_LIVE, 1, 0, 900); say(L.E_SCORE, 0, 99, 5000, 4); nothing(t)
  say(L.E_ROUND, 2, 0, 5400); say(L.E_KILL, 6, 2, 6000); say(L.E_SCORE, 0, 99, 9000, 4); expect(t.final(0)!.deed.by).toBe(6)
})
test('a round lost by drowning shows no kill at all: none of the round before, and none from earlier in this one', () => {
  for (const early of [false, true]) {
    const { t, say } = told()
    say(L.E_KILL, 6, 2, 100); say(L.E_SCORE, 1, 99, 100, 1); expect(t.final(1)!.deed.tick).toBe(100)
    say(L.E_ROUND, 1, 1, 500); if (early) { say(L.E_KILL, 5, 1, 900); say(L.E_KILL, 2, 6, 1000) }
    say(L.E_KILL, 3, 3, 2000, L.HOW_FALL); say(L.E_SCORE, 1, 99, 2000, 1); nothing(t)
  }
})
test('no kill won a round whose last one drowned a moment after a friend was shot, was shot by a friend, or left', () => {
  for (const end of ['drowned', 'friend', 'left']) {
    const { t, say } = told(); say(L.E_KILL, 5, 1, end === 'left' ? 1000 : 1999)
    if (end !== 'left') say(L.E_KILL, end === 'friend' ? 2 : 3, 3, 2000, L.HOW_FALL)
    say(L.E_SCORE, 1, 99, 2000, 1); nothing(t)
  }
})
test('a kill that did win is shown, also when one of the winners or an earlier one of the losers fell by themselves', () => {
  const { t, say } = told(); say(L.E_KILL, 2, 2, 800, L.HOW_FALL); say(L.E_KILL, 5, 3, 1000); say(L.E_KILL, 6, 6, 1000, L.HOW_FALL); say(L.E_SCORE, 1, 99, 1000, 1)
  expect(t.final(1)!.deed.by).toBe(5); expect(t.wins(t.final(1)!.deed)).toBe(true)
})
test('the bomb and the clock still show the last kill of their round, but not as the one that won', () => {
  for (const why of [3, 4]) { const { t, say } = told(); say(L.E_KILL, 1, 5, 300); say(L.E_KILL, 2, 2, 900, L.HOW_BOMB); say(L.E_SCORE, 0, 99, 900, why); const d = t.final(0)!.deed; expect([d.by, t.wins(d)]).toEqual([1, false]) }
})
test('what happened while the line was gone has no film', () => {
  const t = new Tape(), say = (kind: number, a: number, b: number, v = 0) => t.note({ kind, a, b, v, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 10 } as Happening, 900, side)
  for (let i = 0; i < 300; i++) t.add(new ArrayBuffer(4), i)
  t.add(new ArrayBuffer(4), 900); say(L.E_KILL, 5, 1); say(L.E_KILL, 5, 2); say(L.E_SCORE, 1, 99, 1); nothing(t); expect(t.play()).toBeNull()
})
test('a goal of those who lost is never what ended the match, and a drowning takes nothing from the best play', () => {
  const { t, say } = told(); say(L.E_SCORE, 1, 6, 300, 1); expect(t.final(0)).toBeNull(); expect(t.final(1)!.deed.kind).toBe('score')
  const s = told(); s.say(L.E_KILL, 5, 1, 300); s.say(L.E_KILL, 5, 2, 400); s.say(L.E_KILL, 3, 3, 900); s.say(L.E_SCORE, 1, 99, 900, 1); s.say(L.E_ROUND, 1, 1, 1300); nothing(s.t); expect(s.t.play()!.deeds.length).toBe(2)
})
