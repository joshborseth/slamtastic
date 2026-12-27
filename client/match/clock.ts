/** Which step of the match the picture shows: a blink behind the server, so there is always news to walk toward. */
import * as L from '../../shared/layout.ts'
import { due, TICK, type Snapshot } from '../../shared/net.ts'
import { clamp } from '../sums.ts'
import { floats } from './util.ts'

const M = L.Match
/** So many pieces of news back we look to see how punctual they are. One in ten may come too late for the picture, but it never waits longer than `MOST` seconds for the slow ones:
 *  it is better to guess for a moment (walk.ts) than to show and hit everybody where they no longer are. */
const LOOK = 128, MISS = 0.1, MOST = 0.05
/** Later than this is a stall and says nothing about the next, unless so many in a row are. What comes in one lump counts as one. */
const STALL = 0.1, MOVED = 24
/** The picture is never so many seconds too early by itself. */
const BACK = 0.5
export class Clock {
  tick = 0
  /** The step in which the round began, or will. */
  private start = 0; private last: Snapshot | null = null
  /** How far the server's clock was ahead of ours as each piece came in, and where between them and ours the picture wants to be, in seconds. */
  private offs: number[] = []; private at = 0; private sorted = new Float64Array(LOOK); private best = 0; private stalled = 0; private then = -1; private want = 0
  /** News came in at `now`, in seconds. */
  heard(s: Snapshot, now: number) {
    const off = s.tick * TICK - now, lump = now - this.then < 0.004; this.last = s; this.then = now
    if (s.match[M.phase] === 0) this.start = s.tick + Math.ceil(floats(s.match)[M.phase_t] / TICK - 0.01)
    if (this.offs.length && off < this.best - STALL) { if (lump || ++this.stalled < MOVED) return; this.offs = [] }
    this.stalled = 0
    if (this.offs.length < LOOK) this.offs.push(off); else { this.offs[this.at] = off; this.at = (this.at + 1) % LOOK }
    const l = this.sorted.subarray(0, this.offs.length); l.set(this.offs); l.sort(); this.best = l[l.length - 1]
    this.want = Math.max(l[Math.floor(l.length * MISS)], this.best - MOST) - TICK - 0.002
  }
  /** What comes of our move `seq`: everything (0), nothing (1), because it belongs to a step before the round begins or after the match is over, or between two rounds only what hurts nobody (2).
   *  What we do now can count already although we still hear the countdown. */
  held(seq: number) { const s = this.last, phase = s?.match[M.phase]; return s && (phase === 3 || due(s, seq) <= this.start) ? 1 : phase === 2 ? 2 : 0 }
  /** Time does not run backwards for a line that wavers: it goes a little faster or slower until it is right. It leaps over what nobody wants to see any more, and back when the server stood still itself, as it does for a new start. */
  frame(now: number, dt: number) {
    const off = now + this.want - this.tick * TICK - dt
    this.tick = off > 0.25 || off < -BACK ? this.tick + (off + dt) / TICK : this.tick + (dt / TICK) * (1 + clamp(off * 3, -0.5, 0.2))
  }
}
