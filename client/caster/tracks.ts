/** Where everybody has been: a few places a second for each seat. The chart draws the last seconds of it, and the maps after a match draw all of it. */
import type { Film } from '../../shared/film.ts'
import * as L from '../../shared/layout.ts'
import type { Snapshot } from '../../shared/net.ts'

/** One place every so many steps. */
export const EVERY = 12
export class Tracks {
  /** For each seat x, z, x, z in metres. Whoever was down or not there has no place: NaN. */
  readonly rows: number[][] = Array.from({ length: L.SEATS }, () => []); first = 0
  static of(film: Film) {
    const t = new Tracks(); t.first = film.head.first
    for (let s = 0; s < L.SEATS; s++) for (let i = 0; i < film.steps; i += EVERY) { const up = film.here(i, s) && film.one(i, s, 'alive'); t.rows[s].push(up ? film.one(i, s, 'x') : NaN, up ? film.one(i, s, 'z') : NaN) }
    return t
  }
  add(s: Snapshot) {
    if (!this.rows[0].length) this.first = s.tick
    if ((s.tick - this.first) % EVERY) return
    for (const [i, r] of this.rows.entries()) { const x = s.seen.find(p => p.seat === i && p.alive); r.push(x?.x ?? NaN, x?.z ?? NaN) }
  }
  clear() { for (const r of this.rows) r.length = 0 }
  /** The way somebody came in the last seconds, from when they came in. */
  trail(seat: number, tick: number, seconds: number): number[] {
    const r = this.rows[seat], to = Math.min(r.length / 2 - 1, Math.floor((tick - this.first) / EVERY)); let from = to; const least = Math.max(0, to - Math.round((seconds * 60) / EVERY))
    while (from >= least && !Number.isNaN(r[from * 2])) from--
    return to < 0 ? [] : r.slice((from + 1) * 2, (to + 1) * 2)
  }
}
