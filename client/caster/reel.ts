/** Where the booth's picture comes from: a whole film, or the last minutes of a match that goes on. Time is counted in steps of the match. */
import type { Film } from '../../shared/film.ts'
import { readSnapshot, type Happening, type Snapshot, type Who } from '../../shared/net.ts'

export type Told = { tick: number; e: Happening }
export interface Reel {
  /** The first and the last step there is. */
  readonly first: number; readonly last: number
  at(tick: number): Snapshot
  /** What happened after a step, up to and with another. */
  between(from: number, to: number): Told[]
  /** Who was there at a step, or null when that is whoever is there now. */
  who(tick: number): Who[] | null
}
export class FilmReel implements Reel {
  constructor(readonly film: Film) {}
  get first() { return this.film.head.first }
  get last() { return this.film.head.first + this.film.steps - 1 }
  at(tick: number) { return this.film.at(tick - this.first) }
  between(from: number, to: number) { const { first } = this; return this.film.between(from - first + 1, to - first + 1).map(({ step, e }) => ({ tick: step + first, e })) }
  who(tick: number) { return this.film.who(tick - this.first) }
}
/** So many steps of a running match are kept, and so many of them ready to be shown. */
const KEEP = 60 * 90, READY = 240
export class LiveReel implements Reel {
  private raw: ArrayBuffer[] = []; private ready = new Map<number, Snapshot>(); private events: Told[] = []
  first = 0; last = -1
  add(s: Snapshot, raw: ArrayBuffer) {
    // Another round of the warm-up, or a hole in the line: what came before no longer fits.
    if (this.last >= 0 && s.tick !== this.last + 1) { this.raw = []; this.ready.clear(); this.events = [] }
    if (!this.raw.length) this.first = s.tick
    this.raw.push(raw); this.last = s.tick; this.keep(s); for (const e of s.events) this.events.push({ tick: s.tick, e })
    if (this.raw.length > KEEP) { this.raw.shift(); this.first++; while (this.events.length && this.events[0].tick < this.first) this.events.shift() }
  }
  private keep(s: Snapshot) { this.ready.set(s.tick, s); if (this.ready.size > READY) this.ready.delete(this.ready.keys().next().value!); return s }
  at(tick: number) { tick = Math.max(this.first, Math.min(this.last, Math.floor(tick))); return this.ready.get(tick) ?? this.keep(readSnapshot(this.raw[tick - this.first])) }
  between(from: number, to: number) { return this.events.filter(x => x.tick > from && x.tick <= to) }
  who() { return null }
}
