/** The camera while we are down: pulls clear of walls, roofs and gear to frame our body and who did it, then watches a team mate through their eyes (or over their shoulder) when there is no coming back this round. When the last of them falls, it pulls back from that body the same way. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { across, upright } from '../gfx/angle.ts'
import type { Way } from '../hud/types.ts'
import { settings } from '../settings.ts'
import { Cover, standing, within, type Box } from './filled.ts'
import type { Other } from './people.ts'
import type { Deed } from './tape.ts'
import { clamp, DOWN, ease, mix, part, UP, V } from './util.ts'

/** How long the look back lasts before we join a mate, when there is no coming back. `VIEW` is the most a free view and free room beside the camera can count for. */
const LOOK = 2.6, NEAR = 1.6, VIEW = 31, ROOM = 0.4, SIDE = 0.25, THROW = 1.2, none = new V(), t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), t6 = new V(), t7 = new V(), t8 = new V(), aim = new V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4()
const ANGLES = [0, 0.42, -0.42, 0.85, -0.85, 1.3, -1.3, 1.8, -1.8, 2.35, -2.35, Math.PI]
const TIERS: readonly (readonly [number, number])[] = [[1.35, 2.55], [2.25, 3.2], [3.35, 3.85], [4.3, 3.2]]
const CONE: readonly (readonly [number, number])[] = [[0, 0], [0.28, 0], [-0.28, 0], [0, 0.18], [0, -0.18], [0, -0.26]]
const SIDES = [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]
const STEP: Way = { keys: ['ads', 'fire'], buttons: ['lb', 'rb'], text: 'Switch' }
export class Down {
  time = 0
  /** Set once KillCam ends or is skipped in Fuse so spectating begins at once. */
  readyWatch = false
  /** First person through the mate's eyes by default; over the shoulder as a second choice. */
  third = false
  /** Where the camera goes, and where our body was when that was chosen. */
  private to = new V(); private stood = new V(); private goal = new V(); private via: V | null = null; private picked = false; private recheck = 0
  private feet = new V(); private bodyPt = new V(); private killerPt = new V(); private killerAt = new V(); private hasKiller = false; private pushDir = new V()
  private speed = new V(); private roll = 0; private wide: number; private spot = new V(); private watch = -1; private wish = -1; private povSeat = -1; private lastAlong = -1; private look = new THREE.Quaternion(); private things: Box[] = []; private near = new Cover()
  /** Whose body the picture shows, and who did it. */
  private whose: number; private foe = -1

