/** Looking a gun over when there is time for it: one side, the other side, then the chamber. Asked for twice, the knife comes out and spins. */
import type { Pose } from './sway.ts'
import { RACKED, type Hold, type N3 } from './holds.ts'
import { hump } from './sway.ts'
import { ease, mix, ramp } from '../../sums.ts'

/** Away from the hip, by part of the time: place, then pitch, yaw and roll. Between two of them the gun glides, and it never quite stands still. */
type Stop = readonly [number, N3, N3]
const LONG: readonly Stop[] = [
  [0, [0, 0, 0], [0, 0, 0]], [0.13, [-0.055, 0.028, -0.03], [0.62, 0.28, -1.02]], [0.32, [-0.045, 0.034, -0.045], [0.74, 0.12, -1.2]],
  [0.45, [-0.05, 0.03, -0.03], [0.86, -0.12, 1.12]], [0.66, [-0.06, 0.036, -0.04], [0.72, 0.1, 1.32]], [0.77, [-0.03, 0.06, -0.04], [0.14, 0.04, -0.22]], [0.93, [-0.03, 0.06, -0.04], [0.12, 0.02, -0.2]], [1, [0, 0, 0], [0, 0, 0]],
]
const SHORT: readonly Stop[] = [
  [0, [0, 0, 0], [0, 0, 0]], [0.13, [-0.045, 0.05, 0.05], [0.5, 0.3, -1.05]], [0.32, [-0.035, 0.055, 0.045], [0.62, 0.14, -1.25]],
  [0.45, [-0.03, 0.05, 0.05], [0.7, -0.1, 1.15]], [0.66, [-0.04, 0.056, 0.045], [0.58, 0.12, 1.34]], [0.77, ...RACKED], [0.93, ...RACKED], [1, [0, 0, 0], [0, 0, 0]],
]
const pose = (stops: readonly Stop[], t: number): Pose => {
  let i = 1; while (i < stops.length - 1 && t > stops[i][0]) i++
  const [a, p, e] = stops[i - 1], [b, q, f] = stops[i], k = ease((t - a) / (b - a)), at = (x: N3, y: N3): N3 => [mix(x[0], y[0], k), mix(x[1], y[1], k), mix(x[2], y[2], k)]
  return [at(p, q), at(e, f)]
}
/** Seconds for a look at the gun, and for the knife. */
const LOOK = 4.4, SPIN = 2.3
export class Inspect {
  /** What is looked at, and how far through we are, 0 to 1. */
  what: 'gun' | 'knife' | null = null; t = 0
  start() { this.what = this.what === 'gun' ? 'knife' : 'gun'; this.t = 0 }
  stop() { this.what = null }
  step(dt: number, h: Hold) { if (this.what && (this.t += dt / (this.what === 'knife' ? SPIN : LOOK * (h.set === 'pistol' ? 0.88 : h.set === 'lmg' || h.set === 'sniper' ? 1.12 : 1))) >= 1) this.stop() }
  /** Where the gun goes meanwhile. */
  pose(h: Hold): Pose | null { return this.what === 'gun' ? pose(h.set === 'pistol' ? SHORT : LONG, this.t) : null }
  /** The left hand lets go until it goes to the bolt. */
  get free() { return this.what === 'gun' ? hump(this.t, 0.015, 0.1, 0.65, 0.73) : 0 }
  /** How far through the pull at the bolt we are, or -1. */
  get pull() { const k = (this.t - 0.7) / 0.27; return this.what === 'gun' && k >= 0 && k <= 1 ? k : -1 }
  /** The gun is held out of the arms' usual way. */
  get turned() { return this.what === 'gun' ? hump(this.t, 0, 0.12, 0.7, 0.78) : 0 }
  /** How much the knife is out. */
  get knife() { return this.what === 'knife' ? ramp(this.t, 0, 0.12) * (1 - ramp(this.t, 0.86, 1)) : 0 }
}
