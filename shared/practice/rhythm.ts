/** Listens to slides. Whoever starts one with the legs rested, cancels it early and jumps right after keeps the speed of it; everything else costs speed. This says which it was, by how much, and how many came right in a row. */
import * as L from '../layout.ts'
import type { Bench } from './bench.ts'

const P = L.Player, OWN = 0
/** `good`: rested, cancelled in time and finished with a jump. `early`: the legs were not rested. `held`: cancelled too late. `out`: never cancelled. `hop`: cancelled in time, but the jump never came or came too late. */
export type Verdict = 'good' | 'early' | 'held' | 'out' | 'hop'
/** What was wrong, by how many seconds, and when. */
export type Said = { what: Verdict; by: number; at: number }
/** What the legs are waiting for: `slide` while it lasts, `snap` for the jump that finishes a cancel, `rest` until the next slide is a real one, `go` after that, and `run` before the first. */
export type Beat = 'run' | 'slide' | 'snap' | 'rest' | 'go'

export class Rhythm {
  /** Right ones in a row, the most so far, how many there were at all, and how many of them were right. */
  chain = 0; best = 0; slides = 0; good = 0
  last: Said | null = null
  beat: Beat = 'run'
  /** Seconds since the last slide began, and since it was cancelled. */
  since = 99; up = 99
  /** Speed over the ground now, and the mean since the chain began. */
  speed = 0; mean = 0
  private real = false; private sliding = false; private snapping = false; private way = 0; private time = 0; private n = 0; private started = false
  /** Called with every slide and every verdict. */
  constructor(private told: (s: Said | null) => void = () => {}) {}
  /** After each step of the match. */
  step(b: Bench) {
    const dt = L.DT; this.n++; this.since += dt; this.up += dt; this.speed = Math.hypot(b.f(OWN, P.vx), b.f(OWN, P.vz))
    for (const e of b.events) if (e.a === OWN) { if (e.kind === L.E_SLIDE) this.slid(b); else if (e.kind === L.E_CANCEL) this.cancel(e.v); else if (e.kind === L.E_JUMP) this.sliding = false }
    // It ended by itself: crouch was never pressed again, or there was no speed left.
    if (this.sliding && b.f(OWN, P.slide_t) <= 0) { this.sliding = false; if (this.real) this.say('out', this.since - L.CLEAN) }
    // The jump never came.
    if (this.snapping && b.f(OWN, P.snap_t) <= 0) { this.snapping = false; this.say('hop', this.up) }
    this.beat = this.sliding ? 'slide' : this.snapping ? 'snap' : !this.started ? 'run' : b.f(OWN, P.slide_cd) > 0 ? 'rest' : 'go'
    // Whoever stands still for a second, or waits too long for the next slide, begins anew.
    if (this.started && (this.speed < L.RUN - 1 && this.since > 1 || this.since > L.NEXT_SLIDE + 2)) { this.started = false; this.chain = 0; this.way = this.time = 0 }
    if (this.started) { this.way += this.speed * dt; this.time += dt; this.mean = this.way / this.time }
  }
  private slid(b: Bench) {
    const early = L.NEXT_SLIDE - this.since; this.real = b.u(OWN, P.slid) === 1; this.sliding = true; this.snapping = false; this.slides++; this.since = 0
    if (!this.started) { this.started = true; this.way = this.time = 0 }
    if (this.real) this.told(null); else this.say('early', Math.max(0, early))
  }
  /** `v` is 0 for a cancel too late, 1 for a clean one, 2 for the jump that finished it. */
  private cancel(v: number) {
    if (v === 2) { if (this.snapping) { this.snapping = false; this.good++; this.say('good', 0) } return }
    this.sliding = false; this.up = 0; if (!this.real) return
    if (!v) return this.say('held', this.since - L.CLEAN)
    this.snapping = true
  }
  private say(what: Verdict, by: number) {
    this.last = { what, by, at: this.n }; if (what === 'good') this.best = Math.max(this.best, ++this.chain); else this.chain = 0
    this.told(this.last)
  }
  /** How far along the wait is: 0 at the start of a slide, 1 when the next one is a real one. */
  part(b: Bench) {
    const cd = b.f(OWN, P.slide_cd); return cd > 0 ? Math.max(0, 1 - cd / L.NEXT_SLIDE) : 1
  }
}
