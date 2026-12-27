/** Asks the server for what it keeps about people. */
import { at } from '../file.ts'
import type { Classes } from '../../shared/classes.ts'
import type { Look } from '../../shared/look.ts'
import type { Kept, Rating, Season } from '../../shared/record.ts'
export type { Played, Profile, Ranking, Rating } from '../../shared/record.ts'

/** `safe` is whether there is a recovery code, and `wait` for how many seconds this account cannot play ranked. */
export type Me = { name: string; look: Look | null; camos: number[] | null; classes: Classes | null; safe: boolean; ratings: Rating[]; season: Season; wait: number } | null

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(at(`/api/${path}`), body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error('The server cannot be reached right now.') })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(j?.error ?? 'The server did not answer.')
  return j as T
}

const matches = new Map<number, Kept>(), asked = new Map<number, Promise<Kept>>()
/** A match somebody has looked at or played, so that going to and fro in a series asks nobody. */
export const matchKnown = (id: number) => matches.get(id) ?? null
export function matchOf(id: number): Promise<Kept> {
  const had = matches.get(id); if (had) return Promise.resolve(had)
  let p = asked.get(id)
  if (!p) asked.set(id, (p = api<Kept>(`match?id=${id}`).then(m => {
    // A series goes on: a match that was asked for before this one was played does not know of it.
    for (const c of m.series) if (matches.has(c.id) && matches.get(c.id)!.series.length < m.series.length) matches.delete(c.id)
    matches.set(id, m); if (matches.size > 12) matches.delete(matches.keys().next().value!); return m
  }).finally(() => asked.delete(id))))
  return p
}
