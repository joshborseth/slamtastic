/** Where the gun hangs in front of the eye: hip or sights, and everything that pushes it about. Layers on springs, so no two seconds look the same. */
import * as THREE from 'three'
import type { HandsState } from '../hands.ts'
import type { Hold, N3 } from './holds.ts'
import { clamp, ease, mix, ramp } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
/** Up between a and b, down again between c and d. */
export const hump = (x: number, a: number, b: number, c: number, d: number) => ramp(x, a, b) * (1 - ramp(x, c, d))

/** Swings to `to` like something hung on a spring. */
export class Spring {
  x = 0; v = 0; to = 0
  constructor(public k: number, public d: number) {}
  step(dt: number) { for (let left = Math.min(dt, 0.1); left > 0; left -= 0.006) { const h = Math.min(left, 0.006); this.v += (this.k * (this.to - this.x) - this.d * this.v) * h; this.x += this.v * h } return this.x }
}
export type Pose = readonly [N3, N3]
/** Running: the gun across the body, or up beside the head. */
const ACROSS: Pose = [[0.095, -0.245, -0.38], [0.1, 0.82, 0.3]], RAISED: Pose = [[0.275, -0.235, -0.45], [0.78, 0.2, 0.02]], PISTOL_RUN: Pose = [[0.14, -0.14, -0.42], [0.8, 0.25, 0.05]]
/** Smooth noise that never repeats soon. */
const drift = (t: number, k: number) => Math.sin(t * 1.13 + k) * 0.5 + Math.sin(t * 2.37 + k * 2.1) * 0.3 + Math.sin(t * 4.71 + k * 3.7) * 0.2

export class Sway {
  /** The frame the hands' moves play in: place and turn in front of the eye. */
  readonly at = new V(); readonly turn = new Q()
  /** How far the sights are up, a little past the end at first. */
  aim = 0; run = 0
  /** How far the gun is brought up to be worked on. */
  shown = 0
  /** What the head feels of it, for the camera: pitch, roll and height. */
  readonly head = { pitch: 0, roll: 0, y: 0 }
  private ads = new Spring(900, 42); private x = new Spring(110, 15); private y = new Spring(110, 15); private roll = new Spring(80, 11); private lean = new Spring(60, 11); private air = new Spring(80, 13)
  private back = new Spring(260, 22); private up = new Spring(190, 17); private side = new Spring(200, 17); private twist = new Spring(160, 13); private dip = new Spring(130, 13); private nod = new Spring(150, 17); private tip = new Spring(120, 15)
  private phase = 0; private time = 0; private long = 0; private hot = 0
  private s = { run: 0, slide: 0, wall: 0, jet: 0, low: 0, wet: 0, raised: 0, move: 0 }
  private out = [0, 0, 0, 0, 0, 0]; private lag = [0, 0, 0, 0, 0, 0]
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private rest = new V()

  /** A shot. The gun jumps at once and settles by itself; in a long burst it stays back and trembles. */
  fired(h: Hold, aimed: number) {
    const k = h.kick, much = mix(1, 0.42, aimed), odd = Math.random() - 0.5
    for (const [s, soft] of [[this.back, 1], [this.up, 0.9], [this.side, 0.9], [this.twist, 0.75]] as const) { s.k = k.stiff; s.d = k.soft * soft }
    this.back.v += k.back * mix(1, 0.7, aimed) * (1 + odd * 0.25); this.up.v += k.up * much * (1 - this.hot * 0.35); this.side.v += k.side * much * odd * 2; this.twist.v += k.twist * much * (odd > 0 ? 1 : -1) * (0.6 + Math.abs(odd))
    this.hot = Math.min(1, this.hot + 0.12); this.tip.v += odd * k.twist * 0.05; this.nod.v += k.back * 0.035
  }
  landed(hard: number) { const h = clamp(hard / 10, 0.15, 1.7); this.dip.v -= h * 1.15; this.nod.v -= h * 0.34; this.tip.v += (Math.random() - 0.5) * h * 0.25 }
  /** The body goes with the arm that cuts, to one side or the other. */
  swung(way: number) { this.tip.v += way * 0.42; this.nod.v -= 0.16; this.twist.v += way * 1.2 }
  hop() { this.dip.v += 0.42; this.nod.v += 0.05 }
  /** A knock on the gun: a magazine going home, a bolt let go. */
  knock(up: number, back = 0, twist = 0) { this.up.v += up; this.back.v += back; this.twist.v += twist }

