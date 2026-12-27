/** Words that come and go: who took down whom, points, medals and the big calls. All of it keeps clear of where enemies stand: the feed in its corner, medals and calls high up, points low beside the gun. */
import * as L from '../../shared/layout.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { DARK, FIGHT, HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import type { Icon, Medal } from './icons.ts'
import { MEDALS } from './icons.ts'
import { ease, part } from './say.ts'

/** `signs` stand between the gun and whoever fell. A `trade` is marked behind the name. */
export type Fell = { by: string; byOurs: boolean; who: string; whoOurs: boolean; how: number; mine: boolean; alone: boolean; signs: Icon[]; trade: boolean; /** No kill but something else worth knowing, with this sign, and `who` says what. */ note?: Icon }
type Line = Fell & { age: number; y: number }
type Won = { m: Medal; age: number; x: number }
/** What stands for whatever was no gun, by the numbers of the rules. */
const SIGN: Record<number, Icon> = { [L.HOW_FRAG]: 'frag', [L.HOW_BOMB]: 'bomb', [L.HOW_SEMTEX]: 'semtex' }
/** For so long points can be read, in seconds. */
const SHOWN = 1.35
const FEED = 5
export class Ticker {
  private lines: Line[] = []; private won: Won[] = []; private queue: Medal[] = []; private next = 0
  private total = 0; private said: { what: string; age: number }[] = []; private pointAge = 9; private sum = ''
  private a = ''; private b = ''; private tone = 0; private large = false; private left = 0; private bannerAge = 9; private low = 0
  clear() { this.lines = []; this.won = []; this.queue = []; this.said = []; this.total = 0; this.pointAge = 9; this.left = 0; this.bannerAge = 9 }

  fell(f: Fell) { this.lines.unshift({ ...f, age: 0, y: -1 }); if (this.lines.length > FEED) this.lines.length = FEED }
  /** Points add up while they keep coming. */
  points(n: number, what: string) { if (this.pointAge > SHOWN) { this.total = 0; this.said = [] } this.total += n; this.sum = `${this.total < 0 ? '' : '+'}${this.total}`; this.pointAge = 0; this.said.unshift({ what, age: 0 }); if (this.said.length > 3) this.said.length = 3 }
  /** One after the other, side by side, the newest last. */
  medal(m: Medal) { if (this.queue.length < 6) this.queue.push(m) }
  banner(a: string, b: string, ms: number, tone: string) { this.large = tone.includes('large'); this.a = a.toUpperCase(); this.b = b; this.left = ms / 1000; this.bannerAge = 0; this.tone = tone.includes('good') ? OURS : tone.includes('bad') ? THEIRS : INK }

  hush() { if (!this.large) this.left = Math.min(this.left, 0.25) }

  /** `aim` is how far the sights are up: then even these step back. `up` is 0 while the picture shows who took us down: medals would hang over them, so they wait. `under` is how many steps more the bar at the top takes: the way of the core hangs below it. */
  frame(d: Ink, dt: number, aim: number, up: number, under = 0) { this.under = under; this.feed(d, dt); this.call(d, dt, aim); this.medals(d, dt, aim, up); this.score(d, dt, aim) }

