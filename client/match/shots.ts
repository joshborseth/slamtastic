/** Camera moves for the final kill: along with the bullet, or around the two of them. */
import * as THREE from 'three'
import type { Game } from '../game.ts'
import { settings } from '../settings.ts'
import { around } from './filled.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, mix, part, UP, V } from './util.ts'

/** Moves the camera and the replay for one frame. False when the shot is over. */
export type Shot = (dt: number) => boolean
/** Steps a bullet needs for so many metres. */
export const flight = (far: number) => (far / 420) * 60

const none = new V(), t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), aim = new V(), turn = new THREE.Quaternion(), m = new THREE.Matrix4()
export function look(cam: THREE.PerspectiveCamera, at: V, k = 1) { turn.setFromRotationMatrix(m.lookAt(cam.position, at, UP as V)); if (k >= 1) cam.quaternion.copy(turn); else cam.quaternion.slerp(turn, k) }
/** The middle of somebody's chest, standing, falling or fallen. */
export function chest(g: Game, seat: number, out: V, or: V) { const o = g.people.get(seat); if (!o || o.gone) return out.copy(or); if (!o.man.dead) return out.copy(o.man.root.position).setY(o.man.root.position.y + 1.25); o.man.headTop(out); return out.add(o.man.chest(t3)).multiplyScalar(0.5) }

/** How far one can see from here, past no wall and no prop. A lantern or a bush stops no bullet, but right before the camera it would hide whoever falls. */
function sight(g: Game, from: V, way: V, far: number) {
  far = g.cast(from, way, far, none); return far * around(g.map, from, far).open(from, t5.copy(way).multiplyScalar(far).add(from), 0.15)
}
/** How much of the way from `at` to a camera so far away is open, 1 for all of it. Looked at from a little above, where a kerb or a step does not count. */
function clear(g: Game, at: V, way: V, far: number, up: number) { t3.copy(way).multiplyScalar(far).setY(up - 0.3); const l = t3.length(); t3.multiplyScalar(1 / l); t4.copy(at).setY(at.y + 0.3); return clamp((sight(g, t4, t3, l + 0.35) - 0.35) / l, 0, 1) }
const AROUND = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]
/** Stays with whoever fell: goes a little round them, or higher, when something comes between them and the camera, and cuts to another side when there is no way round. */
export class Beside {
  private angle = 0; private bend = 0; private lift = 0; private raise = 0; private wait = 0; private near = -1
  /** The last answer is another picture and not the way there. */
  cut = false
  constructor(private g: Game) {}
  /** Where the camera belongs, `far` from `at` on the side `way` and `up` above it. */
  place(at: V, way: V, far: number, up: number, dt: number, out: V) {
    const g = this.g, from = (a: number, h: number) => clear(g, at, t1.copy(way).applyAxisAngle(UP as V, a), far, up + h); this.wait -= dt; this.cut = false
    const free = from(this.bend, this.lift)
    if (free * far < Math.min(1.8, far * 0.8) && (this.wait <= 0 || (free * far < 1.2 && this.wait < 0.3))) {
      let best = free + 0.08, by = 0, lift = this.lift; this.wait = 0.5
      for (const h of [0, 0.6, 1.3]) for (const [i, a] of AROUND.entries()) { const k = from(this.bend + a, h) - i * 0.03 - h * 0.12; if (k > best) { best = k; by = a; lift = h } }
      this.bend += by; this.lift = lift
      // A short way is gone, if it is open. Anything else is a cut, as in any film.
      if (Math.abs(by) > 0.9 || (by && from(this.bend - by / 2, lift) * far < 1.6)) { this.angle = this.bend; this.raise = lift; this.near = -1; this.cut = true }
    }
    this.angle = mix(this.angle, this.bend, part(dt, 5)); this.raise = mix(this.raise, this.lift, part(dt, 5))
    // Never through a wall, but back out of a corner without a jerk.
    const l = from(this.angle, this.raise); this.near = this.near < 0 ? l : Math.min(l, mix(this.near, l, part(dt, 5)))
    return out.copy(at).addScaledVector(t1, far * this.near).setY(at.y + 0.3 + (up + this.raise - 0.3) * this.near)
  }
}

/** Whoever else walks between the camera and what it looks at is left out of the picture. */
export function aside(g: Game, d: Deed, cam: V, to: V) {
  const way = t1.copy(to).sub(cam), l = way.length(); way.multiplyScalar(1 / Math.max(l, 1e-3))
  for (const o of g.people.all.values()) {
    if (o.seat === d.by || o.seat === d.to || !o.man.root.visible) continue
    t2.copy(o.man.root.position).setY(o.man.root.position.y + 1).sub(cam); const f = t2.dot(way)
    if (t2.length() < 1.9 || (f > 0 && f < l && t2.addScaledVector(way, -f).setY(t2.y * 0.5).length() < 0.75)) o.man.root.visible = false
  }
}

