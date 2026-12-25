/** Which step of the match the picture shows: a blink behind the server, so there is always news to walk toward. */
import * as L from '../../shared/layout.ts'
import { TICK, type Snapshot } from '../../shared/net.ts'
import { clamp, mix } from '../sums.ts'
import { floats } from './util.ts'

const M = L.Match

export class Clock {
  tick = 0
  /** The step in which the round began, or will. */
  private start = 0; private last: Snapshot | null = null
  private offset = 0; private set = false; private jitter = 0
  /** News came in at `now`, in seconds. True when it has nothing to do with what came before. */
  heard(s: Snapshot, now: number) {
    const off = s.tick * TICK - now; this.last = s
    if (s.match[M.phase] === 0) this.start = s.tick + Math.ceil(floats(s.match)[M.phase_t] / TICK - 0.01)
    if (!this.set || Math.abs(off - this.offset) > 0.5) { this.offset = off; this.set = true; return true }
    this.jitter = mix(this.jitter, Math.abs(off - this.offset), 0.05); this.offset = mix(this.offset, off, off > this.offset ? 0.12 : 0.02)
    return false
  }
  /** Whether our move `seq` comes to nothing, because it belongs to a step before the round begins or after the match is over. There is one move for each step,
   *  so what we do now can count already although we still hear the countdown. */
  held(seq: number) { const s = this.last; return !!s && (s.match[M.phase] === 3 || s.tick - s.owed + seq - s.ack <= this.start) }
  /** Time never runs backwards, and catches up gently. */
  frame(now: number, dt: number) {
    const delay = clamp(TICK * 2 + this.jitter * 2.5, TICK * 2, 0.13), t = (now + this.offset - delay) / TICK
    this.tick = Math.abs(t - this.tick) > 20 ? t : Math.max(this.tick, this.tick + clamp(t - this.tick, 0, (dt / TICK) * 1.6))
  }
}
