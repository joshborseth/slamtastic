/** The rules as the page uses them: they step our own body, find what a ray meets and help the stick. */
import type { Core, Room } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { solidsOf, type GameMap } from '../../shared/map.ts'
import { handOver, type Command, type Seen } from '../../shared/net.ts'
import type { Cast } from '../gfx/soldier.ts'
import { V } from './util.ts'
import { place } from './walk.ts'

const H = L.Hit
/** So many things of ours can be in the air at once. */
export const OWN = 4
/** What shows most of the ground at a place. */
function groundMat(map: GameMap, at: V) {
  const g = map.ground!, k = (Math.round((at.z - g.z0) / g.step) * g.nx + Math.round((at.x - g.x0) / g.step)) * 4
  let best = 0
  for (let i = 1; i < 4; i++) if (g.mix[k + i] > g.mix[k + best]) best = i
  return g.layers[best]
}
export class Rules {
  readonly own: Room; readonly ev: Room; readonly cast: Cast
  /** What we have thrown and is still in the air, one `Proj` each. */
  readonly air: Room
  /** What each gun can do, as floats, the whole numbers too. */
  readonly guns: Float32Array[] = []
  /** The paint on each solid. */
  private tints: number[]; private feet = new V(); private down = new V(0, -1, 0); private none = new V()
  private w; private cmd: Room; private log: Room; private hit: Room; /** The bodies one could hit, one `Pose` for each seat. */ readonly them: Room; /** The same bodies at a later moment, for `hide`. */ readonly later: Room; private all: Room; private foes: Room; private aid: Room; private mats: string[]; private out: [number, number, number] = [1, 0, 0]; private end = new V()

  constructor(readonly core: Core, private map: GameMap) {
    this.w = core.world(map); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.hit = core.room(L.HitWords); this.them = core.room(8 * L.PoseWords); this.later = core.room(8 * L.PoseWords); this.all = core.room(8 * L.PlayerWords); this.air = core.room(OWN * L.ProjWords); this.foes = core.room(64); this.aid = core.room(3)
    for (let i = 0; i < L.GUNS; i++) { const r = core.room(L.GunWords); core.call.slam_gun(i, r.at, 1); this.guns.push(Float32Array.from(r.u, (n, k) => (L.GunFloats.includes(k) ? r.f[k] : n))) }
    const solids = solidsOf(map); this.mats = solids.map(s => s.mat); this.tints = solids.map(s => s.tint)
    this.cast = (o, d, max, n) => { core.call.slam_cast(this.w.at, this.w.count, o.x, o.y, o.z, d.x, d.y, d.z, max, L.THIN | L.CLIP, this.hit.at, 1); const f = this.hit.f; n.set(f[H.nx], f[H.ny], f[H.nz]); this.end.copy(d).multiplyScalar(f[H.t]).add(o); return this.hit.u[H.hit] ? f[H.t] : 1e9 }
  }
  /** What the last ray met is made of. */
  get met() { return this.matOf(this.hit.u[H.brush], this.end) }
  /** What a shot that hit `v` at a place hit: a material, or nothing for bodies and the sky. */
  matOf(v: number, at: V) { const m = v === L.ON_GROUND && this.map.ground ? groundMat(this.map, at) : this.mats[v]; return m === 'none' ? '' : (m ?? '') }
  tintOf(v: number) { return this.tints[v] ?? 0xffffff }
  /** What somebody at a place stands on, or nothing. */
  under(at: V) { return this.cast(this.feet.copy(at).setY(at.y + 0.4), this.down, 1, this.none) < 1 ? this.met : '' }
  /** Plays one command ahead. Returns how many things happened, which are then in `ev`. With `aim` it also tells whom of `them` a shot or the blade meets. */
  step(c: Command, seat: number, held: boolean, aim = false) {
    handOver(this.cmd, c, this.own.f); this.log.u[0] = 0
    this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, this.cmd.at, 1, seat, held ? 1 : 0, this.them.at, aim ? 8 : 0, this.ev.at, 32, this.log.at, 1)
    return this.log.u[0]
  }
  /** A grenade leaves our hand. `cook` is what its fuse had left before the step in which it did. Returns its place in `air`, or nothing. */
  throw(cook: number) { this.log.u[0] = 0; this.core.call.slam_throw(this.own.at, 1, cook, this.air.at, OWN, this.ev.at, 32, this.log.at, 1); return this.log.u[0] ? this.ev.u[2] : -1 }
  /** The core leaves our hands. Returns its place in `air`. */
  toss() { return this.core.call.slam_toss(this.own.at, 1, this.air.at, OWN) }
  /** The same for a pass of ours. `seen` is everybody by the last news, and `late` how many steps that lies back when the server makes this one. */
  pass(seat: number, seen: readonly Seen[], late: number) {
    const { f, u } = this.all, P = L.Player; u.fill(0)
    for (const s of seen) { const o = s.seat * L.PlayerWords, at = place(this.feet, s, s, 1, late); f.set([at.x, at.y, at.z, s.vx, s.vy, s.vz], o); f[o + P.height] = s.h; u[o + P.alive] = +s.alive; u[o + P.active] = 1; u[o + P.dummy] = +s.dummy; u[o + P.team] = s.team }
    u.set(this.own.u, seat * L.PlayerWords)
    return this.core.call.slam_pass(this.all.at, 8, seat, this.w.at, this.w.count, this.air.at, OWN)
  }
  /** One step for all that are in the air. Returns how many things happened, which are then in `ev`. */
  roll() { this.log.u[0] = 0; this.core.call.slam_roll(this.air.at, OWN, this.w.at, this.w.count, this.ev.at, 32, this.log.at, 1); return this.log.u[0] }
  /** Takes everyone out of `them` who could not be seen from our eyes any more at that later moment. */
  hide() {
    const p = this.own.f, t = this.them.f, P = L.Player
    for (let o = L.Pose.h; o < t.length; o += L.PoseWords) if (t[o] && !this.core.call.slam_shows(this.w.at, this.w.count, p[P.x], p[P.y] + p[P.height] - 0.14, p[P.z], this.later.at + (o - L.Pose.h) * 4, 1)) t[o] = 0
  }
  /** Tells the rules about one enemy the stick may lean toward. */
  foe(n: number, x: number, y: number, z: number, h: number, vx: number, vy: number, vz: number, hidden = false) { const t = this.foes.f, o = n * 8; t[o] = x; t[o + 1] = y; t[o + 2] = z; t[o + 3] = h; t[o + 4] = vx; t[o + 5] = vy; t[o + 6] = vz; t[o + 7] = +hidden }
  /** How much slower the stick turns, and how far it is pulled along. */
  aim(n: number, eye: V, yaw: number, pitch: number, ads: number, zoom: number, busy: number, dt: number): readonly [number, number, number] {
    this.core.call.slam_assist(this.w.at, this.w.count, eye.x, eye.y, eye.z, yaw, pitch, ads, zoom, busy, dt, this.foes.at, n * 8, this.aid.at, 3)
    const a = this.aid.f, o = this.out; o[0] = a[0]; o[1] = a[1]; o[2] = a[2]
    return o
  }
}