let bullet: THREE.Group | null = null
/** A round in flight, drawn much larger than life, with the air it tears behind it. */
export function round() {
  if (bullet) return bullet
  const g = (bullet = new THREE.Group()), p = [[0, -0.5], [0.09, -0.42], [0.16, -0.26], [0.2, -0.05], [0.2, 0.36], [0.17, 0.42], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y))
  const slug = new THREE.Mesh(new THREE.LatheGeometry(p, 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc27a42, metalness: 1, roughness: 0.22, emissive: 0x3a1404 }))
  const wake = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.7, 9, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 4.7), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying float vRim; void main() { vUv = uv; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vec3 n = normalize( normalMatrix * normal ); vRim = 1.0 - abs( dot( n, normalize( v.xyz ) ) ); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec2 vUv; varying float vRim; void main() { float along = clamp( vUv.y, 0.0, 1.0 ), k = along * along * ( 0.2 + 1.1 * vRim * vRim ), ring = ( sin( along * 60.0 ) * 0.5 + 0.5 ) * along * 0.3; gl_FragColor = vec4( vec3( 1.0, 0.82, 0.6 ) * ( k * 0.34 + ring * 0.1 ), 1.0 ); }',
  }))
  g.add(slug, wake); g.scale.setScalar(0.075); g.visible = false
  return g
}

/** A place near `at` that sees it well. `from` is where the look comes from, `far` how near it wants to be. Prefers the sides it is given first. */
function vantage(g: Game, at: V, from: V, far: number, turns: readonly number[], up: number, out: V) {
  let best = -9; const d = new V(), foot = new V(), p = new V()
  for (const [i, a] of turns.entries()) for (const h of [up, up + 0.5, up - 0.5]) {
    d.copy(from).applyAxisAngle(UP as V, a).setY(0).normalize().multiplyScalar(far).setY(h)
    const l = d.length(), free = Math.min(l, sight(g, at, d.multiplyScalar(1 / l), l + 0.3) - 0.3)
    if (free < 0.7) continue
    p.copy(at).addScaledVector(d, free); foot.copy(at).setY(at.y - 0.95).sub(p); const w = foot.length(), feet = g.cast(p, foot.multiplyScalar(1 / w), w, none) >= w - 0.15
    const score = free / l + (feet ? 0.6 : 0) - i * 0.06 - Math.abs(h - up) * 0.2
    if (score > best) { best = score; out.copy(p) }
  }
  return best > -9
}

