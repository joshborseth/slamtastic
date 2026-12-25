/** A body after death: weights at the joints held together by rods, that remember for a moment how they stood. The gun falls by itself, a weight at each end. */
import * as THREE from 'three'
import { PARENT, type Bone } from './bones.ts'
import { afresh, frame, I, LIMBS, quat, rest, type Rig, vec, X, Y } from './rig.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
/** Finds what is solid between two points: how far along, and which way it faces. */
export type Cast = (o: THREE.Vector3, d: THREE.Vector3, max: number, normal: THREE.Vector3) => number

/** The weights: joint, how thick the body is there, how heavy. */
const JOINTS: [Bone, number, number][] = [
  ['hips', 0.14, 3], ['ribs', 0.15, 3], ['chest', 0.15, 3], ['head', 0.115, 1.5], ['armR', 0.09, 1.4], ['foreR', 0.055, 0.8], ['handR', 0.05, 0.6], ['armL', 0.09, 1.4], ['foreL', 0.055, 0.8], ['handL', 0.05, 0.6],
  ['legR', 0.11, 2], ['shinR', 0.07, 1.3], ['footR', 0.07, 1], ['legL', 0.11, 2], ['shinL', 0.07, 1.3], ['footL', 0.07, 1],
]
const N = Object.fromEntries(JOINTS.map(([b], i) => [b, i])) as Record<string, number>, STEP = 1 / 60, LIFE = 6
const RODS: [string, string, number][] = [
  ['hips', 'ribs', 1], ['ribs', 'chest', 1], ['hips', 'chest', 0.7], ['chest', 'head', 1], ['chest', 'armR', 1], ['chest', 'armL', 1], ['armR', 'armL', 1], ['ribs', 'armR', 1], ['ribs', 'armL', 1], ['hips', 'armR', 0.6], ['hips', 'armL', 0.6],
  ['hips', 'legR', 1], ['hips', 'legL', 1], ['legR', 'legL', 1], ['ribs', 'legR', 0.8], ['ribs', 'legL', 0.8], ['head', 'armR', 0.35], ['head', 'armL', 0.35],
  ['armR', 'foreR', 1], ['foreR', 'handR', 1], ['armL', 'foreL', 1], ['foreL', 'handL', 1], ['legR', 'shinR', 1], ['shinR', 'footR', 1], ['legL', 'shinL', 1], ['shinL', 'footL', 1],
]
/** Joints bend, but not all the way: these two keep at least this part of their distance. */
const APART: [string, string, number][] = [['armR', 'handR', 0.42], ['armL', 'handL', 0.42], ['legR', 'footR', 0.42], ['legL', 'footL', 0.42], ['shinR', 'shinL', 0.6], ['footR', 'footL', 0.7], ['head', 'hips', 0.86], ['head', 'ribs', 0.94], ['shinR', 'chest', 0.55], ['shinL', 'chest', 0.55], ['handR', 'hips', 0.35], ['handL', 'hips', 0.35], ['handR', 'head', 0.3], ['handL', 'head', 0.3]]
/** Knees bend one way and elbows the other. */
const HINGES: [string, string, string, number][] = [['legR', 'shinR', 'footR', 1], ['legL', 'shinL', 'footL', 1], ['armR', 'foreR', 'handR', -1], ['armL', 'foreL', 'handL', -1]]
const dist = (a: string, b: string) => rest[I[a as Bone]].distanceTo(rest[I[b as Bone]])
const rods = RODS.map(([a, b, how]) => ({ i: N[a], j: N[b], len: dist(a, b), how })), apart = APART.map(([a, b, k]) => ({ i: N[a], j: N[b], len: dist(a, b) * k })), hinges = HINGES.map(([a, b, c, sign]) => ({ i: N[a], j: N[b], k2: N[c], sign }))
const FIRM = [{ i: 2, j: 5 }, { i: 2, j: 8 }, { i: 0, j: 11 }, { i: 0, j: 14 }, { i: 0, j: 3 }]
const RADIUS = JOINTS.map(j => j[1]), LIGHT = JOINTS.map(j => 1 / j[2])

