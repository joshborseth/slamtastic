/** The last seconds of the match, kept just as the server sent them, and the moments worth showing again. */
import * as L from '../../shared/layout.ts'
import type { Happening, Seen } from '../../shared/net.ts'

/** Something somebody did that can be shown again: took somebody down, scored a goal, or made the bomb safe. `how` is the gun, or what else it was done with. `hp` is the killer's health at that exact tick, `kit` what was on the gun. */
export type Deed = { kind: 'kill' | 'score' | 'safe'; tick: number; by: number; to: number; how: number; head: boolean; far: number; at: [number, number, number]; hp?: number; kit?: number }
/** The deed behind an E_KILL. `by` is the one who did it as the server saw them in that step. */
export const deedOf = (e: Happening, tick: number, by?: Seen): Deed => ({ kind: 'kill', tick, by: e.a, to: e.b, how: e.v, head: e.nx === 2, far: e.nz, at: [e.x, e.y, e.z], hp: by?.hp, kit: by?.gun === e.v ? by.kit : 0 })
export type Clip = { deed: Deed; raw: ArrayBuffer[] }
/** Deeds of one player that belong together, oldest first. `raw` begins before the first and ends after the last. */
export type Play = { deeds: Deed[]; raw: ArrayBuffer[]; worth: number }

