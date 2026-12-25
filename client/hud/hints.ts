/** Teaches the moves in the first matches: one at a time, at the moment it helps, and never again once it has been done. */
import type { Action } from '../settings.ts'
import { glyph } from '../ui/glyphs.ts'
import { el } from './dom.ts'

type Lesson = { action: Action; text: string }
export const LESSONS = {
  fly: { action: 'jump', text: 'Hold in the air to fly' }, slide: { action: 'crouch', text: 'Tap while running to slide' }, wall: { action: 'jump', text: 'Jump at a wall and keep running along it' }, mantle: { action: 'jump', text: 'Hold in front of a ledge to climb' },
  nade: { action: 'nade', text: 'Throw a grenade' }, melee: { action: 'melee', text: 'Use the blade up close' }, inspect: { action: 'inspect', text: 'Look at your gun' }, scores: { action: 'scores', text: 'Hold for the scoreboard' },
} as const satisfies Record<string, Lesson>
export type LessonName = keyof typeof LESSONS
const SLOT = 'slamtastic-moves', ORDER = Object.keys(LESSONS) as LessonName[]
export class Hints {
  private known = new Set<string>(); private now: LessonName | '' = ''; private age = 0; private rest = 6; private pad = false
  /** Told when one comes up. */
  shown: (() => void) | null = null
  constructor(private box: HTMLElement) { try { this.known = new Set(JSON.parse(localStorage.getItem(SLOT) ?? '[]') as string[]) } catch { /* Then everything is taught again. */ } }
  /** The player did it: no need to say it. */
  did(l: LessonName) {
    if (this.known.has(l)) return
    this.known.add(l); try { localStorage.setItem(SLOT, JSON.stringify([...this.known])) } catch { /* A private window may refuse. */ }
    if (this.now === l) { this.box.className = 'hint done'; this.now = ''; this.rest = 7 }
  }
  frame(dt: number, pad: boolean, free: boolean) {
    if (!this.now) { if (free && (this.rest -= dt) < 0) { const next = ORDER.find(l => !this.known.has(l)); if (next) this.show(next, pad); else this.rest = 1e9 } return }
    this.age += dt; if (pad !== this.pad) this.show(this.now, pad)
    // Said long enough. It comes again in the next match.
    if (!free || this.age > 9) { if (this.age > 9) this.seen.add(this.now); this.box.className = 'hint'; this.now = ''; this.rest = 14 }
  }
  private seen = new Set<string>()
  private show(l: LessonName, pad: boolean) {
    if (this.seen.has(l)) { const next = ORDER.find(x => !this.known.has(x) && !this.seen.has(x)); if (!next) { this.rest = 1e9; return } l = next }
    if (l !== this.now) { this.age = 0; this.shown?.() }
    this.now = l; this.pad = pad; this.box.replaceChildren(glyph(LESSONS[l].action, pad), el('b', '', LESSONS[l].text)); this.box.className = 'hint on'
  }
  stop() { this.box.className = 'hint'; this.now = ''; this.rest = 6; this.seen.clear() }
}
