/** How a soldier stands and moves: captured legs and hips under a body that aims, with hands that hold the gun. Worked out each frame from what the rules say the player is doing. */
import * as THREE from 'three'
import type { Gun3D } from '../guns.ts'
import { NAMES, PARENT, REST, type Bone } from './bones.ts'
import { BODY, clip, going, long, moves, read, track } from './moves.ts'
import { clamp, ease, mix } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
export const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>
export const rest = REST.map(p => new V(...p)), COUNT = NAMES.length
/** The soles are a little lower than the feet they were made for. */
const SOLE = 0.012
export const Y = new V(0, 1, 0), Z = new V(0, 0, 1), X = new V(1, 0, 0)
const toward = (a: number, b: number, dt: number, speed: number) => a + (b - a) * (1 - Math.exp(-dt * speed)), bump = (t: number) => Math.sin(clamp(t) * Math.PI)

/** What the pose depends on. Speeds are in metres a second, seen from the soldier. */
export type Doing = {
  forward: number; side: number; up: number; h: number; pitch: number; ground: boolean; wall: number; slide: boolean; ads: number; sprint: number
  /** 0 to 1 through a reload, a melee, a throw or a swap. -1 when not doing it. */
  reload: number; melee: number; nade: number; swap: number
  jet: boolean; carry: boolean; work: boolean; gun: number; shot: number
  /** 0 to 1: hanging from a rope. Which of `WINS` is playing, or -1. */
  zip: number; win: number
  /** 0 to 1: at ease, gun low, looking about. For the menu and the winners' stage. */
  calm: number
}
export const still = (): Doing => ({ forward: 0, side: 0, up: 0, h: 1.8, pitch: 0, ground: true, wall: 0, slide: false, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, jet: false, carry: false, work: false, gun: 0, shot: 9, zip: 0, win: -1, calm: 0 })

// Working a body out takes a hundred vectors a frame. They are lent from here and all taken back by `afresh`, so that nothing is left for the garbage collector.
const vecs: V[] = [], quats: Q[] = []; let lentV = 0, lentQ = 0
export const vec = (x = 0, y = 0, z = 0) => (vecs[lentV++] ??= new V()).set(x, y, z), quat = () => (quats[lentQ++] ??= new Q()).identity()
export const afresh = () => { lentV = lentQ = 0 }
const m1 = new THREE.Matrix4(), a1 = new V(), a2 = new V(), a3 = new V(), a4 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), e1 = new THREE.Euler()
const euler = (x: number, y: number, z: number, out = quat()) => out.setFromEuler(e1.set(x, y, z, 'YXZ'))
/** The turn that brings one pair of directions onto another. The first of each pair is met exactly. */
export function frame(out: Q, d: V, p: V, D: V, P: V) {
  const basis = (x: V, y: V, q: Q) => { a1.copy(x).normalize(); a3.crossVectors(a1, y).normalize(); a2.crossVectors(a3, a1); return q.setFromRotationMatrix(m1.makeBasis(a1, a2, a3)) }
  basis(d, p, q1); basis(D, P, q2)
  return out.copy(q2).multiply(q1.invert())
}
const dirOf = (a: Bone, b: Bone) => new V().subVectors(rest[I[b]], rest[I[a]]).normalize(), far = (a: Bone, b: Bone) => rest[I[a]].distanceTo(rest[I[b]])
/** The hollows under the arms: they turn half as far as the arm swings and draw up into the shoulder, or cloth would hang from the ribs to the elbow like a wing. After everything else has its place. */
const PITS = (['R', 'L'] as const).map(d => ({ pit: I[`pit${d}`], arm: I[`arm${d}`], dir: dirOf(`arm${d}`, `fore${d}`), off: new V().subVectors(rest[I[`pit${d}`]], rest[I[`arm${d}`]]) }))
export function armpits(pos: V[], rot: Q[]) {
  for (const { pit, arm, dir, off } of PITS) {
    const chest = rot[I.chest], now = a1.copy(dir).applyQuaternion(q1.copy(chest).invert().multiply(rot[arm])), up = clamp((now.y - dir.y) / 1.5)
    rot[pit].identity().slerp(q2.setFromUnitVectors(dir, now), 0.5).premultiply(chest)
    pos[pit].copy(off).multiplyScalar(1 - 0.42 * up).applyQuaternion(rot[pit]).add(pos[arm])
  }
}
type Side = 'R' | 'L'
const SIDES = ['R', 'L'] as const, FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
/** What there is to know about each hand while it hangs open: where it points, which way the palm looks, and about which line each finger bends. */
const HAND = Object.fromEntries(SIDES.map(s => {
  const f = dirOf(`hand${s}`, `middle${s}1`), a = dirOf(`index${s}1`, `pinky${s}1`), n = new V().crossVectors(f, a).normalize()
  if (n.x * (s === 'R' ? -1 : 1) + n.y * -0.4 < 0) n.negate()
  const bend = FINGERS.map((name, k) => [1, 2, 3].map(j => {
    const d = j < 3 ? dirOf(`${name}${s}${j}` as Bone, `${name}${s}${j + 1}` as Bone) : dirOf(`${name}${s}2` as Bone, `${name}${s}3` as Bone)
    return new V().crossVectors(d, k ? n : new V().addScaledVector(n, 0.75).addScaledVector(a, 0.65)).normalize()
  }))
  return [s, { f, n, bend }]
})) as Record<Side, { f: V; n: V; bend: V[][] }>
/** How far each finger bends at each joint, thumb first. */
const GRIPS = {
  open: [0.1, 0.1, 0.1, 0.15, 0.2, 0.15, 0.15, 0.22, 0.15, 0.18, 0.25, 0.18, 0.22, 0.28, 0.2],
  flat: [0.35, 0.3, 0.2, 0, 0.02, 0, 0, 0.02, 0, 0, 0.02, 0, 0, 0.02, 0],
  fist: [0.5, 0.7, 0.6, 1.25, 1.5, 1, 1.3, 1.55, 1, 1.35, 1.55, 1, 1.35, 1.5, 1],
  /** Round a pistol grip, the first finger along the trigger. */
  trigger: [0.45, 0.45, 0.35, 0.42, 0.62, 0.4, 1, 1.25, 0.75, 1.08, 1.28, 0.75, 1.15, 1.25, 0.75],
  /** Under a handguard, up both sides. */
  fore: [0.1, 0.25, 0.2, 0.62, 0.9, 0.55, 0.68, 0.95, 0.55, 0.74, 0.95, 0.55, 0.82, 0.92, 0.55],
  /** Over the other hand. */
  over: [0.3, 0.3, 0.2, 0.95, 0.95, 0.55, 1, 1, 0.6, 1.05, 1, 0.6, 1.1, 1, 0.6],
  hold: [0.35, 0.4, 0.3, 0.7, 0.75, 0.45, 0.72, 0.78, 0.45, 0.75, 0.8, 0.45, 0.8, 0.8, 0.45],
  ball: [0.3, 0.3, 0.3, 0.45, 0.45, 0.35, 0.42, 0.42, 0.32, 0.45, 0.45, 0.35, 0.55, 0.5, 0.4],
} satisfies Record<string, number[]>
type Grip = keyof typeof GRIPS
const LIMB = { armR: dirOf('armR', 'foreR'), foreR: dirOf('foreR', 'handR'), armL: dirOf('armL', 'foreL'), foreL: dirOf('foreL', 'handL'), legR: dirOf('legR', 'shinR'), shinR: dirOf('shinR', 'footR'), legL: dirOf('legL', 'shinL'), shinL: dirOf('shinL', 'footL') }
const LEN = { arm: far('armR', 'foreR'), fore: far('foreR', 'handR'), leg: far('legR', 'shinR'), shin: far('shinR', 'footR') }
/** Which way elbows and knees point while the arms are held out. */
const BACK = { arm: new V(0, 0, 1), leg: new V(0, 0, -1) }

