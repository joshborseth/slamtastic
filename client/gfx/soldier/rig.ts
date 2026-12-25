/** How a soldier stands and moves: captured legs and hips under a body that aims, with hands that hold the gun. Worked out each frame from what the rules say the player is doing. */
import * as THREE from 'three'
import type { Gun3D } from '../guns.ts'
import { NAMES, PARENT, REST, type Bone } from './bones.ts'
import { Feet, type Foot, type Going } from './feet.ts'
import { BODY, clip, long, read, track, type Track } from './moves.ts'
import { clamp, ease, mix, ramp } from '../../sums.ts'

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
  /** How far the middle of the body is from the wall they run along, and how high above their feet the edge is they pull themselves onto, or -1. */
  gap: number; ledge: number
}
export const still = (): Doing => ({ forward: 0, side: 0, up: 0, h: 1.8, pitch: 0, ground: true, wall: 0, slide: false, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, jet: false, carry: false, work: false, gun: 0, shot: 9, zip: 0, win: -1, calm: 0, gap: 0.42, ledge: -1 })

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
  /** Round an upright grip under the fore end. */
  post: [0.45, 0.5, 0.4, 0.95, 1.25, 0.75, 1, 1.28, 0.75, 1.05, 1.28, 0.75, 1.1, 1.25, 0.75],
  /** Over the other hand. */
  over: [0.3, 0.3, 0.2, 0.95, 0.95, 0.55, 1, 1, 0.6, 1.05, 1, 0.6, 1.1, 1, 0.6],
  hold: [0.35, 0.4, 0.3, 0.7, 0.75, 0.45, 0.72, 0.78, 0.45, 0.75, 0.8, 0.45, 0.8, 0.8, 0.45],
  ball: [0.3, 0.3, 0.3, 0.45, 0.45, 0.35, 0.42, 0.42, 0.32, 0.45, 0.45, 0.35, 0.55, 0.5, 0.4],
} satisfies Record<string, number[]>
type Grip = keyof typeof GRIPS
type Held = Pick<Gun3D, 'at' | 'id'> & Partial<Pick<Gun3D, 'fist'>>
/** How the left hand holds a gun: under the fore end, round an upright grip, or against an angled one. Where its fingers point and its palm looks, and how far the wrist is behind and off what it holds. */
const LEFT: readonly { f: readonly [number, number, number]; n: readonly [number, number, number]; long: number; off: number; grip: Grip }[] = [
  { f: [0.62, 0.12, -0.74], n: [0.12, 1, 0.1], long: 0.088, off: 0.052, grip: 'fore' }, { f: [0.5, 0.1, -0.86], n: [0.86, 0, 0.5], long: 0.08, off: 0.036, grip: 'post' }, { f: [0.58, 0.3, -0.76], n: [0.18, 0.92, 0.36], long: 0.088, off: 0.054, grip: 'fore' },
]
const LIMB = { armR: dirOf('armR', 'foreR'), foreR: dirOf('foreR', 'handR'), armL: dirOf('armL', 'foreL'), foreL: dirOf('foreL', 'handL'), legR: dirOf('legR', 'shinR'), shinR: dirOf('shinR', 'footR'), legL: dirOf('legL', 'shinL'), shinL: dirOf('shinL', 'footL') }
const LEN = { arm: far('armR', 'foreR'), fore: far('foreR', 'handR'), leg: far('legR', 'shinR'), shin: far('shinR', 'footR') }
/** The lowest the middle of a knee gets above the ground they stand on. */
const KNEE = 0.075
/** Which way elbows and knees point while the arms are held out. */
const BACK = { arm: new V(0, 0, 1), leg: new V(0, 0, -1) }

export const LIMBS = { arm: { back: BACK.arm, dir: LIMB as Record<string, V> }, leg: { back: BACK.leg, dir: LIMB as Record<string, V> } }

/** A weight on a spring: swings after what pushes it, and settles. */
class Spring {
  at = 0; v = 0
  constructor(private stiff: number, private calm: number) {}
  step(dt: number, to = 0) { this.v += ((to - this.at) * this.stiff - this.v * this.calm) * dt; this.at += this.v * dt; return this.at }
}
/** Something the hands do, 0 to 1 through it. Broken off, it fades out from where it was. */
class Act {
  at = 0; k = 0
  step(dt: number, now: number) { if (now >= 0) this.at = now; this.k = toward(this.k, now >= 0 ? 1 : 0, dt, 22) }
  get bump() { return this.k * bump(this.at) }
  /** 1 between b and c, 0 before 0 and after d. */
  hold(b: number, c: number, d: number) { return this.k * ramp(this.at, 0, b) * (1 - ramp(this.at, c, d)) }
}
/** From joint to joint up the back, and on to the middle of the head. */
const BACKBONE = (['hips', 'waist', 'ribs', 'chest', 'neck', 'head'] as const).map((b, i, l) => (i < 5 ? new V().subVectors(rest[I[l[i + 1]]], rest[I[b]]) : new V(0, 0.125, -0.012)))
/** The rules look for the head in a ball round a point this far below the top. The one that is drawn sits a little high in it. */
const CROWN = 0.2, HIGH = 0.065