  private feed(d: Ink, dt: number) {
    const { E } = d, r = d.W - d.X, h = 1.8 * E, top = d.Y
    for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i]; l.age += dt; if (l.age > (l.mine ? 7.4 : 5.6)) this.lines.splice(i, 1) }
    for (const [i, l] of this.lines.entries()) {
      const y = i * (h + 0.22 * E); l.y = l.y < 0 ? y : part(l.y, y, dt, 18)
      const out = l.age - (l.mine ? 7 : 5.2), a = Math.min(ease(l.age / 0.1), out > 0 ? 1 - out / 0.4 : 1), slide = (1 - ease(l.age / 0.16)) * 1.6 * E, gun = l.note ?? (GUN_NAMES[l.how] || l.how === 20 ? `arm${l.how}` : SIGN[l.how] ?? 'skull'), ah = gun.startsWith('arm') ? 1.7 * E : 1.3 * E, aw = d.across(gun, ah), gap = 0.6 * E, mate = !l.note && !l.alone && l.byOurs === l.whoOurs, back = mate ? d.wide('tiny', 'Friendly fire') + 1.2 * E : l.trade ? 1.7 * E : 0
      const who = d.wide('bold', l.who), by = l.alone ? 0 : d.wide('bold', l.by), w = 1.5 * E + who + (by ? by + gap : 0) + aw + gap + l.signs.length * 1.45 * E + back, mid = top + l.y + h / 2
      let x = r - w + slide; d.slab(x, top + l.y, w, h, NIGHT, (l.mine ? 0.88 : 0.6) * a, LEAN); if (l.mine) d.slab(x + w - 0.24 * E, top + l.y, 0.24 * E, h, l.byOurs ? HOT : THEIRS, a, LEAN); if (back) d.slab(x + w - back - (l.mine ? 0.24 * E : 0), top + l.y, back, h, mate ? FIGHT : l.byOurs ? OURS : THEIRS, (mate ? 0.8 : 0.42) * a, LEAN)
      x += 0.75 * E; if (by) x += d.text('bold', l.by, x, mid, l.byOurs ? OURS : THEIRS, a) + gap
      d.sign(gun, x + aw / 2, mid, ah, l.note ? HOT : WHITE, a); x += aw + gap; for (const s of l.signs) { d.sign(s, x + 0.5 * E, mid, 1.15 * E, s === 'head' ? HOT : WHITE, a); x += 1.45 * E }
      x += d.text('bold', l.who, x, mid, l.note ? INK : l.whoOurs ? OURS : THEIRS, a); if (mate) d.text('tiny', 'Friendly fire', r - (l.mine ? 0.24 * E : 0) - back / 2 + slide, mid, DARK, a, 0.5, 1, 0); else if (back) d.sign('trade', r - (l.mine ? 0.24 * E : 0) - back / 2 + slide, mid, 1.1 * E, WHITE, a)
    }
  }

  /** Below and to the right of the sights, over our own gun and lower than the feet of whoever is worth a shot, and soon gone. With the sights up it keeps out of their window as well. */
  private score(d: Ink, dt: number, aim: number) {
    this.pointAge += dt; const out = (this.pointAge - SHOWN + 0.2) / 0.2; if (out > 1) return
    const { E } = d, a = (out > 0 ? 1 - out : 1) * (1 - 0.15 * aim), x = d.W / 2 + (7.5 + 1.5 * aim) * E, y = d.H / 2 + (7.8 + 0.8 * aim) * E
    d.text('count', this.sum, x, y, this.total < 0 ? THEIRS : HOT, a, 0, 1 + 0.34 * (1 - ease(this.pointAge / 0.2)))
    for (const [i, s] of this.said.entries()) { s.age += dt; const k = ease(s.age / 0.14); d.text('body', s.what, x, y + (1.95 + i * 1.32 - (1 - k) * 0.5) * E, i ? SOFT : INK, a * k * (i ? 0.75 : 1)) }
  }

  private under = 0
  /** Flat plates in one row below what the match is about: a sign and a name. The rarest are gold all over. */
  private medals(d: Ink, dt: number, aim: number, up: number) {
    if ((this.next -= dt) < 0 && up > 0.5 && this.queue.length && this.won.length < 3) { const m = this.queue.shift()!; this.won.push({ m, age: 0, x: NaN }); this.next = 0.21 }
    const { E } = d, y = Math.max(d.H * 0.15, d.Y + (7.1 + this.under) * E); this.low = part(this.low, this.left > 0 && !this.large ? 1 : 0, dt, 12)
    const wide = (m: Medal) => { const big = MEDALS[m][2] === 3 ? 1.26 : 1; return (d.wide('bold', MEDALS[m][0]) + 3.5 * E) * big }
    let all = 0; for (const w of this.won) all += wide(w.m) + 0.5 * E; let at = -(all - 0.5 * E) / 2
    for (const w of this.won) {
      w.age += dt; const [name, icon, tier] = MEDALS[w.m], big = tier === 3 ? 1.26 : 1, ww = wide(w.m), wish = at + ww / 2; at += ww + 0.5 * E; w.x = Number.isNaN(w.x) ? wish : part(w.x, wish, dt, 16)
      const out = (w.age - (tier === 3 ? 2.6 : 2)) / 0.22, open = ease(w.age / 0.16), a = (out > 0 ? Math.max(0, 1 - out) : 1) * (1 - 0.45 * aim) * up, h = 2.1 * E * big, sq = 2.2 * E * big, x = d.W / 2 + w.x - ww / 2, mid = y + this.low * 4.4 * E, flash = Math.max(0, 1 - w.age / 0.25), c = tier === 1 ? INK : HOT
      d.slab(x, mid - h / 2, ww * open, h, tier === 3 ? HOT : NIGHT, (tier === 3 ? 1 : 0.76) * a, LEAN); d.slab(x, mid - h / 2, Math.min(sq, ww * open), h, tier === 3 ? DARK : c, a, LEAN); d.sign(icon, x + sq / 2, mid, 1.5 * E * big, tier === 3 ? HOT : DARK, a, 0)
      d.text('bold', name, x + sq + 0.6 * E * big, mid, tier === 3 ? DARK : INK, a * Math.min(1, w.age / 0.16), 0, big, tier === 3 ? 0 : 0.85); if (flash > 0) d.slab(x, mid - h / 2, ww * open, h, WHITE, 0.8 * flash * a, LEAN)
    }
    for (let i = this.won.length - 1; i >= 0; i--) if (this.won[i].age > (MEDALS[this.won[i].m][2] === 3 ? 2.82 : 2.22)) this.won.splice(i, 1)
  }

  /** The big words: high up in a fight, large in the middle only when all is over. */
  private call(d: Ink, dt: number, aim: number) {
    this.bannerAge += dt; if (this.left <= 0) return
    this.left -= dt; const { E } = d, k = ease(this.bannerAge / 0.2), a = Math.min(k, this.left / 0.25) * (this.large ? 1 : 1 - 0.35 * aim)
    if (this.large) { const y = d.H * 0.385; d.slab(d.W * 0.2, y - 5.4 * E, d.W * 0.6, 11.8 * E, NIGHT, 0.62 * a, 0, 0, 0.35); d.text('huge', this.a, d.W / 2, y - 0.6 * E, this.tone, a, 0.5, 1.6 - 0.5 * k); d.text('word', this.b, d.W / 2, y + 4.4 * E, INK, a, 0.5, 0.95); return }
    // In a low window the line about the match reaches further down than its share.
    const x = d.W / 2, y = Math.max(d.H * 0.148 - 1.4 * E, d.Y + (5.6 + this.under) * E), w = Math.max(14 * E, d.wide('word', this.a, 0.9), d.wide('body', this.b)) + 4 * E, open = w * k, dark = this.tone === INK
    d.slab(x - open / 2, y, open, 2.9 * E, dark ? NIGHT : this.tone, (dark ? 0.86 : 0.94) * a, LEAN); if (this.b) d.slab(x - open / 2 - LEAN * 2.2 * E, y + 2.9 * E, open, 1.6 * E, NIGHT, 0.8 * a, LEAN)
    const t = Math.max(0, Math.min(1, (this.bannerAge - 0.06) / 0.1)) * a; d.text('word', this.a, x, y + 1.45 * E, WHITE, t, 0.5, 0.9); d.text('body', this.b, x - LEAN * 2.2 * E, y + 3.7 * E, INK, t, 0.5, 0.98)
  }
}
