/** Throws worth knowing: from a corner anybody can press themselves into, with one way to look, onto a hill or a site that cannot be seen from there. Found by tools/lineups.ts under the rules, and looked at again under the rules before one is shown. */
import type { Core, Room } from '../core.ts'
import * as L from '../layout.ts'
import type { GameMap } from '../map.ts'
import found from './lineups.json'

const P = L.Player, Q = L.Proj
/** `did` is what is thrown, 3 the lethal and 6 the tactical, and `kind` which one it was looked for with. `spot` is which of the map's spots it goes to. */
export type Lineup = { spot: number; did: 3 | 6; kind: number; at: [number, number, number]; yaw: number; pitch: number }
/** Metres from the middle in which each kind still does its work on somebody in the area. */
export const NEAR: Record<number, number> = { [L.T_FRAG]: 3.4, [L.T_SEMTEX]: 3, [L.T_STUN]: 4, [L.T_SMOKE]: 3 }
const LONG = 60 * 4

/** Throws things under the rules without anybody there. */
export class Thrower {
  private own: Room; private air: Room; private ev: Room; private log: Room; private w
  /** Where the last one went, three numbers a step, and how many steps. */
  readonly way = new Float32Array((LONG + 1) * 3); steps = 0
  constructor(private core: Core, map: GameMap) { this.w = core.world(map); this.own = core.room(L.PlayerWords); this.air = core.room(L.ProjWords); this.ev = core.room(L.EventWords * 32); this.log = core.room(1) }
  /** Whether somebody has room here. */
  fits(x: number, y: number, z: number) { return this.core.call.slam_fits(this.w.at, this.w.count, x, y, z, 1.8) === 1 }
  /** From somebody who stands at a place and looks some way. Returns where it is when its time is over. */
  from(kind: number, x: number, y: number, z: number, yaw: number, pitch: number): readonly [number, number, number] {
    const { f, u } = this.own; u.fill(0); f[P.x] = x; f[P.y] = y; f[P.z] = z; f[P.yaw] = yaw; f[P.pitch] = pitch; f[P.height] = 1.8; u[P.alive] = 1
    u[P.lethal] = kind === L.T_SEMTEX ? L.SEMTEX : L.FRAG; u[P.tac] = kind === L.T_SMOKE ? L.SMOKE : L.STUN; return this.fly(this.own, kind === L.T_FRAG || kind === L.T_SEMTEX ? 3 : 6, L.FUSE)
  }
  /** The same for a body of the rules, with what it carries. */
  fly(body: Room, did: number, burns: number): readonly [number, number, number] {
    const { air, way, log, ev, w } = this, { call } = this.core, a = air.f; air.u.fill(0); log.u[0] = 0; call.slam_throw(body.at, 1, did, burns, air.at, 1, ev.at, 32, log.at, 1); this.steps = 0; if (!air.u[Q.on]) return [0, -99, 0]
    let n = 0; const put = () => { way[n * 3] = a[Q.x]; way[n * 3 + 1] = a[Q.y]; way[n * 3 + 2] = a[Q.z]; n++ }; put()
    while (n <= LONG && a[Q.t] > 0 && !air.u[Q.stuck]) { log.u[0] = 0; call.slam_roll(air.at, 1, w.at, w.count, ev.at, 32, log.at, 1); put(); if (n > 20 && Math.hypot(a[Q.vx], a[Q.vy], a[Q.vz]) < 0.05) break }
    this.steps = n; return [a[Q.x], a[Q.y], a[Q.z]]
  }
  get kind() { return this.air.u[Q.kind] }
  free() { for (const r of [this.w, this.own, this.air, this.ev, this.log]) r.free() }
}
/** How far outside an area something went off, or 0 for inside of it. */
export function outside(s: { at: readonly number[]; size: readonly number[] }, p: readonly number[]) {
  const dx = Math.max(0, Math.abs(p[0] - s.at[0]) - s.size[0]), dz = Math.max(0, Math.abs(p[2] - s.at[2]) - s.size[2]); return Math.hypot(dx, dz, Math.max(0, s.at[1] - 0.8 - p[1], p[1] - s.at[1] - 3.4))
}
/** The throws of a map that still work on it as it is now. */
export function lineupsOf(core: Core, map: GameMap): Lineup[] {
  const list = (found as unknown as Record<string, Lineup[]>)[map.of ?? map.id] ?? [], t = new Thrower(core, map)
  const good = list.filter(l => { const s = map.spots[l.spot], [x, y, z] = l.at; return s && (s.kind === 2 || s.kind === 3) && t.fits(x, y + 0.03, z) && outside(s, t.from(l.kind, x, y, z, l.yaw, l.pitch)) < 1 }); t.free(); return good
}
