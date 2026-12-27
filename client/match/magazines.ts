/** What a gun has no more use for. Spent magazines are let go of: ours by the hand that fetches the next one, other people's straight out of the gun. Cases fly out with the shot, or when the bolt is pulled. */
import * as THREE from 'three'
import type { Effects } from '../gfx/fx.ts'
import { seems, type Hands, type HandsState } from '../gfx/hands.ts'
import type { Gun3D } from '../gfx/guns.ts'
import type { View } from '../gfx/view.ts'
import { pulled, swapped } from '../sound/hands.ts'
import { V } from './util.ts'

const q = new THREE.Quaternion(), go = new V(), at = new V(), out = new V(), any = (n: number) => (Math.random() - 0.5) * 2 * n
/** Ours, once a frame after the hands have moved. The hand is empty from the moment it lets go until it is out of sight. */
export class Magazines {
  private was = -1; private shot = 0
  constructor(private fx: Effects, private view: Pick<View, 'camera' | 'near'>) {}
  reset() { this.was = -1; this.shot = 0 }
  /** `hidden` is a gun behind its own scope. */
  frame(hands: Pick<Hands, 'gun' | 'port'>, s: Pick<HandsState, 'gun' | 'reload' | 'empty' | 'shot'>, speed: V, hidden: boolean) {
    const { gun } = hands, { camera: cam, near } = this.view, r = s.reload, before = this.was, shot = this.shot, late = pulled(s.gun); this.was = r; this.shot = s.shot
    if (!gun || gun.id !== s.gun) return
    // Whoever fired long ago, or has just taken this gun up, has nothing left to throw out.
    if (!hidden && (shot < late || s.shot < shot) && s.shot >= late && s.shot < late + 0.25) this.fx.shell(hands.port(at, cam, near), out.set(1, 0.35, 0.1).applyQuaternion(cam.quaternion), gun.id, go.set(speed.x, 0, speed.z))
    const mag = gun.parts.mag; if (!mag) return
    const [gone, home] = swapped(s.gun, s.empty), drop = gone + (home - gone) * 0.3, next = gone + (home - gone) * 0.55
    mag.visible = !(r > drop && r < next)
    if (gone < 0 || !(before < drop && r >= drop && r < next)) return
    const o = gun.spent()!; seems(o.position.sub(cam.position).applyQuaternion(q.copy(cam.quaternion).invert()), cam, near)
    this.fx.litter(o, go.set(-0.7 + any(0.25), 0.3, -1.4).applyQuaternion(cam.quaternion).add(speed))
  }
}
/** Somebody else's falls out by its own weight, this far into the reload. */
export const SHED = 0.22
export function shed(fx: Effects, gun: Gun3D | null | undefined, speed: { vx: number; vz: number }) { const o = gun?.spent(); if (o) fx.litter(o, go.set(speed.vx + any(0.3), -1, speed.vz + any(0.3))) }
