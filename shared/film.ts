/** The film of a match: every step of it as the server saw it, small enough to keep thousands of them.
 *  Each number of each player is a row of its own through the whole match, and only what cannot be foretold from the two steps before is written down: whoever runs straight on costs nothing.
 *  What the rows are called stands in the film, so an old one can be read when players have learnt new things. */
import * as L from './layout.ts'
import type { Team } from './modes.ts'
import { NADES, TICK, type Happening, type Seen, type Snapshot, type Thrown, type Who } from './net.ts'

/** What everybody has to know before the first picture. */
export type FilmHead = {
  v: 1; run: number; map: string; mode: number; limit: number; kind: string; pro: boolean
  /** When it was played, in ms, how many steps are kept and which was the first, the points of both sides and who won: 0, 1 or 2 for nobody. */
  at: number; steps: number; first: number; score: [number, number]; winner: number
  /** What both sides were called, if they had names of their own. */
  teams?: readonly [Team, Team]
  /** The side whoever watched saw first, if not the first one. */
  front?: number
  /** Who was there, from which step on. The last entry is who was there at the end. */
  who: [number, Who[]][]
}
/** `scale` is how many parts of one are kept, 0 for yes and no. `way` 1 stays as it was, 2 goes on the way it went, 3 does so around a circle of so many parts. */
type Row<T> = readonly [name: keyof T & string, scale: number, way: 1 | 2 | 3]
const TURN = 65535, CIRCLE = 2 * Math.PI
const SEEN: readonly Row<Seen>[] = [
  ['x', 256, 2], ['y', 256, 2], ['z', 256, 2], ['yaw', TURN / CIRCLE, 3], ['pitch', 10000, 2], ['vx', 4, 1], ['vy', 4, 1], ['vz', 4, 1], ['h', 100, 1],
  ['ads', 255, 2], ['sprint', 255, 2], ['reload', 255, 2], ['melee', 255, 2], ['nade', 255, 2], ['swap', 255, 2], ['spawn', 20, 1],
  ['hp', 1, 1], ['gun', 1, 1], ['kit', 1, 1], ['team', 1, 1], ['kills', 1, 1], ['deaths', 1, 1], ['assists', 1, 1], ['score', 1, 1], ['objA', 1, 1], ['objB', 1, 1],
  ['alive', 0, 1], ['ground', 0, 1], ['slide', 0, 1], ['stunned', 0, 1], ['carry', 0, 1], ['work', 0, 1], ['safe', 0, 1], ['dummy', 0, 1], ['hush', 0, 1], ['flat', 0, 1], ['tac', 0, 1], ['stim', 0, 1], ['climb', 0, 1], ['cook', 0, 1], ['other', 0, 1],
]
/** What only those who watch hear of a player, by the words of their record, and the words that `Seen` tells already. */
type Word = keyof typeof L.Player
const OWN: readonly (readonly [Word, number, 1 | 2])[] = [
  ...(['slot', 'main', 'kit', 'second', 'kit_b', 'perks', 'ammo_a', 'ammo_b', 'lethal', 'nades_of', 'nades', 'tac', 'tacs_of', 'tacs', 'run', 'damage'] as const).map((n): [Word, number, 1] => [n, 1, 1]),
  ...(['snap_t', 'work', 'cook', 'stim_t', 'stun_t'] as const).map((n): [Word, number, 2] => [n, 240, 2]),
]
const SAME: readonly (readonly [Word, keyof Seen])[] = [
  ...(['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'ads', 'sprint', 'hp', 'ground', 'alive', 'team', 'carry', 'dummy', 'kills', 'deaths', 'assists', 'score'] as const).map((n): [Word, keyof Seen] => [n, n]),
  ['height', 'h'], ['spawn_t', 'spawn'], ['obj_a', 'objA'], ['obj_b', 'objB'],
]
const NADE: readonly Row<Thrown>[] = [['kind', 1, 1], ['x', 256, 2], ['y', 256, 2], ['z', 256, 2], ['vx', 4, 1], ['vy', 4, 1], ['vz', 4, 1], ['left', 4, 1]]
const EVENT: readonly Row<Happening>[] = [['kind', 1, 1], ['a', 1, 1], ['b', 1, 1], ['v', 1, 1], ['x', 256, 1], ['y', 256, 1], ['z', 256, 1], ['nx', 256, 1], ['ny', 256, 1], ['nz', 256, 1]]
const { SEATS } = L, WORDS = Object.entries(L.Match) as [keyof typeof L.Match, number][], FLOATS = new Set(L.MatchFloats), OF = new Set(L.PlayerFloats)
/** Numbers of the match with a point: a step of the clock is four of these parts. */
const FINE = 240

/** Bytes that grow. */
class Bytes {
  a = new Uint8Array(64); n = 0
  private room(more: number) { if (this.n + more > this.a.length) { const a = new Uint8Array(Math.max(this.a.length * 2, this.n + more)); a.set(this.a.subarray(0, this.n)); this.a = a } }
  num(v: number) { this.room(5); let u = v >>> 0; while (u > 127) { this.a[this.n++] = (u & 127) | 128; u >>>= 7 } this.a[this.n++] = u }
  put(b: Uint8Array) { this.room(b.length); this.a.set(b, this.n); this.n += b.length }
  get all() { return this.a.subarray(0, this.n) }
}
const fold = (v: number) => (v << 1) ^ (v >> 31), unfold = (u: number) => (u >>> 1) ^ -(u & 1)
/** What stays of `d` when a circle has so many parts. */
const round = (d: number) => { d %= TURN; return d > TURN / 2 ? d - TURN : d < -TURN / 2 ? d + TURN : d }

/** One number through the match: how many steps went as foretold, then how far off the next one was, and so on. */
class Writer {
  private a = 0; private b = 0; private out = new Bytes()
  /** `run` is for how many steps there was nothing of it so far. */
  constructor(readonly name: string, readonly way: 1 | 2 | 3, private run = 0) {}
  add(v: number) {
    v |= 0; let d = this.way === 1 ? (v - this.a) | 0 : (v - 2 * this.a + this.b) | 0; if (this.way === 3) d = round(d); this.b = this.a; this.a = v
    if (d) { this.out.num(this.run); this.out.num(fold(d)); this.run = 0 } else this.run++
  }
  end() { this.out.num(this.run); return this.out.all }
}
/** The same read again. What seldom changes is kept as its changes, everything else step by step. */
class Reader {
  private all: Int32Array | null = null; private at: number[] = []; private is: number[] = []; private k = 0
  constructor(b: Uint8Array, steps: number, way: number) {
    let o = 0, i = 0, a = 0, p = 0; const num = () => { let v = 0, s = 0, c; do { c = b[o++]; v |= (c & 127) << s; s += 7 } while (c & 128); return v >>> 0 }
    if (way > 1 || b.length > steps / 4) {
      const all = (this.all = new Int32Array(steps)), step = (d: number) => { let v = way === 1 ? (a + d) | 0 : (2 * a - p + d) | 0; if (way === 3) v = ((v % TURN) + TURN) % TURN; p = a; a = v; all[i++] = v }
      while (o < b.length) { for (let run = num(); run > 0; run--) step(0); if (o < b.length) step(unfold(num())) }
      return
    }
    while (o < b.length) { i += num(); if (o < b.length) { a = (a + unfold(num())) | 0; this.at.push(i++); this.is.push(a) } }
  }
  get(i: number) {
    if (this.all) return this.all[i]
    const { at } = this; let k = this.k; if (!at.length || i < at[0]) return 0
    // Films are mostly watched from front to back.
    if (at[k] > i || (at[k + 1] ?? 1e9) <= i) { let lo = 0, hi = at.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at[m] <= i) lo = m; else hi = m - 1 } k = this.k = lo }
    return this.is[k]
  }
}
const kept = (v: unknown, scale: number) => (scale ? Math.round((v as number) * scale) : v ? 1 : 0)
const words = new Uint32Array(1), float = new Float32Array(words.buffer)
/** A word of a record as a whole number: `fine` parts of one if it has a point. */
const real = (v: number, point: boolean, fine: number) => { if (!point) return v; words[0] = v; return Math.round(float[0] * fine) }
const SAME_AT = SAME.map(([n, from]) => [L.Player[n], OF.has(L.Player[n]), from] as const), OWN_AT = OWN.map(([n]) => L.Player[n]), OWN_REAL = OWN_AT.map(w => OF.has(w)), WORD_REAL = WORDS.map(([, w]) => FLOATS.has(w))

