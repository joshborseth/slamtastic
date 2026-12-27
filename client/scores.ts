/** What the player has done in the Range: the best of each kind, how it went over time, and the tape of the best race to run against. Kept in this browser. */
import type { Load } from '../shared/classes.ts'
import { better, type Card } from '../shared/practice/drill.ts'
import { keyOf } from '../shared/practice/list.ts'
import { pack, unpack, type Tape } from '../shared/practice/tape.ts'
import type { FirstRun, PracticeRun } from '../shared/record.ts'
import { api } from './ui/api.ts'

/** One result: when, what, and for the drills with a gun how much hit and how long a target took. */
export type Score = { at: number; x: number; acc?: number; kill?: number }
type Kept = { runs: Record<string, Score[]>; tapes: Record<string, { load: Load; seed: number; tick: number; moves: string }> }
const SLOT = 'slamtastic-practice', MANY = 40
const kept: Kept = (() => { try { const k = JSON.parse(localStorage.getItem(SLOT) ?? '{}') as Partial<Kept>; return { runs: k.runs ?? {}, tapes: k.tapes ?? {} } } catch { return { runs: {}, tapes: {} } } })()
const keep = () => { try { localStorage.setItem(SLOT, JSON.stringify(kept)) } catch { /* A private window may refuse. */ } }
const text = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

export const scoresOf = (c: Card, gun: number): readonly Score[] => kept.runs[keyOf(c, gun)] ?? []
export const bestOf = (c: Card, gun: number) => scoresOf(c, gun).reduce<number | null>((a, s) => (better(c, s.x, a) ? s.x : a), null)
/** Puts a result down. The oldest go, but never the best. */
export function add(c: Card, gun: number, s: Score, tape: Tape | null) {
  const key = keyOf(c, gun), was = bestOf(c, gun), list = [...(kept.runs[key] ?? []), s]
  while (list.length > MANY) { const best = list.reduce((a, o) => (better(c, o.x, a.x) ? o : a)); list.splice(list[0] === best ? 1 : 0, 1) }
  kept.runs[key] = list; if (tape && better(c, s.x, was)) kept.tapes[key] = { load: tape.load, seed: tape.seed, tick: tape.tick, moves: text(pack(tape.moves)) }
  keep(); return was
}
export function tapeOf(c: Card): Tape | null {
  const t = kept.tapes[c.id]; return t ? wound(c, t) : null
}
const wound = (c: Card, t: FirstRun['tape']): Tape | null => { try { const moves = unpack(bytes(t.moves)); return moves && { card: c.id, load: t.load, seed: t.seed, tick: t.tick, moves } } catch { return null } }
/** The races at the top of the leaderboard, to run against. Asked for ahead of time: a countdown does not wait for the line. */
const firsts = new Map<string, { name: string; x: number; tape: Tape }>(), nameOf = (c: Card, pad: boolean) => `${c.id} ${pad}`
export const firstOf = (c: Card, pad: boolean) => firsts.get(nameOf(c, pad)) ?? null
export const askFirst = (c: Card, pad: boolean) => api<FirstRun | null>(`first?card=${c.id}&input=${pad ? 'pad' : 'mouse'}`).then(r => { const tape = r && wound(c, r.tape); if (tape) firsts.set(nameOf(c, pad), { name: r.name, x: r.x, tape }) }, () => { /* Then our own best runs beside us. */ })
/** What a drill was last done with, so that the box starts it again. */
export const lastDrill = () => { try { return localStorage.getItem(`${SLOT}-last`) ?? 'flicks' } catch { return 'flicks' } }
export const didDrill = (id: string) => { try { localStorage.setItem(`${SLOT}-last`, id) } catch { /* As above. */ } }
/** Sends a run to the server, which plays it again. Answers what it was worth there, or nothing: to a guest, and when the line is down. */
export const send = (t: Tape, pad: boolean) => api<PracticeRun>('run', { card: t.card, load: t.load, seed: t.seed, tick: t.tick, input: pad ? 'pad' : 'mouse', moves: text(pack(t.moves)) }).catch(() => null)
