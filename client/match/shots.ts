/** Camera moves for the final kill: along with the bullet, or around the two of them. */
import * as THREE from 'three'
import type { Game } from '../game.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, mix, part, UP, V } from './util.ts'

/** Moves the camera and the replay for one frame. False when the shot is over. */
export type Shot = (dt: number) => boolean
/** Steps a bullet needs for so many metres. */
export const flight = (far: number) => (far / 420) * 60

const none = new V(), t1 = new V(), t2 = new V(), aim = new V(), turn = new THREE.Quaternion(), m = new THREE.Matrix4()
function look(cam: THREE.PerspectiveCamera, at: V, k = 1) { turn.setFromRotationMatrix(m.lookAt(cam.position, at, UP as V)); if (k >= 1) cam.quaternion.copy(turn); else cam.quaternion.slerp(turn, k) }
/** The middle of somebody's chest, standing, falling or fallen. */
function chest(g: Game, seat: number, out: V, or: V) { const o = g.people.get(seat); if (!o || o.gone) return out.copy(or); const y = o.man.root.position.y; if (!o.man.dead) return out.copy(o.man.root.position).setY(y + 1.25); o.man.headTop(out); return out.setY(Math.max(out.y - 0.4, y > out.y ? out.y : y + 0.12)) }

/** Whoever else walks between the camera and what it looks at is left out of the picture. */
function aside(g: Game, d: Deed, cam: V, to: V) {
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
    const l = d.length(), free = Math.min(l, g.cast(at, d.multiplyScalar(1 / l), l + 0.3, none) - 0.3)
    if (free < 0.7) continue
    p.copy(at).addScaledVector(d, free); foot.copy(at).setY(at.y - 0.95).sub(p); const w = foot.length(), feet = g.cast(p, foot.multiplyScalar(1 / w), w, none) >= w - 0.15
    const score = free / l + (feet ? 0.6 : 0) - i * 0.06 - Math.abs(h - up) * 0.2
    if (score > best) { best = score; out.copy(p) }
  }
  return best > -9
}

/** Flies beside the bullet from the muzzle to whoever it is meant for, then stays to watch them fall. */
export function ride(g: Game, d: Deed, steps: number, short = false): Shot {
  const r = g.replay, cam = g.view.camera, slug = round(), from = new V(), to = new V(), way = new V(), side = new V(), off = new V(), end = new V(), near = new V()
  let along = 0, far = 1, time = 0, set = false, aimed = false, after = 0, room = 1, sees = false, left = 1
  r.seek(7, -1); r.speed = 0.22; g.group.add(slug); r.quiet = true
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
    aim.copy(from).addScaledVector(way, Math.min(far, u * far + mix(0.6, 3.5, lead)))
    t2.copy(from).addScaledVector(way, behind); off.copy(side).multiplyScalar(mix(0.42, 0.3, lead)).addScaledVector(way, -mix(0.55, 0.8, lead)); off.y += 0.1
    const l = off.length(), free = clamp((g.cast(t2, t1.copy(off).multiplyScalar(1 / l), l + 0.12, none) - 0.1) / l, 0.15, 1); room = Math.min(free, mix(room, free, part(dt, 5)))
    t2.addScaledVector(off, room)
    if (along < 1) {
      const last = sees ? ease((along - 0.7) / 0.3) : 0
      cam.position.copy(t2).lerp(end, last); aim.lerp(to, last); look(cam, aim)
    } else {
      chest(g, d.to, aim, to); if (!sees) end.copy(t2)
      // Whoever was high up is followed on the way down.
      if (aim.y + 0.5 < end.y) end.y = mix(end.y, aim.y + 0.5, part(dt, 2.2))
      t1.copy(end).sub(to).setY(0).normalize(); cam.position.lerp(t2.copy(end).addScaledVector(t1, after * 0.12), part(dt, 9))
      look(cam, aim, part(dt, 5)); const k = g.fx.shake * 0.04; cam.rotateX((Math.random() - 0.5) * k); cam.rotateY((Math.random() - 0.5) * k)
    }
    if (along > 0.7) aside(g, d, cam.position, to)
    // Sharp on the shooter, the round, and then on whoever it met.
    g.view.look.focus = Math.max(0.3, cam.position.distanceTo(flying ? slug.position : along >= 1 ? aim : from)); g.view.setFov(mix(76, 62, ease(along)))
    if (after < (short ? 1.75 : 2.6)) return true
    slug.visible = false; r.quiet = false
    return false
  }
}

/** Turns slowly around the two of them, or around the ring, while it happens. */
export function orbit(g: Game, d: Deed, short = false): Shot {
  const r = g.replay, cam = g.view.camera, mid = new V(), a = new V(), b = new V(), way = new V(0, 0, 1), at = new V(...d.at)
  let time = 0, after = 0, side = 1, set = false, wide = 3, near = 9
  const score = d.kind === 'score'
  r.seek(score ? 46 : short ? 18 : 26, -1); r.speed = score ? 0.42 : 0.25
  const spot = (turnBy: number, out: V) => out.copy(way).applyAxisAngle(UP as V, turnBy * side)
  return dt => {
    time += dt
    r.speed = score ? (r.since < 2 ? 0.42 : 0.6) : r.since < -8 ? 0.45 : r.since < 3 ? 0.16 : mix(0.3, 1, ease((r.since - 3) / 26))
    r.frame(dt)
    if (score) { a.copy(at); b.copy(g.things.ball.visible ? g.things.ball.position : chest(g, d.by, t1, at)); if (r.since > 4) b.lerp(at, 0.6) } else { chest(g, d.by, a, at); chest(g, d.to, b, at) }
    mid.copy(b).lerp(a, score ? 0.6 : clamp(0.42 - time * 0.1, 0.1, 0.42))
    if (!set) {
      set = true; way.copy(b).sub(a).setY(0); if (way.lengthSq() < 0.01) way.set(0, 0, 1); way.normalize()
      wide = score ? 4.6 : clamp(a.distanceTo(b) * 0.7 + 1.5, 2.1, 4.4)
      // The side with more room.
      const free = (s: number) => { side = s; let n = 0; for (const k of [0.9, 1.3, 1.7]) n += Math.min(wide, g.cast(mid, spot(k, t1), wide, none)); return n }
      side = free(1) >= free(-1) ? 1 : -1
    }
    const l = Math.min(wide, g.cast(mid, spot(mix(0.75, 1.75, ease(time / 3.4)), t1), wide + 0.3, none) - 0.3); near = near === 9 ? l : mix(near, l, part(dt, 6))
    cam.position.copy(mid).addScaledVector(t1, Math.max(0.6, near)).setY(mid.y + (score ? -0.6 : 0.25)); look(cam, mid, time < 0.05 ? 1 : part(dt, 12))
    aside(g, d, cam.position, mid); g.view.setFov(score ? 78 : 66); g.view.look.slow = 1; g.view.look.focus = cam.position.distanceTo(mid)
    // Long enough to see them fall, also from high up, and to read who did it.
    if (r.since > 4) after += dt
    return score ? r.since < 44 && time < 5.5 : after < (short ? 1.85 : 2.9)
  }
}
