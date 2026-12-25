/** The score, the clock, who is up, and what the match is about right now. */
import { BLACK, FIGHT, HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import { ease, part, say } from './say.ts'
import type { Frame, Mate, Tone } from './types.ts'

export const toneOf = (t: Tone) => (t === 'ours' ? OURS : t === 'theirs' ? THEIRS : t === 'fight' ? FIGHT : INK)
export class Top {
  private mode = ''; private was = [-1, -1]; private bump = [9, 9]; private hp = new Map<number, number>(); private clock = -1; private clockText = ''
  start(mode: string) { this.mode = mode; this.was = [-1, -1]; this.bump = [9, 9]; this.hp.clear() }
  frame(d: Ink, f: Frame, dt: number) {
    const { E } = d, x = d.W / 2, y = d.H * 0.017, h = 2.75 * E, cw = 6.9 * E, sw = 4.2 * E, gap = 0.3 * E, warm = !f.limit && !f.bomb
    // The clock.
    const s = Math.max(0, Math.ceil(f.clock)); if (s !== this.clock) { this.clock = s; this.clockText = `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}` }
    const flash = f.bomb && performance.now() % 1000 < 500; d.slab(x - cw / 2, y, cw, h, f.bomb ? (flash ? 0xbe1e0a : 0x780e04) : NIGHT, f.bomb ? 0.86 : 0.64)
    d.text('lead', warm ? 'Warm-up' : this.clockText, x, y + 1.02 * E, f.bomb ? WHITE : f.urgent ? HOT : INK, 1, 0.5, warm ? 0.8 : 1.06); d.text('tiny', f.bomb ? 'Bomb' : this.mode, x, y + 2.12 * E, SOFT, 1, 0.5, 0.92)
    // Both sides.
    for (let i = 0; i < 2; i++) {
      const n = i ? f.them : f.us, c = i ? THEIRS : OURS, dir = i ? 1 : -1, lean = i ? -LEAN : LEAN, l = i ? x + cw / 2 + gap : x - cw / 2 - gap - sw
      if (n !== this.was[i]) { if (this.was[i] >= 0) this.bump[i] = 0; this.was[i] = n } this.bump[i] += dt; const k = 1 - ease(this.bump[i] / 0.35)
      d.slab(l, y, sw, h, NIGHT, 0.72, lean); d.slab(l, y, sw, h, c, 0.5 + 0.4 * k, lean); d.text('score', say(n), l + sw / 2, y + h / 2, WHITE, 1, 0.5, 1 + 0.4 * k)
      // How far each is on its way to the end.
      if (f.limit) { const w = Math.min(1, n / f.limit) * sw; d.slab(l - dir * 0.24 * E, y + h + 0.14 * E, sw, 0.2 * E, NIGHT, 0.66); d.slab(l - dir * 0.24 * E + (i ? 0 : sw - w), y + h + 0.14 * E, w, 0.2 * E, c) }
      if (f.stake === 'final' || f.stake === (i ? 'theirs' : 'ours')) { const w = d.wide('tiny', 'Match point', 1.06) + 1.1 * E, px = i ? l + sw + gap - 0.3 * E : l - gap - w + 0.3 * E; d.slab(px, y + h - 0.32 * E, w, 1.36 * E, NIGHT, 0.64, lean); d.slab(px, y + h - 0.32 * E, w, 1.36 * E, c, 0.6, lean); d.text('tiny', 'Match point', px + w / 2, y + h + 0.37 * E, WHITE, 1, 0.5, 1.06) }
      this.crew(d, i ? f.theirs : f.ours, l + (i ? sw + gap : -gap), y + h / 2, dir, c, lean, i === 1, dt)
    }
    // What it is about.
    const t = f.status; if (!t) return
    const c = toneOf(t.tone), tw = d.wide('body', t.text), nw = t.time ? Math.max(1.3 * E, d.wide('bold', t.time)) + 0.6 * E : 0, w = 2.5 * E + tw + nw + 0.8 * E, sy = y + h + 0.72 * E, sh = 1.86 * E, l = x - w / 2
    d.slab(l, sy, w, sh, NIGHT, 0.64, LEAN); if (t.inside) d.slab(l, sy, w, sh, c, 0.42, LEAN); d.sign(t.icon, l + 1.35 * E, sy + sh / 2, 1.24 * E, t.inside ? WHITE : c); d.text('body', t.text, l + 2.35 * E, sy + sh / 2, INK); if (t.time) d.text('bold', t.time, l + w - 0.75 * E, sy + sh / 2, t.inside ? WHITE : c, 1, 1)
    if (t.part > 0) d.slab(l - 0.12 * E, sy + sh - 0.15 * E, w * Math.min(1, t.part), 0.15 * E, c, 1, LEAN)
  }
  /** One bar for each: how much is left of our own, up or down for the others. */
  private crew(d: Ink, list: Mate[], x: number, mid: number, dir: number, c: number, lean: number, theirs: boolean, dt: number) {
    const { E } = d, w = 1.36 * E, h = 1.05 * E
    for (const [i, m] of list.entries()) {
      const l = x + dir * (i * (w + 0.24 * E)) - (dir < 0 ? w : 0), hp = m.up ? (theirs ? 1 : m.hp / 100) : 0, k = part(this.hp.get(m.seat) ?? hp, hp, dt, 12); this.hp.set(m.seat, k)
      if (!m.up) { d.slab(l, mid - 0.14 * E, w, 0.28 * E, BLACK, 0.5, lean); d.slab(l, mid - 0.09 * E, w, 0.18 * E, c, 0.55, lean); continue }
      d.slab(l, mid - h / 2, w, h, NIGHT, 0.66, lean); d.slab(l, mid - h / 2, w * k, h, !theirs && m.hp < 40 ? WHITE : c, 1, lean)
      if (m.me) d.slab(l - 0.1 * E, mid + h / 2 + 0.12 * E, w, 0.16 * E, WHITE, 0.95); if (m.carry) d.sign('diamond', l + w / 2, mid + h / 2 + (m.me ? 0.75 : 0.5) * E, 0.8 * E, HOT)
    }
  }
}
