/** A body after death: weights at the joints held together by rods. For a moment the legs still carry, so it topples the way it was shot; then it goes limp, comes to lie and stays still. The gun falls by itself, a weight at each end. What killed them shows in how they fall. */
import * as THREE from 'three'
import { clamp } from '../../sums.ts'
import { PARENT, type Bone } from './bones.ts'
import { afresh, frame, I, LIMBS, quat, rest, type Rig, vec, X, Y } from './rig.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
/** Finds what is solid between two points: how far along, and which way it faces. */
export type Cast = (o: THREE.Vector3, d: THREE.Vector3, max: number, normal: THREE.Vector3, past?: number) => number
/** A bullet, one through the head, a blast, a load of shot from close by, or a knife. */
export type Cause = 'shot' | 'head' | 'blast' | 'shell' | 'blade'
/** What brought them down: where it struck, the way it flew, how hard it pushes in metres a second, and what it was. */
export type Blow = { at: THREE.Vector3; way: THREE.Vector3; push: number; cause: Cause }
/** For how long the legs still carry, in seconds and by how much that varies; how much of the push the whole body takes and how much the part that was struck; and for how long the hand keeps the gun. */
const WAYS: Record<Cause, { stand: number; more: number; whole: number; struck: number; grasp: number }> = {
  shot: { stand: 0.34, more: 0.14, whole: 0.75, struck: 0.9, grasp: 0.3 },
  // They drop where they are, like something cut from its strings, and the gun drops with them.
  head: { stand: 0.1, more: 0.03, whole: 0.2, struck: 1.5, grasp: 0.04 },
  // Off the ground, over their own head and shoulders.
  blast: { stand: 0.02, more: 0.02, whole: 1, struck: 0.2, grasp: 0 },
  // Taken off their feet, chest first.
  shell: { stand: 0.09, more: 0.04, whole: 1, struck: 0.8, grasp: 0.12 },
  // Down on their knees, both hands to the wound, and then over.
  blade: { stand: 0.62, more: 0.16, whole: 0.5, struck: 0.5, grasp: 0.12 },
}
/** Hands that hold a wound: no further from the belly than this, in metres. */
const CLUTCH = 0.2

