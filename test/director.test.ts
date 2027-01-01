/** What a match shows of itself when a round and when the last of them is over. */
import { expect, test } from 'bun:test'
import type { Game } from '../client/game.ts'
import { Director } from '../client/match/director.ts'
import * as L from '../shared/layout.ts'

const M = L.Match
/** A match about to leave its last seconds alive. `films` counts how often a kill was shown, `phase` moves it on. */
function match(a: number, limit: number) {
  const m = new Uint32Array(64), f = new Float32Array(m.buffer), deed = { by: 1, to: 5, how: 0, kind: 'kill' }, seen = { films: 0 }
  m[M.score_a] = a; m[M.limit] = limit; m[M.winner] = 0
  const g = {
    mode: L.M_FUSE, winner: -1, alive: true, last: { match: m }, series: null, eyes: { dead: null }, input: { took: () => false }, view: { look: {} }, things: {}, cine: { close() {} }, pov: { dress() {} },
    people: { get: () => ({}) }, tape: { final: () => ({ deed, raw: [] }), soon: () => null, last: () => deed, play: () => null, playing: () => null }, table: () => [], finished() {},
    replay: { start() { seen.films++; return false }, stop() {}, ahead() {}, prepare() {}, forget() {} },
    get over() { return m[M.phase] === 3 }, get settled() { return m[M.phase] === 3 || m[M.score_a] >= m[M.limit] },
  } as unknown as Game
  const d = new Director(g), run = (phase: number, time: number) => { m[M.phase] = phase; for (f[M.phase_t] = time; f[M.phase_t] > 0; f[M.phase_t] -= 1 / 60) d.frame(1 / 60) }
  return { d, run, seen }
}

test('the kill that wins the match is shown once, at the end of its round', () => {
  const { d, run, seen } = match(6, 6); run(1, 1); run(2, 6.2); expect(seen.films).toBe(1)
  run(3, 4); expect(seen.films).toBe(1); expect(d.done).toBe(true)
})
test('a round that began while one was in another tab has its own last kill to show, and no film of the last one goes on in it', () => {
  const { d, run, seen } = match(1, 6), g = (d as unknown as { g: { last: { match: Uint32Array }; replay: { start(): boolean } } }).g
  run(1, 1); run(2, 6.2); expect(seen.films).toBe(1)
  // Nothing is seen of the seconds before the next round.
  g.last.match[M.round] = 1; run(1, 1); expect(d.on).toBe(false); run(2, 6.2); expect(seen.films).toBe(2)
})
test('a match that ends without a round shows its last kill at the end', () => {
  const { d, run, seen } = match(6, 6); run(1, 1); run(3, 4); expect(seen.films).toBe(1); expect(d.done).toBe(true)
})
test('the last kill is told at the end when it was shown before the match was won', () => {
  const { run, seen } = match(5, 6); run(1, 1); run(2, 6.2); run(1, 1); run(3, 4); expect(seen.films).toBe(2)
})
test('when the last kill has been told already, the best play is read while the word of the end stands', () => {
  const { d, run } = match(6, 6), g = (d as unknown as { g: { tape: object; replay: object } }).g, raw = [new ArrayBuffer(8)], best = { deeds: [{ by: 1, how: 0, tick: 5 }], raw, worth: 9 }, read: unknown[] = []
  Object.assign(g.tape, { playing: () => best, play: () => best, soon: () => ({ deed: {}, raw: [] }) }); Object.assign(g.replay, { ahead: (c: { raw: unknown }) => { read.push(c.raw) } })
  run(1, 1); run(2, 6.2); read.length = 0; run(3, 1); expect(read).toEqual([raw])
})
