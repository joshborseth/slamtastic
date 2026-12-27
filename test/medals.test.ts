/** What a kill is worth: a trade pays back an enemy, never a teammate, and one of ours is worth nothing. */
import { expect, test } from 'bun:test'
import type { Game } from '../client/game.ts'
import { Medals } from '../client/match/medals.ts'
import { E_KILL, M_TEAM, Match } from '../shared/layout.ts'
import type { Happening } from '../shared/net.ts'

/** Four against four, we are seat 0. */
function field() {
  const said: [number, string][] = [], match = new Uint32Array(64); match[Match.phase] = 1
  const g = { me: 0, team: 0, mode: M_TEAM, time: 10, warm: true, side: (seat: number) => (seat > 3 ? 1 : 0), who: Array.from({ length: 8 }, (_, seat) => ({ seat, team: seat > 3 ? 1 : 0 })), people: new Map(), rules: { own: { f: new Float32Array(64) } }, last: { tick: 600, match }, story: { medals: new Map<string, number>() }, sound: { say() {}, play() {} }, hud: { points: (n: number, what: string) => said.push([n, what]), medal() {} }, calls: { caller: { hill: 3, won() {} } } }
  return { g, said, medals: new Medals(g as unknown as Game), kill: (a: number, b: number) => ({ kind: E_KILL, a, b, v: 0, x: 0, y: 0, z: 0, nx: 1, ny: 0, nz: 0 }) as Happening }
}
test('taking down whoever took down a friend is a trade, for a while', () => {
  const { g, medals, kill } = field(); medals.fell(kill(5, 1)); expect(medals.traded(kill(0, 5))).toBe(true); expect(medals.traded(kill(2, 5))).toBe(true)
  g.last.tick += 5 * 60; expect(medals.traded(kill(0, 5))).toBe(false)
})
test('a teammate who goes down by one of their own is no trade', () => {
  const { medals, kill } = field(); medals.fell(kill(5, 1)); expect(medals.traded(kill(6, 5))).toBe(false)
})
test('one of ours costs points and earns no medal', () => {
  const { g, said, medals, kill } = field(); medals.fell(kill(0, 2)); expect(said).toEqual([[-50, 'Teammate killed']]); expect(g.story.medals.size).toBe(0)
  medals.fell(kill(0, 6)); expect(said[1]).toEqual([100, 'Kill'])
})