export class FilmWriter {
  readonly who: FilmHead['who'] = []; steps = 0; private first = 0
  private tick = new Writer('tick', 2); private here: Writer[] = []; private seen: Writer[][] = []; private own: Writer[][] = []; private match: Writer[]; private nades: Writer[][] = []
  private by: (Seen | null)[] = Array(SEATS).fill(null); private when = new Writer('e.tick', 1); private events = EVENT.map(([n]) => new Writer(`e.${n}`, 1))
  constructor() {
    for (let s = 0; s < SEATS; s++) { this.here.push(new Writer(`${s}.here`, 1)); this.seen.push(SEEN.map(([n, , way]) => new Writer(`${s}.${n}`, way))); this.own.push(OWN.map(([n, , way]) => new Writer(`${s}+${n}`, way))) }
    this.match = WORDS.map(([n, w]) => new Writer(`m.${n}`, FLOATS.has(w) ? 2 : 1))
  }
  /** Who is there from now on. */
  cast(who: Who[]) { this.who.push([this.steps, structuredClone(who)]) }
  /** One step of the match. */
  add(s: Snapshot) {
    if (!this.steps++) this.first = s.tick
    this.tick.add(s.tick - this.first)
    // Plain loops: this runs for every step of every match of the server.
    const { by } = this, { seen, everyone, nades, match, events } = s; by.fill(null); for (const x of seen) by[x.seat] = x
    for (let i = 0; i < SEATS; i++) {
      const x = by[i], y = everyone?.[i] ?? NOBODY, rows = this.seen[i], own = this.own[i]; this.here[i].add(x ? 1 : 0)
      for (let c = 0; c < SEEN.length; c++) rows[c].add(x ? kept(x[SEEN[c][0]], SEEN[c][1]) : 0)
      for (let c = 0; c < OWN.length; c++) own[c].add(real(y[OWN_AT[c]], OWN_REAL[c], OWN[c][1]))
    }
    for (let c = 0; c < WORDS.length; c++) this.match[c].add(real(match[WORDS[c][1]], WORD_REAL[c], FINE))
    for (const n of nades) if (!this.nades[n.k]) this.nades[n.k] = [new Writer(`${n.k}*on`, 1, this.steps - 1), ...NADE.map(([name, , way]) => new Writer(`${n.k}*${name}`, way, this.steps - 1))]
    for (let k = 0; k < NADES; k++) {
      const l = this.nades[k]; if (!l) continue
      let n: Thrown | null = null; for (const x of nades) if (x.k === k) n = x
      l[0].add(n ? 1 : 0); for (let c = 0; c < NADE.length; c++) l[c + 1].add(n ? kept(n[NADE[c][0]], NADE[c][1]) : 0)
    }
    for (const e of events) { this.when.add(this.steps - 1); EVENT.forEach(([n, k], c) => this.events[c].add(kept(e[n], k))) }
  }
  /** The whole film, not yet squeezed: "FILM", how long the head is, the head with what the rows are called, then the rows. */
  end(about: Omit<FilmHead, 'v' | 'steps' | 'first' | 'who'>) {
    const rows = [this.tick, ...this.here, ...this.seen.flat(), ...this.own.flat(), ...this.match, ...this.nades.flat().filter(Boolean), this.when, ...this.events], out = new Bytes()
    const head = new TextEncoder().encode(JSON.stringify({ v: 1, ...about, steps: this.steps, first: this.first, who: this.who, rows: rows.map(r => [r.name, r.way]) }))
    out.put(MARK); out.num(head.length); out.put(head); for (const r of rows) { const b = r.end(); out.num(b.length); out.put(b) }
    return out.all.slice()
  }
}
const MARK = new TextEncoder().encode('FILM')

