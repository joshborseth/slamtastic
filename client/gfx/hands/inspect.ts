/** Looking a gun over when there is time for it, each gun in its own way, and then its chamber. Asked for twice, the knife comes out and spins. */
import type { Pose } from './gait.ts'
import { RACKED, type N3 } from './holds.ts'
import { hump } from './springs.ts'
import { ease, mix, ramp } from '../../sums.ts'

/** Away from the hip, by part of the time: place, then pitch, yaw and roll. Between two of them the gun glides, and it never quite stands still. */
type Stop = readonly [number, N3, N3]
/** Every one ends in front of the eye, where the bolt is pulled. */
const way = (stops: readonly Stop[], check: Stop[1] = [-0.03, 0.06, -0.04], turn: Stop[2] = [0.14, 0.04, -0.22]): readonly Stop[] => [[0, [0, 0, 0], [0, 0, 0]], ...stops, [0.77, check, turn], [0.93, check, [turn[0] - 0.02, turn[1] - 0.02, turn[2] + 0.02]], [1, [0, 0, 0], [0, 0, 0]]]
/** By gun id. */
const WAYS: readonly (readonly Stop[])[] = [
  // Ripsaw: one side, the other side.
  way([[0.13, [-0.055, 0.028, -0.03], [0.62, 0.28, -1.02]], [0.32, [-0.045, 0.034, -0.045], [0.74, 0.12, -1.2]], [0.45, [-0.05, 0.03, -0.03], [0.86, -0.12, 1.12]], [0.66, [-0.06, 0.036, -0.04], [0.72, 0.1, 1.32]]]),
  // Hornet: light enough to be whipped up in one hand and turned out of the wrist.
  way([[0.09, [-0.03, 0.07, 0.0], [1.2, 0.05, -0.25]], [0.21, [-0.025, 0.075, 0.0], [1.28, 0.0, -0.1]], [0.3, [-0.06, 0.06, -0.02], [0.25, 1.05, 0.05]], [0.46, [-0.055, 0.066, -0.02], [0.32, 1.12, 0.12]], [0.55, [-0.05, 0.05, 0.0], [0.7, -0.1, 1.2]], [0.66, [-0.05, 0.055, 0.0], [0.62, 0.02, 1.35]]]),
  // Verdict: laid across the arm, then a look along the scope.
  way([[0.15, [-0.09, 0.05, -0.05], [0.22, 0.86, -0.35]], [0.36, [-0.08, 0.058, -0.05], [0.28, 0.95, -0.42]], [0.5, [-0.075, 0.045, -0.02], [0.5, 0.28, 0.62]], [0.65, [-0.07, 0.05, -0.02], [0.56, 0.2, 0.75]]]),
  // Anvil: muzzle down, as one hands it over, and up again.
  way([[0.14, [-0.05, 0.115, -0.06], [-0.55, 0.62, -0.55]], [0.34, [-0.045, 0.12, -0.065], [-0.62, 0.72, -0.7]], [0.48, [-0.055, 0.035, -0.03], [0.8, -0.05, 1.05]], [0.66, [-0.06, 0.04, -0.035], [0.7, 0.1, 1.22]]]),
  // Sidekick: close to the face.
  way([[0.13, [-0.045, 0.05, 0.05], [0.5, 0.3, -1.05]], [0.32, [-0.035, 0.055, 0.045], [0.62, 0.14, -1.25]], [0.45, [-0.03, 0.05, 0.05], [0.7, -0.1, 1.15]], [0.66, [-0.04, 0.056, 0.045], [0.58, 0.12, 1.34]]], ...RACKED),
  // Breaker: on its back first, to see what is in the tube.
  way([[0.14, [-0.05, 0.09, -0.06], [0.3, 0.5, -1.95]], [0.36, [-0.045, 0.096, -0.065], [0.36, 0.42, -2.15]], [0.5, [-0.05, 0.05, -0.04], [0.6, 0.25, 0.7]], [0.66, [-0.055, 0.055, -0.045], [0.52, 0.34, 0.85]]]),
  // Mauler: too heavy for tricks. It is hauled up and over.
  way([[0.17, [-0.05, 0.045, -0.02], [0.3, 0.42, -0.62]], [0.38, [-0.045, 0.052, -0.025], [0.38, 0.34, -0.74]], [0.52, [-0.06, 0.03, -0.02], [0.52, 0.05, 0.6]], [0.67, [-0.06, 0.035, -0.025], [0.46, 0.12, 0.7]]]),
  // Kestrel: stood upright and turned about itself.
  way([[0.12, [-0.075, 0.02, -0.06], [1.18, 0.1, -1.25]], [0.28, [-0.07, 0.025, -0.06], [1.24, 0.05, -1.45]], [0.46, [-0.065, 0.03, -0.06], [1.24, 0.0, 1.0]], [0.64, [-0.06, 0.035, -0.06], [1.12, 0.05, 1.35]]]),
  // Stiletto: thrown from one side to the other.
  way([[0.1, [-0.06, 0.06, -0.01], [0.3, 0.95, -0.3]], [0.27, [-0.055, 0.066, -0.01], [0.36, 1.05, -0.42]], [0.36, [-0.02, 0.06, -0.01], [0.42, -0.62, 0.35]], [0.5, [-0.015, 0.065, -0.01], [0.48, -0.72, 0.45]], [0.58, [-0.045, 0.055, 0.0], [0.95, 0.0, -0.7]], [0.67, [-0.045, 0.06, 0.0], [0.9, 0.05, -0.8]]]),
  // Benny: brought across in front of the face, where he looks back.
  way([[0.14, [-0.1, 0.03, -0.09], [0.04, 0.95, 0.02]], [0.45, [-0.105, 0.036, -0.085], [0.06, 1.05, -0.02]], [0.7, [-0.1, 0.03, -0.09], [0.03, 0.98, 0.03]]], [-0.09, 0.03, -0.08], [0.03, 0.9, 0]),
]
const pose = (stops: readonly Stop[], t: number): Pose => {
  let i = 1; while (i < stops.length - 1 && t > stops[i][0]) i++
  const [a, p, e] = stops[i - 1], [b, q, f] = stops[i], k = ease((t - a) / (b - a)), at = (x: N3, y: N3): N3 => [mix(x[0], y[0], k), mix(x[1], y[1], k), mix(x[2], y[2], k)]
  return [at(p, q), at(e, f)]
}
/** Seconds for a look at the gun, and for the knife, and how much longer or shorter it is for each gun. */
const LOOK = 4.4, SPIN = 2.3, PACE = [1, 0.92, 1.12, 1.04, 0.88, 1, 1.12, 1, 0.9, 1.15]
export class Inspect {
  /** What is looked at, and how far through we are, 0 to 1. */
  what: 'gun' | 'knife' | null = null; t = 0
  start() { this.what = this.what === 'gun' ? 'knife' : 'gun'; this.t = 0 }
  stop() { this.what = null }
  step(dt: number, gun: number) { if (this.what && (this.t += dt / (this.what === 'knife' ? SPIN : LOOK * PACE[gun])) >= 1) this.stop() }
  /** Where the gun of this number goes meanwhile. */
  pose(gun: number): Pose | null { return this.what === 'gun' ? pose(WAYS[gun] ?? WAYS[0], this.t) : null }
  /** The left hand lets go until it goes to the bolt. */
  get free() { return this.what === 'gun' ? hump(this.t, 0.015, 0.1, 0.65, 0.73) : 0 }
  /** How far through the pull at the bolt we are, or -1. */
  get pull() { const k = (this.t - 0.7) / 0.27; return this.what === 'gun' && k >= 0 && k <= 1 ? k : -1 }
  /** The gun is held out of the arms' usual way. */
  get turned() { return this.what === 'gun' ? hump(this.t, 0, 0.12, 0.7, 0.78) : 0 }
  /** How much the knife is out. */
  get knife() { return this.what === 'knife' ? ramp(this.t, 0, 0.12) * (1 - ramp(this.t, 0.86, 1)) : 0 }
}
