/** A match against nobody: the rules run in the page, step for step as on the server. While a drill goes on it keeps every move, so that the run can be played again. */
import { catless, type Load } from '../../shared/classes.ts'
import type { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import { readSnapshot, type Command, type Snapshot, type ToClient } from '../../shared/net.ts'
import { Pings } from '../../shared/ping.ts'
import { Bench } from '../../shared/practice/bench.ts'
import type { Card, Drill } from '../../shared/practice/drill.ts'
import { Rhythm, type Said } from '../../shared/practice/rhythm.ts'
import type { Tape } from '../../shared/practice/tape.ts'
import type { Link } from '../link.ts'

export class Alone implements Link {
  readonly stuck = false
  readonly bench: Bench; readonly rhythm = new Rhythm(s => this.onSlide(s))
  /** What goes on against the clock, and what was done for it so far. */
  run: { card: Card; drill: Drill; tape: Tape } | null = null
  /** Called after every step of the rules, and with every slide and what was right or wrong about it. */
  onStep: () => void = () => {}
  onSlide: (s: Said | null) => void = () => {}
  onSnapshot: (s: Snapshot, raw: ArrayBuffer) => void = () => {}
  onMark: (m: Extract<ToClient, { t: 'mark' }>) => void = () => {}
  private pings = new Pings()
  /** What is in the class, also while a drill leaves the cat out. */
  private own: Load
  constructor(core: Core, map: GameMap, public load: Load) { this.own = load; this.bench = new Bench(core, map, load) }

  commands(list: Command[]) {
    const { bench } = this
    for (const c of list) { if (this.run && !this.run.drill.over) this.run.tape.moves.push(c); bench.play(c); this.rhythm.step(bench); this.onStep() }
    // The bodies of a drill have seats like ours, and news of their own that is not for us.
    for (const [, d] of bench.news(seat => !seat)) this.onSnapshot(readSnapshot(d.buffer as ArrayBuffer), d.buffer as ArrayBuffer)
    return true
  }
  arm(load: Load) { this.load = this.own = load; this.bench.arm(0, load) }
  /** Everybody goes to their places, and the clock counts down. */
  begin(card: Card, seed: number) {
    // Nobody sets a record with a cat.
    if (this.load.gun === L.BENNY) this.bench.arm(0, (this.load = catless(this.load)))
    const { bench } = this, tape: Tape = { card: card.id, load: this.load, seed, tick: bench.now, moves: [] }, drill = card.make(bench, seed)
    bench.going = drill; this.run = { card, drill, tape }; return drill
  }
  end() { this.run = null; this.bench.going = null; this.bench.clear(); if (this.load !== this.own) this.arm(this.own) }
  mark(yaw: number, pitch: number, danger: boolean, call = 0) {
    const hit = this.pings.take(performance.now(), danger, () => this.bench.castMark(0, yaw, pitch, danger))
    if (hit) this.onMark({ t: 'mark', by: 0, ...hit, call })
  }
  /** Where we stand by the rules. */
  get at() { const b = this.bench, P = L.Player; return { x: b.f(0, P.x), y: b.f(0, P.y), z: b.f(0, P.z) } }
}