/** The weights: joint, how thick the body is there, how heavy, and how much of a push it takes while the feet still stand. */
const JOINTS: [Bone, number, number, number][] = [
  ['hips', 0.14, 3, 0.5], ['ribs', 0.15, 3, 0.8], ['chest', 0.15, 3, 1], ['head', 0.115, 1.5, 1.1], ['armR', 0.09, 1.4, 1], ['foreR', 0.055, 0.8, 0.8], ['handR', 0.05, 0.6, 0.6], ['armL', 0.09, 1.4, 1], ['foreL', 0.055, 0.8, 0.8], ['handL', 0.05, 0.6, 0.6],
  ['legR', 0.11, 2, 0.45], ['shinR', 0.07, 1.3, 0.2], ['footR', 0.07, 1, 0], ['legL', 0.11, 2, 0.45], ['shinL', 0.07, 1.3, 0.2], ['footL', 0.07, 1, 0],
]
const N = Object.fromEntries(JOINTS.map(([b], i) => [b, i])) as Record<string, number>, BODY = JOINTS.length, ALL = BODY + 2, STEP = 1 / 60, LIFE = 7, FASTEST = 14 * STEP
const RODS: [string, string, number][] = [
  ['hips', 'ribs', 1], ['ribs', 'chest', 1], ['hips', 'chest', 0.7], ['chest', 'head', 1], ['chest', 'armR', 1], ['chest', 'armL', 1], ['armR', 'armL', 1], ['ribs', 'armR', 1], ['ribs', 'armL', 1], ['hips', 'armR', 0.6], ['hips', 'armL', 0.6],
  ['hips', 'legR', 1], ['hips', 'legL', 1], ['legR', 'legL', 1], ['ribs', 'legR', 0.8], ['ribs', 'legL', 0.8], ['head', 'armR', 0.35], ['head', 'armL', 0.35],
  ['armR', 'foreR', 1], ['foreR', 'handR', 1], ['armL', 'foreL', 1], ['foreL', 'handL', 1], ['legR', 'shinR', 1], ['shinR', 'footR', 1], ['legL', 'shinL', 1], ['shinL', 'footL', 1],
]
/** Joints bend, but not all the way: these two keep at least this part of their distance. */
const APART: [string, string, number][] = [['armR', 'handR', 0.42], ['armL', 'handL', 0.42], ['legR', 'footR', 0.42], ['legL', 'footL', 0.42], ['shinR', 'shinL', 0.6], ['footR', 'footL', 0.7], ['head', 'hips', 0.86], ['head', 'ribs', 0.94], ['shinR', 'chest', 0.55], ['shinL', 'chest', 0.55], ['handR', 'hips', 0.35], ['handL', 'hips', 0.35], ['handR', 'head', 0.3], ['handL', 'head', 0.3], ['footR', 'chest', 0.5], ['footL', 'chest', 0.5]]
/** And no further apart than this, in metres: nobody does the splits. */
const WIDE: [string, string, number][] = [['shinR', 'shinL', 0.72], ['footR', 'footL', 1.05]]
/** What the muscles still hold for a moment, however the body turns meanwhile: legs that carry, a back that is straight, arms where they were. */
const HELD: [string, string, number][] = [['legR', 'footR', 1], ['legL', 'footL', 1], ['hips', 'footR', 1], ['hips', 'footL', 1], ['ribs', 'shinR', 0.6], ['ribs', 'shinL', 0.6], ['head', 'hips', 0.6], ['chest', 'handR', 0.5], ['chest', 'handL', 0.5], ['armR', 'handR', 0.6], ['armL', 'handL', 0.6]]
/** Knees bend one way and elbows the other. */
const HINGES: [string, string, string, number][] = [['legR', 'shinR', 'footR', 1], ['legL', 'shinL', 'footL', 1], ['armR', 'foreR', 'handR', -1], ['armL', 'foreL', 'handL', -1]]
/** Nobody folds over backward: this far, in metres, the hips may stand out in front of the line from chest to knees. Beyond it everything above them turns back, each part by its height. */
const ARCH = 0.045, ABOVE: [string, number][] = [['ribs', 0.45], ['chest', 1], ['armR', 1.2], ['armL', 1.2], ['head', 1.7]]
const dist = (a: string, b: string) => rest[I[a as Bone]].distanceTo(rest[I[b as Bone]])
const RADIUS = [...JOINTS.map(j => j[1]), 0.035, 0.035], LIGHT = [...JOINTS.map(j => 1 / j[2]), 1.6, 1.6]
/** A plane something touches, and where. */
const plane = () => ({ n: new V(), at: 0, spot: new V() })
/** Two weights and how far apart they want to be: exactly (0), at least (1) or at most (2). */
type Rod = { i: number; j: number; len: number; how: number; kind: number }
const rods: Rod[] = [...RODS.map(([a, b, how]) => ({ i: N[a], j: N[b], len: dist(a, b), how, kind: 0 })), ...APART.map(([a, b, k]) => ({ i: N[a], j: N[b], len: dist(a, b) * k, how: 0.6, kind: 1 })), ...WIDE.map(([a, b, len]) => ({ i: N[a], j: N[b], len, how: 0.4, kind: 2 })), { i: BODY, j: BODY + 1, len: 0.64, how: 1, kind: 0 }]
const hinges = HINGES.map(([a, b, c, sign]) => ({ i: N[a], j: N[b], k2: N[c], sign })), above = ABOVE.map(([b, k]) => ({ i: N[b], k })), LIMB = new Set(['foreR', 'handR', 'foreL', 'handL', 'shinR', 'footR', 'shinL', 'footL'].map(b => N[b]))

