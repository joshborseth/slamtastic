/** The rules as the page uses them: they step our own body, find what a ray meets and help the stick. */
import { Arsenal } from '../../shared/arsenal.ts'
import type { Core, Room } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { solidsOf, type GameMap } from '../../shared/map.ts'
import { handOver, TICK, type Command, type Seen } from '../../shared/net.ts'
import type { Cast } from '../gfx/soldier.ts'
import { V } from './util.ts'
import { place } from './walk.ts'

const H = L.Hit, P = L.Player, M = L.Match
/** So many things of ours can be in the air at once. */
export const OWN = 4
/** What shows most of the ground at a place. */
function groundMat(map: GameMap, at: V) {
  const g = map.ground!, k = (Math.round((at.z - g.z0) / g.step) * g.nx + Math.round((at.x - g.x0) / g.step)) * 4
  let best = 0
  for (let i = 1; i < 4; i++) if (g.mix[k + i] > g.mix[k + best]) best = i
  return g.layers[best]
}
/** Something of ours that went off, and after which of our moves. */
export type Burst = { seq: number; kind: number; x: number; y: number; z: number }
export class Rules {
  readonly own: Room; readonly ev: Room; readonly cast: Cast
  /** What we have thrown and is still in the air, one `Proj` each. */
  readonly air: Room
  readonly arsenal: Arsenal
  /** The paint on each solid. */
  private tints: number[]; private feet = new V(); private down = new V(0, -1, 0); private none = new V()
  private w; private cmd: Room; private log: Room; private hit: Room; /** The bodies one could hit, one `Pose` for each seat. */ readonly them: Room; /** The same bodies at a later moment, for `hide`. */ readonly later: Room; private all: Room; private foes: Room; private aid: Room; private mats: string[]; private out: [number, number, number] = [1, 0, 0]; private end = new V()

