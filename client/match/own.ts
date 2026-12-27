/** What we throw ourselves. It leaves the hand when we throw it and flies by the server's own rules, so what the server tells of later is only how it ends. */
import * as L from '../../shared/layout.ts'
import { due, TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OWN, type Burst } from './rules.ts'
import { V } from './util.ts'
import { place } from './walk.ts'

/** How the core leaves the hands. */
export type Leaves = '' | 'toss' | 'pass'
const Q = L.Proj, W = L.ProjWords, M = L.Match, P = L.Player
/** For so many steps we wait to hear of it from the server. */
const HEAR = 90
/** How near a semtex has to come to the middle of a body to stay on it, and how many steps longer than the line takes the server has to say that it did. */
const TOUCH = 0.38, SLACK = 12
const from = [new V(), new V(), new V(), new V()], man = new V(), hit = new V()
export class Own {
  /** For each thing of ours in the air the place the server has given it, or -1 while we do not know, and the steps it has been away. */
  private slot = Array<number>(OWN).fill(-1); private age = Array<number>(OWN).fill(0)
  /** Steps for which one of ours still sticks to somebody without the server having said so. */
  private hope = Array<number>(OWN).fill(0)
  /** For each how many steps it flew until its fuse was down, our move with which it left the hand, the step in which it did on the server, once that is known, and whether it has gone off for us. */
  private flew = Array<number>(OWN).fill(0); private born = Array<number>(OWN).fill(0); private left = Array<number>(OWN).fill(-1); private gone = Array<boolean>(OWN).fill(false)
  /** What of ours has thrown or stunned ourselves and the server has not told of yet. */
  private bursts: (Burst & { heard: boolean; /** The step of the server in which it goes off there, or -1. */ tick: number })[] = []
  constructor(private g: Game) {}
  /** With each of our steps. `did` is what leaves the hand now, 3 for the lethal and 6 for the tactical, `cook` what the fuse of a frag had left, and `core` whether that goes. */
  step(did: number, cook: number, core: Leaves) {
    const { rules, news, last } = this.g, k = core === 'toss' ? rules.toss() : core && last ? rules.pass(this.g.me, last.seen, Math.max(0, due(last, rules.own.u[L.Player.seq]) - last.tick)) : did ? rules.throw(did, cook) : -1
    if (k >= 0 && k < OWN) { this.slot[k] = this.left[k] = -1; this.age[k] = this.hope[k] = this.flew[k] = 0; this.gone[k] = false; this.born[k] = rules.own.u[P.seq] }
    if (did) this.g.trainer?.threw(did, cook)
    const { f, u } = rules.ev; for (let i = 0; i < OWN; i++) this.put(i, from[i])
    for (let i = 0, n = rules.roll(); i < n; i++) { const o = i * L.EventWords; news.shown({ kind: L.E_BOUNCE, a: this.ball(u[o + 1]) ? 90 : -1, b: this.kind(u[o + 1]), v: u[o + 3], x: f[o + 4], y: f[o + 5], z: f[o + 6], nx: 0, ny: 0, nz: 0 }, this.g.me) }
    for (let i = 0; i < OWN; i++) if (this.on(i)) { if ((this.age[i]++ > HEAR && this.slot[i] < 0) || (this.hope[i] > 0 && !--this.hope[i])) this.end(i); else { if (this.kind(i) === L.T_SEMTEX && !rules.air.u[i * W + Q.stuck]) this.cling(i); this.burn(i) } }
  }
  /** The fuse of one of ours is down. Where that reaches ourselves it is ours to feel in this very step, as the server has it: we are thrown and stunned with the bang, not when word of it comes back. Everything else about it is for the server to say. */
  private burn(k: number) {
    const { rules, news, last, me } = this.g, { f, u } = rules.air, o = k * W, kind = this.kind(k), seq = rules.own.u[L.Player.seq]
    if (f[o + Q.t] > 0) { this.flew[k]++; return }
    if (this.gone[k] || kind === L.T_SMOKE || kind === L.T_CORE || (u[o + Q.stuck] && u[o + Q.stuck] !== L.STONE) || (last && this.left[k] >= 0 && due(last, seq) < this.left[k] + this.flew[k])) return
    this.gone[k] = true
    const b = { seq, kind, x: f[o + Q.x], y: f[o + Q.y], z: f[o + Q.z], heard: false, tick: this.left[k] < 0 ? -1 : this.left[k] + this.flew[k] }, long = rules.burst(b); if (long < 0) return
    this.bursts.push(b); const e = { a: me, v: 0, x: b.x, y: b.y, z: b.z, nx: 0, ny: 0, nz: 0 }, p = rules.own.f
    if (kind !== L.T_STUN) news.shown({ ...e, kind: L.E_BLAST, b: kind }, me)
    else { news.shown({ ...e, kind: L.E_POP, b: L.T_STUN }, me); news.shown({ ...e, kind: L.E_DAZE, b: me, v: Math.floor(long * 100), x: p[P.x], y: p[P.y] + 1.2, z: p[P.z] }, me) }
  }
  /** Before our moves are made once more behind this news. On a bad line one of them may count for another step than it was made for, and what went off goes with the step. */
  before(s: Snapshot) { for (const b of this.bursts) if (b.tick >= 0) b.seq = s.ack + b.tick - s.tick + s.owed }
  /** Our move `seq` is made once more behind what the server said: what went off with it does so again. */
  again(seq: number) { for (const b of this.bursts) if (b.seq === seq) this.g.rules.burst(b) }
  private put(k: number, at: V) { const { f } = this.g.rules.air, o = k * W; return at.set(f[o + Q.x], f[o + Q.y], f[o + Q.z]) }
  /** A semtex that touches somebody on this step of its way stays on them, as they will stand when the server takes that step. */
  private cling(k: number) {
    const { rules, last, me } = this.g; if (!last) return
    const a = from[k], b = this.put(k, hit), late = Math.max(0, due(last, rules.own.u[L.Player.seq]) - last.tick), ff = last.match[M.ff], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1
    for (const s of last.seen) {
      if (s.seat === me || !s.alive || (s.team === rules.own.u[L.Player.team] && !ff)) continue
      place(man, s, s, 1, late, rules.cast); const t = Math.max(0, Math.min(1, ((man.x - a.x) * dx + (man.z - a.z) * dz) / l)), y = a.y + (b.y - a.y) * t
      if (Math.hypot(a.x + dx * t - man.x, a.z + dz * t - man.z) > TOUCH || y < man.y - 0.08 || y > man.y + s.h + 0.08) continue
      const { f, u } = rules.air, o = k * W; u[o + Q.stuck] = s.seat + 1; f[o + Q.x] = a.x + dx * t; f[o + Q.y] = y; f[o + Q.z] = a.z + dz * t; f[o + Q.vx] = f[o + Q.vy] = f[o + Q.vz] = 0; this.hope[k] = late + SLACK
      this.g.news.shown({ kind: L.E_STUCK, a: me, b: s.seat, v: 100 + k, x: f[o + Q.x], y, z: f[o + Q.z], nx: 0, ny: 0, nz: 0 }, me); return
    }
  }
  private on(k: number) { return this.g.rules.air.u[k * W + Q.on] === 1 }
  private kind(k: number) { return this.g.rules.air.u[k * W + Q.kind] }
  private ball(k: number) { return this.kind(k) === L.T_CORE }
  private end(k: number) { this.g.rules.air.u[k * W + Q.on] = 0; this.slot[k] = -1 }
  /** What the server says: one of its grenades is ours, or has burst. The core is ours until somebody has it or it has been brought into a goal. */
  heard(s: Snapshot) {
    const free = s.match[M.thing] === 2 && s.match[M.worker] === this.g.me
    for (const e of s.events) {
      // Whom a pass goes to is for the server to say. Where that is somebody else than we believed, its core is the one to show.
      if (e.kind === L.E_TOSS && e.a === this.g.me) for (let i = 0; i < OWN; i++) if (this.on(i) && this.ball(i) && this.slot[i] < 0 && this.g.rules.air.u[i * W + Q.by] !== (e.b ? e.v : 99)) this.end(i)
      // It has caught on somebody. Where we did not see that coming, or saw it on somebody else, the server's own is the one to show.
      if (e.kind === L.E_STUCK && e.a === this.g.me) { const k = this.slot.indexOf(e.v); if (k >= 0) { if (this.g.rules.air.u[k * W + Q.stuck] === e.b + 1) { this.hope[k] = 0; e.told = true } else this.end(k) } }
      if (e.a === this.g.me && (e.kind === L.E_BLAST || (e.kind === L.E_POP && e.b === L.T_STUN) || (e.kind === L.E_DAZE && e.b === e.a))) {
        const b = this.bursts.find(b => (e.kind === L.E_DAZE ? b.kind === L.T_STUN && b.heard : !b.heard && b.kind === e.b && Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z) < 0.5)); if (b) b.heard = e.told = true
      }
      if (e.kind !== L.E_THROW) continue
      const was = this.slot.findIndex((n, i) => n === e.b && !this.ball(i)); if (was >= 0) this.end(was)
      if (e.a !== this.g.me) continue
      let k = -1; for (let i = 0; i < OWN; i++) if (this.on(i) && this.kind(i) === e.v && this.slot[i] < 0 && (k < 0 || this.age[i] > this.age[k])) k = i
      if (k >= 0) { this.slot[k] = e.b; this.left[k] = due(s, this.born[k]) }
    }
    this.bursts = this.bursts.filter(b => b.seq > s.ack - HEAR)
    for (let k = 0; k < OWN; k++) if (this.ball(k)) { if (free) this.slot[k] = 0; else if (this.slot[k] === 0) this.end(k) } else if (this.slot[k] >= 0 && !s.nades.some(n => n.k === this.slot[k] && n.kind !== L.T_CLOUD)) this.end(k)
  }
  /** Whether what the server calls `slot` is a grenade that we fly ourselves. */
  has(slot: number) { return this.slot.some((n, k) => n === slot && n >= 0 && !this.ball(k)) }
  /** Puts `at` where the core is that we have thrown. False when there is none. */
  core(at: V) { for (let k = 0; k < OWN; k++) if (this.on(k) && this.ball(k)) { this.where(k, at); return true } return false }
  private where(k: number, at: V) {
    const { f } = this.g.rules.air, o = k * W, late = f[o + Q.t] <= 0 ? 0 : Math.min(TICK, this.g.self.behind)
    at.set(f[o + Q.x] - f[o + Q.vx] * late, f[o + Q.y] - f[o + Q.vy] * late, f[o + Q.z] - f[o + Q.vz] * late); return late ? Math.hypot(f[o + Q.vx], f[o + Q.vz]) : 0
  }
  /** Our grenades: a name of its own for each, how fast it goes, and its kind. `at` is put where it is in the picture. */
  *all(at: V): Generator<[number, number, number]> { for (let k = 0; k < OWN; k++) if (this.on(k) && !this.ball(k) && !this.gone[k]) yield [100 + k, this.where(k, at), this.kind(k)] }
}
