/** How a soldier stands and moves: captured legs and hips under a body that aims, with hands that hold the gun. Worked out each frame from what the rules say the player is doing. */
import * as THREE from 'three'
import type { Gun3D } from '../guns.ts'
import type { Guard } from './guard.ts'
import type { Thing } from './held.ts'
import { NAMES, PARENT, REST, type Bone } from './bones.ts'
import { Feet, ready as walks, SOLE, type Foot, type Going } from './feet.ts'
import { BODY, clip, long, LOOPS, read, track, type Track } from './moves.ts'
import { clamp, ease, mix, ramp } from '../../sums.ts'
import { BENNY } from '../../../shared/layout.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
export const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Bone, number>
export const rest = REST.map(p => new V(...p)), COUNT = NAMES.length
export const Y = new V(0, 1, 0), Z = new V(0, 0, 1), X = new V(1, 0, 0)
const toward = (a: number, b: number, dt: number, speed: number) => a + (b - a) * (1 - Math.exp(-dt * speed)), bump = (t: number) => Math.sin(clamp(t) * Math.PI)

/** What the pose depends on. Speeds are in metres a second, seen from the soldier. */
export type Doing = {
  forward: number; side: number; up: number; h: number; pitch: number; ground: boolean; slide: boolean; ads: number; sprint: number
  /** 0 to 1 through a reload, a melee, a throw or a swap. -1 when not doing it. */
  reload: number; melee: number; nade: number; swap: number
  carry: boolean; work: boolean; gun: number; shot: number
  /** At a run at full tilt, dazed by a stun, and with a grenade burning in the hand. */
  flat: boolean; stun: boolean; cook: boolean
  /** What `nade` is about: a tactical instead of a lethal, and whether that is the needle. */
  tac: boolean; stim: boolean
  /** `work` ends a bomb instead of arming it. */
  cut: boolean
  /** Which of `WINS` is playing, or -1. */
  win: number
  /** 0 to 1: at ease, gun low, looking about. For the menu and the winners' stage. */
  calm: number
  /** How high above their feet the edge is they pull themselves onto, or -1. */
  ledge: number
}
export const still = (): Doing => ({ forward: 0, side: 0, up: 0, h: 1.8, pitch: 0, ground: true, slide: false, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, carry: false, work: false, gun: 0, shot: 9, flat: false, stun: false, cook: false, tac: false, stim: false, cut: false, win: -1, calm: 0, ledge: -1 })

