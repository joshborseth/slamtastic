/** Two races against the clock: the course, gate after gate, and one time round the track. Nothing counts but the way. */
import * as L from '../layout.ts'
import type { Bench } from './bench.ts'
import { Drill, type Card } from './drill.ts'
import { COURSE_START, GATES, LAP, onTrack, through, TRACK } from './yard.ts'

const P = L.Player
/** Whoever takes longer has given up. */
const LONGEST = 60 * 120
export abstract class Race extends Drill {
  /** When each gate was passed, in seconds. */
  readonly splits: number[] = []
  protected x = 0; protected y = 0; protected z = 0
  /** How many slides were clean, and how far the way was. */
  cancels = 0; private long = 0
  protected here() { const { b } = this; this.x = b.f(0, P.x); this.y = b.f(0, P.y); this.z = b.f(0, P.z) }
  protected judge() {
    const { x, y, z, b } = this; this.here(); for (const e of b.events) if (e.kind === L.E_CANCEL && e.a === 0 && e.v === 2) this.cancels++
    this.long += Math.hypot(this.x - x, this.z - z); this.way(x, y, z); if (this.n > LONGEST) this.over = true
  }
  /** Metres a second over the ground, on average. */
  get mean() { return this.n > 0 ? this.long / (this.n / 60) : 0 }
  protected abstract way(x: number, y: number, z: number): void
  /** The seconds at a place part of the way through the last step. */
  protected when(part: number) { return (this.n - 1 + part) / 60 }
}
export class Course extends Race {
  constructor(b: Bench, seed: number) { super(b, seed); this.many = GATES.length; b.clear(); b.put(0, COURSE_START); this.here() }
  protected way(ax: number, _ay: number, az: number) {
    const g = GATES[this.done], { x, y, z } = this; if (!g || !through(g, ax, az, x, y, z)) return
    const from = g.along === 'x' ? ax : az, to = g.along === 'x' ? x : z, t = this.when((g.at - from) / (to - from)); this.splits.push(t); if (++this.done === this.many) this.end(t)
  }
}
/** Round the track, with a look at the clock at each quarter. Whoever cuts a corner gets nothing for it. */
export class Lap extends Race {
  private s = 0; private far = 0
  constructor(b: Bench, seed: number) { super(b, seed); this.many = 4; b.clear(); b.put(0, { x: TRACK.x0, z: TRACK.start + 1, yaw: 0 }); this.here(); this.s = onTrack(this.x, this.z).s - LAP; this.far = this.s }
  protected way() {
    const at = onTrack(this.x, this.z); if (Math.abs(at.off) > TRACK.half + 0.5) return
    const step = ((at.s - this.s) % LAP + LAP * 1.5) % LAP - LAP / 2; if (Math.abs(step) > 4) return
    const was = this.far; this.s += step; this.far = Math.max(this.far, this.s); const goal = (LAP * (this.done + 1)) / this.many
    if (was < goal && this.far >= goal) { const t = this.when((goal - was) / (this.far - was)); this.splits.push(t); if (++this.done === this.many) this.end(t) }
  }
  /** How far round, 0 to 1. */
  get part() { return Math.max(0, this.far) / LAP }
}
export const RACES: Card[] = [
  { id: 'course', name: 'Course', unit: 's', line: 'Corners, a window, a bar to slide under, a gap to jump. Eight gates.', marks: [32, 27, 24.5, 22.8], make: (b, seed) => new Course(b, seed) },
  { id: 'lap', name: 'Slide cancels', unit: 's', line: 'One lap of the track. Clean slide cancels make you fast.', marks: [22, 20.2, 19.2, 18.5], make: (b, seed) => new Lap(b, seed) },
]
