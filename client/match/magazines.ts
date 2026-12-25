/** Spent magazines are let go of: ours by the hand that fetches the next one, other people's straight out of the gun. */
import * as THREE from 'three'
import type { Effects } from '../gfx/fx.ts'
import type { HandsState } from '../gfx/hands.ts'
import type { Gun3D } from '../gfx/guns.ts'
import { swapped } from '../sound/hands.ts'
import { V } from './util.ts'

const q = new THREE.Quaternion(), go = new V(), any = (n: number) => (Math.random() - 0.5) * 2 * n
/** Ours, once a frame after the hands have moved. The hand is empty from the moment it lets go until it is out of sight. */
export class Magazines {
  private was = -1
  constructor(private fx: Effects) {}
  frame(gun: Gun3D | null, s: Pick<HandsState, 'gun' | 'reload' | 'empty'>, cam: THREE.PerspectiveCamera, near: THREE.PerspectiveCamera, speed: V) {
    const mag = gun?.parts.mag, r = s.reload, before = this.was; this.was = r
    if (!gun || !mag || gun.id !== s.gun) return
    const [out, home] = swapped(s.gun, s.empty), drop = out + (home - out) * 0.3, next = out + (home - out) * 0.55
    mag.visible = !(r > drop && r < next)
    if (out < 0 || !(before < drop && r >= drop && r < next)) return
    const o = gun.spent()!, k = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((near.fov * Math.PI) / 360)
    // Hands are drawn through a longer lens. This is where the magazine seems to be.
    o.position.sub(cam.position).applyQuaternion(q.copy(cam.quaternion).invert()); o.position.x *= k; o.position.y *= k; o.position.applyQuaternion(cam.quaternion).add(cam.position)
    this.fx.litter(o, go.set(-0.7 + any(0.25), 0.3, -1.4).applyQuaternion(cam.quaternion).add(speed))
  }
}
/** Somebody else's falls out by its own weight, this far into the reload. */
export const SHED = 0.22
export function shed(fx: Effects, gun: Gun3D | null | undefined, speed: { vx: number; vz: number }) { const o = gun?.spent(); if (o) fx.litter(o, go.set(speed.vx + any(0.3), -1, speed.vz + any(0.3))) }