/** What somebody is in the middle of, and until when the next deed still belongs to it. */
type Run = { deeds: Deed[]; till: number }
const KEEP = 60 * 20, BEFORE = 60 * 5, AFTER = 110
/** So long after one deed the next still belongs to the same play, and so much of it is shown at most. */
const TIED = 60 * 6, LONG = 60 * 12
/** After so many steps without a word the line was gone. What is told then happened somewhere in between, and there is no film of it. */
const GAP = 30
/** Why a round is won: the other side has nobody left. */
const WIPED = 1
/** What a deed is worth on its own. Each one more within a play counts more than the one before, so four at once beat four one by one. */
const worth = (d: Deed) => (d.kind !== 'kill' ? 150 : 100 + (d.head ? 25 : 0) + (d.how === L.HOW_BLOW || d.how === L.HOW_SEMTEX ? 25 : 0) + Math.min(30, Math.max(0, d.far - 20)))
export class Tape {
  /** The best play of the match so far, and what everybody is in the middle of. */
  best: Play | null = null; private runs = new Map<number, Run>()
  /** When the last round was won, in steps. */
  won = 0
  private raw: ArrayBuffer[] = []; private ticks: number[] = []
  /** What is still being recorded, and the last thing each side did. */
  private open: Deed[] = []; private done: (Clip | null)[] = [null, null]; private side: number[] = []
  /** Whether the last one of each side to fall did it without the others, and the step that came after the line was gone. */
  private alone = [false, false]; private late = -1
  add(raw: ArrayBuffer, tick: number) {
    // Another match has begun, or the clock was set back: what came before no longer fits.
    if (this.ticks.length && tick < this.ticks[this.ticks.length - 1]) this.clear()
    if (this.ticks.length && tick - this.ticks[this.ticks.length - 1] > GAP) this.late = tick
    this.raw.push(raw); this.ticks.push(tick)
    if (this.raw.length > KEEP) { this.raw.shift(); this.ticks.shift() }
    if (this.open.length && tick >= this.open[0].tick + AFTER) this.close(this.open.shift()!, this.side.shift()!)
    for (const [seat, r] of this.runs) if (tick > r.till) this.judge(seat)
  }
  clear() { this.best = null; this.runs.clear(); this.raw = []; this.ticks = []; this.won = 0; this.late = -1; this.blank() }
  /** From here on there is no last deed to show, until somebody does something again. The best play stays. */
  private blank() { this.open = []; this.side = []; this.done = [null, null]; this.alone = [false, false] }
  /** `side` says which team sits in a seat. One of their own taken down is no deed, but whatever the fallen were in the middle of is over. */
  note(e: Happening, tick: number, side: (seat: number) => number, by?: Seen) {
    // A new round has nothing to do with what was done in the one before.
    if (e.kind === L.E_ROUND) this.blank()
    if (e.kind === L.E_SCORE && e.b === 99) {
      this.won = tick
      // The last one drowned, blew themselves up or left: nobody's kill won this round, and an older one would only look as if it had.
      if (e.v === WIPED) { const d = this.last(e.a); if (!d || !this.wins(d) || this.alone[1 - e.a]) this.blank() }
    }
    if (e.kind === L.E_KILL) {
      const f = this.runs.get(e.b); if (f) f.till = Math.min(f.till, tick - 1)
      this.alone[side(e.b)] = side(e.a) === side(e.b); if (this.alone[side(e.b)] || tick === this.late) return
      this.open.push(deedOf(e, tick, by))
    } else if (e.kind === L.E_SCORE && e.b < 8 && tick !== this.late) this.open.push({ kind: 'score', tick, by: e.b, to: 99, how: 99, head: false, far: 0, at: [e.x, e.y, e.z] })
    else if (e.kind === L.E_DEFUSE && tick !== this.late) this.open.push({ kind: 'safe', tick, by: e.a, to: 99, how: 99, head: false, far: 0, at: [e.x, e.y, e.z] })
    else return
    this.side.push(e.kind === L.E_SCORE ? e.a : side(e.a)); this.run(this.open[this.open.length - 1], tick)
  }
  /** One more deed of somebody. Their play is over when nothing follows for a while. */
  private run(d: Deed, tick: number) {
    let r = this.runs.get(d.by); if (!r) this.runs.set(d.by, (r = { deeds: [], till: 0 })); r.deeds.push(d); r.till = tick + TIED
  }
  private judge(seat: number) {
    const p = this.made(this.runs.get(seat)!, this.best); this.runs.delete(seat); if (p) this.best = p
  }
  /** What somebody has done in a row, if it is worth more than the best there is. */
  private made({ deeds: all, till }: Run, best: Play | null): Play | null {
    const last = all[all.length - 1], deeds = all.filter(d => d.tick > last.tick - LONG + 150), sum = deeds.reduce((n, d, i) => n + worth(d) * (1 + i * 0.6), 0)
    return deeds.length < 2 || (best && sum <= best.worth) ? null : { deeds, worth: sum, raw: this.cut(deeds[0].tick - 240, Math.min(last.tick + 75, Math.max(last.tick + 12, till))) }
  }
  /** The best play of the whole match, also when it has only just ended. */
  play() { for (const seat of [...this.runs.keys()]) this.judge(seat); return this.best }
  /** What `play` would answer now, while nothing is over yet: its end may still be on the way. */
  playing() { let best = this.best; for (const r of this.runs.values()) best = this.made(r, best) ?? best; return best }
  /** Whether this is what won the last round. The clock, a hill or the bomb may have done it long after. */
  wins(d: Deed) { return d.kind !== 'kill' || Math.abs(d.tick - this.won) < 3 }
  /** From a step to another, as far as it is still there. */
  cut(from: number, to: number) { return this.raw.filter((_, i) => this.ticks[i] >= from && this.ticks[i] <= to) }
  clip(d: Deed): Clip { return { deed: d, raw: this.cut(d.tick - BEFORE, d.tick + AFTER) } }
  private close(d: Deed, team: number) { this.done[team] = this.clip(d) }
  /** The last thing this side did in this round, or else the last kill of the others: their goal won nothing. Its end may still be on the way. */
  last(team: number): Deed | undefined {
    for (const t of [team, 1 - team]) { const i = this.side.lastIndexOf(t), d = i >= 0 ? this.open[i] : this.done[t]?.deed; if (d && (t === team || d.kind === 'kill')) return d }
  }
  /** What `final` will show in a moment, as far as it is there. */
  soon(team: number): Clip | null { const d = this.last(team); return d ? this.done.find(c => c?.deed === d) ?? this.clip(d) : null }
  /** The same, also when it happened just now. */
  final(team: number): Clip | null {
    while (this.open.length) this.close(this.open.shift()!, this.side.shift()!)
    return this.soon(team)
  }
}
