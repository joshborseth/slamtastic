/** The camera while we are down: it is knocked back with us, looks for who did it, then rides along with a team mate if there is no coming back this round. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { settings } from '../settings.ts'
import type { Other } from './people.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, mix, part, UP, V } from './util.ts'

/** How long the look back lasts before we join a mate, when there is no coming back. */
const LOOK = 2.6, none = new V(), t1 = new V(), t2 = new V(), t3 = new V(), aim = new V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4(), ANGLES = [0.8, -0.8, 1.3, -1.3, 0.35, -0.35, 1.9, -1.9, 2.6, -2.6]
export class Down {
  time = 0
  private way: V | null = null; private speed = new V(); private roll = 0; private seen = 0; private spot = new V(); private watch = -1; private wish = -1; private look = new THREE.Quaternion()
  /** `by` is the seat that did it, `deed` what there is to show of it, `push` which way it threw us. */
  constructor(private g: Game, readonly at: V, readonly by: number, moving: V, push: V, readonly deed?: Deed) {
    const yaw = g.input.yaw
    this.speed.copy(moving).multiplyScalar(0.35).addScaledVector(push, 0.35); this.speed.y = Math.min(this.speed.y, 1)
    this.roll = clamp((push.x * Math.cos(yaw) - push.z * Math.sin(yaw)) * -0.14, -0.45, 0.45) || 0.25; this.look.copy(g.view.camera.quaternion)
  }
  /** Whether nothing hides somebody's chest from a place. */
  private sees(from: V, at: V) { const w = t3.copy(at).setY(at.y + 1.2).sub(from), l = w.length(); return this.g.cast(from, w.multiplyScalar(1 / l), l, none) > l - 0.4 }
  /** The ground under whoever fell, wherever they were thrown. */
  private lies(o: Other) { const y = o.man.root.position.y; o.man.headTop(this.spot).lerp(t1.copy(o.man.root.position), 0.3); return this.spot.setY(y) }
  /** Moves the camera towards `to` without a jerk, however far it has to go. */
  private glide(to: V, dt: number, k: number) {
    const p = this.g.view.camera.position
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.speed.addScaledVector(t1.copy(to).sub(p), k * k * h).multiplyScalar(Math.exp(-2 * k * h)); p.addScaledVector(this.speed, h) }
  }

  frame(dt: number) {
    const g = this.g, cam = g.view.camera, low = (g.map.water ?? -99) + 0.9; this.time += dt
    const mates = g.mode === L.M_FUSE && this.time > LOOK ? g.people.mates() : []
    if (mates.length) { this.along(dt, (mates.find(o => o.seat === this.wish) ?? mates.find(o => o.seat === this.watch) ?? mates[0]).seat); return }
    this.watch = this.wish = -1; g.view.setFov(mix(cam.fov, settings.fov - 8, part(dt, 5)))

    const us = g.people.get(g.me), body = us?.man.dead ? this.lies(us) : this.at, killer = this.by === g.me ? undefined : g.people.get(this.by), room = g.cast(t2.copy(body).setY(body.y + 0.4), UP as V, 2.4, none)
    const start = t2.copy(body).setY(body.y + Math.min(1.5, room - 0.3) + 0.4), space = (w: V) => Math.min(3.1, g.cast(start, w, 3.3, none) - 0.2)
    // To the side and behind, as they are thrown away from the killer, where there is room, and best where both can be seen.
    if (!this.way || space(this.way) < 0.7) {
      const back = killer ? body.clone().sub(killer.at).setY(0).normalize() : new V(0, 0, 1); let best = -9
      for (const a of ANGLES) { const w = back.clone().applyAxisAngle(UP as V, a), r = space(w), k = r - Math.abs(Math.abs(a) - 0.8) * 0.35 + (killer && r > 0.7 && this.sees(t1.copy(start).addScaledVector(w, r), killer.at) ? 1.2 : 0); if (k > best) { best = k; this.way = w } }
    }
    const to = start.addScaledVector(this.way!, Math.max(0, space(this.way!))); to.y = Math.max(to.y, low)
    this.glide(to, dt, 7.5)
    // Never through a wall on the way.
    const from = aim.copy(body).setY(body.y + Math.min(1.1, room - 0.2)), out = t1.copy(cam.position).sub(from), l = out.length(), free = g.cast(from, out.multiplyScalar(1 / Math.max(l, 1e-3)), l + 0.25, none) - 0.25
    if (free < l) cam.position.copy(from).addScaledVector(out, Math.max(0, free))
    cam.position.y = Math.max(cam.position.y, low)
    // First we watch ourselves fall, then we find them.
    if (killer) this.seen += (Number(this.sees(cam.position, killer.at)) - this.seen) * part(dt, 9)
    aim.copy(body).setY(body.y + (us?.man.dead ? 0.45 : 0.9))
    if (killer) aim.lerp(t1.copy(killer.at).setY(killer.at.y + 1.2), ease((this.time - 0.7) / 0.6) * 0.75 * this.seen)
    // On the way out of our own head there is nothing to see but the inside of a helmet.
    if (us?.man.dead) us.man.root.visible = us.man.headTop(t1).distanceTo(cam.position) > 0.85
    this.look.slerp(q.setFromRotationMatrix(m.lookAt(cam.position, aim, UP as V)), part(dt, 9 * ease(this.time / 0.35)))
    cam.quaternion.copy(this.look).multiply(q.setFromEuler(e.set(0, 0, this.roll * ease(this.time / 0.14) * Math.exp(-this.time * 2.2))))
  }
  /** Over the shoulder of a mate. */
  private along(dt: number, seat: number) {
    const g = this.g, o = g.people.get(seat)!, cam = g.view.camera, fresh = seat !== this.watch, yaw = o.yaw, pitch = o.man.doing.pitch, p = o.at
    this.watch = this.wish = seat
    const back = t1.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch) + 0.12, Math.cos(yaw) * Math.cos(pitch)).normalize(), head = t2.set(p.x + Math.cos(yaw) * 0.45, p.y + o.man.doing.h - 0.18, p.z - Math.sin(yaw) * 0.45), far = Math.max(0.3, Math.min(2.4, g.cast(head, back, 2.6, none) - 0.2))
    head.addScaledVector(back, far); q.setFromEuler(e.set(pitch - 0.05, yaw, 0))
    if (fresh) { cam.position.copy(head); cam.quaternion.copy(q); this.speed.set(0, 0, 0); g.view.cut = true } else { cam.position.lerp(head, part(dt, 18)); cam.quaternion.slerp(q, part(dt, 18)) }
    g.view.setFov(settings.fov - 12); g.hud.watching(o.who?.name ?? '', o.seen?.hp ?? 0)
  }
  /** The next team mate to watch. */
  next() { const l = this.g.people.mates().map(o => o.seat); if (l.length && this.watch >= 0) this.wish = l[(l.indexOf(this.watch) + 1) % l.length] }
}
