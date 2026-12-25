/** Which step of the match the picture shows: a blink behind the server, so there is always news to walk toward. */
import { TICK } from '../../shared/net.ts'
import { clamp, mix } from '../sums.ts'

export class Clock {
  tick = 0
  private offset = 0; private set = false; private jitter = 0
  /** News of step `tick` came in at `now`, in seconds. True when it has nothing to do with what came before. */
  heard(tick: number, now: number) {
    const off = tick * TICK - now
    if (!this.set || Math.abs(off - this.offset) > 0.5) { this.offset = off; this.set = true; return true }
    this.jitter = mix(this.jitter, Math.abs(off - this.offset), 0.05); this.offset = mix(this.offset, off, off > this.offset ? 0.12 : 0.02)
    return false
  }
  /** Time never runs backwards, and catches up gently. */
  frame(now: number, dt: number) {
    const delay = clamp(TICK * 2 + this.jitter * 2.5, TICK * 2, 0.13), t = (now + this.offset - delay) / TICK
    this.tick = Math.abs(t - this.tick) > 20 ? t : Math.max(this.tick, this.tick + clamp(t - this.tick, 0, (dt / TICK) * 1.6))
  }
}
