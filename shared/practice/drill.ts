/** What every drill is made of. It only knows the bench: so the page that runs it and the server that looks at it again come to the same number. */
import * as L from '../layout.ts'
import type { Bench, Going } from './bench.ts'

/** Steps of a countdown. */
export const COUNT = 150
export type Medal = 0 | 1 | 2 | 3 | 4
export const MEDALS = ['', 'Bronze', 'Silver', 'Gold', 'Platinum'] as const
/** What a result is measured in. Of seconds and centimetres fewer are better, of a share more. */
export type Unit = 's' | 'cm' | '%'
/** `marks` are what bronze, silver, gold and platinum ask for. With `guns` a result belongs to the gun in hand, and guns that take longer get more time. */
export type Card = { id: string; name: string; unit: Unit; line: string; marks: readonly [number, number, number, number]; guns?: boolean; make(b: Bench, seed: number): Drill }

export abstract class Drill implements Going {
  /** The step of the drill: below 0 while it counts down. */
  n = -COUNT
  /** How far it is done, of how much. */
  done = 0; many = 0
  /** Set with the last step. `over` may be true without a result: broken off. */
  over = false; result: number | null = null
  /** The number of the first move that counts. */
  readonly from: number
  private at: number
  constructor(readonly b: Bench, protected seed: number) { this.from = b.seq + 1 + COUNT; this.at = b.now }
  /** The step of the match in which it began, for whoever plays it again. */
  get tick() { return this.at }
  get still() { return this.n < 0 }
  get seconds() { return Math.max(0, this.n) / 60 }
  before() { this.move() }
  after() { this.b.keepDown(); this.n++; if (this.n > 0 && !this.over) this.judge() }
  /** What everybody else does in the coming step. */
  protected move() {}
  /** What came of the step. */
  protected abstract judge(): void
  protected end(result: number) { this.result = Math.round(result * 1000) / 1000; this.over = true }
  /** The same dice for everybody who has the same seed. */
  protected dice() { this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647 || 1; return this.seed / 2147483647 }
  /** What we have hit in the last step: whom, where and how much. */
  protected *hits() { for (const e of this.b.events) if (e.kind === L.E_HIT && e.a === 0 && e.b !== 0) yield e }
  protected *kills() { for (const e of this.b.events) if (e.kind === L.E_KILL && e.b !== 0) yield e }
  protected fired() { let n = 0; for (const e of this.b.events) if (e.kind === L.E_SHOT && e.a === 0) n++; return n }
}
/** What a medal asks for with this gun. */
export const markOf = (c: Card, medal: number, gun = 0) => { const m = c.marks[medal - 1]; return c.guns && c.unit === 's' ? Math.round(m * pace(gun) * 10) / 10 : m }
export const medalOf = (c: Card, x: number | null, gun = 0): Medal => { if (x === null) return 0; let n = 0; for (let m = 1; m <= 4; m++) if (c.unit === '%' ? x >= markOf(c, m, gun) : x <= markOf(c, m, gun)) n = m; return n as Medal }
export const better = (c: Card, x: number, than: number | null | undefined) => than === null || than === undefined || (c.unit === '%' ? x > than : x < than)
/** As it is shown. */
export const shown = (c: Card, x: number) => (c.unit === 's' ? clock(x) : c.unit === '%' ? `${x.toFixed(1)} %` : `${x.toFixed(1)} cm`)
export const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}` : s.toFixed(2))
/** How long a gun takes for the same, next to the Ripsaw. */
const PACE = [1, 1.08, 1.7, 1.08, 1.26, 1.9, 1.05, 1.02, 1.05]
const pace = (gun: number) => PACE[gun] ?? 1