/** Flies beside the bullet from the muzzle to whoever it is meant for, then stays to watch them fall. */
export function ride(g: Game, d: Deed, steps: number, short = false): Shot {
  const r = g.replay, cam = g.view.camera, slug = round(), from = new V(), to = new V(), way = new V(), side = new V(), off = new V(), end = new V(), near = new V(), stay = new V(), beside = new Beside(g)
  let along = 0, far = 1, time = 0, set = false, aimed = false, after = 0, room = 1, sees = false, left = 1, back = 2.5, high = 0.2
  r.seek(7, -1); r.speed = 0.22; g.group.add(slug); g.view.beside = slug; r.quiet = true
  const place = () => {
    const a = g.people.get(d.by), b = g.people.get(d.to)
    if (!a || !b) return false
    a.man.muzzle(from); chest(g, d.to, to, t1.set(...d.at)); if (d.head) to.y += 0.4
    way.copy(to).sub(from); far = way.length() || 1; way.multiplyScalar(1 / far); side.crossVectors(way, UP as V).normalize().multiplyScalar(left)
    return true
  }
  /** How much of the way is open on this side. */
  const open = (s: V) => { let n = 0; for (let k = 0; k < 1; k += 0.08) n += Math.min(0.9, g.cast(t1.copy(from).addScaledVector(way, k * far), s, 0.9, none)); return n }
  return dt => {
    time += dt
    if (!set || r.since < 0) {
      if (!place()) return false
      if (!set) { set = true; if (open(side) < open(t2.copy(side).negate())) { left = -1; side.negate() } }
    }
    if (!aimed && r.since > -1) { aimed = true; sees = vantage(g, to, near.copy(way).negate(), 2.5, [-0.7, -1.1, -0.35, -1.6, 0.7, 1.1].map(a => a * left), 0.15, end) }
    // The flight takes about a second and a bit, whatever the distance.
    const whole = clamp(far / 24, 0.85, 1.45), flying = r.since >= 0 && along < 1
    if (flying) { r.speed = steps / 60 / whole; along = Math.min(1, along + dt / whole); if (along >= 1) { g.view.look.flash = 0.3; g.fx.shake = 0.5 } }
    else if (along >= 1) { after += dt; r.speed = after < 0.12 ? 0.04 : mix(0.3, 1, ease((after - 0.35) / 1)) }
    r.frame(dt)
    const u = along * along * (1.6 - 0.6 * along) * 0.55 + along * 0.45
    slug.visible = flying; slug.position.copy(from).addScaledVector(way, u * far); slug.quaternion.setFromUnitVectors(t1.set(0, 0, -1), way); slug.rotateZ(time * 22)
    g.view.look.slow = 1
    // Beside the muzzle first, then a little behind the bullet, and away to the side when it gets there.
    const lead = ease(along / 0.25), behind = Math.min(u * far, far - 1.6)
    // Looking between the two: whoever it is meant for on one side of the picture, the bullet on the other.
    const ahead = Math.min(far, u * far + mix(0.6, 3.5, lead)); aim.copy(from).addScaledVector(way, ahead).addScaledVector(side, -0.17 * lead * (ahead - behind + 0.65))
    t2.copy(from).addScaledVector(way, behind); off.copy(side).multiplyScalar(0.42).addScaledVector(way, -mix(0.55, 0.65, lead)); off.y += 0.1
    const l = off.length(), free = clamp((g.cast(t2, t1.copy(off).multiplyScalar(1 / l), l + 0.12, none) - 0.1) / l, 0.15, 1); room = Math.min(free, mix(room, free, part(dt, 5)))
    t2.addScaledVector(off, room)
    if (along < 1) {
      const last = sees ? ease((along - 0.7) / 0.3) : 0
      cam.position.copy(t2).lerp(end, last); aim.lerp(to, last); look(cam, aim)
    } else {
      chest(g, d.to, aim, to); if (!sees) end.copy(t2)
      if (after === 0 || !stay.length()) { stay.copy(end).sub(aim); back = clamp(Math.hypot(stay.x, stay.z), 1.9, 2.8); high = stay.y; stay.setY(0); if (stay.lengthSq() < 0.01) stay.copy(side); stay.normalize() }
      // Whoever goes down is followed, from a little higher the lower they lie.
      beside.place(aim, stay, back + after * 0.12, mix(clamp(high, 0.2, 0.8), 0.95, ease(after / 0.9)), dt, t2); if (beside.cut) g.view.cut = true; cam.position.lerp(t2, beside.cut ? 1 : part(dt, 9))
      look(cam, aim, beside.cut ? 1 : part(dt, 5)); const k = g.fx.shake * settings.shake * 0.04; cam.rotateX((Math.random() - 0.5) * k); cam.rotateY((Math.random() - 0.5) * k)
    }
    if (along > 0.7) aside(g, d, cam.position, to)
    // Sharp on the muzzle, on the round, and halfway there on whoever it is meant for, so that one sees them before it does.
    g.view.look.focus = Math.max(0.3, mix(cam.position.distanceTo(flying ? slug.position : from), cam.position.distanceTo(along >= 1 ? aim : to), ease((along - 0.3) / 0.35))); g.view.setFov(mix(76, 62, ease(along)))
    if (after < (short ? 1.75 : 2.6)) return true
    slug.visible = false; r.quiet = false
    return false
  }
}

/** The camera goes to where it belongs and turns to what it looks at, or is there `now`. */
function stand(cam: THREE.PerspectiveCamera, to: V, at: V, now: boolean, dt: number) { cam.position.lerp(to, now ? 1 : part(dt, 14)); look(cam, at, now ? 1 : part(dt, 12)) }