export class Fall {
  /** Where the weights are, were one step ago for the sake of their speed, and were when the step began for the picture. */
  private p: V[] = []; private was: V[] = []; private before: V[] = []
  /** What each weight touches: up to two planes, and how far along each its middle has to stay. */
  private planes = Array.from({ length: ALL * 2 }, plane); private touch = new Uint8Array(ALL)
  /** For how many steps each weight has been held back from where the body goes, and for how many more it may pass through things because of that. */
  private caught = new Uint8Array(ALL); private free = new Uint8Array(ALL)
  /** Seconds since they were hit, and the lowest floor any part of them has touched. */
  time = 0; private low = Infinity; private lain = 0; private left = 0; private quiet = 0; private asleep = false; private flat = 0
  /** Whether they lie as they will from now on. */
  laid = false
  private n = new V(); private d = new V(); private e = new V(); private last = [plane(), plane()]; private ahead = new V(0, 0, -1); private front = new V(0, 0, -1)
  private gun: Q; private along: V; private rel: Q[]; private held: Rod[]; private strong: number; private grip: Rod[]; private grasp: number; private clutch: Rod[]

  constructor(rig: Rig, root: THREE.Object3D, speed: V, private cast: Cast, blow: Blow) {
    const turn = root.quaternion, { p, was, d, n } = this, wild = (k: number) => (Math.random() - 0.5) * k
    this.gun = rig.gunRot.clone().premultiply(turn); this.along = new V(0, 0, 1).applyQuaternion(this.gun)
    for (const [b] of JOINTS) p.push(rig.pos[I[b]].clone().applyMatrix4(root.matrixWorld))
    const at = rig.gunAt.clone().applyMatrix4(root.matrixWorld); p.push(at.clone().addScaledVector(this.along, 0.22), at.clone().addScaledVector(this.along, -0.42))
    // Whoever dies against a wall may have a hand or the gun in it.
    const mid = new V(); for (let i = 0; i < ALL; i++) { mid.copy(root.position).setY(Math.max(root.position.y + 0.25, p[i].y)); d.subVectors(p[i], mid); const l = d.length(); if (l < 0.02) continue; const t = cast(mid, d.multiplyScalar(1 / l), l + RADIUS[i], n); if (t < l + RADIUS[i]) p[i].copy(mid).addScaledVector(d, Math.max(0, t - RADIUS[i])) }
    this.before = p.map(q => q.clone()); this.rel = rig.rot.map((q, i) => (PARENT[i] < 0 ? q.clone() : rig.rot[PARENT[i]].clone().invert().multiply(q)))
    const { way, push, cause } = blow, how = WAYS[cause], knees = cause === 'blade'
    // On the way to the knees the legs do not hold, only what is above them.
    this.held = HELD.filter(([, b]) => !knees || b[0] !== 'f' && b[0] !== 's' && b[0] !== 'h').map(([a, b, how]) => ({ i: N[a], j: N[b], len: p[N[a]].distanceTo(p[N[b]]), how, kind: 0 }))
    // The right hand keeps the gun for a while.
    this.grip = [BODY, BODY + 1].map(j => ({ i: N.handR, j, len: p[N.handR].distanceTo(p[j]), how: 0.8, kind: 0 }))
    this.clutch = knees ? ['handR', 'handL'].map(h => ({ i: N.ribs, j: N[h], len: CLUTCH, how: 0.12, kind: 2 })) : []
    // What was struck goes first, and the rest is taken along over the feet.
    const f = new V(0, 0, -1).applyQuaternion(turn), loose = cause === 'blast' || cause === 'shell', over = new V(way.z, 0, -way.x).multiplyScalar(cause === 'blast' ? 3.4 + wild(2.4) : 0), heart = p[N.ribs]; if (!loose) over.y = wild(knees ? 2 : 5)
    // Half of those who are shot topple, the knees of the others give first.
    const gives = cause === 'shot' && Math.random() < 0.5; this.strong = gives ? 0.14 : how.stand + Math.random() * how.more; this.grasp = how.grasp * (1 + Math.random() * 1.5)
    for (let i = 0; i < BODY; i++) {
      const near = Math.exp(-p[i].distanceToSquared(blow.at) * 11), v = d.copy(speed).multiplyScalar(loose ? 0.9 : i === N.footR || i === N.footL ? 0.45 : knees ? 0.6 : 0.92).addScaledVector(way, push * ((loose ? 0.3 + JOINTS[i][3] * 0.6 : JOINTS[i][3]) * how.whole + near * how.struck)).add(n.subVectors(p[i], heart).cross(over).negate())
      was.push(p[i].clone().addScaledVector(v.add(n.set(wild(0.3), 0, wild(0.3))), -STEP))
    }
    // The knees go their own way, one before the other.
    const first = Math.random() < 0.5; for (const s of ['R', 'L']) was[N[`shin${s}`]].addScaledVector(f, -STEP * ((s === 'R') === first ? 1.4 : 0.5) * (cause === 'head' ? 1.5 : knees ? 2.2 : gives ? 2.6 : loose ? 0 : 1))
    if (knees) for (const b of ['hips', 'ribs', 'chest', 'head', 'armR', 'armL', 'legR', 'legL']) was[N[b]].y += STEP * 1.1
    const fling = cause === 'blast' ? 3.2 : 1; for (const i of [BODY, BODY + 1]) was.push(p[i].clone().addScaledVector(speed, -STEP).addScaledVector(way, -STEP * push * 0.4).add(new V(wild(1.4), -0.3 - Math.random() * 0.7, wild(1.4)).multiplyScalar(STEP * fling)))
  }

