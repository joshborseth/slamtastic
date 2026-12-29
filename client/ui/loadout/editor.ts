/** The class one works on. Every press is a wish: it is granted at once if there are points for it, and else waits until something has made room. */
import type { App } from '../../app.ts'
import { cost, type Class, type Classes, type Load } from '../../../shared/classes.ts'
import * as L from '../../../shared/layout.ts'
import { over, spare, type Piece, wish, without } from '../../../shared/pieces.ts'

const FAR_BACK = 40
/** Puts this camouflage on a gun, in every class that has it. */
export function paint(app: App, gun: number, camo: number) {
  const s = app.settings; s.camos[gun] = camo
  if (gun === L.SIDEARM) s.look.sideCamo = camo; else if (gun === s.gun) s.look.gunCamo = camo
}
export class Editor {
  /** What there is no room for yet. */
  want: Load | null = null
  /** How things were before each change. */
  private past: Classes[] = []; private typing = -1
  /** Told after every change. */
  changed = () => {}
  constructor(private app: App) {}
  get all() { return this.app.settings.classes }
  get at() { return this.all.at }
  get now(): Class { return this.all.list[this.at] }
  get undoable() { return this.past.length > 0 }
  /** Puts this in place of what is there. Letters typed one after the other are one change. */
  private put(c: Class, typed = false) {
    if (!typed || this.typing !== this.at) this.past = [...this.past.slice(1 - FAR_BACK), this.all]
    this.typing = typed ? this.at : -1
    this.app.setClasses({ ...this.all, list: this.all.list.map((x, i) => (i === this.at ? c : x)) })
  }
  take(i: number) { this.want = null; if (i !== this.at) this.app.takeClass(i); this.changed() }
  name(text: string) { this.put({ ...this.now, name: text }, true) }
  /** Another class altogether. */
  swap(l: Load, name = '') { this.want = null; this.put({ ...l, name }); this.changed() }
  /** What would come of it. */
  would = (x: Partial<Load>) => wish(this.now, x)
  ask(x: Partial<Load>) { this.settle(this.would(x)) }
  private settle(l: Load) { if (over(l)) this.want = l; else { this.want = null; this.put({ ...l, name: this.now.name }) } this.changed() }
  /** Takes one thing out. */
  clear(p: Piece) { const l = without(this.now, p); if (cost(l) < cost(this.now)) this.settle(l) }
  /** Something goes to make room for it. */
  spare(p: Piece) { if (this.want) this.settle(spare(this.want, this.now, p)) }
  drop() { this.want = null; this.changed() }
  /** Goes to the class that was changed too, so one sees what comes back. */
  undo() { const was = this.past.pop(); if (!was) return; this.want = null; this.typing = -1; this.app.setClasses(was); this.changed() }
}
