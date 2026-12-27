/** Where the gun hangs in front of the eye: hip or sights, and everything that pushes it about. Layers on springs, so no two seconds look the same. */
import * as THREE from 'three'
import type { HandsState } from '../hands.ts'
import { Gait, type Pose } from './gait.ts'
import type { Hold } from './holds.ts'
import { Snap, Spring } from './springs.ts'
import { Gun } from '../../../shared/layout.ts'
import { clamp, ease, mix } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
/** On the way up the sights are before the eye early, and then come closer until they are there, exactly when the rules say so. On the way down they leave at once. */
const before = (a: number, falling: number) => mix(ease(a * (2 - a)), ease(a), falling)
/** Smooth noise that never repeats soon. */
const drift = (t: number, k: number) => Math.sin(t * 1.13 + k) * 0.5 + Math.sin(t * 2.37 + k * 2.1) * 0.3 + Math.sin(t * 4.71 + k * 3.7) * 0.2

export class Sway {
  /** The frame the hands' moves play in: place and turn in front of the eye. */
  readonly at = new V(); readonly turn = new Q()
  /** How far the sights are up. */
  aim = 0
  /** Run, slide, and out of it. */
  readonly gait = new Gait()
  /** How far the gun is brought up to be worked on. */
  shown = 0
  /** What the head feels of it, for the camera: pitch, roll and height. */
  readonly head = { pitch: 0, roll: 0, y: 0 }
  private x = new Spring(110, 15); private y = new Spring(110, 15); private roll = new Spring(80, 11); private lean = new Spring(75, 11); private ahead = new Spring(75, 11); private air = new Spring(80, 13)
  private back = new Snap(); private up = new Snap(); private side = new Snap(); private twist = new Snap(); private jar = new Snap(90); private reel = new Snap(70); private shove = new Spring(110, 14); private swing = new Spring(150, 13); private dip = new Spring(130, 13); private nod = new Spring(150, 17); private tip = new Spring(170, 17)
  private phase = 0; private time = 0; private streak = 0; private rest = 9; private sights = 0
  private s = { low: 0, stun: 0, wet: 0, move: 0, busy: 0, fall: 0 }
  private out = [0, 0, 0, 0, 0, 0]; private lag = [0, 0, 0, 0, 0, 0]
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private eye = new V()

  /** A shot. The gun jumps at once and is home before the next one. It wanders the way the recoil of these rules does (`recoil` in core/fight.blood): the same swing, to the same side, so the hand can learn it. */
  fired(h: Hold, aimed: number, g: Float32Array) {
    const k = h.kick, odd = 0.88 + Math.random() * 0.24, n = this.streak++ - 4, way = g[Gun.drift] * (n < 0 ? 0.12 : mix(Math.sin(n * g[Gun.wave] + 0.12), 1, g[Gun.lean])); this.rest = 0
    this.back.hit(k.back * odd); this.up.hit(k.up * odd); this.side.hit(k.side * way); this.twist.hit(k.twist * Math.sign(way) * (Math.random() < 0.75 ? odd : -odd))
    this.shove.v += k.push * 17; this.tip.v -= Math.sign(way) * k.back * mix(3.6, 2.4, aimed)
  }
  landed(hard: number) { const h = clamp(hard / 10, 0.15, 1.7); this.dip.v -= h * 1.5; this.nod.v -= h * 0.34; this.tip.v += (Math.random() - 0.5) * h * 0.25 }
  /** The body goes with the arm that cuts, to one side or the other. */
  swung(way: number) { this.tip.v += way * 0.42; this.nod.v -= 0.16; this.swing.v += way * 1.2 }
  hop() { this.dip.v += 0.42; this.nod.v += 0.05 }
  /** A slide begins, or is broken off. `much` is how much of the swinging the player wants to see. */
  slid(much: number) { this.gait.slide(mix(0.4, 1, much)) }
  cancelled(much: number) { this.gait.cancel(mix(0.4, 1, much)) }
  /** A wound jerks the hands, from one side or the other. On the sights the gun rolls about them, so it still points where the rules say. */
  struck(side: number, k: number) { this.jar.hit(k); this.reel.hit(k * (Math.abs(side) > 0.2 ? Math.sign(side) : Math.random() < 0.5 ? -1 : 1)) }

