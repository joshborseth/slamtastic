/** What we throw ourselves. It leaves the hand when we throw it and flies by the server's own rules, so what the server tells of later is only how it ends. */
import * as L from '../../shared/layout.ts'
import { due, TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OWN } from './rules.ts'
import type { V } from './util.ts'

/** How the core leaves the hands. */
export type Leaves = '' | 'toss' | 'pass'
const Q = L.Proj, W = L.ProjWords, M = L.Match
/** For so many steps we wait to hear of it from the server. */
const HEAR = 90
export class Own {
  /** For each thing of ours in the air the place the server has given it, or -1 while we do not know, and the steps it has been away. */
  private slot = Array<number>(OWN).fill(-1); private age = Array<number>(OWN).fill(0)
  constructor(private g: Game) {}
  /** With each of our steps. `cook` is what is left of the fuse of a grenade that leaves the hand now, or -1, and `core` is whether that does. */
  step(cook: number, core: Leaves) {
    const { rules, news, last } = this.g, k = core === 'toss' ? rules.toss() : core && last ? rules.pass(this.g.me, last.seen, Math.max(0, due(last, rules.own.u[L.Player.seq]) - last.tick)) : cook >= 0 ? rules.throw(cook) : -1
    if (k >= 0 && k < OWN) { this.slot[k] = -1; this.age[k] = 0 }
    const { f, u } = rules.ev
    for (let i = 0, n = rules.roll(); i < n; i++) { const o = i * L.EventWords; news.shown({ kind: L.E_BOUNCE, a: this.ball(u[o + 1]) ? 90 : -1, b: 0, v: u[o + 3], x: f[o + 4], y: f[o + 5], z: f[o + 6], nx: 0, ny: 0, nz: 0 }, this.g.me) }
    for (let i = 0; i < OWN; i++) if (this.on(i) && this.age[i]++ > HEAR && this.slot[i] < 0) this.end(i)
  }
  private on(k: number) { return this.g.rules.air.u[k * W + Q.on] === 1 }
  private ball(k: number) { return this.g.rules.air.u[k * W + Q.ball] === 1 }
  private end(k: number) { this.g.rules.air.u[k * W + Q.on] = 0; this.slot[k] = -1 }
  /** What the server says: one of its grenades is ours, or has burst. The core is ours until somebody has it or it has gone through a ring. */
  heard(s: Snapshot) {
    const free = s.match[M.thing] === 2 && s.match[M.worker] === this.g.me
    for (const e of s.events) {
      // Whom a pass goes to is for the server to say. Where that is somebody else than we believed, its core is the one to show.
      if (e.kind === L.E_TOSS && e.a === this.g.me) for (let i = 0; i < OWN; i++) if (this.on(i) && this.ball(i) && this.slot[i] < 0 && this.g.rules.air.u[i * W + Q.by] !== (e.b ? e.v : 99)) this.end(i)
      if (e.kind !== L.E_THROW) continue
      const was = this.slot.findIndex((n, i) => n === e.b && !this.ball(i)); if (was >= 0) this.end(was)
      if (e.a !== this.g.me) continue
      let k = -1; for (let i = 0; i < OWN; i++) if (this.on(i) && !this.ball(i) && this.slot[i] < 0 && (k < 0 || this.age[i] > this.age[k])) k = i
      if (k >= 0) this.slot[k] = e.b
    }
    for (let k = 0; k < OWN; k++) if (this.ball(k)) { if (free) this.slot[k] = 0; else if (this.slot[k] === 0) this.end(k) } else if (this.slot[k] >= 0 && !s.nades.some(n => n.k === this.slot[k])) this.end(k)
  }
  /** Whether what the server calls `slot` is a grenade that we fly ourselves. */
  has(slot: number) { return this.slot.some((n, k) => n === slot && n >= 0 && !this.ball(k)) }
  /** Puts `at` where the core is that we have thrown. False when there is none. */
  core(at: V) { for (let k = 0; k < OWN; k++) if (this.on(k) && this.ball(k)) { this.where(k, at); return true } return false }
  private where(k: number, at: V) {
    const { f } = this.g.rules.air, o = k * W, late = f[o + Q.t] <= 0 ? 0 : Math.min(TICK, this.g.self.behind)
    at.set(f[o + Q.x] - f[o + Q.vx] * late, f[o + Q.y] - f[o + Q.vy] * late, f[o + Q.z] - f[o + Q.vz] * late); return late ? Math.hypot(f[o + Q.vx], f[o + Q.vz]) : 0
  }
  /** Our grenades: a name of its own for each, and how fast it goes. `at` is put where it is in the picture. */
  *all(at: V): Generator<[number, number]> { for (let k = 0; k < OWN; k++) if (this.on(k) && !this.ball(k)) yield [100 + k, this.where(k, at)] }
}
