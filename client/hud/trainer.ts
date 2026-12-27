/** What the Range says: the read-out at the top, the clock of a run, its result, how much each hit took, and the beat of our slides. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { Told } from '../match/lesson.ts'
import type { Plot } from '../match/wall.ts'
import type { Beat, Said } from '../../shared/practice/rhythm.ts'
import type { Action } from '../settings.ts'
import { BLACK, HOT, INK, LEAN, NIGHT, SOFT, WHITE, type Ink } from './ink.ts'
import { ease, say } from './say.ts'

/** The beat of the slides. `a` is how much of it is shown, `rest` what is left of the wait, in seconds. `trail` is our speed lately, a ring that begins at `head`. */
export type Rhythmic = { a: number; beat: Beat; since: number; rest: number; chain: number; best: number; mean: number; speed: number; said: Said | null; age: number; trail: Float32Array; head: number }
export type Training = {
  title: string; time: string; best: string; count: number; pips: [number, number] | null; cells: [string, string][]
  card: { title: string; time: string; medal: number; name: string; best: boolean; line: string; wanted: string; cells: [string, string][] } | null
  rhythm: Rhythmic
  /** The last magazine on the wall of the kick, over the pattern of the gun. */
  plot?: Plot | null
  /** What is being taught. */
  lesson?: Told | null
}
const p = new THREE.Vector3(), ZONES = [[0xb9c4ca, 0.92], [WHITE, 1], [HOT, 1.3]] as const, GOOD = 0x3df06a, SLOW = 0xff8a2a, KICKS = 0x39c6ff
/** None, bronze, silver, gold, platinum: the face of it and its rim. */
export const METAL = [[0x3a4248, 0x5b666d], [0xb36a3a, 0xe09a63], [0x9aa6ad, 0xdfe7ea], [0xe0a21a, 0xffdf6b], [0x8fd8e6, 0xf0fdff]] as const
/** Metres a second at the foot and at the top of the graph, and the pace of a sprint and of slides in rhythm. */
const LOW = 4, HIGH = 8.6, SPRINT = 6.5, PACE = 7
/** Seconds the bar of the beat shows. */
const BAR = 3.4
const WORDS: Record<Said['what'], [string, (by: number) => string]> = {
  good: ['GOOD', () => ''], early: ['TOO EARLY', by => `Wait ${by.toFixed(2)} s longer`], held: ['TOO LATE', by => `Cancel ${by.toFixed(2)} s sooner`], out: ['TOO LATE', () => 'Cancel before the slide is over'], hop: ['NO JUMP', () => 'Jump right after the cancel'],
}
export class TrainerHud {
  private pool = Array.from({ length: 18 }, () => ({ at: new THREE.Vector3(), n: 0, age: 9, row: 0, y: 0, zone: 1, dead: false })); private next = 0; private card: Training['card'] = null; private age = 0
  /** So much damage, there. It stands to the right of the hit, clear of the sight and of who is in it, and the ones before it move up a row, the first of them a little more, for the newest is the largest. */
  number(at: THREE.Vector3, n: number, zone: number, dead: boolean) { for (const q of this.pool) q.row++; Object.assign(this.pool[this.next++ % this.pool.length], { at: at.clone(), n, zone, dead, age: 0, row: 0, y: 0 }) }
  clear() { for (const q of this.pool) q.age = 9; this.card = null }

