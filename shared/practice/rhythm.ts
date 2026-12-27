/** Listens to slides. Whoever starts one with the legs rested and lets crouch go early keeps running at full tilt; everything else costs speed. This says which it was, by how much, and how many came right in a row. */
import * as L from '../layout.ts'
import type { Bench } from './bench.ts'

const P = L.Player, OWN = 0
/** `good`: rested and let go in time. `early`: the legs were not rested. `held`: crouch let go too late. `out`: never let go. `late`: good, but the legs had run empty before it. */
export type Verdict = 'good' | 'early' | 'held' | 'out' | 'late'
/** What was wrong, by how many seconds, and when. */
export type Said = { what: Verdict; by: number; at: number }
/** What the legs are waiting for: `rest` until the next slide is a real one, `go` as long as it still comes in time, `empty` after that, `slide` while it lasts and `run` before the first. */
export type Beat = 'run' | 'slide' | 'rest' | 'go' | 'empty'

export class Rhythm {
  /** Right ones in a row, the most so far, how many there were at all, and how many of them were right. */
  chain = 0; best = 0; slides = 0; good = 0
  last: Said | null = null
  beat: Beat = 'run'
  /** Seconds since the last slide began, and since the legs ran empty. */
  since = 99; empty = 0
  /** Speed over the ground now, and the mean since the chain began. */
  speed = 0; mean = 0
  private real = false; private sliding = false; private tardy = 0; private way = 0; private time = 0; private n = 0; private started = false
  /** Called with every slide and every verdict. */
  constructor(private told: (s: Said | null) => void = () => {}) {}
  /** After each step of the match. */
  step(b: Bench) {
    const dt = L.DT; this.n++; this.since += dt; this.speed = Math.hypot(b.f(OWN, P.vx), b.f(OWN, P.vz))
    for (const e of b.events) if (e.a === OWN) { if (e.kind === L.E_SLIDE) this.slid(b); else if (e.kind === L.E_CANCEL) this.up(!!e.v); else if (e.kind === L.E_JUMP) this.sliding = false }
    // It ended by itself: crouch was never let go, or there was no speed left.
    if (this.sliding && b.f(OWN, P.slide_t) <= 0) { this.sliding = false; if (this.real) this.say('out', this.since - L.CLEAN) }
    const burst = b.f(OWN, P.burst), runs = this.speed > L.RUN - 1
    this.empty = burst > 0 ? 0 : this.empty + dt
    this.beat = this.sliding ? 'slide' : !this.started ? 'run' : b.f(OWN, P.slide_cd) > 0 ? 'rest' : burst > 0 ? 'go' : 'empty'
    // Whoever stands still or lets the legs run dry for a second begins anew.
    if (this.started && (!runs && this.since > 1 || this.empty > 1)) { this.started = false; this.chain = 0; this.way = this.time = 0 }
    if (this.started) { this.way += this.speed * dt; this.time += dt; this.mean = this.way / this.time }
  }
  private slid(b: Bench) {
    const early = L.NEXT_SLIDE - this.since; this.real = b.u(OWN, P.slid) === 1; this.tardy = this.started ? this.empty : 0; this.sliding = true; this.slides++; this.since = 0
    if (!this.started) { this.started = true; this.way = this.time = 0 }
    if (this.real) this.told(null); else this.say('early', Math.max(0, early))
  }
  private up(clean: boolean) {
    this.sliding = false; if (!this.real) return
    if (!clean) return this.say('held', this.since - L.CLEAN)
    this.good++; if (this.tardy > 0) return this.say('late', this.tardy)
    this.say('good', 0)
  }
  private say(what: Verdict, by: number) {
    this.last = { what, by, at: this.n }; if (what === 'good') this.best = Math.max(this.best, ++this.chain); else this.chain = what === 'late' ? 1 : 0
    this.told(this.last)
  }
  /** How far along the wait is: 0 at the start of a slide, 1 when the next one is a real one, and up to 2 while the legs last. */
  part(b: Bench) {
    const cd = b.f(OWN, P.slide_cd); if (cd > 0) return Math.max(0, 1 - cd / L.NEXT_SLIDE)
    return 1 + (1 - b.f(OWN, P.burst))
  }
}
