/** Riding a rope: the trolley sits on the very rope one sees in the world, and the left hand hangs from it. */
import * as THREE from 'three'
import type { HandsState } from '../hands.ts'
import { strand } from '../ropes.ts'
import { ROPE, trolley } from './kit.ts'
import type { Reach } from './places.ts'
import { Spring } from './sway.ts'
import { clamp, mix, ramp } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3
/** A rope as seen from the eye: how it lies there, and the point of it nearest to the eye. x to the right, y up, z behind. */
export function ropeFrom(z: { a: readonly number[]; b: readonly number[] }, back: boolean, cam: THREE.Camera) {
  const a = new V(...(z.a as [number, number, number])), way = new V(...(z.b as [number, number, number])).sub(a).normalize(), at = cam.position.clone().sub(a), turn = q1.copy(cam.quaternion).invert()
  at.copy(a).addScaledVector(way, at.dot(way)).sub(cam.position)
  return { zipDir: way.multiplyScalar(back ? -1 : 1).applyQuaternion(turn), zipAt: at.applyQuaternion(turn) }
}
const q1 = new Q(), m1 = new THREE.Matrix4(), way = new V(), from = new V(), up = new V(), lean = new V(), X = new V(), Y = new V(), Z = new V(), at = new V(), bar = new V(), f = new V(), u = new V(), RIGHT = new V(1, 0, 0)
/** Where on the screen the wheels would like to be, up from the middle, and how near and far the arm lets them be. */
const HIGH = 0.68, NEAR = -0.46, FAR = -0.8

export class Ride {
  private rail = trolley(); private rope = strand(0.34); private spun = 0; private time = 0; private swing = new Spring(38, 3.4)
  readonly root = this.rail.root
  constructor() { this.rope.layers.set(1); this.rope.frustumCulled = false; this.rail.head.add(this.rope) }
  /** `k` is how much we hang. `lens` and `near` are how wide the world and the hands are seen: tangents of half the height. */
  hang(L: Reach, k: number, s: HandsState, lens: number, near: number, dt: number) {
    const { rail, root, swing } = this, d = s.zipDir, p = s.zipAt, w = near / lens
    this.time += dt; swing.v += clamp(s.turnX, -0.2, 0.2) * 5; swing.step(dt); rail.spin((this.spun -= dt * Math.min(48, s.speed * 5)))
    // The hands have a longer lens than the world. Seen through it, the rope is this line.
    from.set(p?.x ?? 0, p?.y ?? 0.39, p?.z ?? 0); up.copy(from).normalize(); if (up.y < 0.3) up.set(0, 1, 0)
    way.set(d?.x ?? 0, d?.y ?? 0, d?.z ?? -1); if (way.z > 0) way.negate()
    from.x *= w; from.y *= w; way.x *= w; way.y *= w; way.normalize()
    // The spot of it that is high in the picture and within reach. Where the rope leaves the picture, the hand stays and the wheels go out at the top.
    const flat = Math.min(way.z, -0.12), rise = HIGH * near, slope = way.y + rise * flat, far = clamp(slope < -0.03 ? from.z - ((from.y + rise * from.z) / slope) * flat : FAR, FAR, NEAR), along = (far - from.z) / flat
    at.copy(from).addScaledVector(way, along); at.z = far
    const right = 0.02 - s.ads * 0.1, x = clamp(at.x, -0.3, right), off = ramp(Math.abs(at.x - x), 0.01, 0.2)
    at.x = x; at.y = clamp(at.y, 0.19, 0.36) + off * 0.15 + (1 - k) * 0.35
    // The weight hangs a little to the left, and swings.
    way.normalize(); lean.copy(up).addScaledVector(way, -up.dot(way)).normalize(); lean.applyAxisAngle(way, 0.36 + swing.x + Math.sin(this.time * 2.1) * 0.05)
    Y.copy(lean); Z.copy(way).negate(); X.crossVectors(Y, Z); rail.head.quaternion.setFromRotationMatrix(m1.makeBasis(X, Y, Z))
    at.addScaledVector(Y, Math.sin(this.time * 47) * 0.0007); rail.head.position.copy(at); this.rope.scale.set(w, w, 1); this.rope.visible = off < 0.02 && k > 0.97
    // The bar turns freely under it and stays square to the eye.
    X.copy(RIGHT).addScaledVector(Y, -Y.x).normalize(); Z.crossVectors(X, Y); q1.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); rail.grip.quaternion.copy(q1); bar.copy(at).addScaledVector(Y, -ROPE); rail.grip.position.copy(bar)
    f.set(0.08, 1, -0.1).normalize().applyQuaternion(q1); u.set(-0.1, 0.12, 1).normalize().applyQuaternion(q1)
    bar.addScaledVector(f, -0.082).addScaledVector(u, 0.034)
    L.go(k, bar.x, mix(bar.y - 0.1, bar.y, k), bar.z, [f.x, f.y, f.z], [u.x, u.y, u.z], [0.2, 0.78, -0.66], 'handle'); L.from.set(bar.x - 0.16, bar.y - 0.4, bar.z + 0.52); L.body.set(bar.x - 0.3, bar.y - 0.62, bar.z + 0.3)
    root.visible = k > 0.05
  }
}