/** A film that is watched. Any step of it can be had at once. */
export class Film {
  readonly head: FilmHead; readonly events: { step: number; e: Happening }[] = []
  private rows = new Map<string, Reader>(); private ready = new Map<number, Snapshot>(); private from: number[] = []
  constructor(b: Uint8Array) {
    let o = MARK.length; const num = () => { let v = 0, s = 0, c; do { c = b[o++]; v |= (c & 127) << s; s += 7 } while (c & 128); return v >>> 0 }
    if (MARK.some((c, i) => b[i] !== c)) throw new Error('This is not a film.')
    const long = num(), head = JSON.parse(new TextDecoder().decode(b.subarray(o, (o += long)))) as FilmHead & { rows: [string, number][] }, { rows } = head; this.head = head
    let events = 0
    for (const [name, way] of rows) {
      const n = num(), d = b.subarray(o, (o += n)); if (name === 'e.tick') events = this.count(d)
      this.rows.set(name, new Reader(d, name.startsWith('e.') ? events : head.steps, way))
    }
    this.lines = this.sorted(); const at = this.rows.get('e.tick')!, get = EVENT.map(([n, k]) => [n, k, this.rows.get(`e.${n}`)] as const)
    for (let i = 0; i < events; i++) this.events.push({ step: at.get(i), e: Object.fromEntries(get.map(([n, k, r]) => [n, (r?.get(i) ?? 0) / k])) as unknown as Happening })
    // Where the events of each step begin.
    for (let s = 0, k = 0; s <= head.steps; s++) { while (k < events && this.events[k].step < s) k++; this.from.push(k) }
  }
  /** How many numbers a row has. */
  private count(b: Uint8Array) { let n = 0, o = 0; const num = () => { let v = 0, s = 0, c; do { c = b[o++]; v |= (c & 127) << s; s += 7 } while (c & 128); return v >>> 0 }; while (o < b.length) { n += num(); if (o < b.length) { num(); n++ } } return n }
  /** The rows of every step at hand, so that none has to be looked up by its name for each of them. */
  private lines: ReturnType<Film['sorted']>
  private sorted() { const row = (n: string) => this.rows.get(n), one = <T extends readonly unknown[]>(l: readonly T[], of: string) => l.map(r => row(of + r[0])); return {
    tick: row('tick'), match: one(WORDS, 'm.'), seats: Array.from({ length: SEATS }, (_, i) => ({ here: row(`${i}.here`), seen: one(SEEN, `${i}.`), own: one(OWN, `${i}+`) })), nades: Array.from({ length: NADES }, (_, k) => ({ on: row(`${k}*on`), rows: one(NADE, `${k}*`) })),
  } }
  get steps() { return this.head.steps }
  get seconds() { return this.steps * TICK }
  /** Who was there at a step. */
  who(step: number) { let w = this.head.who[0]?.[1] ?? []; for (const [from, l] of this.head.who) if (from <= step) w = l; return w }
  /** What happened from a step up to another, that one left out. */
  between(from: number, to: number) { const a = this.from[Math.max(0, Math.min(this.steps, from))], b = this.from[Math.max(0, Math.min(this.steps, to))]; return this.events.slice(a, b) }
  /** One number of a player, without making a whole step of it. */
  one(step: number, seat: number, name: keyof Seen & string) { const r = SEEN.find(x => x[0] === name)!; return (this.rows.get(`${seat}.${name}`)?.get(step) ?? 0) / (r[1] || 1) }
  /** One number of the match, the same way. */
  word(step: number, name: keyof typeof L.Match) { return (this.rows.get(`m.${name}`)?.get(Math.max(0, Math.min(this.steps - 1, step))) ?? 0) / (FLOATS.has(L.Match[name]) ? FINE : 1) }
  here(step: number, seat: number) { return !!this.rows.get(`${seat}.here`)?.get(step) }
  /** The match at a step, as whoever looked on would have had it. */
  at(step: number): Snapshot {
    step = Math.max(0, Math.min(this.steps - 1, Math.floor(step))); const known = this.ready.get(step); if (known) return known
    const { lines } = this, num = (r: Reader | undefined) => (r ? r.get(step) : 0), fill = <T>(x: T, rows: readonly Row<T>[], from: (Reader | undefined)[]) => { for (let c = 0; c < rows.length; c++) { const [n, k] = rows[c], v = num(from[c]); (x as Record<string, unknown>)[n] = k ? v / k : !!v } return x }
    const seen: Seen[] = [], everyone: (Uint32Array | null)[] = Array(SEATS).fill(null), nades: Thrown[] = [], match = new Uint32Array(L.MatchWords), f = new Float32Array(match.buffer)
    for (let i = 0; i < SEATS; i++) {
      const l = lines.seats[i]; if (!num(l.here)) continue
      const x = fill({ seat: i } as Seen, SEEN, l.seen), u = (everyone[i] = new Uint32Array(L.PlayerWords)), o = new Float32Array(u.buffer); seen.push(x); u[L.Player.active] = 1
      for (const [w, point, from] of SAME_AT) (point ? o : u)[w] = +x[from]
      for (let c = 0; c < OWN.length; c++) (OWN_REAL[c] ? o : u)[OWN_AT[c]] = num(l.own[c]) / OWN[c][1]
    }
    for (let k = 0; k < NADES; k++) { const l = lines.nades[k]; if (num(l.on)) nades.push(fill({ k } as Thrown, NADE, l.rows)) }
    for (let c = 0; c < WORDS.length; c++) { const v = num(lines.match[c]), w = WORDS[c][1]; if (WORD_REAL[c]) f[w] = v / FINE; else match[w] = v }
    const s: Snapshot = { tick: this.head.first + num(lines.tick), ack: 0, queued: 0, owed: 0, own: NOBODY, match, seen, everyone, events: this.between(step, step + 1).map(x => x.e), nades }
    this.ready.set(step, s); if (this.ready.size > 90) this.ready.delete(this.ready.keys().next().value!)
    return s
  }
}
/** Whoever looks on has no record of their own. */
const NOBODY = new Uint32Array(L.PlayerWords)