// Working a body out takes a hundred vectors a frame. They are lent from here and all taken back by `afresh`, so that nothing is left for the garbage collector.
const vecs: V[] = [], quats: Q[] = []; let lentV = 0, lentQ = 0
export const vec = (x = 0, y = 0, z = 0) => (vecs[lentV++] ??= new V()).set(x, y, z), quat = () => (quats[lentQ++] ??= new Q()).identity()
export const afresh = () => { lentV = lentQ = 0 }
const m1 = new THREE.Matrix4(), a1 = new V(), a2 = new V(), a3 = new V(), a4 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), e1 = new THREE.Euler()
const euler = (x: number, y: number, z: number, out = quat()) => out.setFromEuler(e1.set(x, y, z, 'YXZ'))
const basis = (x: V, y: V, q: Q) => { a1.copy(x).normalize(); a3.crossVectors(a1, y).normalize(); a2.crossVectors(a3, a1); return q.setFromRotationMatrix(m1.makeBasis(a1, a2, a3)) }
/** The turn that brings one pair of directions onto another. The first of each pair is met exactly. */
export function frame(out: Q, d: V, p: V, D: V, P: V) {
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
  /** The first finger out, the others closed. */
  point: [0.5, 0.7, 0.6, 0, 0.03, 0, 1.3, 1.55, 1, 1.35, 1.55, 1, 1.35, 1.5, 1],
  /** Round a pistol grip, the first finger along the trigger. */
  trigger: [0.45, 0.45, 0.35, 0.42, 0.62, 0.4, 1, 1.25, 0.75, 1.08, 1.28, 0.75, 1.15, 1.25, 0.75],
  /** Under a handguard, up both sides. */
  fore: [0.1, 0.25, 0.2, 0.62, 0.9, 0.55, 0.68, 0.95, 0.55, 0.74, 0.95, 0.55, 0.82, 0.92, 0.55],
  /** Round a handguard from its lower left edge, the thumb along its side: for a wide one, and how much more for a thin one. */
  guard: [0.75, 0.3, 0.15, 0.5, 0.75, 0.6, 0.55, 0.8, 0.6, 0.6, 0.82, 0.6, 0.66, 0.84, 0.6],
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
  { f: [0.66, -0.22, -0.72], n: [0.52, 0.84, 0.16], long: 0.07, off: 0.03, grip: 'guard' }, { f: [0.5, 0.1, -0.86], n: [0.86, 0, 0.5], long: 0.08, off: 0.036, grip: 'post' }, { f: [0.58, 0.3, -0.76], n: [0.18, 0.92, 0.36], long: 0.088, off: 0.054, grip: 'fore' },
]
const LIMB = { armR: dirOf('armR', 'foreR'), foreR: dirOf('foreR', 'handR'), armL: dirOf('armL', 'foreL'), foreL: dirOf('foreL', 'handL'), legR: dirOf('legR', 'shinR'), shinR: dirOf('shinR', 'footR'), legL: dirOf('legL', 'shinL'), shinL: dirOf('shinL', 'footL') }
const LEN = { arm: far('armR', 'foreR'), fore: far('foreR', 'handR'), leg: far('legR', 'shinR'), shin: far('shinR', 'footR') }
/** How much of its length the left arm uses to hold a gun, wrist to shoulder. */
const EASY = 0.8
/** The lowest the middle of a knee gets above the ground they stand on. */
const KNEE = 0.075
/** Where the elbows go at ease, the right one, and where a hand lies on the vest. */
const OUT = [1, -0.3, 0.04] as const, ON = [-0.17, 1.19, -0.33] as const
/** How far outside the ankle the knee of a standing leg is. */
const KNEES = 0.004
/** On Benny, where the wrist of the arm is that he lies on, and on a soldier, where he goes when both hands are needed. */
const LAP = new V(0, -0.012, -0.215), SHOULDER = [0.2, 1.47, 0.02] as const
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
/** The joints of a captured body above the hips, in the order of its track, and how each stands in the middle of each loop: back and head against the ground, the collarbones against the chest. What a runner does beyond that is laid over how the soldier holds himself. */
const BACK_OF = ['waist', 'ribs', 'chest', 'neck', 'head'] as const, CLAV = { R: 6, L: 10 } as const, middle: Record<string, { back: Q[]; clav: Record<Side, Q> }> = {}
/** Done when soldiers can walk. */
export const ready = walks.then(() => {
  const t = track(), q = new Q(), o = new Q(), add = (sum: number[], q: Q) => { const s = sum[0] * q.x + sum[1] * q.y + sum[2] * q.z + sum[3] * q.w < 0 ? -1 : 1; sum[0] += s * q.x; sum[1] += s * q.y; sum[2] += s * q.z; sum[3] += s * q.w }, done = (s: number[]) => new Q(...(s as [number, number, number, number])).normalize()
  for (const name of LOOPS) {
    const back = BACK_OF.map(() => [0, 0, 0, 0]), clav = { R: [0, 0, 0, 0], L: [0, 0, 0, 0] }
    for (let f = 0; f < 32; f++) { read(name, f, true, t); own(t, 0, q); for (let i = 0; i < 5; i++) add(back[i], q.multiply(own(t, i + 1, o))); for (const d of SIDES) add(clav[d], own(t, CLAV[d], o)) }
    middle[name] = { back: back.map(done), clav: { R: done(clav.R), L: done(clav.L) } }
  }
})
const round = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
/** How far the hips may stay behind when a standing soldier turns. */
const LAG = 0.7
/** How soldiers stand who have nothing else to do, one for each seat in turn: how far the chest is turned from the gun, how much more it leans, how deep the knees are, how the gun is held. At ease they differ far more. */
type Style = { blade: number; lean: number; deep: number; gun: readonly [number, number, number]; ease: { gun: readonly [number, number, number]; at: readonly [number, number, number]; lean: number; hips: number; free?: boolean; pistol: { gun: readonly [number, number, number]; at: readonly [number, number, number] } } }
const STYLES: readonly Style[] = [
  { blade: 0, lean: 0, deep: 0, gun: [0, 0, 0], ease: { gun: [-0.5, 0.62, 0.12], at: [0, -0.12, -0.12], lean: 0, hips: 0, pistol: { gun: [-0.8, 0.1, 0], at: [0.04, 1.16, -0.5] } } },
  { blade: 0.1, lean: -0.06, deep: 0.01, gun: [-0.05, 0.02, 0.1], ease: { gun: [0.62, 0.95, -0.25], at: [-0.05, -0.2, -0.2], lean: 0.05, hips: 0.12, pistol: { gun: [0.55, 0.2, 0], at: [0.03, 1.27, -0.46] } } },
  { blade: -0.13, lean: 0.06, deep: -0.004, gun: [-0.11, 0.04, -0.03], ease: { gun: [-0.9, 0.35, 0.1], at: [0, -0.11, -0.17], lean: 0.03, hips: -0.1, pistol: { gun: [-1.15, 0, 0], at: [0.03, 1.12, -0.5] } } },
  { blade: -0.05, lean: -0.02, deep: 0.01, gun: [-0.03, 0.05, 0.16], ease: { gun: [-1.15, 0.12, 0.15], at: [0.06, -0.24, 0.1], lean: 0.05, hips: 0.1, free: true, pistol: { gun: [-1.35, 0.1, 0.1], at: [0.29, 0.93, -0.12] } } },
]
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
  /** What is in the left fist, or in the right one for the cutter. */
  thing: Thing | null = null
  /** How far behind the hand the gun ends: that end goes to the shoulder. */
  butt = 0.25
  /** What the left hand holds on to. */
  guard: Guard | null = null; private thin = 0
  private run = 0; private turned = 0; private air = 0; private low = 0; private down = 0; private carry = 0; private sprint = 0; private flat = 0; private stun = 0; private cook = 0; private climb = 0; private edge = 0; private work = 0; private snip = 0; private calm = 0; private way = 1
  private go = new THREE.Vector2(); private vel = new V(); private lag = new V(); private push = new THREE.Vector2(); private yawWas = 0; private yawRate = 0; private breath = Math.random() * 9; private fell = 0; private look = { yaw: 0, pitch: 0, next: 0, ty: 0, tp: 0 }; private blink = { at: Math.random() * 4, k: 0 }
  private dip = new Spring(160, 17); private bow = new Spring(150, 13); private twist = new Spring(140, 13); private tilt = new Spring(150, 13); private kick = new Spring(420, 26); private nod = new Spring(260, 17); private cant = new Spring(260, 17)
  private reload = new Act(); private strike = new Act(); private toss = new Act(); private lob = new Act(); private jab = new Act(); private swap = new Act(); private gunNow = -1; private slip = new V(); private held = new V(); private left = new V(); private slipL = new V();
  private win = { move: -1, t: 0, k: 0 }; private show = track(); private pose = { salute: 0, high: 0, rest: 0, point: 0, knee: 0 }; private grips = { R: new Float32Array(15), L: new Float32Array(15) }
  private bent: Partial<Record<Bone, { pole: V; mid: V; end: V }>> = {}; private dt = 0; private shotBefore = 9; private fresh = true; private sink = 0; private rise = 0; private high = 0; private stood = 0; private posture = { hips: 0, chest: 0, blade: 0, x: 0, z: 0 }
  /** Which of `STYLES` they stand in. */
  style = 0
  /** Where the feet and the hips of someone who stands still face, in the world, and for how long they have been looking elsewhere. */
  private base = 0; private hipYaw = 0; private twisted = 0; private behind = 0
  /** Which leg has the weight, from -1 to 1, and when that changes. Then how they get a better hold of the gun now and then. */
  private weight = { at: 0, v: 0, to: 0.6, next: Math.random() * 3 }; private shrug = { next: 4 + Math.random() * 9, k: 1 }; private wander = Math.random() * 60
  /** What the captured back and shoulders do right now beyond their middle. */
  private over = { back: BACK_OF.map(() => new Q()), R: new Q(), L: new Q() }; private duck = new V(); private aimed = 0; private shoulder = 0; private across = 0; private skid = 0; private lifts = 0; private heft = { at: 0, v: 0, off: 0 }
  private going: Going = { home: this.home, yaw: 0, speed: this.vel, low: 0, calm: 0, hips: new V(), heading: 0, way: 1, base: 0, style: 0, across: 0 }

  /** Forgets how it got here: for jumps in time and place. */
  reset() { this.fresh = true; this.feet.reset() }
  /** Something struck the body: `from` is the way it flew and `at` where it hit, both seen from the soldier. What was hit goes with it: a shoulder is turned back, the head snaps away, a leg gives. */
  flinch(at: V, from: V, force: number) {
    const y = at.y / (1 - 0.38 * this.low), k = force / (1 + 2.5 * (Math.abs(this.bow.at) + Math.abs(this.twist.at) + Math.abs(this.tilt.at)))
    const head = y > 1.42, leg = y < 0.8, body = k * (head ? 0.45 : leg ? 0.4 : 1), up = leg ? -0.6 : clamp((y - 0.95) / 0.3, -0.5, 1)
    this.bow.v += from.z * 8 * up * body; this.tilt.v -= from.x * 9 * up * body
    this.twist.v += clamp(at.z * from.x - at.x * from.z, -0.22, 0.22) * 75 * body; this.dip.v -= (leg ? 2.4 : 0.6) * k
    if (head) { this.nod.v += from.z * 15 * k; this.cant.v -= from.x * 15 * k }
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
    afresh(); const knee = this.pose.knee = toward(this.pose.knee, MOVES[s.win]?.pose === 'knee' ? 1 : 0, dt, 6); if (knee > 0.01) s = { ...s, h: mix(s.h, 1.12, ease(knee)) }
    if (this.fresh) dt = Math.max(dt, 0.0001)
    this.dt = dt
    // What the body feels follows what it is told, each at its own pace.
    const quick = this.fresh ? 1e9 : 1, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), { vel, lag, go, push, feet, going: g } = this
    const wx = s.side * cos - s.forward * sin, wz = -s.side * sin - s.forward * cos
    vel.x = toward(vel.x, wx, dt, 15 * quick); vel.z = toward(vel.z, wz, dt, 15 * quick)
    lag.x = toward(lag.x, wx, dt, 5.5 * quick); lag.z = toward(lag.z, wz, dt, 5.5 * quick)
    go.x = vel.x * cos - vel.z * sin; go.y = -vel.x * sin - vel.z * cos
    const lagX = lag.x * cos - lag.z * sin, lagY = -lag.x * sin - lag.z * cos
    let dy = this.yaw - this.yawWas; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI
    this.yawWas = this.yaw; this.yawRate = this.fresh ? 0 : toward(this.yawRate, clamp(dy / Math.max(dt, 0.004), -8, 8), dt, 14)
    // Acceleration, braking and cutting into a turn lean the body before the feet catch up.
    push.x = toward(push.x, clamp((s.side - lagX - go.y * clamp(this.yawRate, -5, 5) * 0.22) / 4.4, -1, 1), dt, 10 * quick)
    push.y = toward(push.y, clamp((s.forward - lagY) / 4.4, -1, 1), dt, 10 * quick)
    const speed = go.length()
    this.run = toward(this.run, s.ground ? clamp(speed / 1.3) : 0, dt, 13 * quick); this.air = toward(this.air, s.ground ? 0 : 1, dt, 12 * quick); this.low = toward(this.low, clamp((1.8 - s.h) / 0.62), dt, 24 * quick); this.down = toward(this.down, s.slide ? 1 : 0, dt, (s.slide ? 13 : 28) * quick)
    this.carry = toward(this.carry, s.carry ? 1 : 0, dt, 12 * quick); this.sprint = toward(this.sprint, s.sprint, dt, 12 * quick); this.flat = toward(this.flat, s.flat ? 1 : 0, dt, 11 * quick)
    this.stun = toward(this.stun, s.stun ? 1 : 0, dt, (s.stun ? 14 : 5) * quick); this.cook = toward(this.cook, s.cook ? 1 : 0, dt, 14 * quick)
    this.climb = toward(this.climb, s.ledge >= 0 ? 1 : 0, dt, (s.ledge >= 0 ? 24 : 13) * quick); if (s.ledge >= 0) this.edge = s.ledge; this.work = toward(this.work, s.work ? 1 : 0, dt, 9 * quick); this.snip = toward(this.snip, s.cut ? 1 : 0, dt, 9 * quick); this.calm = toward(this.calm, s.win >= 0 ? 1 : s.calm, dt, 6 * quick)
    // Landing folds the body, and driving off throws chest and arms up.
    if (s.ground && this.fell < -2) { this.dip.v += this.fell * 0.2; this.bow.v += this.fell * 0.14 }
    if (!s.ground && !this.fell && s.up > 2.5 && !this.fresh) { this.bow.v += 1.5; this.twist.v += 0.5 }
    this.fell = s.ground ? 0 : s.up
    if (s.shot < this.shotBefore) this.kick.v += s.gun === 2 || s.gun === 5 ? 2.1 : s.gun === 4 ? 1.3 : 1
    this.shotBefore = s.shot
    for (const sp of [this.dip, this.bow, this.twist, this.tilt, this.kick, this.nod, this.cant]) sp.step(Math.min(dt, 0.03))
    this.reload.step(dt, s.reload); this.strike.step(dt, s.melee); this.toss.step(dt, s.tac ? -1 : s.nade); this.lob.step(dt, s.tac && !s.stim ? s.nade : -1); this.jab.step(dt, s.stim ? s.nade : -1); this.swap.step(dt, s.swap)
    // Stairs lift the body all at once. It takes a moment to follow.
    const step = this.home.y - this.high; this.high = this.home.y; this.rise = !this.fresh && this.stood > 0.06 && Math.abs(step) > 4.5 * dt ? clamp(this.rise - step, -0.32, 0.32) : this.rise * Math.exp(-dt * 18); this.stood = s.ground ? this.stood + dt : 0
    this.breath += dt

    // Going back, the legs face the other way and run in reverse.
    let want = speed > 0.4 ? Math.atan2(-go.x, go.y) : 0
    if (Math.abs(want) > (this.way > 0 ? 1.95 : 1.4)) this.way = -1; else this.way = 1
    if (this.way < 0) want -= Math.sign(want) * Math.PI
    this.turned = toward(this.turned, want * (s.slide || !s.ground ? 0 : 1), dt, 12 * quick)
    g.yaw = this.yaw; g.low = this.low; g.calm = this.calm; const across = this.across = Math.abs(Math.sin(this.turned)); g.across = across; g.heading = this.turned * mix(0.62, mix(0.34, 0.46, clamp((speed - 3) / 2.5)), across); g.way = this.way
    this.rests(dt, s, speed); g.base = this.base; g.style = s.win > 0 ? 0 : this.style
    // A slide goes feet first wherever they look.
    const skid = clamp(round(Math.atan2(-go.x, go.y)), -1.2, 1.2); this.skid = this.down < 0.1 ? skid : toward(this.skid, s.slide ? skid : this.skid, dt, 8)
    const walks = s.ground && !s.slide
    if (this.fresh) this.torso(dt, s)
    if (walks) feet.walk(dt, g)
    this.torso(dt, s)
    this.legs(dt, s, walks)
    this.arms(dt, s, gun)
    this.celebrate(dt, s); this.fresh = false
  }

  /** Moves the posture toward another one: how far hips and chest lean back, how far the chest is turned from where the gun points, and where the head is. */
  private lean(k: number, hips: number, chest: number, blade: number, x: number, z: number) { const p = this.posture; p.hips += (hips - p.hips) * k; p.chest += (chest - p.chest) * k; p.blade += (blade - p.blade) * k; p.x += (x - p.x) * k; p.z += (z - p.z) * k }
  /** What goes on in a body that does nothing: the weight goes from one leg to the other, the grip is mended, and whoever turns brings the hips round after the chest. And how far what the hands hold stays behind when the body goes up and down. */
  private rests(dt: number, s: Doing, speed: number) {
    const w = this.weight, h = this.heft, f = this.shrug, by = Math.min(dt, 0.04); this.wander += dt
    if ((w.next -= dt) < 0) { w.next = 2.4 + Math.random() * 4.2; w.to = -Math.sign(w.to) * (0.5 + Math.random() * 0.5) }
    w.v += ((w.to - w.at) * 7 - w.v * 5.2) * by; w.at += w.v * by
    if ((f.next -= dt) < 0) { f.next = 6 + Math.random() * 10; f.k = 0 }
    f.k = Math.min(1, f.k + dt / 1.1)
    const stands = s.ground && !s.slide && speed < 0.5, off = round(this.yaw - this.base)
    this.behind = stands && Math.abs(off) > 0.1 && Math.abs(this.yawRate) < 0.5 ? this.behind + dt : 0
    if (this.fresh || !stands) this.base = this.yaw; else if (Math.abs(off) > LAG || this.behind > 0.8) { this.base = this.yaw + clamp(this.yawRate * 0.07, -0.35, 0.35); this.behind = 0 }
    this.twisted = this.fresh ? 0 : clamp(round(this.hipYaw + round(this.base - this.hipYaw) * (1 - Math.exp(-dt * (stands ? 9 : 14))) - this.yaw), -LAG, LAG); this.hipYaw = this.yaw + this.twisted
    const y = this.home.y + this.pos[I.chest].y; if (this.fresh) { h.at = y; h.v = 0 }
    h.v += ((y - h.at) * 190 - h.v * 15) * by; h.at += h.v * by; h.off = 0.055 * Math.tanh((h.at - y) / 0.055)
  }
  /** Works out what the captured back, head and shoulders do beyond how they are held on the whole. Going sideways it is done about the way they go. */
  private layer(run: number, aim: number, c: number) {
    const { over, feet } = this, t = feet.now, l = feet.loop, a = middle[l.a], b = middle[l.b], k = run * mix(0.94, 1.05, this.sprint) * (1 - 0.42 * aim) * (1 - 0.5 * c) * (1 - 0.5 * this.stun)
    if (k < 0.004 || !a || !b) { for (const q of over.back) q.identity(); over.R.identity(); over.L.identity(); return }
    const way = q1.setFromAxisAngle(Y, this.turned), q = own(t, 0, quat()), m = quat()
    for (let i = 0; i < 5; i++) {
      q.multiply(own(t, i + 1, q2)); m.slerpQuaternions(a.back[i], b.back[i], l.k).invert().premultiply(q).premultiply(way).multiply(q2.copy(way).invert())
      over.back[i].identity().slerp(m, k * (i > 2 ? 0.55 : 1))
    }
    for (const d of SIDES) over[d].identity().slerp(m.slerpQuaternions(a.clav[d], b.clav[d], l.k).invert().premultiply(own(t, CLAV[d], q2)), k)
  }
  private torso(dt: number, s: Doing) {
    const { pos, rot, posture: p, down, go, push, over, duck } = this, t = this.feet.now, c = this.low * (1 - down), run = this.run * (1 - down), air = this.air, breath = Math.sin(this.breath * 1.55), still = 1 - run, aim = s.ads * (1 - this.carry), calm = this.calm
    const fast = clamp((go.length() - 2.5) / 4.5), ahead = Math.cos(this.turned) * this.way, style = STYLES[s.win > 0 ? 0 : this.style % 4], rests = still * (1 - air) * (1 - down), up = clamp(s.up / 6, -1, 1)
    this.aimed = this.fresh ? s.pitch : toward(this.aimed, s.pitch, dt, 20)
    // A fighter's stance: the chest over the front foot, the hips back, the knees never straight.
    this.lean(1, -0.1, -0.29 + style.lean, -0.34 + style.blade, 0, -0.05); this.lean(aim, -0.12, -0.37 + style.lean * 0.4, -0.16 + style.blade * 0.5, 0.012, -0.06)
    this.lean(run, -0.11 - 0.08 * fast * ahead, -0.27 - 0.17 * fast * Math.max(-0.3, ahead), mix(-0.28, -0.16, aim), 0, -0.055); this.lean(this.sprint * run, -0.22, -0.46, -0.24, 0, -0.085); this.lean(this.flat * run, -0.27, -0.52, -0.12, 0, -0.085)
    this.lean(calm, -0.02, -0.07 + style.ease.lean, mix(-0.34, -0.12, calm) + style.blade * 0.6, 0, -0.045)
    // Off the ground they stretch on the way up, fold at the top and reach for the floor.
    this.lean(air, -0.06 - 0.08 * (1 - Math.abs(up)), -0.16 - 0.24 * (1 - Math.abs(up)) + 0.05 * up, -0.26, 0, -0.055)
    this.lean(this.climb, -0.2, -0.36, -0.1, 0, -0.08); this.lean(this.carry, p.hips, p.chest, -0.12, p.x, p.z); this.lean(this.work, mix(-0.06, -0.22, c), mix(-0.2, -0.42, c), -0.08, 0, mix(-0.05, -0.075, c))
    this.lean(c, mix(-0.09, -0.3, run), mix(-0.4, -0.71, run), mix(-0.24, -0.16, aim), 0, mix(-0.068, -0.112, run)); this.lean(down, 0.5, 0.15, -0.1, 0.03, 0.07)
    // The whole body strikes: wound up to the left, then round to the right behind the blade. To throw, the left shoulder goes back first and then follows the arm.
    this.lean(this.strike.hold(0.06, 0.5, 0.95), mix(-0.1, -0.2, ramp(this.strike.at, 0, 0.3)), mix(-0.22, -0.46, ramp(this.strike.at, 0, 0.3)), mix(0.35, -0.95, ramp(this.strike.at, 0.04, 0.36)), 0, -0.08)
    const tossed = ramp(this.toss.at, 0.02, 0.3) * (this.toss.k > 0.02 ? 1 : 0); this.lean(Math.max(this.cook, this.toss.hold(0.06, 0.45, 0.95)) * (1 - c * 0.6), mix(-0.09, -0.14, tossed), mix(-0.18, -0.4, tossed), mix(0.3, -0.85, tossed), 0, -0.06); this.lean(this.lob.hold(0.14, 0.4, 0.95) * (1 - c * 0.6), -0.14, -0.34, -0.7, 0, -0.075)
    // Dazed, they bend over and reel.
    const reel = this.stun * (1 - down); this.lean(reel, mix(-0.08, -0.22, c), mix(-0.32, -0.46, c), -0.3, 0, mix(-0.07, -0.1, c))
    // Whoever sprints is bent forward already: driving off once more, in a turn, would bend them out from under their own hit box.
    const side = -push.x * 0.21 - go.x * 0.015 * run + Math.sin(this.breath * 4.3) * 0.1 * reel, start = -push.y * 0.22 * (1 - c) * (push.y > 0 ? 1 - 0.85 * this.sprint * run : 1), twist = -clamp(this.yawRate * 0.04, -0.2, 0.2) * run * (1 - aim * 0.6)
    const w = this.weight.at * rests * (1 - 0.75 * c) * (1 - 0.45 * aim) * (1.9 + 0.2 * calm), drift = Math.sin(this.wander * 0.61) * 0.6 + Math.sin(this.wander * 1.43 + 1) * 0.4, shrug = bump(this.shrug.k) * rests * (1 - aim)
    // A reload goes through the whole trunk: down toward the gun, round to the pouch on the left hip, and behind the magazine as it goes in.
    const r = this.reload, busy = r.hold(0.1, 0.78, 0.96) * (1 - 0.4 * c) * (1 - run) * (1 - calm), pouch = r.k * ramp(r.at, 0.24, 0.4) * (1 - ramp(r.at, 0.48, 0.64)) * (1 - 0.4 * c), pull = r.k * bump((r.at - 0.13) / 0.15), slam = r.k * bump((r.at - 0.67) / 0.14)
    // Hips turn part of the way toward where the legs go; the chest turns back and aims.
    q3.set(t.q[0], t.q[1], t.q[2], t.q[3]).normalize(); this.layer(run, aim, c)
    euler(p.hips + start * 0.5, this.turned * mix(0.55, 0.4, this.across) * run - 0.3 * still * (1 - down) * (1 - clamp((1.8 - s.h) / 0.15)) + down * (this.skid - 0.12) + this.twisted + pouch * 0.08 + w * 0.07 + style.ease.hips * calm, side + w * 0.06 - down * 0.2, rot[0]).multiply(q2.identity().slerp(q3, run * 0.75 * (1 - c * 0.5)))
    const chest = euler(p.chest + start + this.aimed * (s.pitch > 0 ? 0.12 : mix(-0.2, 0.15, Math.max(c, down))) + breath * 0.02 * still + drift * 0.018 * rests - shrug * 0.03 - busy * 0.05 - pouch * 0.03 + pull * 0.05 - slam * 0.06, (p.blade + Math.max(0, this.turned) * 0.2 * run) * (1 - calm * 0.2) + twist + (drift * 0.045 - w * 0.03) * rests + pouch * 0.3 + busy * 0.1 - pull * 0.1 + slam * 0.07, side * 1.15 - aim * 0.02 - w * 0.035 + pouch * 0.12, rot[I.chest])
    // The back turns most between the ribs and bends most at the waist, and the trunk curves over the leg that has the weight.
    rot[I.waist].copy(rot[0]).slerp(chest, 0.3).premultiply(euler(0, 0, w * 0.045, q1)); rot[I.ribs].copy(rot[0]).slerp(chest, 0.7).premultiply(euler(0, 0, w * 0.03, q1))
    rot[I.waist].premultiply(over.back[0]); rot[I.ribs].premultiply(over.back[1]); chest.premultiply(over.back[2])
    // The head looks where the gun looks, and comes to the stock to aim. At ease it looks about.
    const l = this.look
    if ((l.next -= dt) < 0) { l.next = 1.2 + Math.random() * 3.2; l.ty = (Math.random() - 0.5) * 0.9; l.tp = (Math.random() - 0.5) * 0.22 }
    const looks = Math.max(calm, 0.16 * rests * (1 - aim)); l.yaw = toward(l.yaw, l.ty * looks, dt, 4); l.pitch = toward(l.pitch, l.tp * looks, dt, 4)
    const tuck = aim * (s.gun === 4 ? 0.3 : 1)
    euler(s.pitch * 0.82 - 0.03 - tuck * 0.1 + down * 0.02 + l.pitch - busy * 0.3 * (1 - 0.6 * pouch) - reel * 0.42 - this.work * 0.5, l.yaw - tuck * 0.05 + Math.sin(this.breath * 3.1) * 0.16 * reel, -tuck * 0.24 + side * 0.35 - w * 0.02, rot[I.head]).premultiply(over.back[4]); rot[I.neck].copy(chest).slerp(rot[I.head], 0.55)
    // Between raised shoulders the neck is short.
    duck.lerp(a1.set(0.01 * tuck, -0.012 - 0.022 * tuck, -0.012 - 0.018 * tuck).multiplyScalar((1 - calm) * (1 - down)), this.fresh ? 1 : 1 - Math.exp(-dt * 14)); const neck = vec().copy(duck).applyQuaternion(chest)
    // The head is where the rules look for it. Whatever the back does, the hips make up for it.
    const spine = a1.copy(neck); for (let i = 0; i < 6; i++) spine.add(a2.copy(BACKBONE[i]).applyQuaternion(rot[i]))
    const free = 1 - calm, bob = (t.hips[1] - 0.86) * run, low = clamp((1.8 - s.h) / 0.15), own = mix(0.872 - (0.012 + style.deep) * free, t.hips[1] - 0.018 - 0.022 * this.across, run) - Math.abs(w) * 0.006 - Math.min(0, this.aimed) * 0.085 * still, height = Math.max(mix(0.2, 0.155, down), mix(own, s.h - CROWN + HIGH - 0.09 * down - spine.y + bob * 0.5, low))
    const brace = Math.min(1, Math.hypot(push.x, push.y)) * 0.025 * (1 - c) * (1 - down) * (1 - air)
    pos[0].set(mix(0.012 + w * 0.03, p.x - spine.x + w * 0.006, free), Math.min(height, 0.9) + breath * 0.0022 * still + this.dip.at * (1 - 0.4 * c) - brace - this.sink + this.rise + SOLE, mix(0.015, p.z - spine.z, free))
    // However far a stride or a turn swings them out, the hips stay within what a bullet meets. Low down they have to go further back, or the head would come out in front of where it is hit.
    const most = mix(0.145, 0.21, run) + c + down, swung = Math.hypot(pos[0].x, pos[0].z); if (swung > most) { const k = (most + 0.05 * Math.tanh((swung - most) / 0.05)) / swung; pos[0].x *= k; pos[0].z *= k }
    this.going.hips.copy(pos[0])
    // What strikes the body and what the gun gives back come on top: a shot goes through the shoulder into chest and head.
    const kick = this.kick.at, bow = this.bow.at + kick * 1.3, tw = this.twist.at - kick * 1.7, tilt = this.tilt.at
    if (Math.abs(bow) + Math.abs(tw) + Math.abs(tilt) > 1e-4) { const all = euler(bow, tw, tilt); chest.premultiply(all); rot[I.ribs].premultiply(quat().slerp(all, 0.7)); rot[I.waist].premultiply(quat().slerp(all, 0.35)); rot[I.head].premultiply(quat().slerp(all, 0.6)); rot[I.neck].premultiply(quat().slerp(all, 0.8)) }
    if (Math.abs(this.nod.at) + Math.abs(this.cant.at) > 1e-4) { const all = euler(this.nod.at, 0, this.cant.at); rot[I.head].premultiply(all); rot[I.neck].premultiply(quat().slerp(all, 0.5)) }
    for (const b of ['waist', 'ribs', 'chest', 'neck'] as const) this.hang(I[b])
    pos[I.neck].add(neck); for (const b of ['head', 'clavR', 'clavL', 'legR', 'legL'] as const) this.hang(I[b])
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

  /** Which way a knee bends so that it ends up over its own foot, seen along the toes: no further in than the ankle, and a little out. */
  private kneeOver(side: number, foot: Q, hip: V, ankle: V, apart: number) {
    const toes = vec(0, 0, -1).applyQuaternion(foot).setY(0), out = vec(-toes.z, 0, toes.x).normalize(), dir = vec().subVectors(ankle, hip), dist = Math.min(dir.length(), (LEN.leg + LEN.shin) * 0.998), k = (LEN.leg ** 2 - LEN.shin ** 2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(1e-4, LEN.leg ** 2 - k * k)); dir.normalize()
    const on = toes.addScaledVector(dir, -toes.dot(dir)).normalize(), by = vec().copy(out).addScaledVector(dir, -out.dot(dir)).normalize(), off = a2.copy(hip).addScaledVector(dir, k).sub(ankle).dot(out)
    const most = mix(0.75, 0.97, this.low), sin = clamp((side * apart - off) / h, -most, most); return on.multiplyScalar(Math.sqrt(1 - sin * sin)).addScaledVector(by, sin)
  }
  private legs(dt: number, s: Doing, walks: boolean) {
    const { pos, rot, feet, down, low } = this, t = feet.now, w = feet.walks, hips = pos[0], g = this.going, on = 1 - this.air
    let short = 0
    for (const d of SIDES) {
      const right = d === 'R', side = right ? 1 : -1, f: Foot = feet[d], F = I[`foot${d}`], T = I[`toe${d}`], hip = pos[I[`leg${d}`]]
      // Knees go over the toes, and kneeling the right one goes down to the ground. In a stride they go where the captured ones went.
      const knee = w > 0.999 || this.air > 0.999 ? vec(side * 0.2, 0.1, -1) : this.kneeOver(side, f.rot, hip, feet.ankle(f, hip, vec()), right ? KNEES : mix(KNEES, -0.05, low)); if (right && low > 0) knee.lerp(a2.set(0.22, -0.67, -0.74), low)
      knee.lerp(a2.set(side * 0.2, 0.1, -1), this.air).normalize()
      if (w > 0.01) {
        const h = own(t, 0, quat()), l = quat().copy(h).multiply(own(t, right ? 14 : 18, q1)), k = vec().copy(BONE[d].thigh).applyQuaternion(l), e = vec().copy(BONE[d].shin).applyQuaternion(quat().copy(l).multiply(own(t, right ? 15 : 19, q1)))
        // Low down the knees are bent far more than the captured ones, and what those do sideways would throw them out like a frog's: they come up against the chest.
        k.sub(e).normalize().lerp(a2.set(side * 0.18, 1.5, -1), low * 0.93).applyAxisAngle(Y, g.heading); knee.lerp(k, w).normalize()
      }
      if (down > 0.01) knee.lerp((right ? a2.set(0.75, 0.5, -0.6) : a2.set(0.1, 1, -0.3)).applyAxisAngle(Y, this.skid), down).normalize()
      if (!walks) {
        // In the air one leg leads and one trails, the more the faster it goes up.
        const rise = clamp(s.up / 6, -1, 1), tuck = (1 - Math.abs(rise)) * 0.07, a = right ? vec(0.12, 0.29 + tuck + rise * 0.13, -0.13 - rise * 0.06) : vec(-0.11, 0.2 + tuck + rise * 0.08, 0.25 + rise * 0.1), q = euler(right ? -0.3 - rise * 0.1 : -0.65 - rise * 0.35, side * -0.12, 0)
        // Pulling up onto a ledge: the left knee comes up to the edge, the right foot pushes off below.
        if (this.climb > 0.01) { a.lerp(right ? a2.set(0.12, 0.07, 0.1) : a2.set(-0.13, clamp(this.edge - 0.42, 0.12, 0.62), -0.2), this.climb); q.slerp(euler(right ? -0.7 : -0.15, 0, 0, q1), this.climb) }
        a.x += hips.x; a.z += hips.z * 0.8
        // Sliding, on the right hip: the left leg goes ahead, nearly straight and with the heel down, the other is folded under it.
        if (down > 0.01) { a.lerp((right ? a2.set(-0.1, 0.15, -0.34) : a2.set(-0.03, 0.13, -0.6)).applyAxisAngle(Y, this.skid).add(a1.set(hips.x, 0, hips.z)), down); q.slerp((right ? euler(0, 0.1, -0.95, q1) : euler(0.9, -0.05, 0.08, q1)).premultiply(q2.setFromAxisAngle(Y, this.skid)), down) }
        feet.hang(f, dt, g, a, q, s.slide ? 26 : 11)
      }
      this.limb(`leg${d}`, `shin${d}`, `foot${d}`, feet.ankle(f, hip, vec()), knee, LEN.leg, LEN.shin, BACK.leg, s.ground ? KNEE : -9)
      rot[F].copy(f.rot); this.hang(T); rot[T].copy(rot[F]).multiply(f.toes); if (f.down) short = Math.max(short, f.short)
    }
    // Where one foot stands lower than the other, the hips come down to it.
    this.sink = toward(this.sink, clamp(short * on * (1 - w * 0.5), 0, 0.2), dt, 14)
  }

  private arms(dt: number, s: Doing, gun: Held | null) {
    const { pos, rot } = this, chest = rot[I.chest], pistol = s.gun === 4, cat = s.gun === BENNY, tend = cat ? 0 : Math.min(1, this.reload.bump * 2.2), throws = Math.max(this.cook, this.toss.hold(0.1, 0.45, 0.95)), lobs = this.lob.hold(0.1, 0.42, 0.95), jabs = this.jab.hold(0.3, 0.72, 0.97), claws = this.strike.hold(0.12, 0.42, 0.95), cut = cat ? 0 : claws, swap = this.swap.bump, aim = s.ads * (1 - this.carry), tilt = this.flat * this.run * (1 - aim) * (1 - this.reload.k), sprint = this.sprint * (1 - aim) * (1 - 0.85 * this.reload.k) * (1 - tilt), reel = this.stun, calm = this.calm * (1 - aim)
    const from = (x: number, y: number, z: number) => vec(x, y, z).sub(rest[I.chest]).applyQuaternion(chest).add(pos[I.chest])
    // The gun: at the shoulder and level with the eye to aim, lower and across the body when running, low at ease.
    const face = euler(s.pitch, 0, 0), style = STYLES[s.win > 0 ? 0 : this.style % 4], easy = (1 - aim) * (1 - this.run) * (1 - calm) * (1 - this.air), step = this.heft.off * (1 - 0.8 * aim), sway = Math.sin(this.feet.phase * 2 * Math.PI) * this.run
    const pose = euler(-0.5 * sprint, (0.95 + sway * 0.1) * sprint, 0.22 * sprint), [ex, ey, ez] = style.ease.gun, [gx, gy, gz] = style.gun, air = (1 - 0.8 * aim) * (1 - this.run), a = this.wander
    if (calm > 0.01) pose.slerp(pistol ? euler(...style.ease.pistol.gun, q1) : euler(ex, ey, ez, q1), calm)
    // It is never quite still: it drifts, and a runner's chest takes it along a little.
    const g = this.gunRot.copy(face).premultiply(q1.identity().slerp(this.over.back[2], mix(0.38, 0.1, aim))).multiply(pose).multiply(euler(gx * easy + (Math.sin(a * 0.83) * 0.02 + Math.sin(a * 1.9) * 0.008) * air, gy * easy + (Math.sin(a * 0.57 + 2) * 0.026 + Math.sin(a * 1.37) * 0.01) * air, gz * easy + Math.sin(a * 0.71) * 0.025 * air + bump(this.shrug.k) * 0.1 * easy, q1))
    const r = this.reload, pull = cat ? 0 : r.k * bump((r.at - 0.13) / 0.15), slam = cat ? 0 : r.k * bump((r.at - 0.69) / 0.12), slap = cat ? 0 : r.k * bump((r.at - 0.82) / 0.1)
    g.multiply(euler(cut * 0.45 + pull * 0.1 + slam * 0.12 - slap * 0.07 - (throws + lobs) * 0.35 + jabs * 0.3 - swap * 0.95 + tend * 0.26 + this.kick.at * 0.5 - reel * 0.6, cut * -0.6 + reel * 0.35 + tend * 0.12, tend * -0.42 - pull * 0.3 + slam * 0.16 + cut * -0.5, q1))
    const mark = gun?.at, eye = vec().subVectors(vec(0, 0, 0), rest[I.head]).add(a1.copy(rest[I.eyeR]).setX(0.03)).applyQuaternion(rot[I.head]).add(pos[I.head])
    const stock = from(pistol ? 0.05 : 0.135, pistol ? 1.36 : 1.38, pistol ? -0.125 : -0.118), back = pistol ? vec(0, 0.03, 0.34) : vec(0, -0.005, clamp(this.butt, 0.2, 0.34) - 0.015)
    const at = this.gunAt.copy(stock).sub(back.applyQuaternion(g))
    // To aim, the eye is behind the sight and the end of the stock lies in the hollow of the shoulder, however far back that is.
    const pocket = pistol ? 0 : this.butt < 0.15 ? 0.055 : clamp(from(0.14, 1.4, -0.1).sub(eye).dot(a1.set(0, 0, 1).applyQuaternion(face)), 0.05, 0.2)
    if (mark && aim > 0) at.lerp(a2.set(pistol ? 0 : 0.012, 0, pistol ? -0.5 : pocket - this.butt).applyQuaternion(face).add(eye).sub(a1.set(mark.eye.x, mark.eye.y, 0).applyQuaternion(g)), ease(aim))
    at.add(a1.set(0, -0.09 * sprint + step * 0.5, 0.02 * sprint)).add(a1.set(0.05 * cut - 0.045 * tend * (1 - aim), -0.16 * cut + 0.055 * tend * (1 - aim) - 0.025 * pull + 0.03 * slam - 0.012 * slap, this.kick.at * 0.9 + cut * 0.12 + 0.03 * tend).applyQuaternion(face)).add(a1.set(0, step * 0.5, 0)).add(a1.set(0, -0.1 * reel, 0.02 * reel))
    // At ease it is held out in front of what is worn on the chest.
    if (calm > 0.01 && !cat) { if (pistol) at.lerp(from(...style.ease.pistol.at), calm); else at.add(a1.fromArray(style.ease.at).multiplyScalar(calm)) }
    // Benny lies along the forearm, so the arm decides where he is: the elbow at the side, and out in front when he is to shoot.
    const elbow = vec()
    if (cat) {
      const [x, y, z] = REST[I.armR], low = Math.max(sprint, tilt), out = Math.max(aim, claws)
      g.copy(face).multiply(euler(0.06 + aim * 0.02 + low * 0.12 - swap * 0.7 + this.kick.at * 0.5 - reel * 0.5, 0.08 + calm * 0.42 + low * 0.3 - aim * 0.08, 0, q1))
      elbow.copy(from(x, y, z)).add(a1.set(0.3 - out * 0.2, mix(-0.82, -0.5, out), mix(-0.5, -0.85, out)).applyQuaternion(chest).setLength(LEN.arm * 0.985)); elbow.y += step - 0.04 * reel; elbow.addScaledVector(a1.set(0, 0, 1).applyQuaternion(face), this.kick.at * 0.7)
      at.copy(elbow).sub(a1.copy(LAP).setZ(LAP.z + LEN.fore).applyQuaternion(g))
    }
    // At full tilt the gun is up at the shoulder in one hand, and the other arm runs along.
    if (tilt > 0.01 && !cat) { g.slerp(euler(1.12 + sway * 0.07, -0.55, -0.12, q1), tilt); at.lerp(from(0.25, 1.27 + step, -0.2), tilt) }
    if (this.climb > 0.01) { g.slerp(euler(0.95, 0.3, -0.2, q1), this.climb); at.lerp(from(0.23, 1.3, -0.2), this.climb) }
    // With both hands busy it hangs at the right side, muzzle down.
    const hangs = Math.max(this.carry, this.work); this.slung = cat ? 0 : hangs
    // Benny climbs onto the shoulder and looks on.
    if (hangs > 0.01 && cat) { g.slerp(euler(0.1, 0.1, 0, q1).premultiply(chest), hangs); at.lerp(from(...SHOULDER), hangs) } else if (hangs > 0.01) { g.slerp(euler(-1.42, 0.12, 0.1, q1).premultiply(chest), hangs); at.lerp(from(0.235, 1.12, 0.1), hangs) }
    const act = MOVES[s.win]?.pose; let up = 0
    for (const n of ['salute', 'high', 'rest', 'point'] as const) this.pose[n] = toward(this.pose[n], act === n ? 1 : 0, dt, 7)
    if (this.pose.high > 0.01) {
      // Up, and shaken three times before it stays there.
      const t = this.win.t; up = ease(this.pose.high); g.slerp(euler(1.02, 0.75, -0.1, q1), up)
      at.lerp(from(0.34, 1.86 + Math.sin(clamp((t - 0.3) / 1.7) * Math.PI * 6) * 0.075 + Math.sin(this.breath * 1.55) * 0.004, -0.16), up)
    }
    if (this.pose.rest > 0.01 && cat) { up = ease(this.pose.rest); g.slerp(euler(0.1, 0.1, 0, q1).premultiply(chest), up); at.lerp(from(...SHOULDER), up) } else if (this.pose.rest > 0.01) { up = ease(this.pose.rest); g.slerp(euler(2.2, -0.12, 0.12, q1).premultiply(chest), up); at.lerp(from(0.17, 1.335, -0.27), up) }

    // As the left shoulder swings back in a stride, the gun comes along with it a little, or the arm would be drawn out straight.
    if (mark && !pistol && !cat && !gun?.fist) {
      const near = Math.min(0.13, Math.max(0, mark.well.z - 0.1 - mark.fore.z)), [x, y, z] = REST[I.armL], far = a1.copy(mark.fore).setZ(mark.fore.z + near).applyQuaternion(g).add(at).distanceTo(from(x, y, z)) - (LEN.arm + LEN.fore) * 0.86
      if (far > 0) at.addScaledVector(a1.set(0, 0, 1).applyQuaternion(g), 0.05 * Math.tanh(far / 0.05) * (1 - aim) * (1 - Math.max(tend, cut, throws, lobs, tilt, hangs, calm)))
    }
    // Another gun in the hands: they go from where they held the last one to where they hold this.
    const { slip, held } = this, grip = mark ? a1.copy(mark.grip).applyQuaternion(g).add(at) : a1.copy(at)
    const other = s.gun !== this.gunNow && !this.fresh; this.gunNow = s.gun; if (other) { slip.subVectors(held, grip).clampLength(0, 0.4) }
    at.add(slip.multiplyScalar(Math.exp(-dt * 16))); held.copy(grip).add(slip)
    const world = (p: V) => vec().copy(p).applyQuaternion(g).add(at), dir = (x: number, y: number, z: number) => vec(x, y, z).applyQuaternion(g).normalize()
    /** Where the fingers point and where the palm looks, then the wrist: behind the palm, off the surface it lies on. */
    const wrist = (p: V, f: V, n: V, long: number, off: number) => vec().copy(p).addScaledVector(f, -long).addScaledVector(n, -off)
    const fR = dir(-0.16, -0.12, -1), nR = dir(-1, 0.05, 0.16), wR = wrist(world(mark ? a1.copy(mark.grip) : a1.set(0, -0.03, 0.06)), fR, nR, 0.062, 0.03)
    const way = LEFT[gun?.fist ?? 0], fL = pistol ? dir(0.5, -0.1, -0.8) : dir(...way.f), nL = pistol ? dir(1, 0.05, 0.6) : dir(...way.n), hold = pistol ? world(a1.set(-0.012, -0.045, 0.035)) : world(mark ? a1.copy(mark.fore) : a1.set(0, 0, -0.27))
    // Nobody holds a rifle with a locked elbow: a short arm takes the fore end further back, as far as the magazine lets it.
    if (!pistol && mark && !gun?.fist) {
      const [x, y, z] = REST[I.armL], over = hold.distanceTo(from(x, y, z)) - (LEN.arm + LEN.fore) * EASY
      const back = over > 0 ? Math.min(over, 0.13, Math.max(0, mark.well.z - 0.1 - mark.fore.z)) : 0; hold.addScaledVector(dir(0, 0, 1), back)
      // The palm lies against the lower left edge of whatever this gun has there, and the fingers close the further the thinner it is.
      const slice = this.guard?.[Math.min(4, Math.round(back / 0.04))]; if (slice) hold.add(a1.set(-slice.half * 0.7, slice.low, 0).applyQuaternion(g)); this.thin = clamp((0.034 - (slice?.half ?? 0.02)) / 0.016)
    }
    // One of them has the left hand on the vest and the gun down at the side.
    const wL = wrist(hold, fL, nL, pistol ? 0.075 : way.long, pistol ? 0.045 : way.off)
    const poleR = (pistol ? vec(0.95, -0.6, 0.1) : vec(0.75, -0.85, 0.25)).lerp(a1.set(0.62, -1, 0.3), aim).applyQuaternion(chest), poleL = (pistol ? vec(-0.85, -0.7, 0.1).lerp(a1.set(-0.4, -1, 0.15), aim) : vec(-0.4, -1, 0.15)).applyQuaternion(chest)
    // At ease the elbows are out at the sides, clear of the pouches; with a rifle only the right one, or the left one would be up in the air.
    if (calm > 0.01 && !cat) { poleR.lerp(a1.set(...OUT).applyQuaternion(chest), calm); if (pistol) poleL.lerp(a1.set(-OUT[0], OUT[1], OUT[2]).applyQuaternion(chest), calm) }
    let gR: Grip = 'trigger', gL: Grip = pistol ? 'over' : way.grip

    const rests = style.ease.free && !cat ? calm : 0
    if (rests > 0.01) { wL.lerp(from(...ON), rests); fL.lerp(a1.set(0.86, 0.36, -0.1).applyQuaternion(chest), rests).normalize(); nL.lerp(a1.set(0.15, -0.1, 1).applyQuaternion(chest), rests).normalize(); poleL.lerp(a1.set(-0.75, -1, 0.2), rests); if (rests > 0.4) gL = 'hold' }
    if (cat) {
      // The right fist is out in front of him. The left hand steadies him, and strokes him when there is nothing else to do.
      wR.copy(world(a1.copy(LAP))); fR.copy(dir(-0.04, -0.1, -1)); nR.copy(dir(0, -1, 0.1)); poleR.copy(elbow).sub(a1.copy(from(...REST[I.armR])).add(wR).multiplyScalar(0.5)); gR = 'fist'
      const pets = Math.max(calm, this.reload.k), t = this.reload.k > 0.01 ? (this.reload.at * 2) % 1 : (this.breath * 0.16) % 1, along = ramp(t, 0.05, 0.6) * (1 - ramp(t, 0.72, 1)), lift = bump(ramp(t, 0.6, 1)) * 0.05
      fL.copy(dir(0.62, 0.05, -0.8)).lerp(a1.copy(dir(0.82, -0.1, -0.45)), pets).normalize(); nL.copy(dir(1, -0.15, 0.6)).lerp(a1.copy(dir(0.12, -1, 0)), pets).normalize()
      wL.copy(wrist(world(a1.set(-0.075, 0.075, -0.1).lerp(a2.set(0, 0.158 + lift, mix(-0.13, -0.01, along)), pets)), fL, nL, 0.09, 0.022)); gL = 'flat'
    }
    if (this.reload.k > 0.01 && mark && !cat) {
      // Off the gun with the empty one, down to the belt for a full one, and back.
      const r = this.reload.at, well = world(a1.copy(mark.well).add(a2.set(-0.01, -0.1, 0))), out = world(a1.copy(mark.well).add(a2.set(-0.02, -0.24, 0.05))), belt = from(-0.2, 1.02, -0.13), k = (a: number, b: number) => ease((r - a) / (b - a))
      const to = r < 0.16 ? vec().copy(hold).lerp(well, k(0.02, 0.15)) : r < 0.28 ? vec().copy(well).lerp(out, k(0.16, 0.28)) : r < 0.45 ? vec().copy(out).lerp(belt, k(0.28, 0.44)) : r < 0.66 ? vec().copy(belt).lerp(out, k(0.47, 0.64)) : r < 0.76 ? vec().copy(out).lerp(well, k(0.66, 0.74)) : vec().copy(well).lerp(hold, k(0.82, 0.97))
      const w = (r < 0.82 ? k(0.02, 0.12) : 1 - k(0.84, 0.97)) * this.reload.k; fL.lerp(dir(0.25, 0.75, -0.6), w).normalize(); nL.lerp(dir(0.95, -0.1, 0.1), w).normalize(); wL.lerp(wrist(to, fL, nL, 0.09, mix(0.05, 0.035, w)), this.reload.k); if (w > 0.5) gL = 'hold'
    }
    if (throws > 0.01) {
      // The rules let go of it at once: the arm is up and over before anyone looks, and follows through.
      const w = ramp(this.toss.at, 0.02, 0.28) * clamp(this.toss.k * 1.6); wL.lerp(a1.set(mix(-0.3, 0.06, w), mix(0.01, -0.24, w), mix(0.06, -0.58, w)).addScaledVector(Y, bump(w) * 0.22).applyQuaternion(face).add(eye), throws)
      fL.lerp(a1.set(0.1, mix(1, -0.35, w), -0.6), throws).normalize(); nL.lerp(a1.set(0.3, mix(0.1, -1, w), mix(-1, -0.2, w)), throws).normalize(); poleL.lerp(a1.set(-1, -0.45, 0.35), throws); if (throws > 0.4) gL = this.toss.k < 0.3 || this.toss.at < 0.15 ? 'ball' : 'open'
    }
    if (lobs > 0.01) {
      // A tactical goes from the hip, under the arm.
      const w = ramp(this.lob.at, 0, 0.3); wL.lerp(from(mix(-0.36, -0.2, w), mix(0.96, 1.42, w), mix(0.14, -0.58, w)), lobs)
      fL.lerp(a1.set(0.05, mix(-1, 0.75, w), mix(0.1, -0.75, w)), lobs).normalize(); nL.lerp(a1.set(0.2, mix(0, 0.8, w), mix(-1, -0.5, w)), lobs).normalize(); poleL.lerp(a1.set(-0.6, -1, 0.5), lobs); if (lobs > 0.4) gL = this.lob.at < 0.15 ? 'ball' : 'open'
    }
    if (jabs > 0.01) {
      // The needle goes into the neck, under the collar.
      const w = ramp(this.jab.at, 0.42, 0.58); wL.lerp(vec(mix(-0.16, -0.075, w), mix(-0.03, -0.085, w), mix(-0.26, -0.15, w)).applyQuaternion(rot[I.neck]).add(pos[I.head]), jabs)
      fL.lerp(a1.set(1, 0.25, 0.25).applyQuaternion(chest), jabs).normalize(); nL.lerp(a1.set(0.1, -0.3, 1).applyQuaternion(chest), jabs).normalize(); poleL.lerp(a1.set(-1, 0.05, -0.2), jabs); if (jabs > 0.4) gL = 'fist'
    }
    if (tilt > 0.01) { wL.lerp(from(-0.3, 1.1 + Math.abs(sway) * 0.09, -0.12 - sway * 0.3), tilt); fL.lerp(a1.set(0.12, 0.3 - sway * 0.3, -1), tilt).normalize(); nL.lerp(a1.set(1, 0, 0.1), tilt).normalize(); poleL.lerp(a1.set(-0.5, -0.8, 0.8), tilt); if (tilt > 0.5) gL = 'hold' }
    if (reel > 0.01) {
      // Dazed: the arm goes up in front of the eyes.
      wL.lerp(vec(-0.1, 0.1, -0.2).applyQuaternion(rot[I.head]).add(pos[I.head]), reel); fL.lerp(a1.set(0.9, 0.4, -0.05).applyQuaternion(rot[I.head]), reel).normalize(); nL.lerp(a1.set(0, 0.1, -1).applyQuaternion(rot[I.head]), reel).normalize(); poleL.lerp(a1.set(-1, -0.25, -0.35), reel); if (reel > 0.5) gL = 'flat'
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
    if (this.carry > 0.01) {
      // The core sits in the right hand at the hip; the left arm swings free.
      const w = this.carry; wR.lerp(from(0.3, 1.1, -0.2), w); fR.lerp(a1.set(-0.25, 0.1, -1), w).normalize(); nR.lerp(a1.set(-0.2, 1, 0.1), w).normalize()
      wL.lerp(from(-0.3, 1.1 + Math.abs(sway) * 0.06, -0.14 - sway * 0.24), w); fL.lerp(a1.set(0.1, 0.2, -1), w).normalize(); nL.lerp(a1.set(1, 0, 0.1), w).normalize(); if (w > 0.5) { gR = 'ball'; gL = 'hold' }
    }
    if (this.work > 0.01) {
      // To arm it the set lies in the left hand and the right one types. To end it one hand feels for the wire and the other has the cutter.
      const w = this.work, l = this.low, c = this.snip, tap = Math.max(0, Math.sin(this.breath * 11)) * 0.02 * (1 - c), over = Math.sin(this.breath * 2.3) * 0.03
      wL.lerp(from(-0.13, 1.13, -0.27).lerp(a1.set(-0.13, 0.52, -0.3), l).lerp(from(-0.12, 0.98, -0.34).lerp(a1.set(-0.12, 0.3, -0.4), l), c), w)
      wR.lerp(from(0.14 + over, 1.2 + tap, -0.22).lerp(a1.set(0.13 + over, 0.6 + tap, -0.26), l).lerp(from(0.13 + over, 1.02, -0.32).lerp(a1.set(0.13 + over, 0.34, -0.38), l), c), w)
      fL.lerp(a1.set(0.45, 0.1, -0.9).lerp(a2.set(0.4, -0.6, -0.75), c), w).normalize(); fR.lerp(a1.set(-0.6, -0.35, -0.7).lerp(a2.set(-0.35, -0.5, -0.85), c), w).normalize()
      nL.lerp(a1.set(0, 1, 0.1).lerp(a2.set(0.7, -0.6, 0), c), w).normalize(); nR.lerp(a1.set(-0.2, -0.95, 0).lerp(a2.set(-0.9, -0.2, 0.3), c), w).normalize(); if (w > 0.5) { gL = c > 0.5 ? 'open' : 'hold'; gR = c > 0.5 ? 'post' : 'open' }
    }
    // On the winners' stage: a salute, the gun held up high or laid over the shoulder, or an arm stretched out.
    const { salute, high, rest: laid, point } = this.pose, k = Math.max(salute, high, laid, point)
    if (k > 0.01) {
      const side = from(-0.29, 0.94, 0.02), brow = vec(0.088, 0.152, -0.1).applyQuaternion(rot[I.head]).add(pos[I.head])
      // The free hand hangs at the trouser seam, or is a fist at the hip.
      wL.lerp(laid > 0.5 ? from(-0.235, 1.03, 0.0) : side, k); fL.lerp(laid > 0.5 ? a1.set(0.75, -0.35, -0.55) : a1.set(0.05, -1, -0.1), k).normalize(); nL.lerp(laid > 0.5 ? a1.set(0.1, -0.6, 0.8) : a1.set(1, 0, 0.1), k).normalize(); poleL.lerp(a1.set(-1, -0.1, laid > 0.5 ? 0.45 : 0.9), k); gL = laid > 0.5 ? 'fist' : 'hold'
      if (salute > 0.01) {
        fR.lerp(a1.set(-0.62, 0.66, -0.12), salute).normalize(); nR.lerp(a1.set(-0.42, -0.5, -0.62), salute).normalize(); wR.lerp(brow.addScaledVector(fR, -0.19), salute); poleR.lerp(a1.set(1, -0.12, 0.1), salute); if (salute > 0.4) gR = 'flat'
      }
      if (point > 0.01) {
        // Straight at whoever looks, from the shoulder.
        fR.lerp(a1.set(-0.12, 0.1, -1), point).normalize(); nR.lerp(a1.set(-0.55, -0.8, 0), point).normalize(); wR.lerp(from(0.14, 1.42, -0.5), point); poleR.lerp(a1.set(1, -0.9, 0.2), point); if (point > 0.4) gR = 'point'
      }
      if (high + laid > 0.01 && !(cat && laid > high)) { fR.copy(dir(-0.16, -0.12, -1)); nR.copy(dir(-1, 0.05, 0.16)); wR.copy(wrist(world(mark ? a1.copy(mark.grip) : a1.set(0, -0.03, 0.06)), fR, nR, 0.062, 0.03)); poleR.lerp(laid > high ? a1.set(0.5, -1, -0.15) : a1.set(1, 0.1, 0.35), k) }
    }
    if (other) this.slipL.subVectors(this.left, wL).clampLength(0, 0.5)
    this.left.copy(wL.add(this.slipL.multiplyScalar(Math.exp(-dt * 16))))
    this.thing = this.work > 0.4 ? (s.cut ? 'cutter' : 'set') : this.cook > 0.4 || (this.toss.k > 0.4 && this.toss.at < 0.15) ? 'frag' : this.lob.k > 0.4 && this.lob.at < 0.15 ? 'can' : this.jab.k > 0.4 && this.jab.at > 0.1 && this.jab.at < 0.8 ? 'needle' : null
    this.shoulder = pistol || cat ? 0 : mix(0.55, 1, aim) * (1 - Math.max(sprint, tilt, calm, hangs, this.climb, up)) ; this.lifts = (0.5 + 0.5 * Math.sin(this.breath * 1.55)) * 0.025 * (1 - this.run) + bump(this.shrug.k) * 0.12 * (1 - this.run) * (1 - aim) + 0.05 * aim
    this.arm('R', wR, fR, nR, poleR, gR); this.arm('L', wL, fL, nL, poleL, gL)
    if (salute + point > 0.01) this.sling(ease(Math.max(salute, point)))
  }

  /** One arm: the shoulder helps, elbow and wrist follow, half of the hand's turn is taken by the forearm, and the fingers close. */
  private arm(d: Side, wrist: V, f: V, n: V, pole: V, grip: Grip) {
    const { pos, rot } = this, C = I[`clav${d}`], A = I[`arm${d}`], F = I[`fore${d}`], H = I[`hand${d}`], side = d === 'R' ? 1 : -1, chest = rot[I.chest]
    rot[C].copy(chest); this.hang(A)
    // Reaching far or up brings the shoulder along.
    const local = a4.subVectors(wrist, pos[A]).applyQuaternion(q3.copy(chest).invert()), high = clamp(local.y / 0.5, -0.2, 1), ahead = clamp((-local.z - 0.22) / 0.4, -0.3, 1) - clamp((local.x * side) / 0.5, -0.4, 0.2) * 0.4
    // The shoulder behind a stock comes up and forward to it, and gives way to every shot.
    const stock = d === 'R' ? this.shoulder : 0
    rot[C].multiply(this.over[d]).multiply(euler(0, side * (Math.max(ahead * 0.3, stock * 0.3) - (stock && this.kick.at * 5)), side * (Math.max(high * 0.42, stock * 0.2) + this.lifts), q3)); this.hang(A)
    this.limb(`arm${d}`, `fore${d}`, `hand${d}`, wrist, pole, LEN.arm, LEN.fore, BACK.arm)
    this.palm(d, f, n)
    const axis = LIMB[`fore${d}`], rel = q3.copy(rot[F]).invert().multiply(rot[H]), t = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z
    let turn = 2 * Math.atan2(t, rel.w); if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI
    rot[F].multiply(q3.setFromAxisAngle(axis, clamp(turn * 0.55, -1.2, 1.2)))
    this.hang(H); this.close(d, grip)
  }
  /** The middle of a closed hand and how it is turned: x along the fingers, y past the thumb, z out of the left palm or into the right one. */
  fist(d: Side, off: number, at: V, turn: Q) {
    const h = I[`hand${d}`], f = a1.copy(HAND[d].f).applyQuaternion(this.rot[h]), n = a2.copy(HAND[d].n).applyQuaternion(this.rot[h])
    at.copy(this.pos[h]).addScaledVector(f, 0.082).addScaledVector(n, off)
    turn.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, d === 'L' ? a4.crossVectors(n, f) : a4.crossVectors(f, n), d === 'L' ? n : n.negate()))
  }
  private palm(d: Side, f: V, n: V) { frame(this.rot[I[`hand${d}`]], HAND[d].f, HAND[d].n, f, n) }
  /** Bends the fingers, a little further toward the grip each frame. */
  private close(d: Side, grip: Grip) {
    const now = this.grips[d], want = GRIPS[grip], H = I[`hand${d}`]
    const more = grip === 'guard' ? this.thin : 0; for (let i = 0; i < 15; i++) now[i] += (want[i] + (i > 2 ? more * 0.22 : more * 0.06) - now[i]) * 0.3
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
    this.slung = Math.max(this.slung, k)
    const c = this.rot[I.chest], q = this.gunRot.slerp(euler(-0.95, 0.35, 0.5).premultiply(c), k)
    this.gunAt.lerp(a1.set(0.07, 1.2, -0.2).sub(rest[I.chest]).applyQuaternion(c).add(this.pos[I.chest]).sub(a2.set(0, 0, 0.05).applyQuaternion(q)), k)
  }
}
/** In the order of `WINS` in shared/look.ts. The first is standing easy with the gun in hand. */
const MOVES: { clip?: string; hands?: Grip; pose?: 'salute' | 'high' | 'rest' | 'point' | 'knee' }[] = [
  {}, { pose: 'salute' }, { clip: 'pump', hands: 'fist' }, { clip: 'arms', hands: 'fist' }, { clip: 'clap', hands: 'flat' }, { clip: 'wave' }, { pose: 'knee' }, { clip: 'stomp', hands: 'fist' }, { pose: 'point' }, { clip: 'laugh' }, { pose: 'high' }, { pose: 'rest' }, { clip: 'dust', hands: 'flat' },
]