export class Fall {
  private p: V[] = []; private was: V[] = []; private before: V[] = []; private start: V[]; private left = 0; /** Seconds since they were hit. */ time = 0; private n = new V(); private d = new V(); private ahead = new V(0, 0, -1)
  private ends: [V, V]; private wasEnds: [V, V]; private beforeEnds: [V, V]; private gun: Q; private along: V; private flat = 0; private rel: Q[]
  constructor(rig: Rig, root: THREE.Object3D, push: V, speed: V, private cast: Cast, struck: V | null) {
    const world = (v: V) => v.clone().applyMatrix4(root.matrixWorld), turn = root.quaternion
    this.gun = rig.gunRot.clone().premultiply(turn); this.along = new V(0, 0, 1).applyQuaternion(this.gun)
    const at = world(rig.gunAt), fling = () => speed.clone().addScaledVector(push, 0.3).add(new V((Math.random() - 0.5) * 1.2, 0.1 + Math.random() * 0.7, (Math.random() - 0.5) * 1.2)).multiplyScalar(-STEP)
    this.ends = [at.clone().addScaledVector(this.along, 0.22), at.clone().addScaledVector(this.along, -0.42)]; this.wasEnds = [this.ends[0].clone().add(fling()), this.ends[1].clone().add(fling())]; this.beforeEnds = [this.ends[0].clone(), this.ends[1].clone()]
    for (const [b] of JOINTS) this.p.push(world(rig.pos[I[b]]))
    this.before = this.p.map(p => p.clone()); this.start = this.p.map(p => p.clone()); this.rel = rig.rot.map((q, i) => (PARENT[i] < 0 ? q.clone() : rig.rot[PARENT[i]].clone().invert().multiply(q)))
    // The blow lands where it struck: that part goes first and pulls the rest along. The knees give way.
    const near = struck ? this.p.map(p => Math.exp(-p.distanceToSquared(struck) * 9)) : this.p.map((_, i) => (i < 4 ? 1 : 0.3)), wild = () => (Math.random() - 0.5) * 0.5
    this.p.forEach((q, i) => { const k = 0.45 + near[i] * 1.5, low = i > 9 ? 0.4 : 1; this.was.push(q.clone().addScaledVector(speed, -STEP * 0.85).addScaledVector(push, -STEP * k * low).add(new V(wild(), wild() * 0.3, wild()).multiplyScalar(STEP))) })
    const f = new V(0, 0, -1).applyQuaternion(turn)
    for (const s of ['shinR', 'shinL']) this.was[N[s]].addScaledVector(f, -STEP * (0.5 + Math.random() * 1.1))
  }
  step(dt: number) {
    if (this.time > LIFE) return
    this.time += dt; this.left = Math.min(this.left + dt, 0.05)
    const { d, p, was, n } = this
    for (; this.left >= STEP; this.left -= STEP) {
      p.forEach((q, i) => this.before[i].copy(q)); this.ends.forEach((q, i) => this.beforeEnds[i].copy(q))
      const calm = this.time > 2.6 ? 0.84 : 0.988
      p.forEach((q, i) => this.move(q, was[i], RADIUS[i], calm, 0.55))
      const [a, b] = this.ends; let hit = false
      this.ends.forEach((q, i) => { hit = this.move(q, this.wasEnds[i], 0.035, calm, 0.7) || hit })
      d.subVectors(b, a); const l = d.length() || 1e-6; d.multiplyScalar(((l - 0.64) / l) * 0.5); a.add(d); b.sub(d)
      if (hit) this.flat = Math.min(1, this.flat + 0.06)
      // For a moment the muscles still hold what they held: the body goes down as a whole, not like a dropped coat.
      const firm = Math.max(0, 1 - this.time / 0.5) * 0.09
      if (firm > 0) for (const { i, j } of FIRM) { d.subVectors(this.start[j], this.start[i]).sub(p[j]).add(p[i]).multiplyScalar(firm); p[j].add(d); p[i].addScaledVector(d, -0.3) }
      const up = this.n.subVectors(p[2], p[0]).normalize(), side = d.subVectors(p[4], p[7]).normalize(); this.ahead.crossVectors(up, side).normalize()
      for (let k = 0; k < 8; k++) {
        for (const { i, j, len, how } of rods) { d.subVectors(p[j], p[i]); const l = d.length() || 1e-6, w = ((l - len) / l) * how / (LIGHT[i] + LIGHT[j]); p[i].addScaledVector(d, w * LIGHT[i]); p[j].addScaledVector(d, -w * LIGHT[j]) }
        for (const { i, j, len } of apart) { d.subVectors(p[j], p[i]); const l = d.length() || 1e-6; if (l < len) { const w = ((l - len) / l) * 0.5 / (LIGHT[i] + LIGHT[j]); p[i].addScaledVector(d, w * LIGHT[i]); p[j].addScaledVector(d, -w * LIGHT[j]) } }
        for (const { i, j, k2, sign } of hinges) { d.copy(p[j]).addScaledVector(p[i], -0.5).addScaledVector(p[k2], -0.5); const w = d.dot(this.ahead) * sign; if (w < 0.01) { const push = (0.01 - w) * 0.35 * sign; p[j].addScaledVector(this.ahead, push); p[i].addScaledVector(this.ahead, -push * 0.4); p[k2].addScaledVector(this.ahead, -push * 0.4) } }
      }
      // The floor has the last word. Whoever lies on their back lies on the jetpack.
      const pack = Math.max(0, this.ahead.y)
      p.forEach((q, i) => { const r = RADIUS[i] + (i === 2 ? 0.1 : i === 1 ? 0.08 : i === 3 ? 0.03 : 0) * pack; d.set(0, -1, 0); q.y += 0.35; const t = this.cast(q, d, 0.35 + r, n); q.y -= 0.35; if (t < 0.35 + r && n.y > 0.3) { q.y += 0.35 + r - t; was[i].x += (q.x - was[i].x) * 0.42; was[i].z += (q.z - was[i].z) * 0.42 } })
    }
  }
  /** Moves one weight by what it had, and stops it at whatever is solid. */
  private move(p: V, was: V, r: number, calm: number, slide: number) {
    const d = this.d.subVectors(p, was).multiplyScalar(calm); was.copy(p); d.y -= 15.5 * STEP * STEP
    const l = d.length()
    if (l < 0.0002) return false
    d.multiplyScalar(1 / l)
    const n = this.n, t = this.cast(p, d, l + r, n)
    if (t >= l + r) { p.addScaledVector(d, l); return false }
    const into = d.dot(n) * l
    p.addScaledVector(d, Math.max(0, t - r))
    // Slides along what it hit and loses some speed to it.
    was.copy(p).sub(d.multiplyScalar(l).addScaledVector(n, -into).multiplyScalar(slide)).addScaledVector(n, Math.min(0, into) * 0.1)
    return true
  }
  /** Lays the body along the weights, between the last two steps, so that slow motion is smooth. */
  pose(rig: Rig, root: THREE.Object3D) {
    afresh()
    const k = this.time > LIFE ? 1 : this.left / STEP, P = this.p.map((p, i) => vec().copy(this.before[i]).lerp(p, k)), ends = this.ends.map((p, i) => vec().copy(this.beforeEnds[i]).lerp(p, k)), { pos, rot } = rig, base = P[0]
    root.position.copy(base); root.rotation.set(0, 0, 0); root.updateMatrixWorld()
    const z = vec().subVectors(ends[0], ends[1]).normalize(), q = quat().setFromUnitVectors(this.along, z).multiply(this.gun), x = vec(0, vec(1, 0, 0).applyQuaternion(q).y < 0 ? -1 : 1, 0)
    // In the air the gun turns with its two ends. On the ground it comes to lie on its side.
    x.addScaledVector(z, -x.dot(z)).normalize()
    if (this.flat > 0 && x.lengthSq() > 0.5) q.slerp(quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, vec().crossVectors(z, x), z)), this.flat)
    rig.gunRot.copy(q); rig.gunAt.copy(ends[0]).addScaledVector(z, -0.22).sub(base)
    const go = (a: string, b: string) => vec().subVectors(P[N[b]], P[N[a]]), wide = go('armL', 'armR'), hip = go('legL', 'legR'), soft = Math.min(1, this.time * 2.2), hang = (c: number) => { const p = PARENT[c]; pos[c].subVectors(rest[c], rest[p]).applyQuaternion(rot[p]).add(pos[p]) }
    JOINTS.forEach(([b], i) => pos[I[b]].subVectors(P[i], base))
    frame(rot[0], Y, X, go('hips', 'ribs'), hip); frame(rot[I.chest], Y, X, go('ribs', 'chest'), wide); rot[I.waist].copy(rot[0]).slerp(rot[I.chest], 0.35); rot[I.ribs].copy(rot[0]).slerp(rot[I.chest], 0.7)
    hang(I.waist); hang(I.neck)
    const up = vec().subVectors(rest[I.head], rest[I.chest]).normalize(); frame(rot[I.head], up, X, go('chest', 'head'), wide); rot[I.head].multiply(quat().setFromEuler(new THREE.Euler(-0.25 * soft, 0, 0.3 * soft))); rot[I.neck].copy(rot[I.chest]).slerp(rot[I.head], 0.5)
    for (const s of ['R', 'L'] as const) {
      rot[I[`clav${s}`]].copy(rot[I.chest]); hang(I[`clav${s}`])
      for (const [a, b, c] of [['arm', 'fore', 'hand'], ['leg', 'shin', 'foot']] as const) {
        const A = a + s, B = b + s, C = c + s, bend = go(A, B).normalize().sub(go(B, C).normalize()), ahead = a === 'leg' ? this.ahead : vec().copy(this.ahead).negate()
        // Nearly straight limbs have no bend to go by.
        bend.addScaledVector(ahead, 0.35)
        const { back, dir } = LIMBS[a === 'arm' ? 'arm' : 'leg']
        frame(rot[I[A as Bone]], dir[A], back, go(A, B), bend); frame(rot[I[B as Bone]], dir[B], back, go(B, C), bend)
        const h = I[C as Bone]; rot[h].copy(rot[I[B as Bone]]).multiply(quat().copy(this.rel[h]).slerp(quat().setFromEuler(new THREE.Euler(c === 'foot' ? -0.45 : -0.2, 0, 0)), soft * 0.8))
        if (c === 'hand') for (let j = 1; j <= 15; j++) { const f = h + j; hang(f); rot[f].copy(rot[PARENT[f]]).multiply(quat().copy(this.rel[f]).slerp(quat(), soft * 0.55)) }
        else { hang(h + 1); rot[h + 1].copy(rot[h]) }
      }
    }
    for (const b of ['eyeR', 'eyeL', 'lidR', 'lidL', 'jaw'] as const) { hang(I[b]); rot[I[b]].copy(rot[I.head]); if (b[0] === 'l') pos[I[b]].add(vec(0, -0.0085 * soft, 0).applyQuaternion(rot[I.head])) }
  }
}