export const LIMBS = { arm: { back: BACK.arm, dir: LIMB as Record<string, V> }, leg: { back: BACK.leg, dir: LIMB as Record<string, V> } }

/** A weight on a spring: swings after what pushes it, and settles. */
class Spring {
  at = 0; v = 0
  constructor(private stiff: number, private calm: number) {}
  step(dt: number, to = 0) { this.v += ((to - this.at) * this.stiff - this.v * this.calm) * dt; this.at += this.v * dt; return this.at }
}
type Foot = { hold: boolean; at: V; yaw: number; from: V; fromYaw: number; step: number; slip: V }
const foot = (): Foot => ({ hold: false, at: new V(), yaw: 0, from: new V(), fromYaw: 0, step: -1, slip: new V() })

export class Rig {
  readonly pos = rest.map(p => p.clone()); readonly rot = rest.map(() => new Q())
  readonly gunAt = new V(); readonly gunRot = new Q()
  /** Where the soldier stands in the world, so that feet can stay where they are. */
  readonly home = new V(); yaw = 0
  /** Goes up by one each time a foot comes down. */
  steps = 0
  /** Where the legs are in their stride, in radians: a foot comes down at every whole half turn. */
  get beat() { return (this.phase * 2 + 0.3) * Math.PI }
  /** 0 to 1: the gun hangs on its strap. */
  slung = 0
  /** How far behind the hand the gun ends: that end goes to the shoulder. */
  butt = 0.25
  private phase = Math.random(); private run = 0; private turned = 0; private air = 0; private low = 0; private down = 0; private roll = 0; private jet = 0; private carry = 0; private sprint = 0; private zip = 0; private work = 0; private calm = 0; private way = 1
  private go = new THREE.Vector2(); private push = new THREE.Vector2(); private breath = Math.random() * 9; private fell = 0; private look = { yaw: 0, pitch: 0, next: 0, ty: 0, tp: 0 }; private blink = { at: Math.random() * 4, k: 0 }
  private dip = new Spring(160, 17); private bow = new Spring(190, 15); private twist = new Spring(170, 14); private tilt = new Spring(170, 14); private kick = new Spring(420, 26)
  private legsNow = track(); private feet = { R: foot(), L: foot() }; private win = { move: -1, t: 0, k: 0 }; private show = track(); private pose = { salute: 0, high: 0, rest: 0 }; private grips = { R: new Float32Array(15), L: new Float32Array(15) }
  private shotBefore = 9; private fresh = true

  /** Forgets how it got here: for jumps in time and place. */
  reset() { this.fresh = true; this.feet.R.hold = this.feet.L.hold = false; this.feet.R.step = this.feet.L.step = -1; this.feet.R.slip.set(0, 0, 0); this.feet.L.slip.set(0, 0, 0) }
  /** Something struck the body: `from` is the way it flew, seen from the soldier, `high` how far up. */
  flinch(from: V, high: number, force: number) { const k = force * (high > 1.1 ? 1 : 0.5); this.bow.v += from.z * -9 * k; this.twist.v += (high > 1.1 ? 7 : 3) * k * (Math.random() < 0.5 ? -1 : 1) + from.x * 3 * k; this.tilt.v += from.x * -7 * k; this.dip.v -= 0.9 * k }

