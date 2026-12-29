/** An arm with Benny on it: he lies along the right one, the left one strokes him, and his mood follows what is being done. */
import * as THREE from 'three'
import type { Benny } from '../benny.ts'
import type { HandsState } from '../hands.ts'
import { Reach } from './places.ts'
import { hump } from './springs.ts'
import { clamp, mix } from '../../sums.ts'

const V = THREE.Vector3
/** On him, where a hand starts a stroke, over the back of his head, and where it ends, before the tail. */
const BROW = new V(-0.004, 0.232, -0.235), RUMP = new V(0.002, 0.152, -0.015)
const p = new V(), d = new V(), u = new V(), f = new V()
export class Perch {
  readonly R = new Reach('R'); readonly L = new Reach('L')
  private stroke = 9; private big = false; private last = 9; private deep = 0
  /** He has just been taken up: that has to be paid for. */
  taken() { this.stroke = 0 }
  /** `on` is where he is in front of the eye. `asked` is how much he is to look at us. */
  update(dt: number, cat: Benny, on: THREE.Object3D, s: HandsState, asked: number) {
    const m = cat.mood, { R, L } = this
    if (s.shot < this.last) { this.big = this.deep > 0.98; if (s.shot < 0.3) this.stroke = 9 } this.last = s.shot; this.deep = s.ads
    this.stroke += dt
    // One long stroke when he comes up, two while he gets his breath back.
    const t = s.reload >= 0 ? (s.reload * 2) % 1 : this.stroke / 1.15, k = s.melee >= 0 || s.ads > 0.1 ? 0 : t < 1 ? hump(t, 0, 0.18, 0.78, 1) : 0, along = clamp((t - 0.14) / 0.68), way = along * along * (3 - 2 * along)
    Object.assign(m, { shot: s.shot, big: this.big, charge: s.shot < 0.1 ? 0 : s.ads, stroke: k, swipe: s.melee, wash: s.reload >= 0 ? s.reload : -1, regard: asked, speed: s.speed, ahead: clamp(-Math.atan2(p.set(0, 0, -1).applyQuaternion(on.quaternion).x, -p.z) * -1, -1, 1) })
    cat.update(dt)
    const to = (r: Reach, at: THREE.Vector3, fingers: THREE.Vector3, back: THREE.Vector3, fore: THREE.Vector3, pose: 'fist' | 'flat' | 'open') => { for (const x of [fingers, back, fore]) x.applyQuaternion(on.quaternion); at.applyQuaternion(on.quaternion).add(on.position); r.go(1, at.x, at.y, at.z, fingers.toArray(), back.toArray(), fore.toArray(), pose) }
    R.rest(); L.rest()
    to(R, p.set(0, -0.012, -0.225), d.set(-0.04, -0.12, -1), u.set(0, 1, -0.12), f.set(-0.02, 0.05, -1), 'fist')
    // The palm goes down his back. Between strokes the hand is out of the picture.
    p.lerpVectors(BROW, RUMP, way); p.y += Math.sin(way * Math.PI) * -0.012; d.set(0.86, -0.12, -0.5); u.set(0.12, 1, 0.1); p.addScaledVector(d, -0.105); to(L, p, d, u, f.set(0.42, 0.72, -0.5), 'flat')
    L.wrist.lerp(p.set(-0.24, -0.42, -0.16), 1 - k); L.from.y = mix(-0.62, -0.5, k)
  }
}