  step(dt: number, s: HandsState, h: Hold, sight: THREE.Vector3, busy: number, show: Pose | null) {
    this.time += dt; const t = this.time, l = this.s, { at, e } = this
    const to = (k: keyof typeof l, v: number, rate: number) => (l[k] += (v - l[k]) * (1 - Math.exp(-dt * rate)))
    this.long = s.sprint > 0.6 ? this.long + dt : Math.max(0, this.long - dt * 3)
    to('slide', s.slide ? 1 : 0, 13); to('wall', s.wall === 2 ? 1 : s.wall === 1 ? -1 : 0, 9); to('jet', s.jet ? 1 : 0, 14); to('low', s.low, 9); to('wet', s.wet ?? 0, 4); to('raised', h.light || this.long < 1.9 ? 1 : 0, 7)
    to('move', clamp(s.speed / 7.6) * (s.ground || s.wall ? 1 : 0.12) * (s.slide ? 0.1 : 1), 12)
    this.ads.to = ease(s.ads); this.aim = clamp(this.ads.step(dt), -0.03, 1.035); this.hot *= Math.exp(-dt * 5)
    const a = clamp(this.aim), loose = mix(1, 0.1, a), free = 1 - a
    to('run', s.sprint * free * (1 - busy), 13); this.run = ease(l.run)

    // The gun follows the eye a little late, and leans into where we go.
    const w = dt > 0 ? 1 / dt : 0
    this.x.to = clamp(s.turnX * w, -7, 7) * 0.075; this.y.to = clamp(s.turnY * w, -6, 6) * 0.07; this.roll.to = clamp(s.turnX * w, -7, 7) * 0.09; this.lean.to = clamp((s.side ?? 0) / 6, -1, 1); this.air.to = s.ground || s.wall ? 0 : clamp(-s.up / 9, -0.8, 1.2)
    const x = this.x.step(dt), y = this.y.step(dt), roll = this.roll.step(dt), lean = this.lean.step(dt), air = this.air.step(dt)
    this.back.step(dt); this.up.step(dt); this.side.step(dt); this.twist.step(dt); this.dip.step(dt); this.nod.step(dt); this.tip.step(dt)

    at.set(...h.hip); e.set(...h.turn); this.rest.set(-sight.x, -sight.y - (h.dot ?? 0), -h.eye - sight.z)
    at.lerp(this.rest, this.aim); e.x *= free; e.y *= free; e.z = e.z * free - Math.sin(clamp(this.aim) * Math.PI) * 0.09
    at.y -= Math.sin(a * Math.PI) * 0.012

    // Steps: a flat eight, heavier on every second one, with the turn a beat behind the place.
    this.phase += dt * (s.speed > 0.4 ? 5.4 + s.speed * 0.92 : 0)
    const p = this.phase, m = l.move * mix(1, 0.55, l.wet), step = Math.sin(p), late = Math.sin(p - 0.7), two = Math.sin(p * 2 - 0.4)
    at.x += (step * 0.0105 * m + x * 0.02 + lean * 0.011 * free) * loose
    at.y += (-Math.abs(step) * 0.0125 * m + 0.004 * m + drift(t, 0) * 0.0016 + y * 0.018 + this.dip.x * 0.085 + air * 0.021 - l.low * 0.012) * mix(1, 0.2, a)
    at.z += (this.back.x + (Math.abs(late) * 0.004 * m - l.low * -0.008) * loose) + Math.abs(lean) * 0.004 * loose
    e.x += (-y * 0.075 + two * 0.0085 * m + this.dip.x * 0.42 + drift(t, 2) * 0.004 - air * 0.07) * loose + this.up.x * mix(1, 0.45, a)
    e.y += (-x * 0.085 + late * 0.014 * m + drift(t, 4) * 0.0035) * loose + this.side.x * 0.16
    e.z += (roll * 0.11 - late * 0.022 * m - lean * 0.075 + drift(t, 6) * 0.004) * loose + this.twist.x * 0.35 * mix(1, 0.35, a)

    if (l.jet > 0.01) { const k = l.jet * loose; at.x += drift(t * 29, 1) * 0.0022 * k; at.y += drift(t * 33, 3) * 0.0028 * k + l.jet * 0.006 * free; e.z += drift(t * 25, 5) * 0.012 * k; e.x += (drift(t * 31, 7) * 0.007 + 0.03) * k }
    if (l.wet > 0.01) { at.y += l.wet * free * (0.034 + Math.sin(t * 2.1) * 0.005); e.x += l.wet * free * 0.12; e.z += l.wet * free * Math.sin(t * 1.4) * 0.03 }
    // Sliding lays the gun over; along a wall it leans away from it.
    at.x -= l.slide * 0.035 * free; at.y -= l.slide * 0.006 * free; at.z += l.slide * 0.015 * free
    e.z += (l.slide * 0.52 - l.wall * 0.24 + l.low * 0.07) * free + l.slide * a * 0.05; e.x += l.slide * 0.05 * free; e.y -= l.slide * 0.06 * free

    const o = this.out, k = mix(1, 0.7, a), slow = 1 - Math.exp(-dt * 9)
    this.shown += ((show ? 1 : 0) - this.shown) * slow
    for (let i = 0; i < 6; i++) { this.lag[i] += ((show ? show[i < 3 ? 0 : 1][i % 3] : 0) - this.lag[i]) * slow; o[i] += (this.lag[i] - o[i]) * (1 - Math.exp(-dt * 22)) }
    at.x += o[0] * k; at.y += o[1] * k; at.z += o[2] * k; e.x += o[3] * k; e.y += o[4] * k; e.z += o[5] * k
    if (this.run > 0.001) {
      const pistol = h.set === 'pistol', b = ease(l.raised), [p0, e0] = ACROSS, [p1, e1] = h.raised ?? (pistol ? PISTOL_RUN : RAISED), k = this.run
      const sx = step * mix(0.03, 0.02, b) * m, sy = -Math.abs(step) * mix(0.022, 0.028, b) * m + 0.008
      at.x = mix(at.x, mix(p0[0], p1[0], b) + sx, k); at.y = mix(at.y, mix(p0[1], p1[1], b) + sy + this.dip.x * 0.05, k); at.z = mix(at.z, mix(p0[2], p1[2], b) + late * 0.012 * m, k)
      e.x = mix(e.x, mix(e0[0], e1[0], b) + two * 0.045 * m, k); e.y = mix(e.y, mix(e0[1], e1[1], b) + late * mix(0.05, 0.075, b) * m, k); e.z = mix(e.z, mix(e0[2], e1[2], b) - step * mix(0.075, 0.05, b) * m + roll * 0.1, k)
    }
    this.turn.setFromEuler(e)
    this.head.pitch = this.nod.x * 0.25 + this.dip.x * 0.16; this.head.roll = this.tip.x + late * 0.0022 * m; this.head.y = this.dip.x * (this.dip.x < 0 ? 1.25 : 0.5)
  }
}