  frame(d: Ink, t: Training | null, dt: number, camera: THREE.PerspectiveCamera, cap: (a: Action) => string) {
    if (!t) return
    const { E } = d, x = d.W / 2, top = d.Y
    for (const q of this.pool) {
      if (q.age > 0.95) continue
      q.age += dt; p.copy(q.at).project(camera); if (p.z > 1) continue
      const [c, size] = ZONES[q.zone] ?? ZONES[1], k = q.age / 0.95; q.y += (q.row - q.y) * (1 - Math.exp(-dt * 22)); d.text('count', say(q.n), ((p.x + 1) / 2) * d.W + 4.6 * E, ((1 - p.y) / 2) * d.H - (q.y * 1.7 + Math.min(1, q.y) * 0.5) * E, c, k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4, 0, (q.dead ? 1.05 : 0.7 * size) * (1.7 - 0.7 * ease(q.age / 0.12)))
    }
    if (t.rhythm.a > 0.02) this.beat(d, t.rhythm)
    if (t.plot && t.plot.own.length > 1) this.kick(d, t.plot)
    if (t.card !== this.card) { this.card = t.card; this.age = 0 } this.age += dt
    if (t.lesson) { this.teach(d, t.lesson, dt, cap); return }
    if (t.pips || !t.card) {
      const run = !!t.pips, cells = t.cells.map(([n, v]) => Math.max(3.6 * E, d.wide('lead', v), d.wide('tiny', n))), head = Math.max(d.wide('word', t.title.toUpperCase(), 0.62), d.wide('tiny', t.best)), clock = run ? 7.4 * E : 0, w = 3.6 * E + head + 3 * E + clock + cells.reduce((a, b) => a + b + 1.5 * E, 0) - 1.5 * E, h = 3.9 * E, y = top + h / 2
      let l = x - w / 2; d.slab(l, top, w, h, NIGHT, 0.64, LEAN); l += 1.8 * E; d.text('word', t.title.toUpperCase(), l, t.best ? y - 0.65 * E : y, INK, 1, 0, 0.62); d.text('tiny', t.best, l, y + 0.95 * E, HOT); l += head + 1.5 * E; d.slab(l, top + 0.5 * E, Math.max(1, 0.06 * E), h - E, WHITE, 0.16, LEAN); l += 1.5 * E
      if (run) { d.text('count', t.time, l + clock / 2 - 0.7 * E, y, HOT, 1, 0.5, 1.2); l += clock }
      for (const [i, [n, v]] of t.cells.entries()) { const c = l + cells[i] / 2; d.text('lead', v, c, y - 0.55 * E, INK, 1, 0.5, 0.96); d.text('tiny', n, c, y + 0.95 * E, SOFT, 1, 0.5, 0.92); l += cells[i] + 1.5 * E }
      if (t.pips) { const [done, many] = t.pips, step = w / Math.max(1, many); for (let i = 0; i < many; i++) { const at = x - w / 2 - 0.35 * E + i * step, k = Math.max(0, Math.min(1, done - i)); d.slab(at, top + h + 0.12 * E, step - 0.2 * E, 0.5 * E, NIGHT, 0.7, LEAN); d.slab(at, top + h + 0.12 * E, (step - 0.2 * E) * k, 0.5 * E, HOT, 1, LEAN) } }
    }
    if (t.card) this.result(d, t.card, x, top + (t.pips ? 6.2 : 0.6) * E)
  }
  private result(d: Ink, k: NonNullable<Training['card']>, x: number, y0: number) {
    const { E } = d, a = ease(this.age / 0.3), y = y0 - (1 - a) * E, cells = k.cells.map(([n, v]) => Math.max(3.4 * E, d.wide('lead', v), d.wide('tiny', n))), main = Math.max(d.wide('big', k.time), d.wide('body', k.title), d.wide('bold', k.line)), w = 9 * E + main + (cells.length ? 2 * E : 0) + cells.reduce((s, c) => s + c + 1.4 * E, 0) + 0.6 * E, h = 7.8 * E
    let l = x - w / 2; d.slab(l, y, w, h, NIGHT, 0.86 * a, LEAN); d.slab(l, y, 0.24 * E, h, HOT, a, LEAN)
    const [face, rim] = METAL[k.medal], mx = l + 4.7 * E, my = y + 3.2 * E, r = 1.95 * E * (1 + 0.5 * (1 - ease(this.age / 0.4)))
    d.arc(mx, my, 0, r, 0, 4, face, a); d.arc(mx, my, r * 0.8, r, 0, 4, rim, a); d.arc(mx, my, r * 0.62, r * 0.68, 0, 4, rim, 0.6 * a); if (k.medal) d.text('count', `${5 - k.medal}`, mx, my, k.medal === 1 ? 0xffe2c8 : 0x1b2024, a, 0.5, 0.9, 0)
    d.text('bold', k.name, mx, y + 6.4 * E, k.medal ? INK : SOFT, a, 0.5); l += 9 * E
    d.text('body', k.title, l, y + 1.4 * E, SOFT, a); d.text('big', k.time, l, y + 3.9 * E, HOT, a); d.text('bold', k.line, l, y + 6.5 * E, k.best ? WHITE : SOFT, a); l += main + 2 * E
    for (const [i, [n, v]] of k.cells.entries()) { const c = l + cells[i] / 2; d.text('lead', v, c, y + 3.4 * E, INK, a, 0.5); d.text('tiny', n, c, y + 5 * E, SOFT, a, 0.5); l += cells[i] + 1.4 * E }
    if (k.wanted) { const ww = d.wide('body', k.wanted, 0.9) + 1.8 * E; d.slab(x + w / 2 - ww - 0.8 * E, y + h + 0.2 * E, ww, 1.8 * E, BLACK, 0.72 * a, LEAN); d.text('body', k.wanted, x + w / 2 - ww / 2 - 0.8 * E, y + h + 1.1 * E, HOT, a, 0.5, 0.9) }
  }

