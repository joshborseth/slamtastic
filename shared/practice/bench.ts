/** The Range under the rules: a match of one, in which drills put bodies where they need them and move them by keys. Runs in the page, and on the server to look at a run once more. */
import type { Load } from '../classes.ts'
import type { Core } from '../core.ts'
import * as L from '../layout.ts'
import type { GameMap } from '../map.ts'
import type { Command } from '../net.ts'
import { Sim } from '../sim.ts'

const P = L.Player, W = L.PlayerWords, KEPT = [P.main, P.kit, P.second, P.kit_b, P.perks, P.lethal, P.nades_of, P.tac, P.tacs_of, P.seq, P.team, P.active]
/** What one may do while the clock counts down: look about, aim, get low. The rules say the same of the first seconds of a match. */
const STILL = L.CROUCH | L.ADS | L.SWAP
export type Place = { x: number; y?: number; z: number; yaw: number }
/** What a body does in a step: keys, and which way it goes. */
export type Moves = { keys: number; mx: number; my: number; yaw: number }
/** Something that goes on at the bench. `before` is called with the number of the coming step, `after` when it is made. */
export interface Going { readonly still: boolean; before(): void; after(): void }

export class Bench extends Sim {
  going: Going | null = null
  /** The number of our last move. */
  seq = 0
  constructor(core: Core, map: GameMap, load: Load) { super(core, map); this.fresh(load) }
  /** Everything from the beginning. */
  fresh(load: Load) { this.going = null; for (let i = 1; i < 8; i++) if (this.seats[i]) this.stand(i); this.sit(0, 0, load, false); this.start(L.M_RANGE, 999999, 5999, 7) }
  /** Goes on from this step of the match: a tape is played in the same step in which it was made. */
  from(tick: number) { for (let i = 0; i < 12; i++) this.tick(); this.m.u[L.Match.tick] = tick }
  get now() { return this.m.u[L.Match.tick] }
  f(seat: number, k: number) { return this.ps.f[seat * W + k] }
  u(seat: number, k: number) { return this.ps.u[seat * W + k] }
  /** One move of ours, and one step of everything. */
  play(c: Command) {
    const go = this.going, still = !!go?.still; this.seq = c.seq
    go?.before()
    this.input(0, [still ? { ...c, keys: c.keys & STILL, mx: 0, my: 0 } : c]); this.tick()
    if (still) this.ps.u[P.held] = c.keys
    go?.after()
  }
  /** Somebody stands there as if they had just come in, with everything they took along. A key that is still down from before counts for nothing. */
  put(seat: number, at: Place) {
    const o = seat * W, { u, f } = this.ps, kept = KEPT.map(k => u[o + k]), mag = (gun: number, kit: number) => (gun === L.NO_GUN ? 0 : this.arsenal.of(gun, kit)[L.Gun.mag])
    u.fill(0, o, o + W); KEPT.forEach((k, i) => { u[o + k] = kept[i] })
    f[o + P.x] = at.x; f[o + P.y] = at.y ?? 0; f[o + P.z] = at.z; f[o + P.yaw] = at.yaw; f[o + P.height] = 1.8; f[o + P.burst] = 1; f[o + P.hp] = 100; u[o + P.held] = ~0; u[o + P.slot] = +(u[o + P.main] === L.NO_GUN); u[o + P.ground] = u[o + P.alive] = 1
    u[o + P.ammo_a] = mag(u[o + P.main], u[o + P.kit]); u[o + P.ammo_b] = mag(u[o + P.second], u[o + P.kit_b]); u[o + P.nades] = u[o + P.nades_of]; u[o + P.tacs] = u[o + P.tacs_of]
  }
  /** Nothing in the air, nobody about but us. */
  clear() { this.pr.u.fill(0); for (let i = 1; i < 8; i++) this.away(i) }
  /** Takes somebody or something out of play. */
  away(seat: number) { if (this.seats[seat]) this.stand(seat); this.ps.u.fill(0, seat * W, seat * W + W) }
  /** A target of steel, up or down, at its own place or somewhere else. */
  steel(seat: number, up: boolean, to?: { at: readonly number[]; size: readonly number[] }) {
    const o = seat * W; if (this.seats[seat]) this.away(seat)
    if (!this.ps.u[o + P.dummy]) { this.ps.u[o + P.active] = this.ps.u[o + P.dummy] = this.ps.u[o + P.team] = 1; this.ps.f[o + P.height] = 1.8; this.ps.f[o + P.spawn_t] = 9999 }
    this.target(seat, up, to)
  }
  /** Somebody of flesh and blood, who does as they are told by `drive`. */
  person(seat: number, load: Load, at: Place) { if (!this.seats[seat]) { this.away(seat); this.sit(seat, 1, load, true) } this.put(seat, at) }
  /** What somebody does in the coming step. */
  steer(seat: number, m: Moves) { const s = this.seats[seat]; if (s) this.input(seat, [{ seq: (s.cmds.at(-1) ?? s.last).seq + 1, keys: m.keys, mx: m.mx, my: m.my, yaw: m.yaw, pitch: 0, view: this.now }]) }
  /** Whole again. */
  heal(seat: number) { this.ps.f[seat * W + P.hp] = 100 }
  refill(seat: number) { this.ps.u[seat * W + (this.u(seat, P.slot) ? P.ammo_b : P.ammo_a)] = this.gun(seat).can[L.Gun.mag] }
  /** What somebody has in their hands, and what it can do in them. */
  gun(seat: number) { const two = this.u(seat, P.slot), id = this.u(seat, two ? P.second : P.main); return { id, can: this.arsenal.of(id, this.u(seat, two ? P.kit_b : P.kit), this.u(seat, P.perks)) } }
  /** Whoever is down stays down until they are put somewhere again. */
  keepDown() { for (let i = 1; i < 8; i++) if (this.seats[i] && !this.ps.u[i * W + P.alive]) this.ps.f[i * W + P.spawn_t] = 9999 }
}