/** Whoever makes the bomb safe, from the side on which one sees both them and it, and a little way along when they go on. */
export function defuse(g: Game, d: Deed): Shot {
  const r = g.replay, cam = g.view.camera, { bomb } = g.things, at = new V(...d.at), mid = new V(), way = new V(0, 0, 1), goal = new V(), beside = new Beside(g); let time = 0, side = 0, drift = 0
  const spot = (angle: number) => t2.copy(way).applyAxisAngle(UP as V, angle)
  r.seek(46, -1)
  return dt => {
    // Once it is done they run: slower, so that they are still there when the film is over.
    time += dt; r.speed = r.since < 2 ? 0.42 : 0.2; r.frame(dt)
    if (!side && bomb.visible) { way.copy(bomb.position).sub(at).setY(0); if (way.lengthSq() < 0.01) way.set(0, 0, 1); way.normalize(); at.lerp(bomb.position, 0.5).setY(d.at[1]) }
    // Low and wide: the bomb lies on the ground, and the lowest third of the picture belongs to the card with the name.
    chest(g, d.by, mid, at).lerp(t2.copy(at).setY(at.y + 1.25), 0.4); mid.y -= 0.8
    // The side with the most room, also for the little way round it goes meanwhile.
    if (!side) { let best = -1; for (const s of [1.5, -1.5, 1, -1, 2.1, -2.1]) for (const w of [0.4, -0.4]) { const k = Math.min(...[0, 0.5, 1].map(n => clear(g, mid, spot(s + w * n), 3.2, 1))); if (k > best + 0.05) { best = k; side = s; drift = w } } }
    beside.place(mid, spot(side + ease(time / 3.4) * drift), 3.2, 1, dt, goal); if (beside.cut) g.view.cut = true; stand(cam, goal, mid, beside.cut || time < 0.05, dt)
    aside(g, d, cam.position, mid); g.view.setFov(89); g.view.look.slow = 1; g.view.look.focus = cam.position.distanceTo(mid)
    return time < 4
  }
}

/** Turns slowly around the two of them, or around the goal, while it happens. */
export function orbit(g: Game, d: Deed, short = false): Shot {
  const r = g.replay, cam = g.view.camera, mid = new V(), a = new V(), b = new V(), way = new V(0, 0, 1), at = new V(...d.at), goal = new V(), beside = new Beside(g)
  let time = 0, after = 0, set = false, wide = 3, from = 0.75, turn = 1, reach = 4.4
  const score = d.kind === 'score'
  r.seek(score ? 46 : short ? 18 : 26, -1); r.speed = score ? 0.42 : 0.25
  const spot = (angle: number, out: V) => out.copy(way).applyAxisAngle(UP as V, angle)
  return dt => {
    time += dt
    r.speed = score ? (r.since < 2 ? 0.42 : 0.6) : r.since < -8 ? 0.45 : r.since < 3 ? 0.16 : mix(0.3, 1, ease((r.since - 3) / 26))
    r.frame(dt)
    if (score) { a.copy(at); b.copy(g.things.ball.visible ? g.things.ball.position : chest(g, d.by, t1, at)); if (r.since > 4) b.lerp(at, 0.6) } else { chest(g, d.by, a, at); chest(g, d.to, b, at) }
    // Both of them at first, then more and more whoever falls. From near by it looks less far towards the other one, or who falls would be out of the picture.
    const down = score ? 0 : ease((r.since - 2) / 24); mid.copy(b).lerp(a, score ? 0.6 : Math.min(clamp(0.42 - time * 0.1, 0.1, 0.42), (0.39 * reach) / a.distanceTo(b)) * (1 - down))
    if (!set) {
      set = true; way.copy(b).sub(a).setY(0); if (way.lengthSq() < 0.01) way.set(0, 0, 1); way.normalize()
      wide = score ? 4.6 : clamp(a.distanceTo(b) * 0.7 + 1.5, 2.1, 4.4)
      // The way round with the most room, for the two who stand and for the one who will lie there. From the side if there is a choice.
      let best = -9; const low = score ? mid : t2.copy(b).setY(b.y - 0.95)
      for (const [i, s] of [0.75, 1.2, 0.35, 1.7, 2.2].entries()) for (const w of [1, -1]) {
        let n = -i * 0.12; for (const k of [0, 0.5, 1]) { const dir = spot((s + k) * w, goal); n += clear(g, mid, dir, wide, 0.25) + (score ? 0 : 0.8 * clear(g, low, dir, Math.max(2.3, wide * 0.8), 0.95)) }
        if (n > best) { best = n; from = s; turn = w }
      }
    }
    const far = score ? wide : mix(wide, Math.max(2.3, wide * 0.8), down), up = score ? -0.6 : mix(0.25, 0.95, down)
    beside.place(mid, spot(mix(from, from + 1, ease(time / 3.4)) * turn, t2), far, up, dt, goal); if (beside.cut) g.view.cut = true; stand(cam, goal, mid, beside.cut || time < 0.05, dt); reach = cam.position.distanceTo(mid)
    aside(g, d, cam.position, mid); g.view.setFov(score ? 78 : 66); g.view.look.slow = 1; g.view.look.focus = reach
    // Long enough to see them fall, also from high up, and to read who did it.
    if (r.since > 4) after += dt
    return score ? r.since < 44 && time < 5.5 : after < (short ? 1.85 : 2.9)
  }
}