  step(dt: number) {
    this.time += dt; if (this.asleep) return
    this.left = Math.min(this.left + dt, 0.05)
    for (; this.left >= STEP && !this.asleep; this.left -= STEP) this.once()
  }
  private once() {
    const { p, was, before, touch, d, e } = this; let down = 0, fastest = 0
    for (let i = 0; i < BODY; i++) if (touch[i]) down++
    if (down > 3) this.lain += STEP
    // The more of the body lies, and the longer, the sooner it stops.
    const late = clamp((this.lain - 0.45) / 1.35), calm = down > 3 ? 0.965 - 0.2 * late : 0.995, most = down > 3 ? FASTEST * (1 - late) ** 2 : FASTEST
    for (let i = 0; i < ALL; i++) { before[i].copy(p[i]); this.move(i, calm) }
    // Shins and forearms do not stay standing on a knee or an elbow: they tip over, the way the joint opens.
    if (down > 3) for (const { i, j, k2 } of hinges) if (touch[j] && !touch[k2] && p[k2].y > p[j].y + 0.12) p[k2].addScaledVector(d.subVectors(p[j], p[i]).setY(0).normalize(), 0.0025)
    const hold = clamp(1 - this.time / this.strong) * 0.5, up = d.subVectors(p[N.chest], p[N.hips]).normalize()
    this.ahead.crossVectors(up, e.subVectors(p[N.armR], p[N.armL])).normalize(); this.front.crossVectors(up.subVectors(p[N.ribs], p[N.hips]), e.subVectors(p[N.legR], p[N.legL])).normalize()
    for (let k = 0; k < 9; k++) {
      if (hold > 0.01) for (const r of this.held) this.pull(r, r.how * hold)
      for (const r of rods) this.pull(r, r.how)
      if (this.time < this.grasp) for (const r of this.grip) this.pull(r, r.how)
      if (this.time > 0.08 && this.time < 1.1) for (const r of this.clutch) this.pull(r, r.how)
      for (const h of hinges) this.bend(h)
      this.arch()
      for (let i = 0; i < ALL; i++) for (let c = 0; c < touch[i]; c++) this.rest(i, this.planes[i * 2 + c])
    }
    for (let i = 0; i < ALL; i++) {
      // Being pushed out of something is no reason to fly.
      for (let c = 0; c < touch[i]; c++) { const { n } = this.planes[i * 2 + c], out = d.subVectors(p[i], was[i]).dot(n); if (out > 0) was[i].addScaledVector(n, out) }
      const l = d.subVectors(p[i], before[i]).length(); if (l > most) p[i].copy(before[i]).addScaledVector(d, most / l); if (i < BODY) fastest = Math.max(fastest, l)
    }
    // A hand on the wrong side of a rail, or a foot behind a crate, would hold up the body and shake. It comes through instead.
    for (const { i, j, len, kind } of rods) if (!kind) { const off = Math.abs(p[i].distanceTo(p[j]) / len - 1); this.caught[j] = off > 0.09 ? this.caught[j] + 1 : 0; if (this.caught[j] > 5 || (this.free[j] && off > 0.03)) this.free[j] = 8 }
    if (touch[BODY] || touch[BODY + 1]) this.flat = Math.min(1, this.flat + 0.07)
    this.quiet = down > 3 && fastest < 0.0028 ? this.quiet + 1 : 0
    if (this.quiet > 8 || late === 1 || this.time > LIFE) { this.asleep = true; for (let i = 0; i < ALL; i++) before[i].copy(p[i]) }
  }
  /** Brings two weights as far apart as they should be, the light one more than the heavy one. */
  private pull({ i, j, len, kind }: Rod, how: number) {
    const a = this.p[i], b = this.p[j], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.sqrt(x * x + y * y + z * z) || 1e-6
    if ((kind === 1 && l > len) || (kind === 2 && l < len)) return
    const w = (((l - len) / l) * how) / (LIGHT[i] + LIGHT[j]), u = w * LIGHT[i], v = w * LIGHT[j]
    a.x += x * u; a.y += y * u; a.z += z * u; b.x -= x * v; b.y -= y * v; b.z -= z * v
  }
  private bend({ i, j, k2, sign }: (typeof hinges)[number]) {
    const { p, d } = this, front = sign > 0 ? this.front : this.ahead, w = d.copy(p[j]).addScaledVector(p[i], -0.5).addScaledVector(p[k2], -0.5).dot(front) * sign
    if (w < 0.01) { const push = (0.01 - w) * 0.35 * sign; p[j].addScaledVector(front, push); p[i].addScaledVector(front, -push * 0.4); p[k2].addScaledVector(front, -push * 0.4) }
  }
  private arch() {
    const { p, d, front } = this, hips = p[N.hips], w = d.copy(hips).addScaledVector(p[N.chest], -0.5).addScaledVector(p[N.shinR], -0.25).addScaledVector(p[N.shinL], -0.25).dot(front) - ARCH; if (w <= 0) return
    for (const { i, k } of above) p[i].addScaledVector(front, w * 0.4 * k)
    hips.addScaledVector(front, -w * 0.35); for (const b of ['legR', 'legL']) p[N[b]].addScaledVector(front, -w * 0.2); for (const b of ['shinR', 'shinL']) p[N[b]].addScaledVector(front, w * 0.2)
  }
  /** Keeps a weight out of what it touches. The harder it is pressed on, the less it slides. */
  private rest(i: number, { n, at }: { n: V; at: number }) {
    const p = this.p[i], deep = at - p.dot(n); if (deep < 0) return
    p.addScaledVector(n, deep)
    const d = this.d.subVectors(p, this.was[i]); d.addScaledVector(n, -d.dot(n)); const l = d.length()
    if (l > 1e-6) p.addScaledVector(d, -Math.min(1, (0.0006 + deep * (LIMB.has(i) ? 0.45 : 0.7)) / l))
  }
  /** Moves one weight by what it had and finds what is in its way. */
  private move(i: number, calm: number) {
    const p = this.p[i], was = this.was[i], { d, n, last, planes } = this, r = RADIUS[i] + (i < 4 && i > 0 ? [0, 0.08, 0.1, 0.03][i] * Math.max(0, this.ahead.y) : 0), old = this.touch[i]; for (let c = 0; c < old; c++) { last[c].n.copy(planes[i * 2 + c].n); last[c].spot.copy(planes[i * 2 + c].spot) } this.touch[i] = 0
    d.subVectors(p, was).multiplyScalar(calm); was.copy(p); d.y -= 17 * STEP * STEP; const l = Math.min(d.length(), FASTEST); d.normalize()
    // Whatever it comes through, that is never the floor.
    if (this.free[i]) { this.free[i]--; p.addScaledVector(d, l); if (this.low < Infinity) p.y = Math.max(p.y, this.low + r); return }
    // An arm or a leg that lies on an edge does not hold up a body that hangs below it.
    if (LIMB.has(i) && this.time > 0.5 && p.y > this.p[0].y + 0.4 && !this.touch[0]) { p.addScaledVector(d, l); return }
    const t = this.cast(was, d, l + r, n)
    if (t < 1e-4) { p.lerp(this.p[0], 0.1); was.copy(p); return }
    p.addScaledVector(d, l); if (t < l + r) this.add(i, r, n, this.e.copy(was).addScaledVector(d, t))
    // The floor below, also for what only slides over it.
    const down = this.cast(this.e.copy(was).setY(was.y + 0.1), d.set(0, -1, 0), 0.13 + r + l, n), floor = down > 1e-4 && down < 0.13 + r + l && n.y > 0.3; if (floor) { this.add(i, r, n, this.e.addScaledVector(d, down)); this.low = Math.min(this.low, this.e.y) }
    for (let c = 0; c < old; c++) {
      const { n: w, spot } = last[c]
      // The wall it leaned on just now is still there, whether it goes toward it at this moment or not. What lies on an edge does so with its middle a little beside it.
      if (w.y < 0.7) { const t = this.cast(was, d.copy(w).negate(), r + 0.05, n); if (t > 1e-4 && t < r + 0.05) this.add(i, r, n, this.e.copy(was).addScaledVector(d, t)) }
      else if (!floor && Math.hypot(was.x - spot.x, was.z - spot.z) < r * 0.4) this.add(i, r, w, spot)
    }
  }
  /** Something solid at `spot` that faces `n`. Two that face the same way are one: the higher. */
  private add(i: number, r: number, n: V, spot: V) {
    const c = this.touch[i], one = this.planes[i * 2]; let q = this.planes[i * 2 + c]
    if (c && one.n.dot(n) > 0.98) { if (one.n.dot(spot) + r <= one.at) return; q = one } else if (c === 2) return; else this.touch[i]++
    q.n.copy(n); q.spot.copy(spot); q.at = n.dot(spot) + r
  }
  /** Lays the body along the weights, between the last two steps, so that slow motion is smooth. */
  pose(rig: Rig, root: THREE.Object3D) {
    if (this.laid) return
    this.laid = this.asleep; afresh()
    const k = this.asleep ? 1 : this.left / STEP, P = lying; for (let i = 0; i < ALL; i++) P[i].lerpVectors(this.before[i], this.p[i], k)
    const { pos, rot } = rig, base = P[0], from = P[BODY]
    root.position.copy(base); root.rotation.set(0, 0, 0); root.updateMatrixWorld()
    const z = vec().subVectors(from, P[BODY + 1]).normalize(), q = quat().setFromUnitVectors(this.along, z).multiply(this.gun), x = vec(0, vec(1, 0, 0).applyQuaternion(q).y < 0 ? -1 : 1, 0)
    // In the air the gun turns with its two ends. On the ground it comes to lie on its side.
    x.addScaledVector(z, -x.dot(z))
    if (this.flat > 0 && x.lengthSq() > 0.5) { x.normalize(); q.slerp(quat().setFromRotationMatrix(basis.makeBasis(x, vec().crossVectors(z, x), z)), this.flat) }
    rig.gunRot.copy(q); rig.gunAt.copy(from).addScaledVector(z, -0.22).sub(base)
    const go = (a: string, b: string) => vec().subVectors(P[N[b]], P[N[a]]), wide = go('armL', 'armR'), hip = go('legL', 'legR'), soft = Math.min(1, this.time * 2.2), hang = (c: number) => { const p = PARENT[c]; pos[c].subVectors(rest[c], rest[p]).applyQuaternion(rot[p]).add(pos[p]) }
    for (let i = 0; i < BODY; i++) pos[I[JOINTS[i][0]]].subVectors(P[i], base)
    frame(rot[0], Y, X, go('hips', 'ribs'), hip); frame(rot[I.chest], Y, X, go('ribs', 'chest'), wide); rot[I.waist].copy(rot[0]).slerp(rot[I.chest], 0.35); rot[I.ribs].copy(rot[0]).slerp(rot[I.chest], 0.7)
    hang(I.waist); hang(I.neck)
    frame(rot[I.head], CROWN, X, go('chest', 'head'), wide); rot[I.head].multiply(quat().setFromEuler(loll.set(-0.25 * soft, 0, 0.3 * soft))); rot[I.neck].copy(rot[I.chest]).slerp(rot[I.head], 0.5)
    for (const s of ['R', 'L'] as const) {
      rot[I[`clav${s}`]].copy(rot[I.chest]); hang(I[`clav${s}`])
      for (const [a, b, c] of [['arm', 'fore', 'hand'], ['leg', 'shin', 'foot']] as const) {
        const A = a + s, B = b + s, C = c + s, bend = go(A, B).normalize().sub(go(B, C).normalize())
        // Nearly straight limbs have no bend to go by.
        bend.addScaledVector(a === 'leg' ? this.front : this.ahead, a === 'leg' ? 0.35 : -0.35)
        const { back, dir } = LIMBS[a === 'arm' ? 'arm' : 'leg']
        frame(rot[I[A as Bone]], dir[A], back, go(A, B), bend); frame(rot[I[B as Bone]], dir[B], back, go(B, C), bend)
        const h = I[C as Bone]; rot[h].copy(rot[I[B as Bone]]).multiply(quat().copy(this.rel[h]).slerp(quat().setFromEuler(loll.set(c === 'foot' ? -0.45 : -0.2, 0, 0)), soft * 0.8))
        if (c === 'hand') for (let j = 1; j <= 15; j++) { const f = h + j; hang(f); rot[f].copy(rot[PARENT[f]]).multiply(quat().copy(this.rel[f]).slerp(quat(), soft * 0.55)) }
        else {
          // Toes do not go into what the ankle lies on.
          const i = N[C]; hang(h + 1); for (let k = 0; k < this.touch[i]; k++) {
            const { n, at } = this.planes[i * 2 + k], deep = at - RADIUS[i] + 0.035 - n.dot(vec().copy(pos[h + 1]).add(base)); if (deep <= 0) continue
            const was = vec().subVectors(pos[h + 1], pos[h]), l = was.length(), to = vec().copy(was).addScaledVector(n, deep); rot[h].premultiply(quat().setFromUnitVectors(was.multiplyScalar(1 / l), to.normalize())); hang(h + 1)
          }
          rot[h + 1].copy(rot[h])
        }
      }
    }
    for (const b of ['eyeR', 'eyeL', 'lidR', 'lidL', 'jaw'] as const) { hang(I[b]); rot[I[b]].copy(rot[I.head]); if (b[0] === 'l') pos[I[b]].add(vec(0, -0.0085 * soft, 0).applyQuaternion(rot[I.head])) }
  }
}
const lying = Array.from({ length: ALL }, () => new V()), basis = new THREE.Matrix4(), loll = new THREE.Euler(), CROWN = new V().subVectors(rest[I.head], rest[I.chest]).normalize()