/** The captured turn of one joint against the one it hangs on. */
const own = (t: Track, i: number, out: Q) => out.set(t.q[i * 4], t.q[i * 4 + 1], t.q[i * 4 + 2], t.q[i * 4 + 3]).normalize()
const BONE = Object.fromEntries(SIDES.map(d => [d, { thigh: new V().subVectors(rest[I[`shin${d}`]], rest[I[`leg${d}`]]), shin: new V().subVectors(rest[I[`foot${d}`]], rest[I[`shin${d}`]]) }])) as Record<Side, { thigh: V; shin: V }>

export class Rig {
  readonly pos = rest.map(p => p.clone()); readonly rot = rest.map(() => new Q())
  readonly gunAt = new V(); readonly gunRot = new Q()
  /** Where the soldier stands in the world, so that feet can stay where they are. */
  readonly home = new V(); yaw = 0
  readonly feet = new Feet()
  /** Goes up by one each time a foot comes down. */
  get steps() { return this.feet.steps }
  /** Where the legs are in their stride, in radians: a foot comes down at every whole half turn. */
  get beat() { return (this.feet.phase - this.feet.comes) * 2 * Math.PI }
  /** Which way the knife points while they strike. */
  readonly blade = new V(0, 0, -1)
  /** 0 to 1: the gun hangs on its strap. */
  slung = 0
  /** How far behind the hand the gun ends: that end goes to the shoulder. */
  butt = 0.25
  private run = 0; private turned = 0; private air = 0; private low = 0; private down = 0; private roll = 0; private jet = 0; private carry = 0; private sprint = 0; private zip = 0; private climb = 0; private edge = 0; private work = 0; private calm = 0; private way = 1
  private go = new THREE.Vector2(); private vel = new V(); private push = new THREE.Vector2(); private breath = Math.random() * 9; private fell = 0; private look = { yaw: 0, pitch: 0, next: 0, ty: 0, tp: 0 }; private blink = { at: Math.random() * 4, k: 0 }
  private dip = new Spring(160, 17); private bow = new Spring(150, 13); private twist = new Spring(140, 13); private tilt = new Spring(150, 13); private kick = new Spring(420, 26); private nod = new Spring(260, 17); private cant = new Spring(260, 17)
  private reload = new Act(); private strike = new Act(); private toss = new Act(); private swap = new Act(); private gunNow = -1; private slip = new V(); private held = new V(); private left = new V(); private slipL = new V()
  private win = { move: -1, t: 0, k: 0 }; private show = track(); private pose = { salute: 0, high: 0, rest: 0 }; private grips = { R: new Float32Array(15), L: new Float32Array(15) }
  private bent: Partial<Record<Bone, { pole: V; mid: V; end: V }>> = {}; private dt = 0; private shotBefore = 9; private fresh = true; private sink = 0; private rise = 0; private high = 0; private stood = 0; private gap = 0.42; private posture = { hips: 0, chest: 0, blade: 0, x: 0, z: 0 }
  private going: Going = { home: this.home, yaw: 0, speed: this.vel, low: 0, calm: 0, hips: new V(), heading: 0, way: 1, wall: 0 }

  /** Forgets how it got here: for jumps in time and place. */
  reset() { this.fresh = true; this.feet.reset() }
  /** Something struck the body: `from` is the way it flew and `at` where it hit, both seen from the soldier. What was hit goes with it: a shoulder is turned back, the head snaps away, a leg gives. */
  flinch(at: V, from: V, force: number) {
    const y = at.y / (1 - 0.38 * this.low), k = force / (1 + 2.5 * (Math.abs(this.bow.at) + Math.abs(this.twist.at) + Math.abs(this.tilt.at)))
    const head = y > 1.42, leg = y < 0.8, body = k * (head ? 0.45 : leg ? 0.4 : 1), up = leg ? -0.6 : clamp((y - 0.95) / 0.3, -0.5, 1)
    this.bow.v += from.z * 12 * up * body; this.tilt.v -= from.x * 12 * up * body
    this.twist.v += clamp(at.z * from.x - at.x * from.z, -0.22, 0.22) * 75 * body; this.dip.v -= (leg ? 2.4 : 0.6) * k
    if (head) { this.nod.v += from.z * 20 * k; this.cant.v -= from.x * 20 * k }
    if (leg) this.tilt.v -= Math.sign(at.x) * 3.5 * k
  }