  private told = 0; private toldAge = 9
  /** What to do next, with the keys for it, and how much of it is done. */
  private teach(d: Ink, l: Told, dt: number, cap: (a: Action) => string) {
    if (l.n !== this.told) { this.told = l.n; this.toldAge = 0 } this.toldAge += dt
    const { E } = d, a = ease(this.toldAge / 0.25), high = 1.9 * E, pics = l.keys.map(cap).filter(Boolean), pw = pics.reduce((w, p) => w + d.across(p, high) + 0.5 * E, 0), title = l.title.toUpperCase(), w = Math.max(pw + d.wide('lead', l.text), d.wide('word', title)) + 4.4 * E, h = 8.2 * E, x = d.W / 2 - w / 2, y = d.Y + 1.2 * E - (1 - a) * 0.8 * E, done = l.part >= 1
    d.slab(x, y, w, h, NIGHT, 0.82 * a, LEAN); d.slab(x, y + h - 0.36 * E, w * l.part, 0.36 * E, done ? GOOD : HOT, a, LEAN)
    d.text('tiny', `Tutorial, ${l.n} of ${l.of}`, x + 2.6 * E, y + 1.2 * E, SOFT, a); d.text('word', title, x + 2.4 * E, y + 3.2 * E, done ? GOOD : HOT, a)
    let at = x + 2 * E; for (const p of pics) { const k = d.across(p, high); d.own(p, at + k / 2, y + 6.1 * E, high, a); at += k + 0.5 * E } d.text('lead', l.text, at + 0.1 * E, y + 6.1 * E, INK, a)
    const skip = cap('scores'), kw = skip ? d.across(skip, 1.4 * E) + 0.4 * E : 0, sw = kw + d.wide('body', 'Skip') + 1.6 * E; d.slab(d.W / 2 - sw / 2, y + h + 0.5 * E, sw, 2 * E, NIGHT, 0.6 * a, LEAN); if (skip) d.own(skip, d.W / 2 - sw / 2 + 0.8 * E + (kw - 0.4 * E) / 2, y + h + 1.5 * E, 1.4 * E, a); d.text('body', 'Skip', d.W / 2 - sw / 2 + 0.8 * E + kw, y + h + 1.5 * E, SOFT, a)
  }
  /** The last magazine on the wall, over the pattern of the gun: what the hand did with it. */
  private kick(d: Ink, { own, pattern }: Plot) {
    const { E } = d, w = 13 * E, h = 17 * E, x = d.W - d.X - w, y = d.H * 0.5 - h * 0.62, all = [...pattern, ...own]
    let l = -0.1, r = 0.1, b = -0.04, t = 0.12; for (const [u, v] of all) { l = Math.min(l, u); r = Math.max(r, u); b = Math.min(b, v); t = Math.max(t, v) }
    const k = Math.min((w - 2.4 * E) / (r - l), (h - 7.6 * E) / (t - b)), cx = x + w / 2 - ((l + r) / 2) * k, cy = y + 2.9 * E + (h - 7.6 * E) / 2 + ((b + t) / 2) * k, px = (p: [number, number]): [number, number] => [cx + p[0] * k, cy - p[1] * k]
    d.slab(x, y, w, h, NIGHT, 0.72, LEAN); d.text('bold', 'Recoil', x + 1.1 * E, y + 1.3 * E, INK)
    const [zx, zy] = px([0, 0]); d.line(zx - 0.9 * E, zy, zx + 0.9 * E, zy, Math.max(1, 0.06 * E), WHITE, 0.4); d.line(zx, zy - 0.9 * E, zx, zy + 0.9 * E, Math.max(1, 0.06 * E), WHITE, 0.4)
    for (const [i, p] of pattern.entries()) { const [ax, ay] = px(p); if (i) { const [bx, by] = px(pattern[i - 1]); d.line(ax, ay, bx, by, 0.1 * E, KICKS, 0.4) } d.arc(ax, ay, 0.14 * E, 0.24 * E, 0, 4, KICKS, 0.9) }
    for (const [i, p] of own.entries()) { const [ax, ay] = px(p); if (i) { const [bx, by] = px(own[i - 1]); d.line(ax, ay, bx, by, 0.1 * E, HOT, 0.45) } d.arc(ax, ay, 0, 0.24 * E, 0, 4, HOT, 1) }
    // Two numbers say it: how far the shots strayed, and how far they would have without a hand on it.
    const mean = (q: [number, number][]) => q.reduce((s, [u, v]) => s + Math.hypot(u, v), 0) / Math.max(1, q.length), cm = (v: number) => `${(v * 100).toFixed(0)} cm`, by = y + h - 3.1 * E
    for (const [i, [name, v, c]] of ([['You', mean(own), HOT], ['No control', mean(pattern.slice(0, own.length)), KICKS]] as const).entries()) { const ly = by + (0.7 + i * 1.35) * E; d.arc(x + 1.1 * E, ly, i ? 0.14 * E : 0, 0.24 * E, 0, 4, c, 1); d.text('bold', name, x + 1.8 * E, ly, INK, 1, 0, 0.92); d.text('bold', cm(v), x + w - 1.4 * E, ly, INK, 1, 1, 0.92) }
  }

