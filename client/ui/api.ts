/** Asks the server for what it keeps about people. */
import type { Classes } from '../../shared/classes.ts'
import type { Look } from '../../shared/look.ts'
import type { Input, Queue } from '../../shared/net.ts'

export type Rating = { queue: Queue; input: Input; rating: number; best: number; played: number; won: number }
/** `safe` is whether there is a recovery code. */
export type Me = { name: string; look: Look | null; camos: number[] | null; classes: Classes | null; safe: boolean; ratings: Rating[] } | null
export type Played = { at: number; map: string; mode: number; kind: string; won: number; mine: number; theirs: number; kills: number; deaths: number; assists: number; change: number | null }
export type Record_ = { matches: number; won: number; kills: number; deaths: number; assists: number; damage: number; heads: number; score: number; seconds: number }
export type Career = { record: Record_ | null; ratings: Rating[]; played: Played[] }
export type Ranking = { name: string; rating: number; played: number; won: number }[]

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error('The server cannot be reached right now.') })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(j?.error ?? 'The server did not answer.')
  return j as T
}
