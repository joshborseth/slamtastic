/** Our own grenades. They leave the hand when we throw them and fly by the server's own rules, so the one it tells of later is only heard to burst. */
import * as L from '../../shared/layout.ts'
import { TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OWN } from './rules.ts'
import type { V } from './util.ts'

const Q = L.Proj, W = L.ProjWords
/** For so many steps we wait to hear of one from the server. */
const HEAR = 90
export class Own {
  /** For each of ours the place the server has given it, or -1 while we do not know, and the steps it has been away. */
  private slot = Array<number>(OWN).fill(-1); private age = Array<number>(OWN).fill(0)
  constructor(private g: Game) {}
  /** With each of our steps. `cook` is what is left of the fuse of one that leaves the hand now, or -1. */
  step(cook: number) {
    const { rules, news } = this.g
    if (cook >= 0) { const k = rules.throw(cook); if (k >= 0) { this.slot[k] = -1; this.age[k] = 0 } }
    const { f, u } = rules.ev
    for (let i = 0, n = rules.roll(); i < n; i++) { const o = i * L.EventWords; news.shown({ kind: L.E_BOUNCE, a: -1, b: 0, v: u[o + 3], x: f[o + 4], y: f[o + 5], z: f[o + 6], nx: 0, ny: 0, nz: 0 }, this.g.me) }
    for (let k = 0; k < OWN; k++) if (this.on(k) && this.age[k]++ > HEAR && this.slot[k] < 0) this.end(k)
  }
  private on(k: number) { return this.g.rules.air.u[k * W + Q.on] === 1 }
  private end(k: number) { this.g.rules.air.u[k * W + Q.on] = 0; this.slot[k] = -1 }
  /** What the server says: one of its own is ours, or has burst. */
  heard(s: Snapshot) {
    for (const e of s.events) {
      if (e.kind !== L.E_THROW) continue
      const was = this.slot.indexOf(e.b); if (was >= 0) this.end(was)
      if (e.a !== this.g.me) continue
      let k = -1; for (let i = 0; i < OWN; i++) if (this.on(i) && this.slot[i] < 0 && (k < 0 || this.age[i] > this.age[k])) k = i
      if (k >= 0) this.slot[k] = e.b
    }
    for (let k = 0; k < OWN; k++) if (this.slot[k] >= 0 && !s.nades.some(n => n.k === this.slot[k])) this.end(k)
  }
  /** Whether what the server calls `slot` is one we fly ourselves. */
  has(slot: number) { return slot >= 0 && this.slot.includes(slot) }
  /** Those in the air: a name of its own for each, where it is in the picture, and how fast it goes. */
  *all(at: V): Generator<[number, number]> {
    const { f } = this.g.rules.air, late = Math.min(TICK, this.g.self.behind)
    for (let k = 0; k < OWN; k++) {
      if (!this.on(k)) continue
      const o = k * W, still = f[o + Q.t] <= 0 ? 0 : late; at.set(f[o + Q.x] - f[o + Q.vx] * still, f[o + Q.y] - f[o + Q.vy] * still, f[o + Q.z] - f[o + Q.vz] * still)
      yield [100 + k, still ? Math.hypot(f[o + Q.vx], f[o + Q.vz]) : 0]
    }
  }
}