  constructor(readonly core: Core, private map: GameMap) {
    this.w = core.world(map); this.own = core.room(L.PlayerWords); this.cmd = core.room(L.CmdWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1); this.hit = core.room(L.HitWords); this.them = core.room(8 * L.PoseWords); this.later = core.room(8 * L.PoseWords); this.all = core.room(8 * L.PlayerWords); this.air = core.room(OWN * L.ProjWords); this.foes = core.room(64); this.aid = core.room(3); this.arsenal = new Arsenal(core)
    this.sites = map.spots.filter(s => s.kind === 3).slice(0, 2); const solids = solidsOf(map); this.mats = solids.map(s => s.mat); this.tints = solids.map(s => s.tint)
    this.cast = (o, d, max, n, past = L.THIN | L.CLIP) => { core.call.slam_cast(this.w.at, this.w.count, o.x, o.y, o.z, d.x, d.y, d.z, max, past, this.hit.at, 1); const f = this.hit.f; n.set(f[H.nx], f[H.ny], f[H.nz]); this.end.copy(d).multiplyScalar(f[H.t]).add(o); return this.hit.u[H.hit] ? f[H.t] : 1e9 }
  }
  /** Whether somebody has room to stand with their feet here. */
  fits(x: number, y: number, z: number) { return this.core.call.slam_fits(this.w.at, this.w.count, x, y, z, 1.8) === 1 }
  /** What the last ray met is made of. */
  get met() { return this.matOf(this.hit.u[H.brush], this.end) }
  /** What a shot that hit `v` at a place hit: a material, or nothing for bodies and the sky. */
  matOf(v: number, at: V) { const m = v === L.ON_GROUND && this.map.ground ? groundMat(this.map, at) : this.mats[v]; return m === 'none' ? '' : (m ?? '') }
  tintOf(v: number) { return this.tints[v] ?? 0xffffff }
  /** What somebody at a place stands on, or nothing. */
  under(at: V) { return this.cast(this.feet.copy(at).setY(at.y + 0.4), this.down, 1, this.none) < 1 ? this.met : '' }
  /** Plays one command ahead, `held` as `Clock` says it. Returns how many things happened, which are then in `ev`. With `aim` it also tells whom of `them` a shot or the blade meets. */
  step(c: Command, seat: number, held: number, aim = false) {
    handOver(this.cmd, c, this.own.f); this.log.u[0] = 0
    this.core.call.slam_predict(this.own.at, 1, this.w.at, this.w.count, this.cmd.at, 1, seat, held, this.them.at, aim ? 8 : 0, this.ev.at, 32, this.log.at, 1)
    return this.log.u[0]
  }
  /** Goes through a second of moves behind the loading screen, and nothing of it stays: the browser translates each part of the rules when it is asked for the first time. `each` is told after every second one, to show what it looks like. */
  rehearse(seat: number, each?: () => void) {
    const was = this.own.u.slice(), { FIRE, ADS, JUMP, CROUCH, SPRINT, RELOAD, SWAP, MELEE, NADE, TAC } = L
    for (const [n, keys] of [0, SPRINT, SPRINT | CROUCH, JUMP, ADS, ADS | FIRE, FIRE, RELOAD, SWAP, MELEE, NADE, 0, TAC, 0].entries()) for (let i = 0; i < 4; i++) { this.step({ seq: n * 4 + i, keys, mx: 0.5, my: 1, yaw: this.own.f[P.yaw], pitch: 0, view: 0 }, seat, 0, true); if (i & 1) each?.() }
    this.own.u.set(was)
  }
  /** The bomb after such a move of ours, as `fuse_rules` in core/modes.blood has it: whoever plants or defuses stands still from the next move on, and not only once word of it comes back. `m` is the match by the last news. */
  toil(c: Command, m: Uint32Array, seat: number) {
    const { f, u } = this.own, { sites } = this, thing = m[M.thing], x = f[P.x], y = f[P.y], z = f[P.z]; if (m[M.mode] !== L.M_FUSE || m[M.phase] !== 1) return
    let on = !!(c.keys & L.USE) && u[P.alive] === 1 && !(thing === this.done.thing && c.seq > this.done.seq), long = L.PLANT
    if (thing === 1) on &&= m[M.thing_by] === seat && u[P.ground] === 1 && sites.some(({ at, size }) => Math.abs(x - at[0]) < size[0] && Math.abs(z - at[2]) < size[2] && y > at[1] - 0.6 && y < at[1] + size[1])
    else { const [tx, ty, tz] = new Float32Array(m.buffer, m.byteOffset + M.thing_x * 4, 3); long = L.DEFUSE; on &&= thing === 3 && u[P.team] !== m[M.attack] && Math.hypot(x - tx, z - tz) < 1.6 && Math.abs(y - ty) < 1.2 }
    f[P.work] = on ? f[P.work] + TICK / long : 0
    // Done, whatever the news still says of it.
    if (f[P.work] >= 1) { f[P.work] = 0; this.done = { thing, seq: c.seq } }
  }
  /** By the news behind our move `ack` it was not done after all. */
  undone(ack: number) { if (ack >= this.done.seq) this.done = { thing: -1, seq: 0 } }
  private done = { thing: -1, seq: 0 }; private readonly sites: GameMap['spots']
  /** Something leaves our hand: the lethal (3) or the tactical (6). `cook` is what the fuse of a frag had left before the step in which it did. Returns its place in `air`, or -1. */
  throw(did: number, cook: number) { this.log.u[0] = 0; this.core.call.slam_throw(this.own.at, 1, did, cook, this.air.at, OWN, this.ev.at, 32, this.log.at, 1); return this.log.u[0] ? this.ev.u[2] : -1 }
  /** Something of ours goes off at a place and does to our feet what the server will say it did. For how many seconds it stuns us, 0 for a push, or below 0 when it does not reach us. */
  burst(b: Burst) { return this.core.call.slam_burst(this.own.at, 1, this.w.at, this.w.count, b.kind, b.x, b.y, b.z) }
  /** The core leaves our hands. Returns its place in `air`. */
  toss() { return this.core.call.slam_toss(this.own.at, 1, this.air.at, OWN) }
  /** The same for a pass of ours. `seen` is everybody by the last news, and `late` how many steps that lies back when the server makes this one. */
  pass(seat: number, seen: readonly Seen[], late: number) {
    const { f, u } = this.all; u.fill(0)
    for (const s of seen) { const o = s.seat * L.PlayerWords, at = place(this.feet, s, s, 1, late); f.set([at.x, at.y, at.z, s.vx, s.vy, s.vz], o); f[o + P.height] = s.h; u[o + P.alive] = +s.alive; u[o + P.active] = 1; u[o + P.dummy] = +s.dummy; u[o + P.team] = s.team }
    u.set(this.own.u, seat * L.PlayerWords)
    return this.core.call.slam_pass(this.all.at, 8, seat, this.w.at, this.w.count, this.air.at, OWN)
  }
  /** One step for all that are in the air. Returns how many things happened, which are then in `ev`. */
  roll() { this.log.u[0] = 0; this.core.call.slam_roll(this.air.at, OWN, this.w.at, this.w.count, this.ev.at, 32, this.log.at, 1); return this.log.u[0] }
  /** Takes everyone out of `them` who could not be seen from our eyes any more at that later moment. */
  hide() {
    const p = this.own.f, t = this.them.f
    for (let o = L.Pose.h; o < t.length; o += L.PoseWords) if (t[o] && !this.core.call.slam_shows(this.w.at, this.w.count, p[P.x], p[P.y] + p[P.height] - L.EYE, p[P.z], this.later.at + (o - L.Pose.h) * 4, 1)) t[o] = 0
  }
  /** How wide our next shot may go, in radians. */
  cone() { return this.core.call.slam_cone(this.own.at, 1) }
  /** Tells the rules about one enemy the stick may lean toward. `slides` is how fast they slide, 0 on their feet, and below 0 nobody sees them for smoke. */
  foe(n: number, x: number, y: number, z: number, h: number, vx: number, vy: number, vz: number, slides = 0) { const t = this.foes.f, o = n * 8; t[o] = x; t[o + 1] = y; t[o + 2] = z; t[o + 3] = h; t[o + 4] = vx; t[o + 5] = vy; t[o + 6] = vz; t[o + 7] = slides }
  /** How much slower the stick turns, and how far it is pulled along. */
  aim(n: number, eye: V, yaw: number, pitch: number, zoom: number, busy: number, dt: number): readonly [number, number, number] {
    this.core.call.slam_assist(this.w.at, this.w.count, this.own.at, 1, eye.x, eye.y, eye.z, yaw, pitch, zoom, busy, dt, this.foes.at, n * 8, this.aid.at, 3)
    const a = this.aid.f, o = this.out; o[0] = a[0]; o[1] = a[1]; o[2] = a[2]
    return o
  }
}
