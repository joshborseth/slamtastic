/** The drill: twenty targets come up at the lanes, one after the other and later in pairs. The clock stops with the last one. */
import type { Run, Trainer } from './trainer.ts'

const MANY = 20, PAIRS = 10
export class Drill implements Run {
  readonly name = 'Drill'; readonly many = MANY; readonly what = 'targets'
  time = -3; done = 0; extra = 0
  private out = 0; private up = new Set<number>(); private last = 0; private wait = 0
  constructor(private t: Trainer) { t.clear() }
  /** Seconds an expert needs, by gun: what loads or cycles slowly gets more. */
  static par(gun: number) { return [19, 18.5, 31, 22, 24, 27, 20][gun] ?? 20 }
  frame(dt: number) {
    const { t } = this
    if (this.time < 0) return
    if ((this.wait -= dt) <= 0 && this.out < MANY && this.up.size < (this.done >= PAIRS ? 2 : 1)) {
      const free = t.targets.list.map(x => x.seat).filter(s => s !== this.last && !this.up.has(s)), seat = free[Math.floor(Math.random() * free.length)]
      this.up.add(seat); this.out++; this.last = seat; this.wait = 0.12; t.stand(seat)
    }
    if (t.g.self.f[2] < LINE) t.stop('Stay behind the line')
  }
  fell(seat: number) { if (!this.up.delete(seat)) return; this.done++; this.wait = 0.16; if (this.done === MANY) this.t.finish() }
  mark() { return null }
  over() {}
}
/** Where the lanes begin. */
export const LINE = 0.9
