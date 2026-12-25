/** The last seconds of the match, kept just as the server sent them, and the moments worth showing again. */
import * as L from '../../shared/layout.ts'
import type { Happening, Seen } from '../../shared/net.ts'

/** Something somebody did that can be shown again. `how` is the gun, or what else it was done with. `hp` is the killer's health at that exact tick, `kit` what was on the gun. */
export type Deed = { kind: 'kill' | 'score'; tick: number; by: number; to: number; how: number; head: boolean; far: number; at: [number, number, number]; hp?: number; kit?: number }
/** The deed behind an E_KILL. `by` is the one who did it as the server saw them in that step. */
export const deedOf = (e: Happening, tick: number, by?: Seen): Deed => ({ kind: 'kill', tick, by: e.a, to: e.b, how: e.v, head: e.nx === 2, far: e.nz, at: [e.x, e.y, e.z], hp: by?.hp, kit: by?.gun === e.v ? by.kit : 0 })
export type Clip = { deed: Deed; raw: ArrayBuffer[] }

const KEEP = 60 * 9, BEFORE = 60 * 5, AFTER = 110
export class Tape {
  private raw: ArrayBuffer[] = []; private ticks: number[] = []
  /** What is still being recorded, and the last thing each side did. */
  private open: Deed[] = []; private done: (Clip | null)[] = [null, null]; private side: number[] = []
  add(raw: ArrayBuffer, tick: number) {
    // Another match has begun, or the clock was set back: what came before no longer fits.
    if (this.ticks.length && tick < this.ticks[this.ticks.length - 1]) this.clear()
    this.raw.push(raw); this.ticks.push(tick)
    if (this.raw.length > KEEP) { this.raw.shift(); this.ticks.shift() }
    if (this.open.length && tick >= this.open[0].tick + AFTER) this.close(this.open.shift()!, this.side.shift()!)
  }
  clear() { this.raw = []; this.ticks = []; this.open = []; this.side = []; this.done = [null, null] }
  note(e: Happening, tick: number, team: number, by?: Seen) {
    if (e.kind === L.E_KILL && e.a !== e.b) this.open.push(deedOf(e, tick, by))
    else if (e.kind === L.E_SCORE && e.b < 8) this.open.push({ kind: 'score', tick, by: e.b, to: 99, how: e.v, head: false, far: 0, at: [e.x, e.y, e.z] })
    else return
    this.side.push(team)
  }
  /** From a step to another, as far as it is still there. */
  cut(from: number, to: number) { return this.raw.filter((_, i) => this.ticks[i] >= from && this.ticks[i] <= to) }
  clip(d: Deed): Clip { return { deed: d, raw: this.cut(d.tick - BEFORE, d.tick + AFTER) } }
  private close(d: Deed, team: number) { this.done[team] = this.clip(d) }
  /** The last thing this side did, while its end may still be on the way. */
  last(team: number) { const i = this.side.lastIndexOf(team); return i >= 0 ? this.open[i] : (this.done[team] ?? this.done[1 - team])?.deed }
  /** The last thing this side did, also when it happened just now. */
  final(team: number): Clip | null {
    while (this.open.length) this.close(this.open.shift()!, this.side.shift()!)
    return this.done[team] ?? this.done[1 - team] ?? null
  }
}
