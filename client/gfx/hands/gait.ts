/** What the legs make of a gun: low across the body in a run, up beside the head at full tilt, laid over in a slide, and the snap with which it is back when that is broken off. */
import * as THREE from 'three'
import type { HandsState } from '../hands.ts'
import type { Hold } from './holds.ts'
import type { SetName } from './moves.ts'
import { Glide, Spring } from './springs.ts'
import { clamp, mix } from '../../sums.ts'

/** Where a gun is: the grip as the eye sees it, and its pitch, yaw and roll. */
export type Pose = readonly [readonly [number, number, number], readonly [number, number, number]]
type Ways = { across: Pose; high: Pose; slid: Pose }
export const LONG: Ways = { across: [[0.18, -0.19, -0.34], [0.14, 0.68, 0.5]], high: [[0.298, -0.228, -0.375], [1.1, 0.02, -0.16]], slid: [[0.115, -0.172, -0.35], [0.05, 0.2, 0.66]] }
export const SHORT: Ways = { across: [[0.15, -0.165, -0.4], [0.62, 0.3, 0.1]], high: [[0.225, -0.14, -0.4], [1.05, 0.12, -0.1]], slid: [[0.09, -0.125, -0.34], [0.05, 0.2, 0.55]] }
/** The machine gun is too heavy to be carried in one hand for long: it stays lower. */
const HEAVY: Ways = { across: LONG.across, high: [[0.285, -0.245, -0.365], [0.88, 0.1, -0.14]], slid: LONG.slid }
export const waysOf = (set: SetName) => (set === 'pistol' ? SHORT : set === 'lmg' ? HEAVY : LONG)

/** How long the gun shows itself ready after a slide is broken off, before the next run takes it up again. */
const READY = 0.07
export class Gait {
  /** How much we run, how much of that is at full tilt, and how much we slide. */
  run = 0; high = 0; slid = 0
  /** The same with the sights up. */
  lain = 0
  private way = new Glide(); private up = new Glide(); private lay = new Glide(); private peak = 1; private wait = 0; private since = 9; private broke = false
  /** What is left of the snap: how far up, back, over and round the gun still is. */
  private pop = new Spring(420, 27); private roll = new Spring(520, 26); private nose = new Spring(380, 25); private pull = new Spring(300, 24)
  /** A slide begins: the gun comes down hard and is caught. */
  slide(much: number) { this.pop.v -= 0.34 * much; this.nose.v -= 1.1 * much; this.broke = false; this.since = 0 }
  /** It is broken off: up, level and into the shoulder at once. */
  cancel(much: number) { this.wait = READY; this.broke = true; this.pop.v += 0.46 * much; this.roll.v -= 3.4 * much; this.nose.v += 1.5 * much; this.pull.v += 0.5 * much }
  still() { for (const s of [this.pop, this.roll, this.nose, this.pull]) s.still(); for (const g of [this.way, this.up, this.lay]) g.still(); this.run = this.high = this.slid = this.wait = 0 }

  /** `free` is what the sights leave of it, `busy` how much the hands have something else to do. */
  step(dt: number, s: HandsState, free: number, busy: number) {
    const raw = s.sprint
    this.wait = Math.max(0, this.wait - dt); this.since += dt
    if (!s.slide) this.since = 9
    // Into a run in our own time, but out of it with the rules: when they let us shoot again, the gun points where we look. In a slide it is there sooner still.
    this.peak = raw >= 1 ? raw : Math.max(1, this.way.t > 0 ? this.peak : 1)
    const most = Math.min(clamp(raw / this.peak), s.slide ? Math.max(0, 1 - this.since / 0.085) : 1)
    this.run = this.way.step(dt, most > 0 && this.wait <= 0, 0.17, 0.12, most) * free * (1 - busy)
    // Out of a run the gun leaves from where it was, up or down.
    this.high = this.way.t <= 0 ? (this.up.still(), 0) : this.up.step(dt, (s.flat ?? 0) > 0.5 || raw < 1 && this.up.t > 0.5, 0.15, 0.26)
    this.lain = this.lay.step(dt, s.slide, 0.1, this.broke ? 0.085 : 0.24); this.slid = this.lain * free
    this.pop.step(dt); this.roll.step(dt); this.nose.step(dt); this.pull.step(dt)
  }
  /** Lays it all over a gun that hangs at `at`, turned by `e`. `step` and `rise` come from the feet: from side to side, and up. */
  lie(at: THREE.Vector3, e: THREE.Euler, h: Hold, free: number, m: number, beat: number, shiver: number) {
    const w = waysOf(h.set)
    // One can shoot in a slide, so it is added to whatever else moves the gun.
    if (this.slid > 0.001) {
      const [p, q] = w.slid, k = this.slid, j = k * shiver
      at.x += (p[0] - h.hip[0]) * k + Math.sin(this.since * 71) * 0.0011 * j; at.y += (p[1] - (h.slid ?? 0) - h.hip[1]) * k + Math.sin(this.since * 97) * 0.0014 * j; at.z += (p[2] - h.hip[2]) * k
      e.x += (q[0] - h.turn[0]) * k; e.y += (q[1] - h.turn[1]) * k; e.z += (q[2] - h.turn[2]) * k + Math.sin(this.since * 53) * 0.006 * j
    }
    if (this.run > 0.001) {
      const k = this.run, up = this.high, a = w.across, b = w.high, over = (i: 0 | 1, j: 0 | 1 | 2) => mix(a[i][j], b[i][j], up)
      const step = Math.sin(beat), late = Math.sin(beat - 0.6), two = Math.sin(beat * 2 - 0.4), rise = Math.abs(step) - 0.6
      at.x = mix(at.x, over(0, 0) + step * mix(0.04, 0.017, up) * m, k); at.y = mix(at.y, over(0, 1) + rise * mix(0.036, 0.046, up) * m, k); at.z = mix(at.z, over(0, 2) + late * mix(0.014, 0.03, up) * m, k)
      e.x = mix(e.x, over(1, 0) + two * mix(0.05, 0.09, up) * m, k); e.y = mix(e.y, over(1, 1) + late * mix(0.075, 0.05, up) * m, k); e.z = mix(e.z, over(1, 2) - step * mix(0.08, 0.06, up) * m, k)
    }
    at.y += this.pop.x * free; at.z += this.pull.x * free; e.z += this.roll.x * free; e.x += this.nose.x * free
  }
}