  /** Our slides: when the next one is due, how fast we were, how many came right in a row, and what was wrong with the last. */
  private beat(d: Ink, r: Rhythmic) {
    const { E } = d, a = r.a, w = 27 * E, x = d.W / 2 - w / 2, base = d.H - d.Y - 1.5 * E, h = 3.6 * E, y = base - h - 1.5 * E
    // The graph: the last seconds of our speed, newest at the right, between the pace of a sprint and that of slides in rhythm.
    d.slab(x, y, w, h, NIGHT, 0.6 * a, LEAN)
    const at = (v: number) => y + h - 0.25 * E - Math.min(1, Math.max(0, (v - LOW) / (HIGH - LOW))) * (h - 0.5 * E), n = r.trail.length, hue = (v: number) => (v > 6.9 ? HOT : v > 6.2 ? INK : SLOW)
    for (const v of [SPRINT, PACE]) d.line(x + 0.6 * E, at(v), x + w - 0.6 * E, at(v), Math.max(1, 0.05 * E), WHITE, 0.22 * a)
    const step = 3, room = w - 1.2 * E; let px = 0, py = 0
    for (let i = 0; i < n; i += step) { let v = 0; for (let k = 0; k < step; k++) v += r.trail[(r.head + i + k) % n] / step; const qx = x + 0.6 * E + (room * i) / (n - step), qy = at(v); if (i) d.line(px, py, qx, qy, 0.17 * E, hue(v), a * (0.35 + 0.65 * (i / n))); px = qx; py = qy }
    d.arc(px, py, 0, 0.22 * E, 0, 4, WHITE, a)
    // The bar: from the start of a slide to a while after the next one is good.
    const by = base - 1.1 * E, bh = 0.95 * E, sec = (s: number) => x + (w * Math.min(BAR, s)) / BAR, on = r.beat !== 'run', ready = r.beat === 'go'
    d.slab(x, by, w, bh, NIGHT, 0.72 * a, LEAN)
    const till = Math.min(BAR, L.NEXT_SLIDE + 1.15)
    d.slab(sec(L.NEXT_SLIDE), by, sec(till) - sec(L.NEXT_SLIDE), bh, GOOD, a * (ready ? 0.95 : on ? 0.4 : 0.22), LEAN)
    // Early in it: when it is to be cancelled, and the jump right after.
    const ending = r.beat === 'slide' && r.since < L.CLEAN, snap = r.beat === 'snap'
    d.slab(sec(L.COMMIT), by + bh * 0.62, sec(L.CLEAN) - sec(L.COMMIT), bh * 0.38, ending ? WHITE : SOFT, a * (r.beat === 'slide' ? 1 : 0.4), LEAN)
    d.slab(sec(L.CLEAN), by + bh * 0.62, sec(L.CLEAN + L.FINISH) - sec(L.CLEAN), bh * 0.38, snap ? HOT : SOFT, a * (snap ? 1 : 0.25), LEAN)
    if (on && r.since < BAR) d.slab(sec(r.since) - 0.17 * E, by - 0.3 * E, 0.34 * E, bh + 0.6 * E, WHITE, a, LEAN)
    d.slab(x - 0.12 * E, by + bh + 0.1 * E, w, 1.45 * E, NIGHT, 0.72 * a, LEAN); const ly = by + bh + 0.84 * E
    d.text('bold', 'Cancel, jump', sec(L.COMMIT) - 0.1 * E, ly, ending || snap ? WHITE : SOFT, a, 0, 0.92); d.text('bold', 'Slide again', sec(L.NEXT_SLIDE), ly, ready ? GOOD : SOFT, a, 0, 0.92)
    // Left the chain, right the mean speed.
    const mid = y + h * 0.5, hop = r.said?.what === 'good' ? Math.max(0, 1 - r.age / 0.22) : 0, row = r.best > r.chain ? `In a row, best ${r.best}` : 'In a row', mean = r.beat === 'run' || !r.mean ? 'm/s' : `m/s, average ${r.mean.toFixed(1)}`
    const tall = by + bh - y, gap = 0.15 * E, off = (LEAN * (tall - h)) / 2, wide = (s: string) => Math.max(5.4 * E, d.wide('bold', s, 0.92) + 2.2 * E); d.slab(x - gap - off - wide(row), y, wide(row), tall, NIGHT, 0.6 * a, LEAN); d.slab(x + w + gap + off, y, wide(mean), tall, NIGHT, 0.6 * a, LEAN)
    d.text('count', `${r.chain}`, x - 1.3 * E, mid - 0.45 * E, r.chain ? HOT : SOFT, a, 1, 1.35 * (1 + 0.35 * hop)); d.text('bold', row, x - 1.1 * E, mid + 1.6 * E, INK, a, 1, 0.92)
    d.text('count', r.speed.toFixed(1), x + w + 1.3 * E, mid - 0.45 * E, hue(r.speed), a, 0, 1.35); d.text('bold', mean, x + w + 1.1 * E, mid + 1.6 * E, INK, a, 0, 0.92)
    // The word about the last one.
    if (r.said && r.age < 1.3) {
      const [word, why] = WORDS[r.said.what], good = r.said.what === 'good', k = ease(r.age / 0.1), f = a * (r.age > 0.95 ? 1 - (r.age - 0.95) / 0.35 : 1), yy = y - 1.9 * E
      d.text('word', word, d.W / 2, yy - (why(0) ? 0.9 * E : 0), good ? HOT : SLOW, f, 0.5, 0.95 * (1.3 - 0.3 * k)); const w2 = why(r.said.by); if (w2) d.text('bold', w2, d.W / 2, yy + 0.75 * E, INK, f, 0.5)
    }
  }
}
