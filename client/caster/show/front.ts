/** One team is shown first, on the left and in blue. In a series that stays the same people, whichever side of a match they are on. */
import * as L from '../../../shared/layout.ts'

const M = L.Match
/** A side of the match as the broadcast counts it, and back. Whoever is neither stays what they are. */
export const facing = (team: number, front: number) => (team < 2 ? team ^ front : team)
/** Those who play in the order of the number keys. */
export const inOrder = <W extends { team: number; seat: number }>(who: readonly W[], front: number) => [...who].sort((a, b) => (a.team ^ front) - (b.team ^ front) || a.seat - b.seat)
/** The numbers of a match with its sides that way round. Zones and sites stay what they are. */
export function faced(m: Uint32Array, front: number): Uint32Array {
  if (!front) return m
  const o = m.slice(); for (const [a, b] of [[M.score_a, M.score_b], [M.lives_a, M.lives_b]]) { o[a] = m[b]; o[b] = m[a] }
  for (const k of [M.attack, M.zone_team, M.at_a, M.at_b]) o[k] = facing(m[k], front)
  return o
}
