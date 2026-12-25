/** The camera while we are down: knocked back clear of the floor and gear, pans to who did it, then watches a team mate through their eyes (or over their shoulder) when there is no coming back this round. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { settings } from '../settings.ts'
import { between, clutter, within, type Box } from './filled.ts'
import type { Other } from './people.ts'
import type { Deed } from './tape.ts'
import { clamp, DOWN, ease, mix, part, UP, V } from './util.ts'

/** How long the look back lasts before we join a mate, when there is no coming back. */
const LOOK = 2.6, none = new V(), t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), aim = new V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4()
const ANGLES = [0.8, -0.8, 1.3, -1.3, 0.35, -0.35, 1.9, -1.9, 2.6, -2.6]
const SIDES = [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]

export class Down {
  time = 0
  /** Set once KillCam ends or is skipped in Fuse so spectating begins at once. */
  readyWatch = false
  /** First person through the mate's eyes by default; over the shoulder as a second choice. */
  third = false
  private way: V | null = null; private speed = new V(); private roll = 0; private seen = 0; private spot = new V(); private watch = -1; private wish = -1; private povSeat = -1; private lastAlong = -1; private look = new THREE.Quaternion(); private things: Box[]

  /** `by` is the seat that did it, `deed` what there is to show of it, `push` which way it threw us. */
  constructor(private g: Game, readonly at: V, readonly by: number, moving: V, push: V, readonly deed?: Deed) {
    const yaw = g.input.yaw
    this.speed.copy(moving).multiplyScalar(0.35).addScaledVector(push, 0.35)
    // Lift gently out of the body instead of plunging into the floor.
    this.speed.y = clamp(this.speed.y, 0.6, 1.4)
    this.roll = clamp((push.x * Math.cos(yaw) - push.z * Math.sin(yaw)) * -0.14, -0.45, 0.45) || 0.25
    this.look.copy(g.view.camera.quaternion)
    this.things = clutter(g.map, true)
  }
  /** The seat whose eyes we are looking out of in first person, or -1. */
  get eyes() { return !this.third && this.watch >= 0 ? this.watch : -1 }
  /** Whether nothing hides somebody's chest from a place. */
  private sees(from: V, at: V) { const w = t3.copy(at).setY(at.y + 1.2).sub(from), l = w.length(); return this.g.cast(from, w.multiplyScalar(1 / l), l, none) > l - 0.4 }
  /** Height of the solid floor beneath `(x, z)`, starting from above `y`, or -999. */
  private floorAt(x: number, y: number, z: number) { const top = y + 1.2, d = this.g.cast(t4.set(x, top, z), DOWN as V, 4.2, none); return d < 4.2 ? top - d : -999 }
  /** The ground under whoever fell, wherever they were thrown. */
  private lies(o: Other) { const y = o.man.root.position.y; o.man.headTop(this.spot).lerp(t1.copy(o.man.root.position), 0.3); return this.spot.setY(y) }
  /** Moves the camera towards `to` without a jerk, however far it has to go. */
  private glide(to: V, dt: number, k: number) {
    const p = this.g.view.camera.position
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.speed.addScaledVector(t1.copy(to).sub(p), k * k * h).multiplyScalar(Math.exp(-2 * k * h)); p.addScaledVector(this.speed, h) }
  }
  /** Keeps the camera clear of floor, ceiling, wall skins and prop clutter. */
  private clear(from: V, pos: V, near: Box[]) {
    const g = this.g, out = t1.copy(pos).sub(from), l = out.length()
    if (l > 1e-3) {
      out.multiplyScalar(1 / l)
      let keep = Math.min(l, g.cast(from, out, l + 0.35, none) - 0.35)
      if (keep < l) pos.copy(from).addScaledVector(out, Math.max(0, keep))
      for (const b of near) { const u = between(b, from, pos); if (u < 1) pos.lerpVectors(from, pos, Math.max(0, u - 0.08)) }
    }
    for (const s of SIDES) { const d = g.cast(pos, s, 0.36, none); if (d < 0.36) pos.addScaledVector(s, d - 0.36) }
    const floor = this.floorAt(pos.x, Math.max(pos.y, from.y), pos.z)
    const low = Math.max((g.map.water ?? -99) + 0.9, floor > -900 ? floor + 0.55 : -99)
    let hi = 1e9
    if (floor > -900) { const c = g.cast(t4.set(pos.x, floor + 0.25, pos.z), UP as V, 3.0, none); if (c < 3.0) hi = floor + 0.25 + c - 0.28 }
    pos.y = Math.min(hi, Math.max(pos.y, low))
  }

  /** Picks which team mate to watch before `people.show` runs, so their body is hidden on frame 0 of first-person spectating. */
  pick() {
    const g = this.g, can = g.mode === L.M_FUSE && !g.over && (this.readyWatch || this.time > LOOK), mates = can ? g.people.mates() : []
    if (!mates.length) { this.leave(); return }
    const entering = this.watch < 0, w = g.input.watch()
    if (!entering) {
      if (w.view) { this.third = !this.third; g.view.cut = true }
      if (w.step) this.next(w.step)
    }
    const pick = (mates.find(o => o.seat === this.wish) ?? mates.find(o => o.seat === this.watch) ?? mates[0]).seat
    this.watch = this.wish = pick
    if (!this.third) {
      this.lastAlong = -1
      const o = g.people.get(pick)
      if (o && (this.povSeat !== pick || g.pov.seat !== pick)) { g.pov.enter(o); this.povSeat = pick }
    } else if (this.povSeat >= 0) { g.pov.leave(); this.povSeat = -1 }
  }
  /** Stops spectating through `Pov`. */
  leave() {
    this.watch = this.lastAlong = -1
    if (this.povSeat >= 0 || this.g.pov.seat >= 0) { this.g.pov.leave(); this.povSeat = -1 }
  }

  frame(dt: number) {
    const g = this.g, cam = g.view.camera, low = (g.map.water ?? -99) + 0.9; this.time += dt
    if (this.watch >= 0) {
      if (this.third) this.along(dt, this.watch)
      return
    }
    g.view.setFov(mix(cam.fov, settings.fov - 8, part(dt, 5)))

    const us = g.people.get(g.me), body = us?.man.dead ? this.lies(us) : this.at, killer = this.by === g.me ? undefined : g.people.get(this.by)
    const floor = this.floorAt(body.x, body.y, body.z); if (floor > -900 && body.y < floor) body.y = floor
    const near = this.things.filter(b => within(b, body, 5.5))
    const room = g.cast(t2.copy(body).setY(body.y + 0.4), UP as V, 2.4, none)
    const start = t2.copy(body).setY(body.y + Math.min(1.5, Math.max(0.4, room - 0.35)) + 0.4)
    const space = (w: V) => {
      let r = Math.min(3.1, g.cast(start, w, 3.3, none) - 0.35)
      if (r <= 0) return 0
      t3.copy(start).addScaledVector(w, r)
      for (const b of near) { const u = between(b, start, t3); if (u < 1) r = Math.min(r, r * Math.max(0, u - 0.1)) }
      return r
    }
    // To the side and behind, as they are thrown away from the killer, where there is room, and best where both can be seen.
    if (!this.way || space(this.way) < 0.7) {
      const back = killer ? body.clone().sub(killer.at).setY(0).normalize() : new V(0, 0, 1); let best = -9
      for (const a of ANGLES) { const w = back.clone().applyAxisAngle(UP as V, a), r = space(w), k = r - Math.abs(Math.abs(a) - 0.8) * 0.35 + (killer && r > 0.7 && this.sees(t1.copy(start).addScaledVector(w, r), killer.at) ? 1.2 : 0); if (k > best) { best = k; this.way = w } }
    }
    const to = start.clone().addScaledVector(this.way!, Math.max(0, space(this.way!))); to.y = Math.max(to.y, low)
    const toFloor = this.floorAt(to.x, to.y, to.z); if (toFloor > -900) to.y = Math.max(to.y, toFloor + 0.65)
    this.glide(to, dt, 7.5)
    const from = aim.copy(body).setY(body.y + Math.min(1.15, Math.max(0.5, room - 0.25)))
    this.clear(from, cam.position, near)
    // First a brief pull-back, then pan onto who did it before KillCam cuts in.
    if (killer) this.seen += (Number(this.sees(cam.position, killer.at)) - this.seen) * part(dt, 9)
    aim.copy(body).setY(body.y + (us?.man.dead ? 0.5 : 0.95))
    if (killer) aim.lerp(t1.copy(killer.at).setY(killer.at.y + 1.2), ease((this.time - 0.25) / 0.45) * 0.82 * this.seen)
    // Hide our own ragdoll until the camera is well clear of helmet, vest and pack.
    if (us?.man.dead) {
      const head = us.man.headTop(t1), root = us.man.root.position, mid = t3.copy(head).lerp(root, 0.5)
      us.man.root.visible = Math.min(head.distanceTo(cam.position), root.distanceTo(cam.position), mid.distanceTo(cam.position)) > 1.25
    }
    this.look.slerp(q.setFromRotationMatrix(m.lookAt(cam.position, aim, UP as V)), part(dt, 9 * ease(this.time / 0.35)))
    cam.quaternion.copy(this.look).multiply(q.setFromEuler(e.set(0, 0, this.roll * ease(this.time / 0.14) * Math.exp(-this.time * 2.2))))
  }
  /** Runs after `eyes.frame` so first-person spectating (`Pov`) and full-colour live look are never overwritten by the dead-body mood. */
  show(dt: number) {
    if (this.watch < 0) return
    const g = this.g, o = g.people.get(this.watch)
    if (!o?.seen?.alive) { this.leave(); return }
    g.view.look.gone = 0; g.view.look.hurt = 0; g.view.look.dying = 0
    if (!this.third) g.pov.frame(dt, o)
    const attack = g.last!.match[L.Match.attack] === g.team, doing = o.seen.work ? (attack ? 'Planting' : 'Defusing') : ''
    const pad = g.input.using === 'pad', many = g.people.mates().length > 1
    const hint = [many ? (pad ? 'LB / RB Switch' : 'LMB / RMB Switch') : '', pad ? (this.third ? 'Y First person' : 'Y Over shoulder') : (this.third ? 'Space First person' : 'Space Over shoulder')].filter(Boolean).join('   ')
    g.hud.watching(o.who?.name ?? '', o.seen.hp, doing, hint)
  }
  /** Over the shoulder of a mate (second choice). */
  private along(dt: number, seat: number) {
    const g = this.g, o = g.people.get(seat)!, cam = g.view.camera, fresh = seat !== this.lastAlong, yaw = o.yaw, pitch = o.man.doing.pitch, p = o.at
    this.lastAlong = seat
    const back = t1.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch) + 0.12, Math.cos(yaw) * Math.cos(pitch)).normalize()
    const head = t2.set(p.x + Math.cos(yaw) * 0.45, p.y + o.man.doing.h - 0.18, p.z - Math.sin(yaw) * 0.45)
    const far = Math.max(0.35, Math.min(2.4, g.cast(head, back, 2.6, none) - 0.25))
    head.addScaledVector(back, far)
    const floor = this.floorAt(head.x, head.y, head.z); if (floor > -900) head.y = Math.max(head.y, floor + 0.45)
    q.setFromEuler(e.set(pitch - 0.05, yaw, 0))
    if (fresh) { cam.position.copy(head); cam.quaternion.copy(q); this.speed.set(0, 0, 0); g.view.cut = true } else { cam.position.lerp(head, part(dt, 18)); cam.quaternion.slerp(q, part(dt, 18)) }
    g.view.setFov(settings.fov - 12)
  }
  /** The next (`dir >= 0`) or previous (`dir < 0`) team mate to watch. */
  next(dir = 1) {
    const l = this.g.people.mates().map(o => o.seat)
    if (l.length && this.watch >= 0) this.wish = l[(l.indexOf(this.watch) + (dir < 0 ? -1 : 1) + l.length) % l.length]
  }
  /** Switches between looking through their eyes and over their shoulder. */
  toggle() { if (this.watch >= 0) { this.third = !this.third; this.g.view.cut = true } }
}
