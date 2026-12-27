/** The final kill with something thrown: the camera flies behind it, waits beside it until it goes off, and then stays with whoever it caught. */
import type { Game } from '../game.ts'
import { settings } from '../settings.ts'
import { aside, Beside, chest, look, type Shot } from './shots.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, mix, part, V } from './util.ts'

const none = new V()
export function follow(g: Game, d: Deed, name: number, short = false): Shot {
  const r = g.replay, cam = g.view.camera, it = new V(), was = new V(), them = new V(), way = new V(), turn = new V(), at = new V(), aim = new V(), beside = new Beside(g); let set = false, after = 0
  return dt => {
    // It flies a little slower than it did, and time nearly stands still when it goes off.
    r.speed = r.since < 0 ? mix(short ? 1 : 0.75, 0.14, ease((r.since + 26) / 24)) : after < 0.25 ? 0.14 : mix(0.3, 1, ease((after - 0.25) / 0.9))
    r.frame(dt); const now = g.things.flies(name); chest(g, d.to, them, at.set(...d.at)); g.view.look.slow = 1
    if (now) {
      it.copy(now); if (!set) was.copy(it)
      // From behind it, seen the way it flies and more and more toward whom it will catch, so both are in the picture.
      const near = Math.hypot(them.x - it.x, them.z - it.z); turn.copy(it).sub(was).setY(0); if (turn.lengthSq() > 1e-6) turn.normalize(); if (near > 0.6) turn.addScaledVector(at.set(them.x - it.x, 0, them.z - it.z), 0.8 / near); was.copy(it)
      if (!way.lengthSq()) { if (turn.lengthSq() < 0.01) turn.set(0, 0, 1); way.copy(turn).normalize() } else if (turn.lengthSq() > 0.01) way.lerp(turn.normalize(), part(dt, 3)).normalize()
    }
    if (r.since < 0) {
      const back = 1.7, up = 0.62; at.set(-way.x * back, up, -way.z * back); const l = at.length(), free = Math.max(0.35, Math.min(l, g.cast(it, at.multiplyScalar(1 / l), l + 0.2, none) - 0.2)); at.multiplyScalar(free).add(it)
      const k = set ? part(dt, 10) : 1; cam.position.lerp(at, k); aim.copy(it).lerp(them, clamp(1 - it.distanceTo(them) / 14, 0, 0.45)); look(cam, aim, set ? part(dt, 9) : 1); set = true
    } else {
      if (after === 0) { way.copy(cam.position).sub(them).setY(0); if (way.lengthSq() < 0.05) way.set(0, 0, 1); way.normalize() }
      after += dt; beside.place(them, way, 2.7 + after * 0.15, mix(0.5, 0.95, ease(after / 0.9)), dt, at); if (beside.cut) g.view.cut = true
      cam.position.lerp(at, beside.cut ? 1 : part(dt, 6)); look(cam, them, beside.cut ? 1 : part(dt, 6)); const k = g.fx.shake * settings.shake * 0.04; cam.rotateX((Math.random() - 0.5) * k); cam.rotateY((Math.random() - 0.5) * k)
    }
    aside(g, d, cam.position, them); g.view.setFov(68); g.view.look.focus = Math.max(0.4, cam.position.distanceTo(r.since < 0 ? it : them))
    return after < (short ? 1.7 : 2.4)
  }
}
