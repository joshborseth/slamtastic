/** Writes along while a match is played: what the rules do not count themselves, for the page after it and for the record. */
import * as L from '../shared/layout.ts'
import { inRounds } from '../shared/modes.ts'
import { CHAIN, Debts, type GunLine, type Leg } from '../shared/record.ts'
import type { Sim } from '../shared/sim.ts'

export type Mark = { firsts: number; falls: number; trades: number; clutches: number; shots: number; hits: number; heads: number; streak: number; multi: number; guns: Map<number, GunLine>; /** The step of the last kill, and how many came quickly one after the other. */ last: number; row: number }
export const blank = (): Mark => ({ firsts: 0, falls: 0, trades: 0, clutches: 0, shots: 0, hits: 0, heads: 0, streak: 0, multi: 0, guns: new Map(), last: -1e9, row: 0 })

/** The match part by part: hills, rounds, points. `from` is the step the film begins with, `base` the points of both sides when the last part began, and `open` whether that one still goes on. */
export type Tale = { from: number; legs: Leg[]; base: [number, number]; open: boolean }
export const untold = (from = 0): Tale => ({ from, legs: [], base: [0, 0], open: false })

export class Book {
  /** Nobody has fallen since the round or the match went live. */
  private fresh = true
  private debts = new Debts()
  /** Who stands alone against two or more in this round, by side. */
  private lone = [-1, -1]
  /** Whose shot is being looked at: hits that follow it in the same step are its own. */
  private shooter = -1; private struck = false
  /** `of` finds the page of whoever sits in a seat. */
  constructor(private sim: Sim, private of: (seat: number) => Mark | undefined, readonly tale: Tale = untold()) {}
  private gun(seat: number) { const main = this.sim.player(seat, 'slot') === 0; return this.sim.player(seat, main ? 'main' : 'second') }
  private line(m: Mark, gun: number) { let l = m.guns.get(gun); if (!l) m.guns.set(gun, (l = [gun, 0, 0, 0, 0])); return l }
  step() {
    const { sim } = this, now = sim.get('tick'); this.shooter = -1
    for (const e of sim.events) switch (e.kind) {
      case L.E_SHOT: { const m = this.of(e.a); this.shooter = e.a; this.struck = false; if (m) { m.shots++; this.line(m, this.gun(e.a))[2]++ } break }
      case L.E_HIT: { const m = this.of(e.a); if (m && e.a === this.shooter && e.a !== e.b && sim.player(e.a, 'team') !== sim.player(e.b, 'team') && !this.struck) { this.struck = true; m.hits++; this.line(m, this.gun(e.a))[3]++ } break }
      // What it hurts is no work of the gun.
      case L.E_BLAST: this.shooter = -1; break
      case L.E_KILL: this.kill(e.a, e.b, e.v, e.nx === 2, e.ny, now); break
      case L.E_LIVE: this.fresh = true; this.lone = [-1, -1]; this.part(); break
      case L.E_ZONE: this.shut(); this.part(); break
      case L.E_PLANT: { const l = this.leg; if (l) l.site = e.b; break }
      case L.E_OVER: this.shut(); break
      // Rounds have been won before the next one begins: whoever stood alone, won and still stands did it, as for the medal.
      case L.E_SCORE: {
        const alone = sim.get('mode') === L.M_FUSE && this.lone[e.a] >= 0 && sim.player(this.lone[e.a], 'alive') ? this.lone[e.a] : -1, m = this.of(alone), l = this.leg; if (m) m.clutches++; this.lone = [-1, -1]
        if (l) { if (alone >= 0) l.lone = alone; if (e.b < 8) l.who = e.b; if (inRounds(sim.get('mode'))) l.how = e.v; this.shut(e.a); if (sim.get('mode') === L.M_DUNK) this.part() }
      }
    }
  }
  // ---- Part by part ----
  /** The part that is being played. */
  private get leg() { return this.tale.open ? this.tale.legs.at(-1) : undefined }
  private get points(): [number, number] { return [this.sim.get('score_a'), this.sim.get('score_b')] }
  /** A new hill, round or way to a point begins. A deathmatch has no parts. */
  private part() {
    const { sim, tale } = this, mode = sim.get('mode'), t = (sim.get('tick') - tale.from) / 60; if (![L.M_ZONE, L.M_FUSE, L.M_DUNK, L.M_CTRL].includes(mode)) return
    tale.base = this.points; tale.open = true
    tale.legs.push({ at: Math.round(t), secs: 0, score: [0, 0], kills: [0, 0], by: 2, ...(mode === L.M_ZONE && { zone: sim.get('zone') }), ...(inRounds(mode) && { attack: sim.get('attack') }) })
  }
  /** The last one is over. Without a word about who has won it, whoever got more points in it has. */
  shut(by?: number) {
    const l = this.leg, { tale, points: p } = this; if (!l) return
    tale.open = false; l.secs = Math.max(0, Math.round((this.sim.get('tick') - tale.from) / 60) - l.at); l.score = [p[0] - tale.base[0], p[1] - tale.base[1]]; l.by = by ?? (l.score[0] > l.score[1] ? 0 : l.score[1] > l.score[0] ? 1 : 2)
    // What was hardly begun when the match ended is not worth a line, nor is a round or a point nobody got.
    if (by === undefined && (l.zone === undefined || !(l.score[0] + l.score[1] + l.kills[0] + l.kills[1]))) tale.legs.pop()
  }
  private kill(by: number, of: number, how: number, head: boolean, run: number, now: number) {
    const { sim } = this, foe = by !== of && sim.player(by, 'team') !== sim.player(of, 'team'), m = foe ? this.of(by) : undefined, dead = this.of(of)
    const l = this.leg; if (l && foe) { l.kills[sim.player(by, 'team')]++; l.first ??= [by, of] }
    if (foe && this.fresh) { this.fresh = false; if (m) m.firsts++; if (dead) dead.falls++ }
    if (m) {
      const g = how < L.GUNS || how === L.BENNY ? this.line(m, how) : null
      if (g) g[1]++; if (head) { m.heads++; if (g) g[4]++ }
      m.streak = Math.max(m.streak, run); m.row = now - m.last <= CHAIN ? m.row + 1 : 1; m.last = now; m.multi = Math.max(m.multi, m.row)
      if (this.debts.paid(by, of, now)) m.trades++
    }
    this.debts.fell(by, of, now, foe)
    if (sim.get('mode') !== L.M_FUSE) return
    const sides = [0, 1].map(team => Array.from({ length: 8 }, (_, i) => i).filter(i => sim.player(i, 'active') && sim.player(i, 'team') === team)), up = sides.map(l => l.filter(i => sim.player(i, 'alive')))
    for (const team of [0, 1]) if (this.lone[team] < 0 && sides[team].length > 1 && up[team].length === 1 && up[1 - team].length > 1) this.lone[team] = up[team][0]
  }
}
