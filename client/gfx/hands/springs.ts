/** Things that swing, are thrown, and come home. */
import { ramp } from '../../sums.ts'

/** Up between a and b, down again between c and d. */
export const hump = (x: number, a: number, b: number, c: number, d: number) => ramp(x, a, b) * (1 - ramp(x, c, d))

/** Swings to `to` like something hung on a spring. */
export class Spring {
  x = 0; v = 0; to = 0
  constructor(public k: number, public d: number) {}
  step(dt: number) { for (let left = Math.min(dt, 0.1); left > 0; left -= 0.006) { const h = Math.min(left, 0.006); this.v += (this.k * (this.to - this.x) - this.d * this.v) * h; this.x += this.v * h } return this.x }
  still() { this.x = this.to; this.v = 0 }
}
/** Thrown and coming home: up within a few thousandths of a second, back within `home` seconds, never past its place. Exact at any frame rate. */
export class Snap {
  private far = 0; private near = 0
  constructor(private rise = 150) {}
  hit(k: number) { this.far += k; this.near += k }
  step(dt: number, home: number) { const a = 3.7 / home; this.far *= Math.exp(-dt * a); this.near *= Math.exp(-dt * this.rise); const top = Math.log(this.rise / a) / (this.rise - a); return (this.far - this.near) / (Math.exp(-a * top) - Math.exp(-this.rise * top)) }
}
/** Goes from 0 to 1 and back in its own times, `quick` out of the gate and soft where it arrives, whichever way it goes. */
export class Glide {
  /** Where it is, as it shows, and as time counts it. */
  k = 0; t = 0; private back = 0
  /** `most` is as far as it may be now, whatever its own time says. */
  step(dt: number, on: boolean, up: number, down: number, most = 1) {
    const was = this.t; this.t = Math.min(most, on ? this.t + dt / up : Math.max(0, this.t - dt / down))
    this.back += ((this.t < was ? 1 : 0) - this.back) * (1 - Math.exp(-dt * 45))
    const t = this.t, out = 1 - (1 - t) ** 2.4, home = t ** 1.7
    return (this.k = out + (home - out) * this.back)
  }
  still() { this.k = this.t = this.back = 0 }
}
