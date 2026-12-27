/** Directs when nobody else does: is with whoever is about to win or lose a fight, a moment before it begins, and shows the place when nothing happens. A film knows what comes, and a live match is shown a little late for the same reason. */
import * as L from '../../shared/layout.ts'
import type { Seen, Snapshot } from '../../shared/net.ts'
import { turnBy } from '../match/util.ts'
import type { Place } from './spots.ts'
import type { Stats } from './stats.ts'
import type { Kind } from './views.ts'

/** What it wants to be shown: somebody, or a place. */
export type Wish = { kind: Kind; seat: number } | { place: number }
/** So many seconds a picture stands at least, and so long somebody who fell is still looked at. */
const HOLD = 2.4, FALLEN = 1.1, M = L.Match, AHEAD = 4 * 60
export class Auto {
  /** Whom it is with, or whoever is nearest to the place it shows. */
  seat = -1; private since = 0; private place = -1; private calm = 0; private down = 0
  constructor(private stats: Stats, private about: (place: number) => Place | undefined) {}
  /** The picture was chosen by somebody else. */
  start(seat: number) { this.since = 9; this.seat = seat; this.place = -1; this.calm = 0; this.down = 0 }

  /** What to show from now on, or null for what is shown already. */
  frame(s: Snapshot, dt: number): Wish | null {
    this.since += dt; const m = s.match, phase = m[M.phase], l = s.seen, now = l.find(x => x.seat === this.seat); this.down = now?.alive ? 0 : this.down + dt
    // Before it begins and between two rounds the place is shown, one end after the other.
    if (phase === 0 || phase === 3) return this.since > 3.2 || this.place < 0 ? this.stand(this.place < 0 ? this.ends(s) : this.place + 1, l) : null
    const hot = l.filter(x => x.alive).map(x => ({ x, n: this.heat(s, x) })).sort((a, b) => b.n - a.n), best = hot[0]; if (!best) return null
    const mine = this.place < 0 ? (hot.find(q => q.x.seat === this.seat)?.n ?? -9) : 0.4; this.calm = best.n < 1.5 ? this.calm + dt : 0
    if (this.place < 0 && this.down > 0 && this.down < FALLEN) return null
    const free = this.since > HOLD || (this.place < 0 && this.down >= FALLEN)
    if (this.calm > 5 && free && this.place < 0 && this.since > 6) return this.stand(this.fought(m), l)
    if (best.x.seat === this.seat && this.place < 0) return null
    // Stay through the kill and a beat of follow-through before cutting to the next duel.
    if (this.place < 0 && !this.down && this.stats.next(this.seat, s.tick - 24) <= s.tick) return null
    // A fight that is about to be won is never missed for the sake of a quiet hand.
    const soon = this.stats.next(best.x.seat, s.tick - 1) - s.tick < 110 && this.stats.next(this.seat, s.tick - 1) - s.tick >= AHEAD
    if ((free && best.n > mine + 0.9) || best.n > mine + 4 || (soon && this.since > 0.9)) return this.with(best.x)
    return this.place >= 0 && this.since > 4.5 ? this.with(best.x) : null
  }
  private with(x: Seen): Wish { this.since = 0; this.seat = x.seat; this.place = -1; this.down = 0; return { kind: 'eyes', seat: x.seat } }
  private stand(i: number, l: readonly Seen[]): Wish | null { let at = i; while (at >= 0 && !this.about(at)) at--; if (at < 0) return l[0] ? this.with(l[0]) : null; const near = [...l].sort((a, b) => this.far(a, at) - this.far(b, at))[0]; this.since = 0; this.place = i > at ? 0 : at; if (near) this.seat = near.seat; return { place: this.place } }
  private far(x: Seen, i: number) { const p = this.about(i)!; return Math.hypot(x.x - p.at[0], x.z - p.at[2]) + (x.alive ? 0 : 99) }
  /** The place of whatever is fought over now, and the first of those that look at an end. */
  private fought(m: Uint32Array) { return m[M.mode] === L.M_ZONE ? m[M.zone] : m[M.mode] === L.M_FUSE ? m[M.site] % 2 : 0 }
  private ends(s: Snapshot) { return s.match[M.phase] === 3 ? 0 : Math.max(0, [...Array(9).keys()].findIndex(i => this.about(i)?.name.endsWith(' end'))) }

  /** How much there is to see through somebody's eyes. */
  private heat(s: Snapshot, x: Seen) {
    const { stats } = this, t = s.tick, next = stats.next(x.seat, t - 1) - t, falls = stats.falls(x.seat, t - 1) - t, m = s.match; let n = 0
    if (next < AHEAD) { n += 6 - (3 * next) / AHEAD; for (let at = t + next, i = 0; i < 3; i++) { const more = stats.next(x.seat, at); if (more - at > 240) break; at = more; n += 1.5 } }
    if (falls < 150 && falls > 30) n += 0.8
    if (stats.chain(x.seat, t) > 0) n += 1.4
    if (x.work) n += 5; if (x.carry) n += m[M.mode] === L.M_DUNK ? 3 : 0.8
    let near = 99; for (const o of s.seen) if (o.team !== x.team && o.alive) { const dx = o.x - x.x, dz = o.z - x.z, d = Math.hypot(dx, dz); near = Math.min(near, d); if (d < 30 && Math.abs(turnBy(x.yaw, Math.atan2(-dx, -dz))) < 0.35) n += 0.35 }
    if (near < 12) n += 1; else if (near > 35) n -= 0.4
    return n + (x.seat === this.seat && this.place < 0 ? 1.2 : 0) + Math.min(1, stats.streak(x.seat, t) * 0.12)
  }
}
