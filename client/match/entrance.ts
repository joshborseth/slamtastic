/** The way in: over the map to where the team stands ready, around our own soldier and into their eyes. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { settings } from '../settings.ts'
import type { Scene } from './director.ts'
import { between, clutter, within, type Box } from './filled.ts'
import { clamp, ease, floats, mix, UP, V } from './util.ts'

const P = L.Player, M = L.Match, SWING = 0.95, FRONTS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.7, -1.7], TURNS = [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2], SIDES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].map(([x, y, z]) => new V(x, y, z)), none = new V(), down = new V(0, -1, 0), t1 = new V(), t2 = new V(), aim = new V(), m = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion()
/** Which way to come in: from where to our soldier's face, which side to go round, and the flight over the map before that. */
type Way = { side: number; front: number; from: V; path: THREE.CatmullRomCurve3 | null }
/** The way that was looked for behind the loading screen, and where our soldier stood then. A match that is let go of takes it along. */
const known = new WeakMap<Game, { feet: V; near: Way; way: Way | null }>()
/** Looks for the first way in ahead of time, in pieces: it takes longer than a few frames. The short one, for after the sides were shown, comes first. */
export function* wayAhead(g: Game) {
  const f = g.rules.own.f, feet = new V(f[P.x], f[P.y], f[P.z]), all = seek(g, true, feet, f[P.yaw])
  for (;;) { yield; const { done, value } = all.next(); if (done) { known.get(g)!.way = value; return } if (value) known.set(g, { feet, near: value, way: null }) }
}
/** Hands the short way over as soon as it is found, then goes on after each piece of the long one. */
function* seek(g: Game, far: boolean, feet: V, yaw: number): Generator<Way | undefined, Way> {
  const [x0, z0, x1, z1] = g.map.bounds, mid = new V((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const chest = new V().copy(feet).setY(feet.y + 1.35), big = ([a, b]: Box) => Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.35
  const things = clutter(g.map, true).filter(b => big(b) && !within(b, chest, 0.3)), near = things.filter(b => within(b, chest, 5))
  const free = (a: number, r: number) => { const d = new V(-Math.sin(yaw + a), 0.06, -Math.cos(yaw + a)), l = Math.min(r + 0.35, g.cast(chest, d, r + 0.35, none)), end = d.clone().multiplyScalar(l).add(chest); return l * Math.min(1, ...near.map(b => between(b, chest, end))) - 0.35 }
  const side = free(1.3, 3) + free(2.2, 3) >= free(-1.3, 3) + free(-2.2, 3) ? 1 : -1
  // We stop where there is room to see them from head to foot, as near to face to face as that goes.
  const fronts = FRONTS.map(a => ({ a, r: free(a, 3.6) })).sort((p, q) => Math.min(q.r, 2.8) - Math.abs(q.a) * 0.5 - (Math.min(p.r, 2.8) - Math.abs(p.a) * 0.5))
  const stand = (a: number, r: number, h: number) => new V(feet.x - Math.sin(yaw + a) * r, feet.y + h, feet.z - Math.cos(yaw + a) * r)
  const found: Way = { side, front: fronts[0].a, from: stand(fronts[0].a, Math.max(1.4, fronts[0].r), 1.6), path: null }
  if (!far) return found
  yield { ...found }
  // From beyond the middle of the map, then down whichever way keeps our soldier in sight and touches nothing.
  const start = mid.clone().addScaledVector(t2.copy(mid).sub(feet).setY(0), 0.6)
  const top = (at: V) => { let high = -9; for (const [x, z] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) high = Math.max(high, 50 - g.cast(t1.set(at.x + x, 50, at.z + z), down, 60, none)); return high }
  start.y = Math.max(17, top(start) + 6)
  const open = (p: V, q: V) => { const l = t2.copy(q).sub(p).length(); return l < 0.01 || g.cast(p, t2.multiplyScalar(1 / l), l, none) > l - 0.35 }, clear = (p: V, q: V) => open(p, q) && !things.some(b => between(b, p, q) < 1)
  const ways: { path: THREE.CatmullRomCurve3; front: number; from: V; score: number }[] = []
  for (const { a: front, r } of fronts.slice(0, 4)) for (const turn of TURNS) for (const steep of [1, 1.7]) {
    if (r < 1.5) continue
    yield
    const from = stand(front, r, 1.6), way = ([[24, 10.5], [14, 6.2], [7.2, 2.9]] as const).map(([d, h], i) => { const p = stand(front + turn * [1, 0.8, 0.5][i], d / steep ** 0.5, h * steep), t = top(p) + 1.4; if (i < 2 && t > p.y) p.y = t; return p }), over = start.clone().lerp(way[0], 0.5); over.y = Math.max(14, top(over) + 4)
    const path = new THREE.CatmullRomCurve3([start, over, ...way, from], false, 'centripetal'); let score = -Math.abs(front) * 3 - Math.abs(turn) * 2 - steep
    for (let i = 2; i <= 8; i++) if (open(path.getPoint(i / 8), chest)) score += (i / 8) ** 2 * 9
    ways.push({ path, front, from, score })
  }
  // Then a close look at the best few: never through anything, and not along its skin either.
  let best = -1e9
  for (const w of ways.sort((p, q) => q.score - p.score).slice(0, 10)) {
    yield; let last = start
    for (let i = 1; i <= 24; i++) {
      const u = i / 24, p = w.path.getPoint(u); if (clear(p, chest)) w.score += u * u * 3
      if (!clear(last, p)) w.score -= 12
      for (const d of SIDES) if (g.cast(p, d, 0.9, none) < 0.9) w.score -= 2.5
      if (things.some(b => within(b, p, 0.6))) w.score -= 2.5
      last = p
    }
    if (w.score > best) { best = w.score; found.path = w.path; found.front = w.front; found.from = w.from }
  }
  return found
}

export class Entrance implements Scene {
  readonly plain = true
  private time = 0; private glide: number; private path: THREE.CatmullRomCurve3 | null = null; private from = new V(); private side = 1; private over = false
  private feet = new V(); private yaw = 0; private front = 0; private set = false
  /** `told` is for when the sides have been shown: nothing is written over it then. */
  constructor(private g: Game, private far: boolean, told = false) {
    // The last second and a half before the start belongs to the player.
    const left = floats(g.last!.match)[M.phase_t]
    this.glide = Math.max(0.5, left - SWING - 1.35)
    if (!told) g.cine.open('entrance'); g.view.cut = true; g.view.look.dark = 1
  }
  private plan() {
    const f = this.g.rules.own.f; this.feet.set(f[P.x], f[P.y], f[P.z]); this.yaw = f[P.yaw]
    const k = known.get(this.g), way = this.far ? k?.way : k?.near; if (way && k!.feet.distanceTo(this.feet) < 0.3) { Object.assign(this, way); return }
    for (const all = seek(this.g, this.far, this.feet, this.yaw); ;) { const { done, value } = all.next(); if (done) { Object.assign(this, value); return } }
  }
  /** A place around our soldier: 0 is where the glide ended, 1 right behind. */
  private around(k: number, r: number, up: number) { const a = this.yaw + this.front * (1 - k) + this.side * k * Math.PI; return new V(this.feet.x - Math.sin(a) * r, this.feet.y + 1.5 + up, this.feet.z - Math.cos(a) * r) }

  frame(dt: number) {
    const g = this.g, cam = g.view.camera, f = g.rules.own.f
    if (!this.set) { this.set = true; this.plan() }
    this.time += dt
    if (this.over || !g.alive) return false
    const t = this.time, u = clamp(t / this.glide), k = clamp((t - this.glide) / SWING), eye = t2.set(f[P.x], f[P.y] + f[P.height] - L.EYE, f[P.z])
    // Mates standing close by are part of the picture.
    aim.copy(this.feet).setY(this.feet.y + 1.3); let n = 1; for (const o of g.people.mates()) if (o.at.distanceTo(this.feet) < 9) { aim.x += o.at.x; aim.z += o.at.z; aim.x -= this.feet.x; aim.z -= this.feet.z; n++ }
    aim.x = this.feet.x + (aim.x - this.feet.x) / n * 0.6; aim.z = this.feet.z + (aim.z - this.feet.z) / n * 0.6
    if (k <= 0) {
      const e = this.path ? 1 - (1 - u) ** 1.9 : ease(u)
      if (this.path) cam.position.copy(this.path.getPoint(e)); else cam.position.copy(this.from).addScaledVector(t1.set(Math.cos(this.yaw + this.front), 0.1, -Math.sin(this.yaw + this.front)), (1 - e) * 0.9 * this.side)
      q1.setFromRotationMatrix(m.lookAt(cam.position, aim, UP as V)); cam.quaternion.copy(q1)
      g.view.setFov(mix(this.path ? 92 : 70, 66, e))
    } else {
      // Round to the back and in.
      const e = ease(k), r = mix(this.from.distanceTo(t1.copy(this.feet).setY(this.from.y)), 0.05, ease(clamp((k - 0.25) / 0.75))), at = this.around(e, r, mix(0.1, 0.16, e))
      const reach = t1.copy(at).sub(eye), l = reach.length(); if (l > 0.3) { const free = g.cast(eye, reach.multiplyScalar(1 / l), l + 0.2, none); if (free < l + 0.2) at.copy(eye).addScaledVector(reach, Math.max(0, free - 0.2)) }
      cam.position.copy(at).lerp(eye, ease((k - 0.7) / 0.3))
      q1.setFromRotationMatrix(m.lookAt(cam.position, aim, UP as V)); q2.setFromEuler(new THREE.Euler(g.input.pitch, g.input.yaw, 0, 'YXZ')); cam.quaternion.copy(q1).slerp(q2, ease((k - 0.35) / 0.5))
      g.view.setFov(mix(66, settings.fov, ease((k - 0.4) / 0.6)))
    }
    const inside = cam.position.distanceTo(eye) < 0.75
    g.live(dt, inside ? g.me : -1)
    if (k > 0.6) g.cine.close()
    return k < 1
  }
  skip() { if (this.time < this.glide) this.time = this.glide }
  end() { this.g.cine.close() }
}