/** What a list says of a film. `team` is the side of whoever asks. */
export type FilmCard = { id: string; at: number; map: string; mode: number; kind: string; pro: boolean; score: [number, number]; winner: number; seconds: number; team?: number; teams?: readonly [Team, Team]; front?: number; who: { name: string; team: number; kills: number; deaths: number }[] }
/** Something drawn on the map from above for one's own team: from which second to which it shows, its colour, a few words, and lines of places in metres, one after the other: x, z, x, z. */
export type Note = { from: number; till: number; color: number; text: string; lines: number[][]; /** The account that handed it to this side after watching. */ by?: number }
/** How many letters all the notes of a side may take. */
export const NOTES_MOST = 14000
const number = (x: unknown, a: number, b: number) => (Number.isFinite(x) ? Math.min(b, Math.max(a, x as number)) : a)
/** Whatever somebody sent, as notes. */
export const tidyNotes = (x: unknown): Note[] => (Array.isArray(x) ? x : []).slice(0, 40).flatMap(n => {
  if (!n || typeof n !== 'object') return []
  const from = number(n.from, 0, 1e5), lines = (Array.isArray(n.lines) ? n.lines : []).slice(0, 40).map((l: unknown) => (Array.isArray(l) ? l : []).slice(0, 400).map((v: unknown) => Math.round(number(v, -500, 500) * 10) / 10)).filter((l: number[]) => l.length > 3)
  return [{ from, till: number(n.till, from, 1e5), color: Math.round(number(n.color, 0, 0xffffff)), text: typeof n.text === 'string' ? n.text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) : '', lines, ...(Number.isSafeInteger(n.by) && n.by > 0 && { by: n.by as number }) }]
})