  /** Puts a joint where its parent holds it. */
  private hang(c: number) { const p = PARENT[c]; this.pos[c].subVectors(rest[c], rest[p]).applyQuaternion(this.rot[p]).add(this.pos[p]) }
  private limb(a: Bone, b: Bone, c: Bone, target: V, pole: V, l1: number, l2: number, back: V) {
    const S = this.pos[I[a]], d = a4.subVectors(target, S), dist = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), dir = vec().copy(d).normalize()
    const k = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = vec().copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
    const mid = this.pos[I[b]].copy(S).addScaledVector(dir, k).addScaledVector(p, h), end = this.pos[I[c]].copy(S).addScaledVector(dir, dist)
    frame(this.rot[I[a]], LIMB[a as 'armR'], back, vec().subVectors(mid, S), p)
    frame(this.rot[I[b]], LIMB[b as 'foreR'], back, vec().subVectors(end, mid), p)
  }

  update(dt: number, s: Doing, gun: Pick<Gun3D, 'at' | 'id'> | null) {
    const { pos, rot } = this
    afresh()
    if (this.fresh) dt = Math.max(dt, 0.0001)
    // What the body feels follows what it is told, each at its own pace.
    const quick = this.fresh ? 1e9 : 1
    this.go.x = toward(this.go.x, s.side, dt, 13 * quick); this.go.y = toward(this.go.y, s.forward, dt, 13 * quick)
    this.push.x = toward(this.push.x, clamp((s.side - this.go.x) / 3, -1, 1), dt, 9); this.push.y = toward(this.push.y, clamp((s.forward - this.go.y) / 3, -1, 1), dt, 9)
    const speed = this.go.length(), feetOn = s.ground || s.wall > 0
    this.run = toward(this.run, feetOn ? clamp(speed / 1.3) : 0, dt, 13 * quick); this.air = toward(this.air, feetOn ? 0 : 1, dt, 12 * quick); this.low = toward(this.low, clamp((1.8 - s.h) / 0.62), dt, 18 * quick); this.down = toward(this.down, s.slide ? 1 : 0, dt, 13 * quick)
    this.jet = toward(this.jet, s.jet ? 1 : 0, dt, 9 * quick); this.roll = toward(this.roll, s.wall === 2 ? 0.4 : s.wall === 1 ? -0.4 : 0, dt, 9 * quick); this.carry = toward(this.carry, s.carry ? 1 : 0, dt, 12 * quick); this.sprint = toward(this.sprint, s.sprint, dt, 12 * quick)
    this.zip = toward(this.zip, s.zip, dt, 12 * quick); this.work = toward(this.work, s.work ? 1 : 0, dt, 9 * quick); this.calm = toward(this.calm, s.win >= 0 ? 1 : s.calm, dt, 6 * quick)
    if (s.ground && this.fell < -2) this.dip.v += this.fell * 0.2
    this.fell = s.ground ? 0 : s.up
    if (s.shot < this.shotBefore) this.kick.v += s.gun === 2 || s.gun === 5 ? 1.7 : s.gun === 4 ? 1.1 : 0.75
    this.shotBefore = s.shot
    for (const sp of [this.dip, this.bow, this.twist, this.tilt, this.kick]) sp.step(Math.min(dt, 0.03))
    this.breath += dt; this.fresh = false

    this.slung = 0; this.stride(dt, s, speed)
    this.torso(dt, s)
    this.legs(dt, s)
    this.arms(dt, s, gun)
    this.celebrate(dt, s)
    // Leaning away from a wall turns the whole body about the feet.
    if (Math.abs(this.roll) > 0.002) {
      q1.setFromAxisAngle(Z, this.roll)
      for (let i = 0; i < COUNT; i++) { pos[i].applyQuaternion(q1); rot[i].premultiply(q1) }
      this.gunAt.applyQuaternion(q1); this.gunRot.premultiply(q1)
    }
  }

  /** The captured legs at this speed. Going back, they face the other way and run in reverse. */
  private stride(dt: number, s: Doing, speed: number) {
    let want = speed > 0.4 ? Math.atan2(-this.go.x, this.go.y) : 0
    if (Math.abs(want) > (this.way > 0 ? 1.95 : 1.4)) this.way = -1; else this.way = 1
    if (this.way < 0) want -= Math.sign(want) * Math.PI
    this.turned = toward(this.turned, want * (s.slide ? 0 : 1), dt, 12)
    const pace = s.slide ? 0 : speed, long = going(Math.max(pace, 1), this.phase, this.legsNow), before = this.phase, wide = Math.pow(Math.max(1, pace / 5.9), 0.45)
    this.phase = (this.phase + (dt * pace * this.way) / (long * wide) + 1) % 1
    if (this.run > 0.3 && this.air < 0.5 && Math.floor(before * 2 + 0.3) !== Math.floor(this.phase * 2 + 0.3)) this.steps++
  }

  private torso(dt: number, s: Doing) {
    const { pos, rot, legsNow: t } = this, c = this.low, run = this.run * (1 - this.down), down = this.down, air = this.air * (1 - this.zip), breath = Math.sin(this.breath * 1.55)
    const swing = Math.sin(this.phase * 2 * Math.PI), still = 1 - run
    const aim = s.ads * (1 - this.carry)
    const height = mix(mix(mix(0.872, t.hips[1] - 0.012, run), mix(0.5, 0.6, run), c), 0.27, down) + air * 0.03 + breath * 0.0022 * still + this.dip.at * (1 - 0.4 * c) - this.work * (1 - c) * 0.34
    pos[0].set(t.hips[0] * run + (still * 0.012) * (1 - c), height + SOLE, mix(0.015, 0.05, c) + down * 0.14)
    // Hips turn part of the way toward where the legs go; the chest turns back and aims.
    const fast = clamp((Math.hypot(this.go.x, this.go.y) - 2.5) / 4.5), lean = -0.05 - fast * run * 0.13 * Math.max(0.2, Math.cos(this.turned)) * this.way - this.push.y * 0.14 - this.sprint * 0.17, side = -this.push.x * 0.12 - this.go.x * 0.006
    q3.set(t.q[0], t.q[1], t.q[2], t.q[3]).normalize()
    euler(mix(lean * 0.6, -0.34, c * 0.7) * (1 - down) + down * 0.62 - this.jet * 0.1 + air * 0.06, this.turned * 0.55 * run - 0.32 * still * (1 - c * 0.5) + down * 0.35, side, rot[0]).multiply(q2.identity().slerp(q3, run * 0.75 * (1 - c * 0.5)))
    const twist = swing * (-0.1 - this.sprint * 0.16) * run * fast * this.way, bend = mix(mix(lean * 1.3 - 0.06, -0.52, c), 0.3, down) - this.jet * 0.12 - this.work * 0.5 * (1 - c * 0.4) + breath * 0.012 * still
    const blade = mix(mix(-0.46, -0.3, aim) + Math.max(0, this.turned) * 0.28 * run, -0.12, Math.max(this.carry, this.zip * 0.6)) * (1 - this.sprint * 0.45) * (1 - this.calm * 0.55)
    const chest = euler(bend + s.pitch * 0.45 + this.bow.at + this.kick.at * 0.12, blade + twist + this.twist.at, side * 1.3 + this.tilt.at - aim * 0.02, rot[I.chest])
    rot[I.waist].copy(rot[0]).slerp(chest, 0.36); rot[I.ribs].copy(rot[0]).slerp(chest, 0.72)
    for (const b of ['waist', 'ribs', 'chest', 'neck', 'clavR', 'clavL', 'legR', 'legL'] as const) this.hang(I[b])
    // The head looks where the gun looks, and comes to the stock to aim. At ease it looks about.
    const l = this.look
    if ((l.next -= dt) < 0) { l.next = 1.2 + Math.random() * 3.2; l.ty = (Math.random() - 0.5) * 0.9; l.tp = (Math.random() - 0.5) * 0.22 }
    l.yaw = toward(l.yaw, l.ty * this.calm, dt, 4); l.pitch = toward(l.pitch, l.tp * this.calm, dt, 4)
    const tuck = aim * (s.gun === 4 ? 0.3 : 1) * (1 - this.zip)
    euler(s.pitch * 0.82 - 0.03 - tuck * 0.1 + down * 0.06 + this.bow.at * 0.5 + l.pitch, l.yaw - tuck * 0.05 + this.twist.at * 0.4, -tuck * 0.2 + this.tilt.at * 0.6, rot[I.head])
    rot[I.neck].copy(chest).slerp(rot[I.head], 0.55); this.hang(I.head); this.face(dt)
  }

  /** Lids, and eyes that are never quite still. */
  private face(dt: number) {
    const { pos, rot } = this, b = this.blink, h = I.head, l = this.look
    if ((b.at -= dt) < 0) { b.at = 1.5 + Math.random() * 4.5; b.k = 1 }
    b.k = Math.max(0, b.k - dt * 6.5)
    const shut = bump(b.k)
    for (const n of ['eyeR', 'eyeL', 'lidR', 'lidL', 'jaw'] as const) {
      this.hang(I[n]); rot[I[n]].copy(rot[h])
      if (n[0] === 'l') pos[I[n]].add(a1.set(0, -0.0118 * shut, 0).applyQuaternion(rot[h])); else if (n[0] === 'e') rot[I[n]].multiply(euler(l.tp * 0.25, (l.ty - l.yaw) * 0.3, 0, q1))
    }
  }

  private legs(dt: number, s: Doing) {
    const { pos, rot, legsNow: t } = this, run = this.run * (1 - this.down) * (1 - this.air), still = 1 - run, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    const hipYaw = this.turned * 0.55, wide = Math.pow(Math.max(1, this.go.length() / 5.9), 0.45), low = this.low
    // The clip's own legs, straight from the tracks.
    const own = (i: number, out: Q) => out.set(t.q[i * 4], t.q[i * 4 + 1], t.q[i * 4 + 2], t.q[i * 4 + 3]).normalize()
    for (const d of SIDES) {
      const right = d === 'R', side = right ? 1 : -1, k = right ? 14 : 18, f = this.feet[d], F = I[`foot${d}`], T = I[`toe${d}`]
      const h = own(0, quat()), l = quat().copy(h).multiply(own(k, q1)), sh = quat().copy(l).multiply(own(k + 1, q1)), ft = quat().copy(sh).multiply(own(k + 2, q1)), toe = own(k + 3, quat())
      const at = vec().subVectors(rest[I[`leg${d}`]], rest[0]).applyQuaternion(h).add(a1.fromArray(t.hips)), knee = vec().subVectors(rest[I[`shin${d}`]], rest[I[`leg${d}`]]).applyQuaternion(l).add(at)
      const ank = vec().subVectors(rest[F], rest[I[`shin${d}`]]).applyQuaternion(sh).add(knee), pole = vec().subVectors(knee, at.lerp(ank, 0.5)).normalize()
      // Steps go exactly where the body goes, while the legs keep their own width.
      const lift = Math.max(0, ank.y - rest[F].y), over = vec(ank.x, 0, 0).applyAxisAngle(Y, hipYaw), run3 = vec(over.x + Math.sin(this.turned) * ank.z * wide, rest[F].y + lift * mix(1, 0.6, low) * (0.75 + 0.25 * wide), over.z + Math.cos(this.turned) * ank.z * wide)
      const yawF = quat().setFromAxisAngle(Y, hipYaw), spin = quat().copy(yawF).multiply(ft), polF = pole.applyQuaternion(yawF)
      // Standing: a fighter's stance, one knee down when low, feet that stay put until the body has turned far enough to step.
      const idle = vec(side * mix(0.13, 0.105, this.calm), rest[F].y, right ? mix(0.15, 0.03, this.calm) : mix(-0.13, -0.03, this.calm)), idleYaw = right ? -0.42 : 0.1, bent = low
      idle.lerp(right ? a2.set(0.15, 0.13, 0.36) : a2.set(-0.13, rest[F].y, -0.27), bent)
      const goal = vec(idle.x * cos + idle.z * sin + this.home.x, this.home.y, -idle.x * sin + idle.z * cos + this.home.z), goalYaw = this.yaw + idleYaw
      if (run > 0.25 || this.air > 0.3 || this.down > 0.3) f.hold = false
      else if (!f.hold) { f.hold = true; f.at.copy(goal); f.yaw = goalYaw; f.step = -1 }
      let up = 0
      if (f.hold) {
        const off = Math.hypot(goal.x - f.at.x, goal.z - f.at.z), turn = Math.abs(Math.atan2(Math.sin(goalYaw - f.yaw), Math.cos(goalYaw - f.yaw))), other = this.feet[right ? 'L' : 'R']
        if (off > 1.2) { f.at.copy(goal); f.yaw = goalYaw; f.step = -1 }
        else if (f.step < 0 && other.step < 0 && (off > 0.17 || turn > 0.62)) { f.step = 0; f.from.copy(f.at); f.fromYaw = f.yaw }
        if (f.step >= 0) {
          f.step = Math.min(1, f.step + dt / 0.24); const e = ease(f.step); f.at.lerpVectors(f.from, goal, e); f.yaw = f.fromYaw + Math.atan2(Math.sin(goalYaw - f.fromYaw), Math.cos(goalYaw - f.fromYaw)) * e; up = Math.sin(f.step * Math.PI) * 0.07
          if (f.step >= 1) f.step = -1
        }
        const x = f.at.x - this.home.x, z = f.at.z - this.home.z
        idle.set(x * cos - z * sin, idle.y + up, x * sin + z * cos)
      }
      const flat = euler(low * (right ? -0.75 : 0) * still, (f.hold ? f.yaw - this.yaw : idleYaw), 0)
      if (this.zip > 0.01) { const w = Math.sin(this.breath * 2.1 + side) * 0.05; idle.lerp(a2.set(side * 0.1, right ? 0.24 : 0.14, (right ? 0.18 : 0.34) + w), this.zip); flat.slerp(euler(right ? -0.5 : -0.75, 0, 0, q1), this.zip) }
      const goAt = idle.lerp(run3, run), goRot = flat.slerp(spin, run), knees = vec(side * mix(0.22, 0.1, this.air), 0.1, -1).lerp(polF, run).normalize()
      if (this.low > 0.02 && still > 0.05) knees.lerp(right ? a2.set(0.42, -0.55, -0.8) : a2.set(-0.28, 0.5, -1), low * still).normalize()
      // In the air one leg leads and one trails. The jets let both hang back.
      const fly = this.air * (1 - this.zip)
      if (fly > 0.01) {
        const rise = clamp(s.up / 7, -1, 1), a = right ? vec(0.12, 0.34 + rise * 0.1, -0.16 - rise * 0.08) : vec(-0.11, 0.17 + rise * 0.1, 0.3 + rise * 0.08)
        a.lerp(a2.set(side * 0.13, right ? 0.27 : 0.17, right ? 0.27 : 0.38), this.jet)
        goAt.lerp(a, fly); goRot.slerp(euler(right ? -0.35 : -0.85, side * -0.12, 0, q1), fly)
      }
      if (this.down > 0.01) { goAt.lerp(right ? a2.set(0.24, 0.13, -0.3) : a2.set(-0.05, 0.12, -0.8), this.down); goRot.slerp(right ? euler(0.05, -0.75, -0.5, q1) : euler(0.55, 0.1, 0, q1), this.down); knees.lerp(right ? a2.set(0.95, 0.75, -0.6) : a2.set(-0.12, 1, -0.4), this.down).normalize() }
      if (this.work > 0.01) goAt.lerp(right ? a2.set(0.17, 0.13, 0.3) : a2.set(-0.15, rest[F].y, -0.2), this.work * still)
      goAt.y += SOLE
      this.limb(`leg${d}`, `shin${d}`, `foot${d}`, goAt, knees, LEN.leg, LEN.shin, BACK.leg)
      rot[F].copy(goRot); this.hang(T); rot[T].copy(rot[F]).multiply(q1.identity().slerp(toe, run)); if (low > 0.02 && right) rot[T].multiply(euler(0.7 * low * still, 0, 0, q1))
    }
    void pos
  }

  private arms(dt: number, s: Doing, gun: Pick<Gun3D, 'at' | 'id'> | null) {
    const { pos, rot } = this, chest = rot[I.chest], pistol = s.gun === 4, busy = s.reload >= 0, aim = s.ads * (1 - this.carry), sprint = this.sprint * (1 - aim) * (busy ? 0.15 : 1), calm = this.calm * (1 - aim), one = this.zip
    const from = (x: number, y: number, z: number) => vec(x, y, z).sub(rest[I.chest]).applyQuaternion(chest).add(pos[I.chest])
    // The gun: at the shoulder and level with the eye to aim, lower and across the body when running, low at ease.
    const face = euler(s.pitch, 0, 0), step = Math.sin(this.phase * 4 * Math.PI) * this.run * 0.016, sway = Math.sin(this.phase * 2 * Math.PI) * this.run
    const pose = euler(mix(mix(-0.1, 0, aim), -0.5, Math.max(sprint, calm * 0.98)), mix(0.07 * (1 - aim), 0.95 + sway * 0.1, sprint) + calm * 0.62, mix(0, 0.22, sprint) + calm * 0.12)
    const swing = s.melee >= 0 ? Math.sin(clamp(s.melee * 1.6) * Math.PI) : 0, swap = s.swap >= 0 ? bump(s.swap) : 0, tend = busy ? Math.min(1, bump(s.reload) * 2.2) : 0
    const g = this.gunRot.copy(face).multiply(pose)
    g.multiply(euler(swing * 0.5 - swap * 0.95 + tend * 0.26 + this.kick.at * 0.5, swing * -0.9, tend * -0.42, q1))
    const mark = gun?.at, eye = vec().subVectors(vec(0, 0, 0), rest[I.head]).add(a1.copy(rest[I.eyeR]).setX(0.03)).applyQuaternion(rot[I.head]).add(pos[I.head])
    const stock = from(pistol ? 0.05 : 0.135, pistol ? 1.36 : 1.355, -0.125), back = pistol ? vec(0, 0.03, 0.34) : vec(0, -0.005, clamp(this.butt, 0.2, 0.34) - 0.015)
    const at = this.gunAt.copy(stock).sub(back.applyQuaternion(g))
    if (mark && aim > 0) at.lerp(a2.set(pistol ? 0 : 0.012, 0, pistol ? -0.5 : 0.055 - this.butt).applyQuaternion(face).add(eye).sub(a1.set(mark.eye.x, mark.eye.y, 0).applyQuaternion(g)), ease(aim))
    at.add(a1.set(0, -0.09 * sprint + step * (1 - aim), 0.02 * sprint)).add(a1.set(0, 0, this.kick.at * 0.9 - swing * 0.3).applyQuaternion(face)).add(a1.set(-0.03 * calm, -0.15 * calm, 0.03 * calm))
    if (one > 0.01) at.lerp(from(0.2, 1.22, -0.3), one)
    if (this.carry > 0.01) at.lerp(from(0.2, 1, 0.1), this.carry)
    const act = MOVES[s.win]?.pose; let up = 0
    for (const n of ['salute', 'high', 'rest'] as const) this.pose[n] = toward(this.pose[n], act === n ? 1 : 0, dt, 7)
    if (this.pose.high > 0.01) {
      // Up, and shaken three times before it stays there.
      const t = this.win.t; up = ease(this.pose.high); g.slerp(euler(1.02, 0.75, -0.1, q1), up)
      at.lerp(from(0.34, 1.86 + Math.sin(clamp((t - 0.3) / 1.7) * Math.PI * 6) * 0.075 + Math.sin(this.breath * 1.55) * 0.004, -0.16), up)
    }
    if (this.pose.rest > 0.01) { up = ease(this.pose.rest); g.slerp(euler(2.2, -0.12, 0.12, q1).premultiply(chest), up); at.lerp(from(0.17, 1.335, -0.27), up) }

    const world = (p: V) => vec().copy(p).applyQuaternion(g).add(at), dir = (x: number, y: number, z: number) => vec(x, y, z).applyQuaternion(g).normalize()
    /** Where the fingers point and where the palm looks, then the wrist: behind the palm, off the surface it lies on. */
    const wrist = (p: V, f: V, n: V, long: number, off: number) => vec().copy(p).addScaledVector(f, -long).addScaledVector(n, -off)
    const fR = dir(-0.16, -0.12, -1), nR = dir(-1, 0.05, 0.16), wR = wrist(world(mark ? a1.copy(mark.grip) : a1.set(0, -0.03, 0.06)), fR, nR, 0.062, 0.03)
    const fL = pistol ? dir(0.5, -0.1, -0.8) : dir(0.62, 0.12, -0.74), nL = pistol ? dir(1, 0.05, 0.6) : dir(0.12, 1, 0.1), hold = pistol ? world(a1.set(-0.012, -0.045, 0.035)) : world(mark ? a1.copy(mark.fore) : a1.set(0, 0, -0.27))
    const wL = wrist(hold, fL, nL, pistol ? 0.075 : 0.088, pistol ? 0.045 : 0.052)
    const poleR = vec(0.62, -1, 0.35).lerp(a1.set(1, -0.55, 0.35), aim * 0.8).applyQuaternion(chest), poleL = vec(-0.55, -1, 0.15).applyQuaternion(chest)
    let gR: Grip = 'trigger', gL: Grip = pistol ? 'over' : 'fore'

    if (busy && mark) {
      // Off the gun with the empty one, down to the belt for a full one, and back.
      const r = s.reload, well = world(a1.copy(mark.well).add(a2.set(-0.01, -0.1, 0))), out = world(a1.copy(mark.well).add(a2.set(-0.02, -0.24, 0.05))), belt = from(-0.2, 1.02, -0.13), k = (a: number, b: number) => ease((r - a) / (b - a))
      const to = r < 0.16 ? vec().copy(hold).lerp(well, k(0.02, 0.15)) : r < 0.28 ? vec().copy(well).lerp(out, k(0.16, 0.28)) : r < 0.45 ? vec().copy(out).lerp(belt, k(0.28, 0.44)) : r < 0.66 ? vec().copy(belt).lerp(out, k(0.47, 0.64)) : r < 0.76 ? vec().copy(out).lerp(well, k(0.66, 0.74)) : vec().copy(well).lerp(hold, k(0.82, 0.97))
      const w = r < 0.82 ? k(0.02, 0.12) : 1 - k(0.84, 0.97); fL.lerp(dir(0.25, 0.75, -0.6), w).normalize(); nL.lerp(dir(0.95, -0.1, 0.1), w).normalize(); wL.copy(wrist(to, fL, nL, 0.09, mix(0.05, 0.035, w))); if (w > 0.5) gL = 'hold'
    }
    if (s.nade >= 0) {
      const k = s.nade, w = Math.min(1, bump(k) * 2.4), hand = k < 0.4 ? from(-0.36, 1.5, 0.22) : from(-0.36, 1.5, 0.22).lerp(from(-0.12, 1.62, -0.55), ease((k - 0.4) / 0.2))
      wL.lerp(hand, w); fL.lerp(a1.set(0, 1, k < 0.45 ? 0.2 : -0.7), w).normalize(); nL.lerp(a1.set(0.3, 0.2, -1), w).normalize(); if (w > 0.4) gL = k < 0.5 ? 'ball' : 'open'
    }
    if (one > 0.01) {
      // One hand on the bar over the head, the other keeps the gun.
      const bar = vec(-0.05, 1.925, -0.06); wL.lerp(bar.addScaledVector(a1.set(0.05, 1, -0.1).normalize(), -0.085), one); fL.lerp(a1.set(0.05, 1, -0.12), one).normalize(); nL.lerp(a1.set(0.1, 0.1, -1), one).normalize(); if (one > 0.5) gL = 'fist'
    }
    if (this.carry > 0.01) {
      // The core sits in the right hand at the hip; the left arm swings free.
      const w = this.carry; wR.lerp(from(0.3, 1.1, -0.2), w); fR.lerp(a1.set(-0.25, 0.1, -1), w).normalize(); nR.lerp(a1.set(-0.2, 1, 0.1), w).normalize()
      wL.lerp(from(-0.3, 1.1 + Math.abs(sway) * 0.06, -0.14 - sway * 0.24), w); fL.lerp(a1.set(0.1, 0.2, -1), w).normalize(); nL.lerp(a1.set(1, 0, 0.1), w).normalize(); if (w > 0.5) { gR = 'ball'; gL = 'hold' }
    }
    if (this.work > 0.01) {
      const w = this.work, tap = Math.sin(this.breath * 11) * 0.012; wL.lerp(a1.set(-0.09, 0.36, -0.46), w); wR.lerp(a1.set(0.1, 0.38 + tap, -0.46), w); fL.lerp(a1.set(0.35, -0.35, -0.9), w).normalize(); fR.lerp(a1.set(-0.35, -0.45, -0.9), w).normalize(); nL.lerp(a1.set(0.5, -0.8, 0), w).normalize(); nR.lerp(a1.set(-0.4, -0.9, 0), w).normalize(); if (w > 0.5) { gL = 'hold'; gR = 'open' }
    }
    // On the winners' stage: a salute, the gun held up high, or laid over the shoulder.
    const { salute, high, rest: laid } = this.pose, k = Math.max(salute, high, laid)
    if (k > 0.01) {
      const side = from(-0.29, 0.94, 0.02), brow = vec(0.088, 0.152, -0.1).applyQuaternion(rot[I.head]).add(pos[I.head])
      // The free hand hangs at the trouser seam, or is a fist at the hip.
      wL.lerp(laid > 0.5 ? from(-0.235, 1.03, 0.0) : side, k); fL.lerp(laid > 0.5 ? a1.set(0.75, -0.35, -0.55) : a1.set(0.05, -1, -0.1), k).normalize(); nL.lerp(laid > 0.5 ? a1.set(0.1, -0.6, 0.8) : a1.set(1, 0, 0.1), k).normalize(); poleL.lerp(a1.set(-1, -0.1, laid > 0.5 ? 0.45 : 0.9), k); gL = laid > 0.5 ? 'fist' : 'hold'
      if (salute > 0.01) {
        fR.lerp(a1.set(-0.62, 0.66, -0.12), salute).normalize(); nR.lerp(a1.set(-0.42, -0.5, -0.62), salute).normalize(); wR.lerp(brow.addScaledVector(fR, -0.19), salute); poleR.lerp(a1.set(1, -0.12, 0.1), salute); if (salute > 0.4) gR = 'flat'
      }
      if (high + laid > 0.01) { fR.copy(dir(-0.16, -0.12, -1)); nR.copy(dir(-1, 0.05, 0.16)); wR.copy(wrist(world(mark ? a1.copy(mark.grip) : a1.set(0, -0.03, 0.06)), fR, nR, 0.062, 0.03)); poleR.lerp(laid > high ? a1.set(0.5, -1, -0.15) : a1.set(1, 0.1, 0.35), k) }
    }
    this.arm('R', wR, fR, nR, poleR, gR); this.arm('L', wL, fL, nL, poleL, gL)
    if (salute > 0.01) this.sling(ease(salute))
  }

  /** One arm: the shoulder helps, elbow and wrist follow, half of the hand's turn is taken by the forearm, and the fingers close. */
  private arm(d: Side, wrist: V, f: V, n: V, pole: V, grip: Grip) {
    const { pos, rot } = this, C = I[`clav${d}`], A = I[`arm${d}`], F = I[`fore${d}`], H = I[`hand${d}`], side = d === 'R' ? 1 : -1, chest = rot[I.chest]
    rot[C].copy(chest); this.hang(A)
    // Reaching far or up brings the shoulder along.
    const local = a4.subVectors(wrist, pos[A]).applyQuaternion(q3.copy(chest).invert()), high = clamp(local.y / 0.5, -0.2, 1), ahead = clamp((-local.z - 0.22) / 0.4, -0.3, 1) - clamp((local.x * side) / 0.5, -0.4, 0.2) * 0.4
    rot[C].multiply(euler(0, side * ahead * 0.3, side * high * 0.42, q3)); this.hang(A)
    this.limb(`arm${d}`, `fore${d}`, `hand${d}`, wrist, pole, LEN.arm, LEN.fore, BACK.arm)
    this.palm(d, f, n)
    const axis = LIMB[`fore${d}`], rel = q3.copy(rot[F]).invert().multiply(rot[H]), t = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z
    let turn = 2 * Math.atan2(t, rel.w); if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI
    rot[F].multiply(q3.setFromAxisAngle(axis, clamp(turn * 0.55, -1.2, 1.2)))
    this.hang(H); this.close(d, grip)
  }
  private palm(d: Side, f: V, n: V) { frame(this.rot[I[`hand${d}`]], HAND[d].f, HAND[d].n, f, n) }
  /** Bends the fingers, a little further toward the grip each frame. */
  private close(d: Side, grip: Grip) {
    const now = this.grips[d], want = GRIPS[grip], H = I[`hand${d}`]
    for (let i = 0; i < 15; i++) now[i] += (want[i] - now[i]) * 0.3
    FINGERS.forEach((_, k) => { let p = H; for (let j = 0; j < 3; j++) { const b = H + 1 + k * 3 + j; this.hang(b); this.rot[b].copy(this.rot[p]).multiply(q3.setFromAxisAngle(HAND[d].bend[k][j], now[k * 3 + j])); p = b } })
  }

  /** The move on the winners' stage: a captured one is played over everything, and then they stand at ease again. The others are held. */
  private celebrate(dt: number, s: Doing) {
    const w = this.win
    if (s.win !== w.move && s.win >= 0) { w.t = 0; w.move = s.win }
    const m = MOVES[w.move] ?? {}, end = m.clip ? long(m.clip) : 0
    w.t += dt; w.k = toward(w.k, s.win >= 0 && w.t < end - 0.25 ? 1 : 0, dt, 9)
    if (w.k < 0.004 || !m.clip) return
    const { pos, rot, show } = this
    read(m.clip, Math.min(w.t, end) * (clip(m.clip).rate ?? 15), false, show)
    const k = ease(w.k), model: Q[] = []
    BODY.forEach((b, i) => {
      const q = new Q(show.q[i * 4], show.q[i * 4 + 1], show.q[i * 4 + 2], show.q[i * 4 + 3]).normalize(), p = PARENT[b], up = p < 0 ? null : model[BODY.indexOf(p)]
      model.push(up ? q.premultiply(up) : q)
    })
    pos[0].lerp(a1.fromArray(show.hips).setY(show.hips[1] + SOLE), k); BODY.forEach((b, i) => { rot[b].slerp(model[i], k) })
    BODY.forEach((b, i) => { if (i) this.hang(b) })
    this.face(0); for (const d of SIDES) this.close(d, m.hands ?? 'open')
    this.sling(k)
  }
  /** The gun hangs across the chest on its strap. */
  private sling(k: number) {
    this.slung = k
    const c = this.rot[I.chest], q = this.gunRot.slerp(euler(-0.95, 0.35, 0.5).premultiply(c), k)
    this.gunAt.lerp(a1.set(0.07, 1.2, -0.2).sub(rest[I.chest]).applyQuaternion(c).add(this.pos[I.chest]).sub(a2.set(0, 0, 0.05).applyQuaternion(q)), k)
  }
}
/** In the order of `WINS` in shared/look.ts. The first is standing easy with the gun in hand. */
const MOVES: { clip?: string; hands?: Grip; pose?: 'salute' | 'high' | 'rest' }[] = [
  {}, { pose: 'salute' }, { clip: 'pump', hands: 'fist' }, { clip: 'arms', hands: 'fist' }, { clip: 'clap', hands: 'flat' }, { clip: 'wave' }, { clip: 'cool' }, { clip: 'stomp', hands: 'fist' }, { clip: 'silly' }, { clip: 'laugh' }, { pose: 'high' }, { pose: 'rest' }, { clip: 'dust', hands: 'flat' },
]
export const ready = moves
