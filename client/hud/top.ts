/** The bar at the top: both scores, the clock, who is up, and below it what this mode is about. One look has to be enough. */
import * as L from '../../shared/layout.ts'
import { DARK, FIGHT, HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import { clamp01, ease, part, say } from './say.ts'
import type { Frame, Hill, Mate, Tone, Zone } from './types.ts'

export const toneOf = (t: Tone) => (t === 'ours' ? OURS : t === 'theirs' ? THEIRS : t === 'fight' ? FIGHT : INK)
/** From how many seconds before it moves nobody new goes to a hill. */
export const SCRAP = 10
export class Top {
  private mode = ''; private was = [-1, -1]; private bump = [9, 9]; private hp = new Map<number, number>(); private clock = -1; private clockText = ''; private lives = [0, 0]; private spent = [9, 9]; private label = ''; private labelOf = ''; private more = 9; private last = 0; private round = 0
  start(mode: string) { this.mode = mode; this.was = [-1, -1]; this.bump = [9, 9]; this.hp.clear(); this.lives = [0, 0]; this.last = this.round = 0; this.more = 9 }

  frame(d: Ink, f: Frame, dt: number) {
    const { E } = d, x = Math.round(d.W / 2), y = d.Y, h = Math.round(2.9 * E), cw = 7.4 * E, sw = 4.5 * E, mw = 1.62 * E, warm = !f.limit && !f.bomb, rounds = f.round > 0
    const many = Math.max(f.ours.length, f.theirs.length), crew = many ? many * mw + 1.1 * E : 0, half = cw / 2 + sw + crew
    // Three plates side by side, so nothing dark lies over something dark.
    const g = LEAN * h, cut = g / 2; d.plate(x - cw / 2 - cut, y, cw + g, h, NIGHT, 0.72, -g, -g); for (const i of [0, 1]) d.slab(i ? x + cw / 2 + sw : x - half, y, crew, h, NIGHT, 0.72, i ? -LEAN : LEAN)
    // The clock, and more time when Control gives it. A new round has all of it again, and that is no gift.
    const s = Math.max(0, Math.ceil(f.clock)); if (rounds && !f.bomb && f.round === this.round && f.clock > this.last + 5 && this.last > 0) this.more = 0; this.last = f.clock; this.round = f.round; this.more += dt
    if (s !== this.clock) { this.clock = s; this.clockText = `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}` }
    if (f.bomb) d.plate(x - cw / 2 - cut, y, cw + g, h, performance.now() % 1000 < 500 ? 0xc8230c : 0x8a1306, 0.94, -g, -g)
    const key = `${this.mode}${f.round}${f.attack}${f.series?.map ?? 0}`; if (key !== this.labelOf) { this.labelOf = key; this.label = rounds ? `${f.attack ? 'Attack' : 'Defend'}, round ${f.round}` : f.series ? `${this.mode}, map ${f.series.map}` : this.mode }
    d.text('lead', warm ? 'Warm-up' : this.clockText, x, y + 1.08 * E, f.bomb ? WHITE : this.more < 2 ? OURS : f.urgent ? HOT : INK, 1, 0.5, warm ? 0.84 : 1.14 * (1 + 0.3 * (1 - ease(this.more / 0.3)))); d.text('tiny', f.bomb ? (f.field ? 'Last run' : 'Bomb') : this.label, x, y + 2.24 * E, f.bomb ? WHITE : SOFT, 1, 0.5, Math.min(0.92, (cw - 0.5 * E) / Math.max(1, d.wide('tiny', this.label))))
    for (let i = 0; i < 2; i++) {
      const n = i ? f.them : f.us, c = i ? THEIRS : OURS, dir = i ? 1 : -1, lean = i ? -LEAN : LEAN, l = i ? x + cw / 2 : x - cw / 2 - sw
      if (n !== this.was[i]) { if (this.was[i] >= 0) this.bump[i] = 0; this.was[i] = n } this.bump[i] += dt; const k = 1 - ease(this.bump[i] / 0.35)
      d.slab(l, y, sw, h, c, 0.9, lean); if (k > 0) d.slab(l, y, sw, h, WHITE, 0.6 * k, lean); d.text('score', say(n), l + sw / 2, y + h / 2 - (f.limit ? 0.12 * E : 0), WHITE, 1, 0.5, 1 + 0.3 * k)
      // How far each is on its way to the end: a mark for each round, or a line.
      if (f.limit && f.limit < 9) { const step = (sw - 0.9 * E) / f.limit; for (let r = 0; r < f.limit; r++) d.slab(l + 0.45 * E - dir * 0.18 * E + (i ? r : f.limit - 1 - r) * step + 0.05 * E, y + h - 0.42 * E, step - 0.1 * E, 0.2 * E, r < n ? WHITE : DARK, r < n ? 1 : 0.42, lean) }
      else if (f.limit) { const w = Math.min(1, n / f.limit) * sw; d.slab(l - dir * 0.24 * E, y + h - 0.2 * E, sw, 0.2 * E, DARK, 0.5, lean); d.slab(l - dir * 0.24 * E + (i ? 0 : sw - w), y + h - 0.2 * E, w, 0.2 * E, WHITE, 0.95, lean) }
      this.crew(d, i ? f.theirs : f.ours, x + dir * (cw / 2 + sw + 0.62 * E), y + h / 2, dir, c, i === 1, mw, dt)
      // The maps won in a series hang below who is up, match point beside them.
      const end = x + dir * half; if (f.series) for (let m = 0; m < f.series.need; m++) { const won = f.series.need - 1 - m < (i ? f.series.them : f.series.us), at = end - dir * (0.45 + m * 1.1) * E; d.slab(at - (dir > 0 ? 0.95 * E : 0), y + h + 0.16 * E, 0.95 * E, 0.42 * E, won ? c : NIGHT, won ? 1 : 0.62, lean) }
      if (f.stake === 'final' || f.stake === (i ? 'theirs' : 'ours')) { const w = d.wide('tiny', 'Match point', 1.06) + 1.3 * E, px = i ? end + 0.12 * E : end - w - 0.12 * E; d.slab(px, y, w, h * 0.56, c, 0.9, lean); d.text('tiny', 'Match point', px + w / 2, y + h * 0.28, WHITE, 1, 0.5, 1.06) }
    }
    const sy = y + h + 0.16 * E
    if (f.lives) this.control(d, f, x, sy, dt); else if (f.hill) this.hill(d, f.hill, f, x, sy); else if (f.status) this.line(d, f, x, sy)
  }

  /** Everybody as a head and shoulders. Ours have what is left of their health below them. */
  private crew(d: Ink, list: Mate[], x: number, mid: number, dir: number, c: number, theirs: boolean, w: number, dt: number) {
    const { E } = d
    for (const [i, m] of list.entries()) {
      const at = x + dir * (i + 0.5) * w - dir * 0.1 * E, hp = m.up ? (theirs ? 1 : m.hp / 100) : 0, k = part(this.hp.get(m.seat) ?? hp, hp, dt, 12); this.hp.set(m.seat, k)
      const y = mid - (theirs ? 0 : 0.22 * E); d.sign(m.carry && m.up ? 'bearer' : 'life', at, y, 1.5 * E, m.up ? (m.carry ? HOT : !theirs && m.hp < 35 ? FIGHT : m.me ? WHITE : c) : DARK, m.up ? 1 : 0.62, m.up ? 0.6 : 0)
      if (!m.up) d.line(at - 0.55 * E, y + 0.55 * E, at + 0.55 * E, y - 0.55 * E, 0.14 * E, c, 0.8)
      if (!theirs) { d.slab(at - 0.6 * E, mid + 0.82 * E, 1.2 * E, 0.24 * E, DARK, 0.7); d.slab(at - 0.6 * E, mid + 0.82 * E, 1.2 * E * k, 0.24 * E, m.hp < 35 ? FIGHT : m.me ? WHITE : c) }
    }
  }

  /** Hardpoint: this hill and whose it is, how long it goes on, and where the next one is. */
  private hill(d: Ink, q: Hill, f: Frame, x: number, y: number) {
    const { E } = d, h = 2.1 * E, mid = y + h / 2, cw = 3.7 * E, w = 9.6 * E, tone = f.status?.tone ?? 'open', c = toneOf(tone), open = tone === 'open', dark = open || tone === 'fight', soon = q.left <= SCRAP, beat = soon ? 0.5 + 0.5 * Math.cos((q.left % 1) * 2 * Math.PI) : 0
    const g = LEAN * h; d.plate(x - cw / 2 - w, y, w, h, NIGHT, 0.72, g, 0); d.plate(x + cw / 2, y, w, h, NIGHT, soon ? 0.86 : 0.58, 0, g)
    if (!open) d.plate(x - cw / 2 - w, y, w, h, c, f.status?.inside ? 0.62 : 0.3, g, 0)
    d.slab(x - cw / 2, y, cw, h, soon ? HOT : open ? INK : c, soon ? 0.8 + 0.2 * beat : 1); d.text('lead', say(Math.ceil(q.left)), x, mid, soon || dark ? DARK : WHITE, 1, 0.5, 1.06 + 0.08 * beat, soon || dark ? 0 : 0.85)
    const word = tone === 'fight' ? 'Contested' : q.name, room = w - 3.3 * E; this.number(d, q.at, x - cw / 2 - w + 1.45 * E, mid, open ? INK : c, true); d.text('body', word, x - cw / 2 - 0.7 * E, mid, INK, 1, 1, Math.min(1, room / Math.max(1, d.wide('body', word))))
    const a = soon ? 1 : 0.8; d.text('body', q.then, x + cw / 2 + 0.7 * E, mid, soon ? HOT : SOFT, a, 0, Math.min(1, room / Math.max(1, d.wide('body', q.then)))); this.number(d, q.next, x + cw / 2 + w - 1.45 * E, mid, soon ? HOT : SOFT, soon)
  }
  /** The number of a hill on its own square. */
  private number(d: Ink, n: number, x: number, y: number, c: number, full: boolean) { const { E } = d, r = 0.7 * E; if (full) d.slab(x - r, y - r, 2 * r, 2 * r, c); else { const t = Math.max(1, d.px); d.slab(x - r, y - r, 2 * r, t, c, 0.8); d.slab(x - r, y + r - t, 2 * r, t, c, 0.8); d.slab(x - r, y - r, t, 2 * r, c, 0.8); d.slab(x + r - t, y - r, t, 2 * r, c, 0.8) } d.text('bold', say(n), x, y, full ? DARK : c, 1, 0.5, 1, full ? 0 : 0.85) }

  /** Control: both zones in their three parts, and on the outside how often each side may still come back. */
  private control(d: Ink, f: Frame, x: number, y: number, dt: number) {
    const { E } = d, h = 2.1 * E, mid = y + h / 2, zw = 8.1 * E, lw = 4 * E, half = zw + lw; d.plate(x - half, y, 2 * half, h, NIGHT, 0.72)
    for (let i = 0; i < 2; i++) {
      const n = f.lives![i], c = i ? THEIRS : OURS, few = n <= 5, at = x + (i ? 1 : -1) * (zw + lw / 2); if (n < this.lives[i]) this.spent[i] = 0; this.lives[i] = n; this.spent[i] += dt; const k = 1 - ease(this.spent[i] / 0.4)
      if (few || k > 0) d.plate(at - lw / 2, y, lw, h, few ? c : WHITE, few ? 0.5 + 0.3 * k : 0.5 * k, i ? 0 : LEAN * h, i ? LEAN * h : 0); d.sign('life', at - 0.95 * E, mid, 1.2 * E, few ? WHITE : c); d.text('lead', say(n), at + 0.6 * E, mid, few ? HOT : INK, 1, 0.5, 0.94 * (1 + 0.25 * k))
    }
    for (const [i, z] of f.zones.entries()) this.zone(d, z, x + (i ? 0.25 * E : -zw + 0.1 * E), y, zw - 0.35 * E, h, f.attack ? OURS : THEIRS)
  }
  private zone(d: Ink, z: Zone, l: number, y: number, w: number, h: number, taker: number) {
    const { E } = d, mid = y + h / 2, c = toneOf(z.tone), done = z.done >= 1, busy = z.tone !== 'open'; if (busy) d.slab(l, y, w, h, c, done ? 0.75 : z.here ? 0.55 : 0.32)
    d.text('lead', z.letter, l + 1.1 * E, mid, WHITE, 1, 0.5, 0.96); if (done) { d.text('body', 'Captured', l + 2.2 * E, mid, WHITE); return }
    const from = l + 2.05 * E, step = (w - 2.5 * E) / L.PARTS, t = 0.62 * E; for (let i = 0; i < L.PARTS; i++) { const k = clamp01(z.done * L.PARTS - i), bw = step - 0.18 * E, bx = from + i * step; d.slab(bx, mid - t / 2, bw, t, DARK, 0.75); d.slab(bx, mid - t / 2, bw * k, t, z.tone === 'fight' ? FIGHT : k < 1 ? WHITE : busy ? WHITE : taker) }
  }

  /** The rest in words. With the core there is a line from one goal to the other, and as the last of ours how many are left against us. */
  private line(d: Ink, f: Frame, x: number, y: number) {
    const { E } = d, t = f.status!, c = toneOf(t.tone), h = 2.1 * E, mid = y + h / 2, duel = f.alone ? `1 v ${f.alone}` : '', dw = duel ? d.wide('lead', duel) + 1.6 * E : 0, tw = d.wide('body', t.text), nw = t.time ? d.wide('bold', t.time) + 0.9 * E : 0, w = Math.max(f.field ? 21 * E : 0, dw + 2.6 * E + tw + nw + E), l = x - w / 2
    d.slab(l, y, w, h, NIGHT, 0.72, LEAN); if (t.inside) d.slab(l, y, w, h, c, 0.4, LEAN); if (duel) { d.slab(l, y, dw, h, HOT, 1, LEAN); d.text('lead', duel, l + dw / 2, mid, DARK, 1, 0.5, 1, 0) }
    let at = f.field ? x - (tw + 1.9 * E + nw) / 2 : l + dw + 0.8 * E; d.sign(t.icon, at + 0.65 * E, mid, 1.3 * E, t.inside ? WHITE : c); at += 1.75 * E; d.text('body', t.text, at, mid, INK); if (t.time) d.text('bold', t.time, at + tw + 0.6 * E, mid, t.inside ? WHITE : c)
    if (t.part > 0) d.slab(l - 0.17 * E, y + h - 0.2 * E, w * Math.min(1, t.part), 0.2 * E, c, 1, LEAN)
    if (!f.field) return
    const by = y + h + 0.62 * E, from = l + 1.3 * E, long = w - 2.6 * E, k = clamp01(f.field.k), px = from + long * k; d.slab(from, by - 0.1 * E, long, 0.2 * E, NIGHT, 0.75); d.slab(from, by - 0.1 * E, long * k, 0.2 * E, OURS, 0.85); d.slab(px, by - 0.1 * E, long * (1 - k), 0.2 * E, THEIRS, 0.85)
    // In overtime: a pin at the farthest run of each side, the one that would win now in full.
    if (f.field.far) for (const i of [0, 1]) { const run = f.field.far[i], best = run > f.field.far[1 - i]; if (run > 0) d.slab(from + long * (i ? 1 - run : run) - 0.14 * E, by - (best ? 0.72 : 0.5) * E, 0.28 * E, (best ? 1.44 * E : E), i ? THEIRS : OURS, best ? 1 : 0.7) }
    d.slab(from - 0.32 * E, by - 0.5 * E, 0.32 * E, E, OURS); d.slab(from + long, by - 0.5 * E, 0.32 * E, E, THEIRS); d.sign('disc', px, by, 1.45 * E, f.field.held ? toneOf(f.field.tone) : DARK, 1, 0.6); d.sign('core', px, by, 1.2 * E, f.field.held ? WHITE : FIGHT, 1, 0)
  }
}
