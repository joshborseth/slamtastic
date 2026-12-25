/** Shows a piece of the match again: moves through its own time, as fast or slow as it is told. */
import * as L from '../../shared/layout.ts'
import { readSnapshot, TICK, type Happening, type Seen, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Piece } from '../gfx/hands.ts'
import type { Clip, Deed } from './tape.ts'

/** Metres a second a tracer flies, so what it hits waits for it when time runs slowly. */
const BULLET = 420
export class Replay {
  on = false
  /** The step shown now, how fast it goes by, and whose eyes we look through, or -1 for a camera of its own. */
  tick = 0; speed = 1; eyes = -1
  deed!: Deed
  /** No streak behind the bullet: a real one is being drawn. */
  quiet = false
  private snaps: Snapshot[] = []; private next = 0; private late: { tick: number; e: Happening }[] = []
  constructor(private g: Game) {}
  get first() { return this.snaps[0]?.tick ?? 0 }
  get end() { return this.snaps[this.snaps.length - 1]?.tick ?? 0 }
  /** Steps since it happened: below 0 before it. */
  get since() { return this.tick - this.deed.tick }

  start(c: Clip, eyes: number, before: number) {
    this.snaps = c.raw.map(readSnapshot); this.deed = c.deed
    if (this.snaps.length < 20) return false
    this.stayDown(c.deed)
    this.seek(before, eyes); this.speed = 1; this.on = true
    return true
  }
  /** Whoever it happened to may be back in the match before the clip ends. Shown again they stay where they fell, or the camera would go after them. */
  private stayDown({ kind, to, tick }: Deed) {
    if (kind !== 'kill') return
    let lies: Seen | undefined
    for (const s of this.snaps) { if (s.tick < tick) continue; const i = s.seen.findIndex(x => x.seat === to); if (i < 0) continue; if (!s.seen[i].alive) lies = s.seen[i]; else if (lies) s.seen[i] = lies }
  }
  /** Jumps to so many steps before it happened. */
  seek(before: number, eyes: number) {
    this.tick = Math.max(this.first, this.deed.tick - before); this.eyes = eyes; this.late = []
    this.next = this.snaps.findIndex(s => s.tick >= this.tick); this.g.people.cut(this.at); this.g.fx.cut(); this.g.view.cut = true
  }
  /** The moment shown now. */
  get at() { let a = this.snaps[0]; for (const s of this.snaps) { if (s.tick > this.tick) break; a = s } return a }
  /** Health of `seat` at `tick` in this clip, as recorded by the server at that moment. */
  hpAt(tick: number, seat: number): number | undefined {
    let a = this.snaps[0]
    for (const s of this.snaps) { if (s.tick > tick) break; a = s }
    return a?.seen.find(x => x.seat === seat)?.hp
  }
  /** The guns somebody has in hand in this clip, with what is on them. */
  guns(seat: number) { const all = new Map<string, Piece>(); for (const s of this.snaps) for (const x of s.seen) if (x.seat === seat && x.alive) all.set(`${x.gun}/${x.kit}`, [x.gun, x.kit]); return [...all.values()] }
  frame(dt: number) {
    const g = this.g
    this.tick = Math.min(this.end, this.tick + (dt * this.speed) / TICK)
    for (; this.next < this.snaps.length && this.snaps[this.next].tick <= this.tick; this.next++) {
      const s = this.snaps[this.next], shot = s.events.find(e => e.kind === L.E_SHOT && e.v >= 1000)
      const o = shot && g.people.get(shot.a), fly = o && shot ? Math.hypot(o.at.x - shot.x, o.at.z - shot.z) / BULLET / TICK : 0
      for (const e of s.events) if (this.speed < 0.7 && (e.kind === L.E_HIT || e.kind === L.E_KILL)) this.late.push({ tick: s.tick + fly, e }); else g.news.shown(e, this.eyes)
    }
    while (this.late.length && this.late[0].tick <= this.tick) g.news.shown(this.late.shift()!.e, this.eyes)
    g.people.show(this.snaps, this.tick, dt * this.speed, this.eyes, false)
    g.things.show(this.at, dt * this.speed, this.eyes, this.snaps, this.tick)
  }
  stop() { if (!this.on) return; this.on = this.quiet = false; this.snaps = []; if (this.g.last) this.g.people.cut(this.g.last); this.g.pov.leave(); this.g.fx.cut(); this.g.view.cut = true }
}
