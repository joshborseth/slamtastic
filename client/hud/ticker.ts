/** Words that come and go: who took down whom, points, medals and the big calls. All of it keeps clear of where enemies stand: the feed in its corner, medals and calls high up, points low beside the gun. */
import { GUN_NAMES } from '../gfx/guns.ts'
import { inset } from './body.ts'
import { HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import type { Icon, Medal } from './icons.ts'
import { MEDALS } from './icons.ts'
import { ease, part } from './say.ts'
import { medalPiece } from './sheet.ts'

export type Fell = { by: string; byOurs: boolean; who: string; whoOurs: boolean; how: number; mine: boolean; alone: boolean; signs: Icon[] }
type Line = Fell & { age: number; y: number }
type Won = { m: Medal; age: number; x: number }
/** For so long points can be read, in seconds. */
const SHOWN = 1.35
const FEED = 5, MEDAL_INK = { 1: INK, 2: 0xffe38a, 3: 0xffb8a6 } as const
export class Ticker {
  private lines: Line[] = []; private won: Won[] = []; private queue: Medal[] = []; private next = 0
  private total = 0; private said: { what: string; age: number }[] = []; private pointAge = 9; private sum = ''
  private a = ''; private b = ''; private tone = 0; private large = false; private left = 0; private bannerAge = 9; private low = 0
  clear() { this.lines = []; this.won = []; this.queue = []; this.said = []; this.total = 0; this.pointAge = 9; this.left = 0; this.bannerAge = 9 }

  fell(f: Fell) { this.lines.unshift({ ...f, age: 0, y: -1 }); if (this.lines.length > FEED) this.lines.length = FEED }
  /** Points add up while they keep coming. */
  points(n: number, what: string) { if (this.pointAge > SHOWN) { this.total = 0; this.said = [] } this.total += n; this.sum = `+${this.total}`; this.pointAge = 0; this.said.unshift({ what, age: 0 }); if (this.said.length > 3) this.said.length = 3 }
  /** One after the other, side by side, the newest last. */
  medal(m: Medal) { if (this.queue.length < 6) this.queue.push(m) }
  banner(a: string, b: string, ms: number, tone: string) { this.large = tone.includes('large'); this.a = a.toUpperCase(); this.b = b; this.left = ms / 1000; this.bannerAge = 0; this.tone = tone.includes('good') ? OURS : tone.includes('bad') ? THEIRS : INK }

  hush() { if (!this.large) this.left = Math.min(this.left, 0.25) }

  /** `aim` is how far the sights are up: then even these step back. `up` is 0 while the picture shows who took us down: medals would hang over them, so they wait. */
  frame(d: Ink, dt: number, aim: number, up: number) { this.feed(d, dt); this.call(d, dt, aim); this.medals(d, dt, aim, up); this.score(d, dt, aim) }

  private feed(d: Ink, dt: number) {
    const { E } = d, r = d.W - inset(d), h = 1.86 * E, top = d.H * 0.022
    for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i]; l.age += dt; if (l.age > (l.mine ? 7.4 : 5.6)) this.lines.splice(i, 1) }
    for (const [i, l] of this.lines.entries()) {
      const y = i * (h + 0.26 * E); l.y = l.y < 0 ? y : part(l.y, y, dt, 18)
      const out = l.age - (l.mine ? 7 : 5.2), a = Math.min(ease(l.age / 0.14), out > 0 ? 1 - out / 0.4 : 1), slide = (1 - ease(l.age / 0.18)) * 2.2 * E + Math.max(0, out) * 3 * E, gun = GUN_NAMES[l.how] || (l.how >= 20 && l.how < 23) ? `arm${l.how}` : 'skull', ah = gun === 'skull' ? 1.1 * E : 1.75 * E, aw = d.across(gun, ah), gap = 0.6 * E
      const who = d.wide('bold', l.who), by = l.alone ? 0 : d.wide('bold', l.by), w = 1.6 * E + who + (by ? by + gap : 0) + aw + gap + l.signs.length * 1.55 * E, mid = top + l.y + h / 2
      let x = r - w + slide; d.slab(x, top + l.y, w, h, NIGHT, (l.mine ? 0.86 : 0.6) * a, LEAN); if (l.mine) { d.slab(x, top + l.y, 0.2 * E, h, HOT, a, LEAN); d.slab(x + w - 0.2 * E, top + l.y, 0.2 * E, h, HOT, a, LEAN) }
      x += 0.8 * E; if (by) x += d.text('bold', l.by, x, mid, l.byOurs ? OURS : THEIRS, a) + gap
      d.sign(gun, x + aw / 2, mid, ah, WHITE, a); x += aw + gap; for (const s of l.signs) { d.sign(s, x + 0.55 * E, mid, 1.1 * E, WHITE, a); x += 1.55 * E }
      d.text('bold', l.who, x, mid, l.whoOurs ? OURS : THEIRS, a)
    }
  }

  /** Below and to the right of the sights, over our own gun and lower than the feet of whoever is worth a shot, and soon gone. With the sights up it keeps out of their window as well. */
  private score(d: Ink, dt: number, aim: number) {
    this.pointAge += dt; const out = (this.pointAge - SHOWN + 0.2) / 0.2; if (out > 1) return
    const { E } = d, a = (out > 0 ? 1 - out : 1) * (1 - 0.15 * aim), x = d.W / 2 + (7.5 + 1.5 * aim) * E, y = d.H / 2 + (7.8 + 0.8 * aim) * E
    d.text('count', this.sum, x, y, HOT, a, 0, 1 + 0.34 * (1 - ease(this.pointAge / 0.2)))
    for (const [i, s] of this.said.entries()) { s.age += dt; const k = ease(s.age / 0.14); d.text('body', s.what, x, y + (1.95 + i * 1.32 - (1 - k) * 0.5) * E, i ? SOFT : INK, a * k * (i ? 0.75 : 1)) }
  }

  private medals(d: Ink, dt: number, aim: number, up: number) {
    if ((this.next -= dt) < 0 && up > 0.5 && this.queue.length && this.won.length < 4) { this.won.push({ m: this.queue.shift()!, age: 0, x: NaN }); this.next = 0.21 }
    const { E } = d, many = this.won.length; this.low = part(this.low, this.left > 0 && !this.large ? 1 : 0, dt, 12)
    for (const [i, w] of this.won.entries()) {
      w.age += dt; const tier = MEDALS[w.m][2], wish = (i - (many - 1) / 2) * 7.6 * E; w.x = Number.isNaN(w.x) ? wish : part(w.x, wish, dt, 16)
      const out = (w.age - 2) / 0.28, pop = ease(w.age / 0.26), a = (out > 0 ? Math.max(0, 1 - out) : ease(w.age / 0.1)) * (1 - 0.45 * aim) * up, x = d.W / 2 + w.x, y = Math.max(d.H * 0.158, d.H * 0.017 + 7.9 * E) + (this.low * 4.4 - Math.max(0, out) * 0.7) * E, size = (tier === 3 ? 4.4 : tier === 2 ? 4 : 3.6) * E * (1.7 - 0.7 * pop)
      d.own(medalPiece(w.m), x, y, size, a, Math.max(0, 1 - w.age / 0.3)); d.text('bold', MEDALS[w.m][0], x, y + 2.95 * E, MEDAL_INK[tier], a * pop, 0.5)
    }
    if (many && this.won[0].age > 2.28) this.won.shift()
  }

  /** The big words: high up in a fight, large in the middle only when all is over. */
  private call(d: Ink, dt: number, aim: number) {
    this.bannerAge += dt; if (this.left <= 0) return
    this.left -= dt; const { E } = d, k = ease(this.bannerAge / 0.2), a = Math.min(k, this.left / 0.25) * (this.large ? 1 : 1 - 0.35 * aim)
    if (this.large) { const y = d.H * 0.385; d.slab(d.W * 0.2, y - 5.4 * E, d.W * 0.6, 11.8 * E, NIGHT, 0.62 * a, 0, 0, 0.35); d.text('huge', this.a, d.W / 2, y - 0.6 * E, this.tone, a, 0.5, 1.6 - 0.5 * k); d.text('word', this.b, d.W / 2, y + 4.4 * E, INK, a, 0.5, 0.95); return }
    // In a low window the line about the match reaches further down than its share.
    const y = Math.max(d.H * 0.148, d.H * 0.017 + 6.95 * E), w = Math.max(d.wide('word', this.a, 0.94), d.wide('body', this.b)) + 9 * E, h = (this.b ? 4.3 : 2.9) * E
    d.slab(d.W / 2 - w / 2, y - 1.45 * E, w, h, NIGHT, 0.6 * a, 0, 0, 0.3); d.text('word', this.a, d.W / 2, y, this.tone, a, 0.5, 0.94 * (1.35 - 0.35 * k)); d.text('body', this.b, d.W / 2, y + 1.95 * E, INK, a, 0.5)
  }
}