  step(dt: number, s: HandsState, h: Hold, sight: THREE.Vector3, busy: number, show: Pose | null) {
    this.time += dt; const t = this.time, l = this.s, { at, e, eye } = this
    const to = (k: keyof typeof l, v: number, rate: number) => (l[k] += (v - l[k]) * (1 - Math.exp(-dt * rate)))
    const much = s.bob ?? 1
    to('low', s.slide ? 0 : s.low, 9); to('stun', s.stun ?? 0, 9); to('wet', s.wet ?? 0, 4); to('busy', busy, 14)
    to('move', clamp(s.speed / 7.6) * (s.ground ? 1 : 0.12) * (s.slide ? 0 : 1) * much, 12)
    // The rules say how far the sights are up. Only a jump in what they say is rounded off.
    const was = this.sights; this.sights += clamp(s.ads - was, -dt * 12, dt * 12); to('fall', this.sights < was ? 1 : 0, 30)
    const a = (this.aim = before(this.sights, l.fall)), near = ease(this.sights), free = 1 - a, loose = mix(1, 0.05, a)
    this.gait.step(dt, s, free, l.busy)

    // The gun follows the eye a little late, leans into where we go, and swings on when we stop.
    const w = dt > 0 ? 1 / dt : 0
    this.x.to = clamp(s.turnX * w, -7, 7) * 0.075; this.y.to = clamp(s.turnY * w, -6, 6) * 0.07; this.roll.to = clamp(s.turnX * w, -7, 7) * 0.09; this.lean.to = clamp((s.side ?? 0) / 6, -1, 1); this.ahead.to = clamp((s.ahead ?? 0) / 7, -1, 1); this.air.to = s.ground ? 0 : clamp(-s.up / 9, -0.8, 1.2)
    const x = this.x.step(dt), y = this.y.step(dt), roll = this.roll.step(dt), lean = this.lean.step(dt), air = this.air.step(dt)
    const dip = this.dip.step(dt), nod = this.nod.step(dt), tip = this.tip.step(dt), swing = this.swing.step(dt), shove = this.shove.step(dt)
    this.ahead.step(dt); const pull = clamp(this.ahead.v, -4, 4), veer = clamp(this.lean.v, -4, 4)
    if ((this.rest += dt) > h.kick.home * 1.6) this.streak = 0
    const back = this.back.step(dt, h.kick.home), up = this.up.step(dt, h.kick.home), side = this.side.step(dt, h.kick.home), twist = this.twist.step(dt, h.kick.home * 1.15)

    at.set(...h.hip); e.set(...h.turn); eye.set(-sight.x, -sight.y - (h.dot ?? 0), -h.eye - sight.z)
    at.x = mix(at.x, eye.x, a); at.y = mix(at.y, eye.y, a); at.z = mix(at.z, eye.z, near); e.x *= free; e.y *= free; e.z = e.z * free - Math.sin(a * Math.PI) * 0.07
    at.y -= Math.sin(a * Math.PI) * 0.01

    // Steps: the feet of the body we stand in set the beat, the gun follows a little after the head and is lowest just after a foot comes down.
    this.phase += dt * (s.speed > 0.4 ? 5.4 + s.speed * 0.92 : 0)
    const p = (s.beat ?? this.phase) - 0.5, m = l.move * mix(1, 0.55, l.wet), step = Math.sin(p), late = Math.sin(p - 0.6), two = Math.sin(p * 2 - 0.4), rise = Math.abs(step) - 0.6
    at.x += (step * 0.0105 * m + x * 0.026 + lean * 0.011 * free - veer * 0.0022) * loose
    at.y += (rise * 0.0125 * m + drift(t, 0) * 0.0016 * free + y * 0.022 + dip * 0.11 + air * 0.021 - l.low * 0.012) * mix(1, 0.1, a)
    at.z += (Math.abs(late) * 0.004 * m + l.low * 0.008 + Math.abs(lean) * 0.004 + pull * 0.0045) * loose
    e.x += (-y * 0.095 + two * 0.0085 * m + dip * 0.55 + drift(t, 2) * 0.004 * free - air * 0.07 + pull * 0.0075) * loose
    e.y += (-x * 0.115 + late * 0.014 * m + drift(t, 4) * 0.0035 * free + veer * 0.006) * loose
    e.z += (roll * 0.13 - late * 0.022 * m - lean * 0.075 + drift(t, 6) * 0.004 * free) * loose - lean * 0.022 * a + swing * 0.35 * mix(1, 0.35, a)
    // The shot: on the sights it comes straight back at the eye and hardly climbs, for the view itself climbs with the rules. The lens there makes everything larger: whoever changes `LENS` or `eye` has to go over these again.
    at.z += back * mix(1, 0.36, a) + shove; at.y += up * a * h.kick.calm * 0.1; e.x += up * mix(1, h.kick.calm, a) + shove * 1.6 * free; e.y += side * mix(1, 0.095, a); e.z += twist * mix(1, 0.55, a)

    const jar = this.jar.step(dt, 0.26), reel = this.reel.step(dt, 0.34)
    at.z += jar * 0.02; at.y -= jar * mix(0.012, 0.0024, a); at.x += reel * 0.012 * free; e.z += reel * mix(0.12, 0.075, a); e.x -= jar * 0.05 * free; e.y += reel * 0.04 * free

    if (l.wet > 0.01) { at.y += l.wet * free * (0.034 + Math.sin(t * 2.1) * 0.005); e.x += l.wet * free * 0.12; e.z += l.wet * free * Math.sin(t * 1.4) * 0.03 }
    e.z += l.low * 0.07 * free + this.gait.lain * a * 0.06
    // Dazed, the hands sink and wander. The sights stay where the rules have them.
    if (l.stun > 0.01) { const k = l.stun * free; at.y -= k * (0.034 + Math.sin(t * 2.3) * 0.008); at.x += k * Math.sin(t * 1.7) * 0.014; e.x -= k * (0.1 + Math.sin(t * 2.9) * 0.05); e.z += k * (0.16 + Math.sin(t * 1.9) * 0.09); e.y += k * Math.sin(t * 2.2) * 0.07 }

    const o = this.out, slow = 1 - Math.exp(-dt * (!show && (s.ads > 0 || s.shot < 0.25) ? 30 : 11)); this.shown += ((show ? 1 : 0) - this.shown) * slow
    // With the sights up a pump or bolt is worked without losing them.
    const k = mix(1, this.shown * 0.07, a)
    for (let i = 0; i < 6; i++) { this.lag[i] += ((show ? show[i < 3 ? 0 : 1][i % 3] : 0) - this.lag[i]) * slow; o[i] += (this.lag[i] - o[i]) * (1 - Math.exp(-dt * 24)) }
    at.x += o[0] * k; at.y += o[1] * k; at.z += o[2] * k; e.x += o[3] * k; e.y += o[4] * k; e.z += o[5] * k
    this.gait.lie(at, e, h, free, m, s.beat ?? this.phase, much)
    this.turn.setFromEuler(e)
    // On the sights the gun turns about them and not about the grip: whatever shakes it, they stay where they are.
    eye.copy(sight).multiplyScalar(a); at.add(eye); at.sub(eye.applyQuaternion(this.turn))
    this.head.pitch = nod * 0.25 + dip * 0.12; this.head.roll = tip + late * 0.0022 * m; this.head.y = dip * (dip < 0 ? 0.95 : 0.4)
  }
}