  /** `by` is the seat that did it, `deed` what there is to show of it, `push` which way it threw us. */
  constructor(private g: Game, at: V, by: number, moving: V, push: V, readonly deed?: Deed) {
    this.whose = g.me; this.wide = across(g.view.camera.fov); this.from(at, g.input.yaw, by, moving, push)
  }
  /** Lets go of the eyes at `at` that somebody was hit in. */
  private from(at: V, yaw: number, by: number, moving: V, push: V) {
    const g = this.g
    this.speed.copy(moving).multiplyScalar(0.25); this.picked = false; this.via = null; this.recheck = 0; this.foe = by === this.whose ? -1 : by; this.hasKiller = false
    this.pushDir.set(push.x, 0, push.z)
    if (this.pushDir.lengthSq() > 1e-4) this.pushDir.normalize(); else this.pushDir.set(Math.sin(yaw), 0, Math.cos(yaw))
    this.roll = clamp((push.x * Math.cos(yaw) - push.z * Math.sin(yaw)) * -0.06, -0.1, 0.1)
    this.look.copy(g.view.camera.quaternion)
    // Any prop already touching our eye is left out.
    this.things = standing(g.map).filter(b => !within(b, at, 0.15))
    const fl = this.floorBelow(at.x, at.y, at.z)
    this.feet.set(at.x, fl > -900 ? Math.max(fl, at.y - 1.66) : at.y - 1.5, at.z)
    const killer = g.people.get(this.foe)
    if (killer) { this.killerAt.copy(killer.at); this.hasKiller = true }
  }
  /** The seat whose eyes we are looking out of in first person, or -1. */
  get eyes() { return !this.third && this.watch >= 0 ? this.watch : -1 }
  /** Height of the solid floor directly beneath `y` (never casting from above a roof or ledge). */
  private floorBelow(x: number, y: number, z: number) { const top = y + 0.08, d = this.g.cast(t4.set(x, top, z), DOWN as V, 8, none); return d < 8 ? top - d : -999 }
  /** Distance a ray travels before hitting a solid or a nearby visual prop. */
  private castOpen(from: V, dir: V, max: number, near: Cover) {
    const dist = Math.min(max, this.g.cast(from, dir, max, none))
    if (dist <= 0) return 0
    return dist * near.open(from, t5.copy(from).addScaledVector(dir, dist), 0.02, true)
  }
  /** Whether the line from `a` to `b` is clear of solids and nearby clutter. */
  private segClear(a: V, b: V, near: Cover, pad = 0.3) {
    const w = t3.copy(b).sub(a), l = w.length()
    return l < 0.05 || this.castOpen(a, w.multiplyScalar(1 / l), l, near) > l - pad
  }
  /** Where our body is (on the floor or still falling in mid-air), clamped so a ragdoll cannot drag the anchor inside a wall. */
  private lies(o: Other) {
    const root = o.man.root.position, head = o.man.headTop(t6), headY = head.y
    this.spot.copy(head).lerp(root, 0.35)
    const from = t1.set(this.feet.x, this.feet.y + 0.5, this.feet.z), to = t2.set(this.spot.x, this.feet.y + 0.5, this.spot.z)
    const way = t3.copy(to).sub(from), l = way.length()
    if (l > 0.05) {
      const free = this.g.cast(from, way.multiplyScalar(1 / l), l + 0.25, none) - 0.25
      if (free < l) this.spot.set(from.x + way.x * Math.max(0, free), root.y, from.z + way.z * Math.max(0, free))
    }
    const baseY = Math.min(headY, root.y), fl = this.floorBelow(this.spot.x, Math.max(baseY, this.feet.y) + 0.4, this.spot.z)
    return this.spot.setY(fl > -900 ? Math.max(fl, baseY) : baseY)
  }
  /** Forward unit vector that frames both our fallen body and the killer (or their direction). */
  private aimDir(camPos: V, bodyPt: V, killerPt: V | null, out: V) {
    const uB = t1.copy(bodyPt).sub(camPos)
    if (uB.lengthSq() < 1e-4) uB.set(0, -1, 0); else uB.normalize()
    if (!killerPt) return out.copy(uB)
    const uK = t2.copy(killerPt).sub(camPos)
    if (uK.lengthSq() < 1e-4) return out.copy(uB)
    uK.normalize()
    const dot = clamp(uB.dot(uK), -1, 1)
    // Favor the killer slightly while keeping our body in the lower foreground whenever both fit.
    const want = dot > 0.65 ? 0.56 : dot > 0.3 ? mix(0.66, 0.56, (dot - 0.3) / 0.35) : mix(0.84, 0.66, clamp((dot + 0.4) / 0.7, 0, 1))
    // But never so far that our body leaves the picture: less room above and below than at the sides.
    const wide = Math.sqrt(1 - dot * dot), flat = wide > 1e-3 ? Math.min(1, Math.hypot(uK.x - uB.x * dot, uK.z - uB.z * dot) / wide) : 0, room = Math.tan(ROOM + SIDE * flat ** 4), w = Math.min(want, room / Math.max(1e-3, wide + room * (1 - dot)))
    out.copy(uB).lerp(uK, w)
    return out.lengthSq() > 1e-4 ? out.normalize() : out.copy(uK)
  }
  /** Checks a 6-ray view cone (including a lower ray that catches roofs right below the lens). */
  private coneClear(pos: V, fwd: V, near: Cover) {
    const right = t6.crossVectors(fwd, UP as V)
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0); else right.normalize()
    const up = t7.crossVectors(right, fwd).normalize()
    let center = 4.5, worst = 4.5, blocked = 0
    for (let i = 0; i < CONE.length; i++) {
      const [rx, ry] = CONE[i]
      t8.copy(fwd).addScaledVector(right, rx).addScaledVector(up, ry).normalize()
      const d = this.castOpen(pos, t8, 4.5, near)
      if (i === 0) center = d
      if (d < worst) worst = d
      if (d < NEAR) blocked++
    }
    return { center, worst, blocked }
  }
  /** Whether a world point lies comfortably inside the 16:9 camera frustum from `pos` looking along `fwd`, so many degrees across. */
  private inFrame(pos: V, fwd: V, pt: V, wide: number) {
    const right = t6.crossVectors(fwd, UP as V)
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0); else right.normalize()
    const up = t3.crossVectors(right, fwd).normalize(), v = t4.copy(pt).sub(pos), z = v.dot(fwd)
    if (z <= 0.35) return false
    const tY = Math.tan((upright(wide) * Math.PI) / 360), tX = tY * (16 / 9)
    return Math.abs(v.dot(right) / z) < tX * 0.86 && Math.abs(v.dot(up) / z) < tY * 0.86
  }
  /** Searches behind, beside and above the body for an unobstructed vantage that shows body + killer without near surfaces. */
  private pickVantage(body: V, bodyPt: V, killerPt: V | null, near: Cover) {
    const g = this.g, lowWater = (g.map.water ?? -99) + 0.9, fov = settings.fov - 8
    const room = g.cast(t1.set(body.x, body.y + 0.35, body.z), UP as V, 6.0, none)
    const pivot = new V(body.x, body.y + Math.min(1.25, Math.max(0.45, room - 0.35)), body.z)
    const back = new V()
    if (killerPt) back.set(body.x - killerPt.x, 0, body.z - killerPt.z)
    if (back.lengthSq() < 1e-3) back.copy(this.pushDir)
    back.normalize()
    const dir = new V(), launch = new V(), cand = new V(), fwd = new V(), bestPos = new V(), bestVia = new V()
    // How far the shot will still throw the body. The camera goes along, so a place has to be good there too: free, with our body in sight and whoever did it in the picture.
    const thrown = new V(), later = new V(), lies = new V(), ahead = new V()
    if (!this.picked && killerPt) thrown.copy(this.pushDir).multiplyScalar(Math.max(0, Math.min(THROW, g.cast(t1.set(body.x, body.y + 0.4, body.z), this.pushDir, THROW + 0.4, none) - 0.4)))
    let best = -1e9, useVia = false, lastRise = -1e9
    const evalCand = (p: V, via: V, a: number, rise: number) => {
      // Nudge clear of side walls, floor and ceiling without ever stepping onto an overhead roof.
      for (const s of SIDES) { const d = g.cast(p, s, 0.42, none); if (d < 0.42) p.addScaledVector(s, d - 0.42) }
      const fl = this.floorBelow(p.x, p.y, p.z)
      const minY = Math.max(lowWater, fl > -900 ? fl + 0.6 : -99)
      if (p.y < minY) p.y = minY
      const ceil = g.cast(p, UP as V, 1.0, none)
      if (ceil < 0.35) p.y -= 0.35 - ceil
      if (p.y < minY - 0.05) return
      this.aimDir(p, bodyPt, killerPt, fwd)
      // What costs nothing is counted first, then what decides most. A place that cannot win any more, however good the rest of it is, is given up at once: all this happens in the one picture somebody falls in.
      const dB = p.distanceTo(bodyPt), bIn = this.inFrame(p, fwd, bodyPt, fov), kIn = !!killerPt && this.inFrame(p, fwd, killerPt, fov), horiz = Math.hypot(p.x - bodyPt.x, p.z - bodyPt.z)
      let score = (bIn ? 12 : 0) + (kIn ? 28 : 0) - Math.abs(a) * 1.3 - Math.max(0, rise - 1.9) * 1.6
      // Never perch low over an elevated roof or container top above where our body lies.
      if (fl > body.y + 0.9 && p.y - fl < 1.35) score -= 35
      if (horiz < 1.1) score -= (1.1 - horiz) * 28
      const both = bIn && kIn ? 24 : 0, foe = killerPt ? 38 : 0
      if (score + 35 + foe + both + VIEW <= best) return
      if (near.holds(p, 0.32) || !this.segClear(via, p, near, 0.25)) return
      const seesB = dB > 0.45 && this.segClear(p, bodyPt, near, 0.35)
      score += seesB ? 30 + (dB >= 1.4 && dB <= 4.8 ? 5 : 0) + both : -85
      if (score + foe + VIEW <= best) return
      if (killerPt) {
        const toK = t1.copy(killerPt).sub(p), dK = toK.length()
        const hitK = dK < 0.4 ? dK : this.castOpen(p, toK.multiplyScalar(1 / dK), dK, near)
        score += dK < 0.5 || hitK > dK - 0.55 ? 38 : Math.min(hitK / Math.max(dK, 1), 1) * 12
        if (score + VIEW <= best) return
      }
      if (thrown.lengthSq() > 0.01) {
        const free = this.segClear(p, later.copy(p).add(thrown), near, 0.02) && this.segClear(later, lies.copy(bodyPt).add(thrown), near, 0.35)
        if (!free) score -= 25
        else if (killerPt) { this.aimDir(later, lies, killerPt, ahead); if (!this.inFrame(later, ahead, killerPt, fov)) score -= 25 }
      }
      const cone = this.coneClear(p, fwd, near)
      if (cone.center < NEAR) score -= 140 + (NEAR - cone.center) * 90; else score += Math.min(cone.center, 4) * 3
      if (cone.worst < NEAR) score -= 35 * cone.blocked + (NEAR - cone.worst) * 45; else score += Math.min(cone.worst, 3) * 4.5
      let sideMin = 0.9
      for (const s of SIDES) sideMin = Math.min(sideMin, g.cast(p, s, 0.9, none))
      score += sideMin < 0.35 ? -40 : sideMin * 3
      const direct = this.segClear(g.view.camera.position, p, near, 0.28)
      if (direct) score += 2.5
      if (score > best) { best = score; bestPos.copy(p); bestVia.copy(via); useVia = !direct }
    }
    for (const [rise, reach] of TIERS) {
      const y = body.y + Math.min(rise, Math.max(0.75, room - 0.4))
      if (y - lastRise < 0.4) continue
      lastRise = y
      launch.set(body.x, y, body.z)
      // Clamp launch below any prop overhead so the vertical stem stays open.
      const upD = y - pivot.y
      if (upD > 0.05) {
        const freeUp = this.castOpen(pivot, UP as V, upD + 0.3, near) - 0.3
        if (freeUp < upD) launch.y = pivot.y + Math.max(0, freeUp)
      }
      for (const a of ANGLES) {
        dir.copy(back).applyAxisAngle(UP as V, a).normalize()
        const free = Math.min(reach, this.castOpen(launch, dir, reach + 0.48, near) - 0.48)
        if (free < 0.85) continue
        cand.copy(launch).addScaledVector(dir, free)
        evalCand(cand, launch, a, rise)
        // Also sample closer when the far end sits above an elevated roof or behind cover.
        if (free > 2.4) { cand.copy(launch).addScaledVector(dir, free * 0.62); evalCand(cand, launch, a, rise) }
      }
    }
    this.stood.copy(body)
    if (best > -1e8) { this.to.copy(bestPos); this.via = useVia ? bestVia.clone() : null }
    else { this.to.copy(pivot).setY(Math.max(pivot.y + 0.5, lowWater)); this.via = null }
  }
  /** Moves the camera towards `to` without a jerk, however far it has to go. */
  private glide(to: V, dt: number, k: number) {
    const p = this.g.view.camera.position
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.speed.addScaledVector(t1.copy(to).sub(p), k * k * h).multiplyScalar(Math.exp(-2 * k * h)); p.addScaledVector(this.speed, h) }
  }
  /** Keeps the camera clear of floor, ceiling, wall skins and prop clutter without snapping onto overhead roofs. */
  private keepSafe(from: V, pos: V, near: Cover) {
    const g = this.g, out = t1.copy(pos).sub(from), l = out.length()
    if (l > 1e-3) {
      out.multiplyScalar(1 / l)
      const free = this.castOpen(from, out, l + 0.32, near) - 0.32
      if (free < l) pos.copy(from).addScaledVector(out, Math.max(0, free))
    }
    for (const s of SIDES) { const d = g.cast(pos, s, 0.36, none); if (d < 0.36) pos.addScaledVector(s, d - 0.36) }
    const fl = this.floorBelow(pos.x, pos.y, pos.z)
    const low = Math.max((g.map.water ?? -99) + 0.9, fl > -900 ? fl + 0.55 : -99)
    if (pos.y < low) pos.y = low
    const ceil = g.cast(pos, UP as V, 1.0, none)
    if (ceil < 0.32) pos.y = Math.max(low, pos.y - (0.32 - ceil))
  }

  /** Picks which team mate to watch before `people.show` runs, so their body is hidden on frame 0 of first-person spectating. */
  pick() {
    // When it ends the picture stays with whom we watch until the films begin.
    const g = this.g, can = g.mode === L.M_FUSE && (g.over ? this.watch >= 0 && !g.director.away : this.readyWatch || this.time > LOOK), mates = can ? g.people.mates() : []
    if (!mates.length) {
      // Whoever it was has left the match: back to where we fell.
      if (this.watch >= 0 && !g.over) { g.view.camera.position.copy(this.to); g.view.cut = true }
      this.leave(); return
    }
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
  /** The last one we could watch fell. There is nobody else's eyes to look out of, so the picture shows them and who did it. */
  private lost(o: Other) {
    const g = this.g, cam = g.view.camera, s = o.seen!; let by = -1
    for (const n of g.snaps) for (const e of n.events) if (e.kind === L.E_KILL && e.b === o.seat) by = e.a
    const killer = by === o.seat ? undefined : g.people.get(by), push = t8.set(0, 0, 0); if (killer) push.copy(o.at).sub(killer.at).setY(0).normalize()
    this.whose = o.seat; this.wide = across(cam.fov); this.from(cam.position.clone().setY(o.at.y + s.h - L.EYE), o.yaw, by, new V(s.vx, s.vy, s.vz), push)
  }
  /** Stops spectating through `Pov`. */
  leave() {
    if (this.watch >= 0) this.g.hud.watching('', 0)
    this.watch = this.lastAlong = -1
    if (this.povSeat >= 0 || this.g.pov.seat >= 0) { this.g.pov.leave(); this.povSeat = -1 }
  }

  frame(dt: number) {
    const g = this.g, cam = g.view.camera; this.time += dt
    if (this.watch >= 0) {
      if (this.third) this.along(dt, this.watch)
      return
    }
    // Out of the sight we may have looked through, to a little closer than usual.
    this.wide = mix(this.wide, settings.fov - 8, part(dt, 9)); g.view.setFov(this.wide)

    const us = g.people.get(this.whose), body = us?.man.dead ? this.lies(us) : this.feet
    const killer = g.people.get(this.foe)
    if (killer && (!killer.man.dead || !this.hasKiller)) { this.killerAt.copy(killer.at); this.hasKiller = true }
    const bodyPt = this.bodyPt.set(body.x, body.y + (us?.man.dead ? 0.5 : 0.95), body.z)
    const killerPt = this.hasKiller ? this.killerPt.set(this.killerAt.x, this.killerAt.y + 1.2, this.killerAt.z) : null
    const near = this.near.take(this.things, body, 6.5)

    if (!this.picked) {
      this.pickVantage(body, bodyPt, killerPt, near)
      this.picked = true
      const first = this.via ?? this.to, pull = t1.copy(first).sub(cam.position), dist = pull.length()
      if (dist > 0.1) {
        pull.multiplyScalar(1 / dist)
        const along = Math.max(0, this.speed.dot(pull))
        this.speed.copy(pull).multiplyScalar(Math.min(6, dist * 2.2) + along)
      } else this.speed.set(0, 0, 0)
    } else if (this.recheck > 0) {
      this.recheck -= dt
    } else if (this.time > 0.28) {
      // Again if a surface drifted too close in front of the lens, or our body slid out of the picture or behind something.
      const fwd = this.aimDir(cam.position, bodyPt, killerPt, aim)
      if (this.coneClear(cam.position, fwd, near).center < NEAR || !this.inFrame(cam.position, fwd, bodyPt, settings.fov - 8) || !this.segClear(cam.position, bodyPt, near, 0.35)) { this.pickVantage(body, bodyPt, killerPt, near); this.recheck = 0.3 }
    }

    // The shot throws our body away from whoever fired it, and so towards the camera behind it: the camera makes room as far as the body goes.
    const goal = this.goal.copy(this.to); goal.x += body.x - this.stood.x; goal.z += body.z - this.stood.z; goal.y += Math.min(0, body.y - this.stood.y + 1.2)
    if (this.via && (cam.position.distanceTo(this.via) < 0.45 || this.segClear(cam.position, goal, near, 0.25))) this.via = null
    const prev = t2.copy(cam.position)
    this.glide(this.via ?? goal, dt, 11)
    this.keepSafe(prev, cam.position, near)

    const fwd = this.aimDir(cam.position, bodyPt, killerPt, aim)
    t1.copy(cam.position).add(fwd)
    // Hide the body until the camera is well clear of helmet, vest and pack.
    if (us?.man.dead) {
      const head = us.man.headTop(t2), root = us.man.root.position, mid = t3.copy(head).lerp(root, 0.5)
      us.man.root.visible = Math.min(head.distanceTo(cam.position), root.distanceTo(cam.position), mid.distanceTo(cam.position)) > 1.15
    }
    this.look.slerp(q.setFromRotationMatrix(m.lookAt(cam.position, t1, UP as V)), part(dt, 18))
    // On a long way round the shortest turn leans. Only the hit may tilt the picture.
    e.setFromQuaternion(this.look); this.look.setFromEuler(e.set(e.x, e.y, 0))
    cam.quaternion.copy(this.look).multiply(q.setFromEuler(e.set(0, 0, this.roll * ease(this.time / 0.1) * Math.exp(-this.time * 5))))
  }
  /** Runs after `eyes.frame` so first-person spectating (`Pov`) and full-colour live look are never overwritten by the dead-body mood. */
  show(dt: number) {
    if (this.watch < 0) return
    const g = this.g, o = g.people.get(this.watch)
    if (!o?.seen?.alive) { this.leave(); if (o?.seen && !g.people.mates().length) { this.lost(o); this.frame(dt) } else if (o) o.man.root.visible = false; return }
    g.view.look.gone = 0; g.view.look.hurt = 0; g.view.look.dying = 0
    if (!this.third) g.pov.frame(dt, o)
    const attack = g.last!.match[L.Match.attack] === g.team, doing = o.seen.work ? (attack ? 'Planting' : 'Defusing') : ''
    const view: Way = { keys: ['jump'], buttons: ['y'], text: this.third ? 'First person' : 'Third person' }
    g.hud.watching(o.who?.name ?? '', o.seen.hp, doing, g.people.mates().length > 1 ? [STEP, view] : [view])
  }
  /** Over the shoulder of a mate (second choice). */
  private along(dt: number, seat: number) {
    const g = this.g, o = g.people.get(seat)!, cam = g.view.camera, fresh = seat !== this.lastAlong, yaw = o.yaw, pitch = o.man.doing.pitch, p = o.at
    this.lastAlong = seat
    const back = t1.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch) + 0.12, Math.cos(yaw) * Math.cos(pitch)).normalize()
    const head = t2.set(p.x + Math.cos(yaw) * 0.45, p.y + o.man.doing.h - 0.18, p.z - Math.sin(yaw) * 0.45)
    const far = Math.max(0.35, Math.min(2.4, g.cast(head, back, 2.6, none) - 0.25))
    head.addScaledVector(back, far)
    const fl = this.floorBelow(head.x, head.y, head.z); if (fl > -900) head.y = Math.max(head.y, fl + 0.45)
    q.setFromEuler(e.set(pitch - 0.05, yaw, 0))
    if (fresh) { cam.position.copy(head); cam.quaternion.copy(q); this.speed.set(0, 0, 0); g.view.cut = true } else { cam.position.lerp(head, part(dt, 18)); cam.quaternion.slerp(q, part(dt, 18)) }
    g.view.setFov(settings.fov - 12)
  }
  /** The next (`dir >= 0`) or previous (`dir < 0`) team mate to watch. */
  private next(dir: number) {
    const l = this.g.people.mates().map(o => o.seat)
    if (l.length && this.watch >= 0) this.wish = l[(l.indexOf(this.watch) + (dir < 0 ? -1 : 1) + l.length) % l.length]
  }
}