  /** Puts a joint where its parent holds it. */
  private hang(c: number) { const p = PARENT[c]; this.pos[c].subVectors(rest[c], rest[p]).applyQuaternion(this.rot[p]).add(this.pos[p]) }
  private limb(a: Bone, b: Bone, c: Bone, target: V, pole: V, l1: number, l2: number, back: V, least = -9) {
    const S = this.pos[I[a]], d = a4.subVectors(target, S), dist = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), dir = vec().copy(d).normalize(), mid = this.pos[I[b]], end = this.pos[I[c]]
    const k = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = vec().copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), bent = this.bent[a]
    // An elbow or a knee turns round its limb no faster than it can, so it never flips over when the pole comes near the limb itself.
    if (bent && !this.fresh) {
      const was = bent.pole; was.addScaledVector(dir, -was.dot(dir)).normalize(); const over = a2.crossVectors(dir, was), by = 16 * this.dt, turn = clamp(Math.atan2(over.dot(p), was.dot(p)), -by, by)
      p.copy(was.multiplyScalar(Math.cos(turn)).addScaledVector(over, Math.sin(turn)))
    }
    // A knee that would be in the ground turns out until it lies on it.
    const drop = (least - S.y - dir.y * k) / Math.max(h, 0.001)
    if (p.y < drop) {
      const o = a2.crossVectors(dir, p), top = Math.atan2(o.y, p.y), most = Math.acos(clamp(drop / Math.max(Math.hypot(o.y, p.y), 0.001), -1, 1)), turn = top - Math.sign(top) * most
      p.multiplyScalar(Math.cos(turn)).addScaledVector(o, Math.sin(turn))
    }
    mid.copy(dir).multiplyScalar(k).addScaledVector(p, h); end.copy(dir).multiplyScalar(dist)
    if (!bent) this.bent[a] = { pole: p.clone(), mid: mid.clone(), end: end.clone() }
    else {
      bent.pole.copy(p)
      // Nor does the upper part swing faster than that when hand or foot come close by its root. They are late then.
      const quick = 26 * this.dt, m = mid.distanceTo(bent.mid) / (quick * l1), e = end.distanceTo(bent.end) / (quick * (l1 + l2))
      if ((m > 1 || e > 1) && !this.fresh) {
        if (m > 1) mid.lerpVectors(bent.mid, mid, 1 / m).setLength(l1)
        if (e > 1) end.lerpVectors(bent.end, end, 1 / e)
        end.sub(mid).setLength(l2).add(mid); p.copy(mid).addScaledVector(end, -mid.dot(end) / end.lengthSq()).normalize()
      }
      bent.mid.copy(mid); bent.end.copy(end)
    }
    mid.add(S); end.add(S)
    frame(this.rot[I[a]], LIMB[a as 'armR'], back, vec().subVectors(mid, S), p)
    frame(this.rot[I[b]], LIMB[b as 'foreR'], back, vec().subVectors(end, mid), p)
  }

  update(dt: number, s: Doing, gun: Held | null) {
    afresh()
    if (this.fresh) dt = Math.max(dt, 0.0001)
    this.dt = dt
    // What the body feels follows what it is told, each at its own pace.
    const quick = this.fresh ? 1e9 : 1, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), { vel, go, push, feet, going: g } = this
    vel.x = toward(vel.x, s.side * cos - s.forward * sin, dt, 15 * quick); vel.z = toward(vel.z, -s.side * sin - s.forward * cos, dt, 15 * quick); vel.y = s.wall ? s.up : 0
    go.x = vel.x * cos - vel.z * sin; go.y = -vel.x * sin - vel.z * cos
    push.x = toward(push.x, clamp((s.side - go.x) / 3, -1, 1), dt, 9); push.y = toward(push.y, clamp((s.forward - go.y) / 3, -1, 1), dt, 9)
    const speed = go.length(), feetOn = s.ground || s.wall > 0
    this.run = toward(this.run, feetOn ? clamp(speed / 1.3) : 0, dt, 13 * quick); this.air = toward(this.air, feetOn ? 0 : 1, dt, 12 * quick); this.low = toward(this.low, clamp((1.8 - s.h) / 0.62), dt, 24 * quick); this.down = toward(this.down, s.slide ? 1 : 0, dt, 13 * quick)
    this.jet = toward(this.jet, s.jet ? 1 : 0, dt, 9 * quick); this.roll = toward(this.roll, s.wall === 2 ? 0.3 : s.wall === 1 ? -0.3 : 0, dt, 9 * quick); this.carry = toward(this.carry, s.carry ? 1 : 0, dt, 12 * quick); this.sprint = toward(this.sprint, s.sprint, dt, 12 * quick)
    this.zip = toward(this.zip, s.zip, dt, 12 * quick); this.climb = toward(this.climb, s.ledge >= 0 ? 1 : 0, dt, (s.ledge >= 0 ? 24 : 13) * quick); if (s.ledge >= 0) this.edge = s.ledge; this.work = toward(this.work, s.work ? 1 : 0, dt, 9 * quick); this.calm = toward(this.calm, s.win >= 0 ? 1 : s.calm, dt, 6 * quick)
    if (s.ground && this.fell < -2) this.dip.v += this.fell * 0.2
    this.fell = s.ground ? 0 : s.up
    if (s.shot < this.shotBefore) this.kick.v += s.gun === 2 || s.gun === 5 ? 1.7 : s.gun === 4 ? 1.1 : 0.75
    this.shotBefore = s.shot
    for (const sp of [this.dip, this.bow, this.twist, this.tilt, this.kick, this.nod, this.cant]) sp.step(Math.min(dt, 0.03))
    this.reload.step(dt, s.reload); this.strike.step(dt, s.melee); this.toss.step(dt, s.nade); this.swap.step(dt, s.swap)
    // Stairs lift the body all at once. It takes a moment to follow.
    const step = this.home.y - this.high; this.high = this.home.y; this.rise = !this.fresh && this.stood > 0.06 && Math.abs(step) > 4.5 * dt ? clamp(this.rise - step, -0.32, 0.32) : this.rise * Math.exp(-dt * 18); this.stood = s.ground ? this.stood + dt : 0
    this.breath += dt; this.slung = 0

    // Going back, the legs face the other way and run in reverse.
    let want = speed > 0.4 ? Math.atan2(-go.x, go.y) : 0
    if (s.wall) this.way = 1; else if (Math.abs(want) > (this.way > 0 ? 1.95 : 1.4)) this.way = -1; else this.way = 1
    if (this.way < 0) want -= Math.sign(want) * Math.PI
    this.turned = toward(this.turned, want * (s.slide || !feetOn || s.wall ? 0 : 1), dt, 12 * quick)
    g.yaw = this.yaw; g.low = this.low; g.calm = this.calm; g.heading = this.turned * 0.62; g.way = this.way; this.gap = toward(this.gap, s.gap, dt, 14 * quick); g.wall = s.wall === 1 ? -this.gap : s.wall === 2 ? this.gap : 0
    const walks = feetOn && !s.slide && !s.zip
    if (this.fresh) this.torso(dt, s)
    if (walks) feet.walk(dt, g)
    this.torso(dt, s)
    this.legs(dt, s, walks)
    this.arms(dt, s, gun)
    this.celebrate(dt, s); this.fresh = false
  }

  /** Moves the posture toward another one: how far hips and chest lean back, how far the chest is turned from where the gun points, and where the head is. */
  private lean(k: number, hips: number, chest: number, blade: number, x: number, z: number) { const p = this.posture; p.hips += (hips - p.hips) * k; p.chest += (chest - p.chest) * k; p.blade += (blade - p.blade) * k; p.x += (x - p.x) * k; p.z += (z - p.z) * k }
  private torso(dt: number, s: Doing) {
    const { pos, rot, posture: p, down, zip, go, push } = this, t = this.feet.now, c = this.low * (1 - down), run = this.run * (1 - down), air = this.air * (1 - zip), breath = Math.sin(this.breath * 1.55), still = 1 - run, aim = s.ads * (1 - this.carry), wall = Math.abs(this.roll) / 0.3
    const swing = Math.sin(this.feet.phase * 2 * Math.PI), fast = clamp((go.length() - 2.5) / 4.5), ahead = Math.cos(this.turned) * this.way
    this.lean(1, -0.03, -0.1, -0.4, 0, -0.045); this.lean(aim, -0.05, -0.17, -0.28, 0.005, -0.055)
    this.lean(run, -0.08 - 0.06 * fast * ahead, -0.13 - 0.13 * fast * Math.max(-0.3, ahead), mix(-0.3, -0.24, aim), 0, -0.055); this.lean(this.sprint * run, -0.22, -0.44, -0.26, 0, -0.085)
    this.lean(air, -0.04, -0.14, -0.3, 0, -0.05); this.lean(this.jet * air, -0.2, -0.3, -0.24, 0, -0.07); this.lean(zip, 0, -0.04, -0.16, 0, -0.03); this.lean(wall, -0.06, -0.2, -0.2, 0, -0.06)
    this.lean(this.climb, -0.2, -0.36, -0.1, 0, -0.08); this.lean(this.carry, p.hips, p.chest, -0.12, p.x, p.z); this.lean(this.work, -0.3, -0.72, -0.08, 0, -0.08)
    this.lean(c, mix(-0.08, -0.46, run), mix(-0.56, -0.84, run), -0.24, 0, -0.085); this.lean(down, 0.2, -0.3, -0.1, 0, 0)
    this.lean(this.strike.hold(0.14, 0.45, 0.95), -0.14, -0.34, -0.8, 0, -0.08); this.lean(this.toss.hold(0.16, 0.45, 0.95), -0.12, -0.3, -0.85, 0, -0.075)
    const side = -push.x * 0.14 - go.x * 0.008 * run + this.roll, start = -push.y * 0.16 * (1 - c), twist = swing * (-0.1 - this.sprint * 0.14) * run * fast * this.way * (1 - 0.6 * c)
    // Hips turn part of the way toward where the legs go; the chest turns back and aims.
    q3.set(t.q[0], t.q[1], t.q[2], t.q[3]).normalize()
    euler(p.hips + start * 0.5, this.turned * 0.55 * run - 0.3 * still * (1 - zip) * (1 - down) + down * 0.3, side, rot[0]).multiply(q2.identity().slerp(q3, run * 0.75 * (1 - c * 0.5)))
    const chest = euler(p.chest + start + s.pitch * mix(0.45, 0.25, Math.max(c, down)) + breath * 0.012 * still, (p.blade + Math.max(0, this.turned) * 0.2 * run) * (1 - this.calm * 0.55) + twist, side * 1.2 - aim * 0.02, rot[I.chest])
    rot[I.waist].copy(rot[0]).slerp(chest, 0.36); rot[I.ribs].copy(rot[0]).slerp(chest, 0.72)
    // The head looks where the gun looks, and comes to the stock to aim. At ease it looks about.
    const l = this.look
    if ((l.next -= dt) < 0) { l.next = 1.2 + Math.random() * 3.2; l.ty = (Math.random() - 0.5) * 0.9; l.tp = (Math.random() - 0.5) * 0.22 }
    l.yaw = toward(l.yaw, l.ty * this.calm, dt, 4); l.pitch = toward(l.pitch, l.tp * this.calm, dt, 4)
    const tuck = aim * (s.gun === 4 ? 0.3 : 1) * (1 - zip)
    euler(s.pitch * 0.82 - 0.03 - tuck * 0.1 + down * 0.06 + l.pitch - this.reload.bump * 0.3, l.yaw - tuck * 0.05, -tuck * 0.2 + side * 0.35, rot[I.head]); rot[I.neck].copy(chest).slerp(rot[I.head], 0.55)
    // The head is where the rules look for it. Whatever the back does, the hips make up for it.
    const up = a1.set(0, 0, 0); for (let i = 0; i < 6; i++) up.add(a2.copy(BACKBONE[i]).applyQuaternion(rot[i]))
    const free = 1 - this.calm, bob = (t.hips[1] - 0.86) * run, low = clamp((1.8 - s.h) / 0.15), own = mix(0.872, t.hips[1] - 0.012, run), height = Math.max(0.2, mix(own, s.h - CROWN + HIGH - up.y + bob * 0.5, low))
    pos[0].set(mix(0.012, p.x - up.x, free), Math.min(height, 0.9) + breath * 0.0022 * still + this.dip.at * (1 - 0.4 * c) - this.sink + this.rise + SOLE, mix(0.015, p.z - up.z, free))
    this.going.hips.copy(pos[0])
    // What strikes the body and what the gun gives back come on top.
    const bow = this.bow.at + this.kick.at * 0.12, tw = this.twist.at, tilt = this.tilt.at
    if (Math.abs(bow) + Math.abs(tw) + Math.abs(tilt) > 1e-4) { const all = euler(bow, tw, tilt); chest.premultiply(all); rot[I.ribs].premultiply(quat().slerp(all, 0.7)); rot[I.waist].premultiply(quat().slerp(all, 0.35)); rot[I.head].premultiply(quat().slerp(all, 0.6)); rot[I.neck].premultiply(quat().slerp(all, 0.8)) }
    if (Math.abs(this.nod.at) + Math.abs(this.cant.at) > 1e-4) { const all = euler(this.nod.at, 0, this.cant.at); rot[I.head].premultiply(all); rot[I.neck].premultiply(quat().slerp(all, 0.5)) }
    for (const b of ['waist', 'ribs', 'chest', 'neck', 'head', 'clavR', 'clavL', 'legR', 'legL'] as const) this.hang(I[b])
    this.face(dt)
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

  private legs(dt: number, s: Doing, walks: boolean) {
    const { pos, rot, feet, zip, down, jet, low } = this, t = feet.now, w = feet.walks, hips = pos[0], g = this.going, on = 1 - this.air
    let short = 0
    for (const d of SIDES) {
      const right = d === 'R', side = right ? 1 : -1, f: Foot = feet[d], F = I[`foot${d}`], T = I[`toe${d}`], hip = pos[I[`leg${d}`]]
      // Knees go over the toes. In a stride they go where the captured ones went, and kneeling the right one goes down.
      const knee = vec(side * 0.2, 0.1, -1).lerp(right ? a2.set(0.4, -0.4, -1) : a2.set(-0.22, 0.6, -1), low).normalize()
      if (w > 0.01) {
        const h = own(t, 0, quat()), l = quat().copy(h).multiply(own(t, right ? 14 : 18, q1)), k = vec().copy(BONE[d].thigh).applyQuaternion(l), e = vec().copy(BONE[d].shin).applyQuaternion(quat().copy(l).multiply(own(t, right ? 15 : 19, q1)))
        k.sub(e).normalize().applyAxisAngle(Y, g.heading); if (g.wall) k.add(a2.set(-Math.sign(g.wall) * 0.45, 0.35, -0.3)); knee.lerp(k, w).normalize()
      }
      if (down > 0.01) knee.lerp(right ? a2.set(0.95, 0.55, -0.7) : a2.set(-0.15, 1, -0.4), down).normalize()
      if (!walks) {
        // In the air one leg leads and one trails, the more the faster it goes up. The jets let both hang back.
        const rise = clamp(s.up / 6, -1, 1), a = right ? vec(0.12, 0.29 + rise * 0.13, -0.2 - rise * 0.08) : vec(-0.11, 0.2 + rise * 0.08, 0.25 + rise * 0.1), q = euler(right ? -0.3 - rise * 0.1 : -0.65 - rise * 0.35, side * -0.12, 0)
        a.lerp(a2.set(side * 0.12, right ? 0.24 : 0.14, right ? 0.24 : 0.36), jet); q.slerp(euler(-0.95, 0, 0, q1), jet)
        if (zip > 0.01) { const sway = Math.sin(this.breath * 2.1 + side) * 0.05; a.lerp(a2.set(side * 0.1, right ? 0.24 : 0.14, (right ? 0.18 : 0.34) + sway), zip); q.slerp(euler(right ? -0.5 : -0.75, 0, 0, q1), zip) }
        // Pulling up onto a ledge: the left knee comes up to the edge, the right foot pushes off below.
        if (this.climb > 0.01) { a.lerp(right ? a2.set(0.12, 0.07, 0.1) : a2.set(-0.13, clamp(this.edge - 0.42, 0.12, 0.62), -0.28), this.climb); q.slerp(euler(right ? -0.7 : -0.15, 0, 0, q1), this.climb) }
        a.x += hips.x; a.z += hips.z * 0.8
        // Sliding: one leg ahead, the other folded under.
        if (down > 0.01) { a.lerp(right ? a2.set(0.2, 0.15, hips.z - 0.16) : a2.set(-0.07, 0.13, hips.z - 0.72), down); q.slerp(right ? euler(-0.1, -0.85, -0.6, q1) : euler(0.6, 0.08, 0, q1), down) }
        feet.hang(f, dt, g, a, q, s.slide ? 26 : 11)
      }
      this.limb(`leg${d}`, `shin${d}`, `foot${d}`, feet.ankle(f, hip, vec()), knee, LEN.leg, LEN.shin, BACK.leg, s.ground ? KNEE : -9)
      rot[F].copy(f.rot); this.hang(T); rot[T].copy(rot[F]).multiply(f.toes); if (f.down) short = Math.max(short, f.short)
    }
    // Where one foot stands lower than the other, the hips come down to it.
    this.sink = toward(this.sink, clamp(short * on * (1 - w * 0.5), 0, 0.2), dt, 14)
  }

  private arms(dt: number, s: Doing, gun: Held | null) {
    const { pos, rot } = this, chest = rot[I.chest], pistol = s.gun === 4, tend = Math.min(1, this.reload.bump * 2.2), throws = this.toss.hold(0.1, 0.45, 0.95), cut = this.strike.hold(0.12, 0.42, 0.95), swap = this.swap.bump, aim = s.ads * (1 - this.carry), sprint = this.sprint * (1 - aim) * (1 - 0.85 * this.reload.k), calm = this.calm * (1 - aim), one = this.zip
    const from = (x: number, y: number, z: number) => vec(x, y, z).sub(rest[I.chest]).applyQuaternion(chest).add(pos[I.chest])
    // The gun: at the shoulder and level with the eye to aim, lower and across the body when running, low at ease.
    const face = euler(s.pitch, 0, 0), step = Math.sin(this.feet.phase * 4 * Math.PI) * this.run * 0.016, sway = Math.sin(this.feet.phase * 2 * Math.PI) * this.run
    const pose = euler(-0.5 * Math.max(sprint, calm * 0.98), (0.95 + sway * 0.1) * sprint + calm * 0.62, mix(0, 0.22, sprint) + calm * 0.12)
    const g = this.gunRot.copy(face).multiply(pose)
    g.multiply(euler(cut * 0.45 - throws * 0.35 - swap * 0.95 + tend * 0.26 + this.kick.at * 0.5, cut * -0.6, tend * -0.42 + cut * -0.3, q1))
    const mark = gun?.at, eye = vec().subVectors(vec(0, 0, 0), rest[I.head]).add(a1.copy(rest[I.eyeR]).setX(0.03)).applyQuaternion(rot[I.head]).add(pos[I.head])
    const stock = from(pistol ? 0.05 : 0.135, pistol ? 1.36 : 1.355, -0.125), back = pistol ? vec(0, 0.03, 0.34) : vec(0, -0.005, clamp(this.butt, 0.2, 0.34) - 0.015)
    const at = this.gunAt.copy(stock).sub(back.applyQuaternion(g))
    if (mark && aim > 0) at.lerp(a2.set(pistol ? 0 : 0.012, 0, pistol ? -0.5 : 0.055 - this.butt).applyQuaternion(face).add(eye).sub(a1.set(mark.eye.x, mark.eye.y, 0).applyQuaternion(g)), ease(aim))
    at.add(a1.set(0, -0.09 * sprint + step * (1 - aim), 0.02 * sprint)).add(a1.set(0.05 * cut, -0.1 * cut, this.kick.at * 0.9 + cut * 0.1).applyQuaternion(face)).add(a1.set(-0.03 * calm, -0.15 * calm, 0.03 * calm))
    if (one > 0.01) at.lerp(from(0.2, 1.22, -0.3), one)
    if (this.climb > 0.01) { g.slerp(euler(0.95, 0.3, -0.2, q1), this.climb); at.lerp(from(0.23, 1.3, -0.2), this.climb) }
    if (this.carry > 0.01) at.lerp(from(0.2, 1, 0.1), this.carry)
    const act = MOVES[s.win]?.pose; let up = 0
    for (const n of ['salute', 'high', 'rest'] as const) this.pose[n] = toward(this.pose[n], act === n ? 1 : 0, dt, 7)
    if (this.pose.high > 0.01) {
      // Up, and shaken three times before it stays there.
      const t = this.win.t; up = ease(this.pose.high); g.slerp(euler(1.02, 0.75, -0.1, q1), up)
      at.lerp(from(0.34, 1.86 + Math.sin(clamp((t - 0.3) / 1.7) * Math.PI * 6) * 0.075 + Math.sin(this.breath * 1.55) * 0.004, -0.16), up)
    }
    if (this.pose.rest > 0.01) { up = ease(this.pose.rest); g.slerp(euler(2.2, -0.12, 0.12, q1).premultiply(chest), up); at.lerp(from(0.17, 1.335, -0.27), up) }

    // Another gun in the hands: they go from where they held the last one to where they hold this.
    const { slip, held } = this, grip = mark ? a1.copy(mark.grip).applyQuaternion(g).add(at) : a1.copy(at)
    const other = s.gun !== this.gunNow && !this.fresh; this.gunNow = s.gun; if (other) { slip.subVectors(held, grip).clampLength(0, 0.4) }
    at.add(slip.multiplyScalar(Math.exp(-dt * 16))); held.copy(grip).add(slip)
    const world = (p: V) => vec().copy(p).applyQuaternion(g).add(at), dir = (x: number, y: number, z: number) => vec(x, y, z).applyQuaternion(g).normalize()
    /** Where the fingers point and where the palm looks, then the wrist: behind the palm, off the surface it lies on. */
    const wrist = (p: V, f: V, n: V, long: number, off: number) => vec().copy(p).addScaledVector(f, -long).addScaledVector(n, -off)
    const fR = dir(-0.16, -0.12, -1), nR = dir(-1, 0.05, 0.16), wR = wrist(world(mark ? a1.copy(mark.grip) : a1.set(0, -0.03, 0.06)), fR, nR, 0.062, 0.03)
    const way = LEFT[gun?.fist ?? 0], fL = pistol ? dir(0.5, -0.1, -0.8) : dir(...way.f), nL = pistol ? dir(1, 0.05, 0.6) : dir(...way.n), hold = pistol ? world(a1.set(-0.012, -0.045, 0.035)) : world(mark ? a1.copy(mark.fore) : a1.set(0, 0, -0.27))
    const wL = wrist(hold, fL, nL, pistol ? 0.075 : way.long, pistol ? 0.045 : way.off)
    const poleR = vec(0.62, -1, 0.35).lerp(a1.set(1, -0.55, 0.35), aim * 0.8).applyQuaternion(chest), poleL = vec(-0.55, -1, 0.15).applyQuaternion(chest)
    let gR: Grip = 'trigger', gL: Grip = pistol ? 'over' : way.grip

    if (this.reload.k > 0.01 && mark) {
      // Off the gun with the empty one, down to the belt for a full one, and back.
      const r = this.reload.at, well = world(a1.copy(mark.well).add(a2.set(-0.01, -0.1, 0))), out = world(a1.copy(mark.well).add(a2.set(-0.02, -0.24, 0.05))), belt = from(-0.2, 1.02, -0.13), k = (a: number, b: number) => ease((r - a) / (b - a))
      const to = r < 0.16 ? vec().copy(hold).lerp(well, k(0.02, 0.15)) : r < 0.28 ? vec().copy(well).lerp(out, k(0.16, 0.28)) : r < 0.45 ? vec().copy(out).lerp(belt, k(0.28, 0.44)) : r < 0.66 ? vec().copy(belt).lerp(out, k(0.47, 0.64)) : r < 0.76 ? vec().copy(out).lerp(well, k(0.66, 0.74)) : vec().copy(well).lerp(hold, k(0.82, 0.97))
      const w = (r < 0.82 ? k(0.02, 0.12) : 1 - k(0.84, 0.97)) * this.reload.k; fL.lerp(dir(0.25, 0.75, -0.6), w).normalize(); nL.lerp(dir(0.95, -0.1, 0.1), w).normalize(); wL.lerp(wrist(to, fL, nL, 0.09, mix(0.05, 0.035, w)), this.reload.k); if (w > 0.5) gL = 'hold'
    }
    if (throws > 0.01) {
      // The rules let go of it at once: the arm is up and over before anyone looks, and follows through.
      const w = ramp(this.toss.at, 0.08, 0.4); wL.lerp(a1.set(mix(-0.27, 0.06, w), mix(0.2, -0.24, w), mix(-0.2, -0.58, w)).applyQuaternion(face).add(eye), throws)
      fL.lerp(a1.set(0.1, mix(1, -0.35, w), -0.6), throws).normalize(); nL.lerp(a1.set(0.3, mix(0.1, -1, w), mix(-1, -0.2, w)), throws).normalize(); poleL.lerp(a1.set(-1, -0.2, 0.2), throws); if (throws > 0.4) gL = 'open'
    }
    if (cut > 0.01) {
      // The blade goes across from the left, as far out as the arm goes.
      const w = ramp(this.strike.at, 0.02, 0.32); wL.lerp(a1.set(mix(-0.42, 0.14, w), mix(0.04, -0.16, w), mix(-0.42, -0.62, w)).applyQuaternion(face).add(eye), cut)
      fL.lerp(a1.set(mix(-0.2, 0.5, w), 0.05, -1).applyQuaternion(face), cut).normalize(); nL.lerp(a1.set(1, -0.25, mix(-0.1, 0.4, w)).applyQuaternion(face), cut).normalize(); poleL.lerp(a1.set(-1, -0.5, 0.2), cut); if (cut > 0.4) gL = 'fist'
      this.blade.set(mix(-0.35, 0.75, w), 0.55, -0.75).applyQuaternion(face).normalize()
    }
    if (this.climb > 0.01) {
      // The free hand lies on the edge and pushes down.
      const w = this.climb; wL.lerp(a1.set(-0.24, this.edge + 0.07, -0.36), w); fL.lerp(a1.set(0.25, -0.2, -1), w).normalize(); nL.lerp(a1.set(0, -1, 0.2), w).normalize(); poleL.lerp(a1.set(-0.9, 0.5, 0.6), w); if (w > 0.5) gL = 'flat'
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
    if (other) this.slipL.subVectors(this.left, wL).clampLength(0, 0.5)
    this.left.copy(wL.add(this.slipL.multiplyScalar(Math.exp(-dt * 16))))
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
export { ready } from './feet.ts'
