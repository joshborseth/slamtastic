/** The lasers of a match: where each one points is seen by everybody, and so is the lamp of one that points at us. */
import * as THREE from 'three'
import { GRIP, LASER, partOf } from '../../shared/kits.ts'
import { EYE } from '../../shared/layout.ts'
import type { Seen } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { Dots } from '../gfx/dots.ts'
import { OURS, THEIRS } from '../gfx/things.ts'
import type { Other } from './people.ts'
import { clamp, V } from './util.ts'

/** How far a laser reaches, how thick a body is that stops it, how high the eye is under the top of the head. */
const FAR = 90, BODY = 0.23
const from = new V(), way = new V(), to = new V(), none = new V()
/** What has to be known to say whether a laser is on: the gun is up and ready. */
type Busy = Pick<Seen, 'sprint' | 'reload' | 'melee' | 'nade' | 'swap' | 'carry'> & { work: boolean | number }
export const lit = (kit: number, s: Busy) => partOf(kit, GRIP) === LASER && s.sprint < 0.35 && s.reload < 0 && s.melee < 0 && s.nade < 0 && s.swap < 0 && !s.carry && !s.work
/** How far along the light meets somebody who stands `at`: a body is an upright post to it. */
function post(at: V, h: number) {
  const x = at.x - from.x, z = at.z - from.z, flat = way.x * way.x + way.z * way.z || 1, k = (x * way.x + z * way.z) / flat, miss = (x - way.x * k) ** 2 + (z - way.z * k) ** 2, t = k - Math.sqrt(Math.max(0, BODY * BODY - miss) / flat), y = from.y + way.y * t - at.y
  return k > 0 && miss < BODY * BODY && t > 0.3 && y > 0 && y < h ? t : Infinity
}
export class Lasers {
  private dots = new Dots()
  constructor(private g: Game) { g.group.add(this.dots.mesh) }
  clear() { this.dots.clear() }
  /** Somebody else's: `eyes` is whose eyes we look through. */
  of(o: Other, eyes: number) {
    const s = o.seen; if (!s?.alive || o.man.dead || !lit(s.kit, s)) return
    const { g } = this, pitch = o.man.doing.pitch, hue = s.team === g.team ? OURS : THEIRS, cam = g.view.camera.position
    from.set(o.at.x, o.at.y + o.man.doing.h - EYE, o.at.z); way.set(-Math.sin(o.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(o.yaw) * Math.cos(pitch))
    this.point(o.seat, eyes, hue)
    if (!o.man.root.visible || !o.man.beam(from)) return
    // The lamp is only seen from in front, and dazzles whoever it points at.
    const off = way.angleTo(to.copy(cam).sub(from)); if (off < 0.5) this.dots.add(from, hue, off < 0.06 ? 1 + 1.6 * clamp(1 - off / 0.06) * clamp(to.length() / 12) : 0.7 * (1 - off / 0.5))
  }
  /** The one on the gun in front of our eye points where we look, or along `shots` when the head nods. */
  own(seat: number, team: number, shots?: V) { const cam = this.g.view.camera; from.copy(cam.position); if (shots) way.copy(shots); else way.set(0, 0, -1).applyQuaternion(cam.quaternion); this.point(seat, seat, team === this.g.team ? OURS : THEIRS) }
  /** The dot where the way from `from` along `way` meets something. */
  private point(holder: number, eyes: number, hue: THREE.Color) {
    const { g } = this; let far = g.cast(from, way, FAR, none), skin = 0.015
    for (const o of g.people.all.values()) {
      if (o.seat === holder || !o.seen?.alive || o.man.dead) continue
      const t = post(o.at, o.man.doing.h); if (t < far) { if (o.seat === eyes) return; far = t; skin = 0.06 }
    }
    for (const x of g.trainer?.targets.list ?? []) if (x.up) { const t = post(x.at, 1.8); if (t < far) { far = t; skin = 0.06 } }
    if (far < FAR - 0.5) this.dots.add(to.copy(from).addScaledVector(way, far - skin), hue, clamp(1.4 - far / 110))
  }
  dispose() { this.dots.dispose() }
}
