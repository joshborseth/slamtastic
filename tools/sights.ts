/** Who sees whom, for all test players of a match at once. A look through the map is the dearest thing they do, so it is only made for pairs that could see each other at all, and holds for a moment. */
import * as L from '../shared/layout.ts'
import type { Seen, Snapshot } from '../shared/net.ts'
import type { Ground } from './ground.ts'

/** How near to the middle of a cloud a look must pass to end in it. */
const THICK = L.SMOKE_WIDE * 0.85
export class Sights {
  /** The stand everybody is at, by seat, or -1 for who is down. */
  readonly on = new Int32Array(8).fill(-1); private clouds: { x: number; y: number; z: number }[] = []
  private readonly when = new Int32Array(64).fill(-1000); private readonly is = new Uint8Array(64); private tick = -1
  constructor(readonly g: Ground) {}
  /** To be told of every step before anything is asked. */
  step(s: Snapshot) {
    if (s.tick <= this.tick && s.tick > this.tick - 60) return
    if (s.tick < this.tick) this.when.fill(-1000)
    this.tick = s.tick; this.clouds = s.nades.filter(n => n.kind === L.T_CLOUD)
    for (const o of s.seen) if (!o.alive) this.on[o.seat] = -1; else if (this.on[o.seat] < 0 || (s.tick + o.seat) % 3 === 0) this.on[o.seat] = this.g.stand(o.x, o.y, o.z)
  }
  /** Whether anything of `b` can be seen from where `a` looks from. */
  sees(a: Seen, b: Seen) {
    const k = a.seat * 8 + b.seat, age = this.tick - this.when[k]
    if (age < (this.is[k] ? 2 : 4)) return this.is[k] === 1
    const eye = [a.x, a.y + a.h - L.EYE, a.z] as const
    this.when[k] = this.tick; this.is[k] = this.g.could(this.on[a.seat], this.on[b.seat]) && Math.hypot(b.x - a.x, b.z - a.z) < 75 && !this.smoked(eye, [b.x, b.y + b.h * 0.6, b.z]) && (this.g.see(eye, [b.x, b.y + b.h - 0.2, b.z]) || this.g.see(eye, [b.x, b.y + b.h * 0.5, b.z])) ? 1 : 0
    return this.is[k] === 1
  }
  /** Whether a cloud stands in between. */
  smoked(a: readonly number[], b: readonly number[]) {
    for (const c of this.clouds) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l ? Math.min(1, Math.max(0, ((c.x - a[0]) * d[0] + (c.y + 1 - a[1]) * d[1] + (c.z - a[2]) * d[2]) / l)) : 0
      if (Math.hypot(a[0] + d[0] * t - c.x, a[1] + d[1] * t - c.y - 1, a[2] + d[2] * t - c.z) < THICK) return true
    }
    return false
  }
}
