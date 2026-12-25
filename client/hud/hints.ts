/** Teaches the moves in the first matches: one at a time, only while nothing is going on, and never again once it has been done. */
import type { Action } from '../settings.ts'
import { inset } from './body.ts'
import { HOT, INK, LEAN, NIGHT, type Ink } from './ink.ts'
import { ease, part } from './say.ts'

type Lesson = { action: Action; text: string }
export const LESSONS = {
  fly: { action: 'jump', text: 'Hold in the air to fly' }, slide: { action: 'crouch', text: 'Tap while running to slide' }, wall: { action: 'jump', text: 'Jump at a wall and keep running along it' }, mantle: { action: 'jump', text: 'Jump at a ledge to climb it' },
  nade: { action: 'nade', text: 'Throw a grenade' }, melee: { action: 'melee', text: 'Use the blade up close' }, ping: { action: 'ping', text: 'Mark a spot, twice for danger' }, inspect: { action: 'inspect', text: 'Look at your gun' }, scores: { action: 'scores', text: 'Hold for the scoreboard' },
} as const satisfies Record<string, Lesson>
export type LessonName = keyof typeof LESSONS
/** Seconds of peace before one comes up, how long it stays, how long until the next, and how often it is said at most. */
const PEACE = 2.5, STAY = 5, REST = 14, TWICE = 2
const SLOT = 'slamtastic-moves', ORDER = Object.keys(LESSONS) as LessonName[]
/** Picks what to say and when. It draws nothing, so its rules can be tried on their own. */
export class Teacher {
  /** How often each was said. One that was done counts as often enough. */
  private said = new Map<string, number>(); private peace = 0; private rest = 4; private last = ''
  now: LessonName | '' = ''; age = 0
  constructor(kept: unknown) { if (Array.isArray(kept)) for (const k of kept) if (typeof k === 'string') this.said.set(k, TWICE); else if (Array.isArray(k)) this.said.set(String(k[0]), Number(k[1]) || 0) }
  get kept() { return [...this.said] }
  /** The player did it: no need to say it. True when that is news. */
  did(l: LessonName) { const news = (this.said.get(l) ?? 0) < TWICE; if (news) this.said.set(l, TWICE); if (this.now === l) this.hush(); return news }
  private hush() { this.now = ''; this.age = 0; this.rest = REST }
  /** `calm` is that nobody shoots, aims, bleeds or is in sight. True when something new is said. */
  frame(dt: number, calm: boolean) {
    this.peace = calm ? this.peace + dt : 0; this.rest -= dt
    if (this.now) { this.age += dt; if (!calm || this.age > STAY) this.hush(); return false }
    if (this.rest > 0 || this.peace < PEACE) return false
    const next = ORDER.find(l => (this.said.get(l) ?? 0) < TWICE && l !== this.last) ?? ORDER.find(l => (this.said.get(l) ?? 0) < TWICE); if (!next) { this.rest = 1e9; return false }
    this.now = this.last = next; this.age = 0; this.said.set(next, (this.said.get(next) ?? 0) + 1); return true
  }
  stop() { this.hush(); this.rest = 4; this.peace = 0 }
}
export class Hints {
  private teacher: Teacher; private a = 0; private text = ''; private action: Action = 'jump'
  /** Told when one comes up. */
  shown: (() => void) | null = null
  constructor() { let kept: unknown = []; try { kept = JSON.parse(localStorage.getItem(SLOT) ?? '[]') } catch { /* Then everything is taught again. */ } this.teacher = new Teacher(kept) }
  private keep() { try { localStorage.setItem(SLOT, JSON.stringify(this.teacher.kept)) } catch { /* A private window may refuse. */ } }
  did(l: LessonName) { if (this.teacher.did(l)) this.keep() }
  frame(d: Ink, dt: number, calm: boolean, cap: (a: Action) => string) {
    if (this.teacher.frame(dt, calm)) { const l = LESSONS[this.teacher.now as LessonName]; this.text = l.text; this.action = l.action; this.shown?.(); this.keep() }
    this.a = part(this.a, this.teacher.now ? 1 : 0, dt, this.teacher.now ? 12 : 16); if (this.a < 0.02) return
    const { E } = d, a = this.a, pic = cap(this.action), kw = pic ? d.across(pic, 1.45 * E) + 0.6 * E : 0, w = kw + d.wide('body', this.text) + 1.9 * E, h = 2.3 * E, x = inset(d) - (1 - ease(a)) * 1.2 * E, y = d.H * 0.965 - 8.4 * E
    d.slab(x, y, w, h, NIGHT, 0.64 * a, LEAN); d.slab(x, y, 0.2 * E, h, HOT, a, LEAN); if (pic) d.own(pic, x + 0.95 * E + (kw - 0.6 * E) / 2, y + h / 2, 1.45 * E, a); d.text('body', this.text, x + 0.95 * E + kw, y + h / 2, INK, a)
  }
  stop() { this.teacher.stop(); this.a = 0 }
}
