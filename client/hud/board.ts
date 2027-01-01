/** The scoreboard: both sides with the numbers of their match, the map with the order of the hills beside them, and the series above. Drawn like the rest of the HUD, so the match goes on without a hitch behind it. */
import { mapOf, modeCols, MODES } from '../../shared/modes.ts'
import { bits, PERKS } from '../../shared/gear.ts'
import { NO_GUN } from '../../shared/layout.ts'
import { DARK, HOT, INK, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import { ease, say } from './say.ts'
import { order, type Radar } from './radar.ts'
import type { Frame, Row } from './types.ts'

const LINE = 2.5
type Column = { name: string; of: (r: Row) => string; wide: number; soft?: boolean }
const ratio = (r: Row) => (r.kills / Math.max(1, r.deaths)).toFixed(2)
export class Board {
  private age = 0; private cols: Column[] = []; private colsOf = -1
  close() { this.age = 0 }
  frame(d: Ink, f: Frame, rows: Row[], mode: number, map: string, radar: Radar, dt: number) {
    const { E } = d, k = ease((this.age += dt) / 0.12), aim = Math.min(d.W - 2 * d.X, 96 * E), gap = 1.2 * E, side = 33 * E, w = aim - side - gap, x = Math.round(d.W / 2 - aim / 2), many = Math.max(1, ...[0, 1].map(t => rows.filter(r => r.team === t).length)), tall = 2 * (2.7 + many * (LINE + 0.14)) * E
    if (this.colsOf !== mode) { this.colsOf = mode; const extra = modeCols(mode); this.cols = [{ name: 'Kills', of: r => say(r.kills), wide: 4 }, { name: 'Deaths', of: r => say(r.deaths), wide: 4 }, { name: 'Assists', of: r => say(r.assists), wide: 4 }, { name: 'K/D', of: ratio, wide: 4.2, soft: true }, ...extra.map(c => ({ name: c.label, of: (r: Row) => c.value(r.objA, r.objB), wide: 4.6 })), { name: 'Score', of: r => say(r.score), wide: 4.6 }, { name: 'Ping', of: r => (r.ping === undefined || r.away ? '' : say(r.ping)), wide: 3.6, soft: true }] }
    const cols = rows.some(r => r.ping !== undefined) ? this.cols : this.cols.slice(0, -1); d.fade *= k
    let y = Math.max(d.Y + 7.4 * E, Math.min(d.H * 0.2, (d.H - tall) / 2)); if (f.series) { this.series(d, f, x, y, aim); y += 3.1 * E }
    const top = y
    for (const ours of [true, false]) y = this.side(d, rows.filter(r => r.ours === ours), cols, ours, ours ? f.us : f.them, x, y, w) + 0.6 * E
    // The map, and below it where the match goes next.
    const mx = x + w + gap, mh = Math.min(24.5 * E, y - top - (f.hill ? 2.4 + 1.75 * f.places.length : 2.4) * E), my = top; this.title(d, mapOf(map)?.name ?? '', MODES[mode].name, mx, my, side); radar.whole(d, f, mx, my + 2.4 * E, side, Math.max(12 * E, mh)); if (f.hill) this.rotation(d, f, mx, my + 2.6 * E + Math.max(12 * E, mh), side)
  }
  /** The whole map alone, for the key of the map. */
  chart(d: Ink, f: Frame, mode: number, map: string, radar: Radar, dt: number) {
    const { E } = d, k = ease((this.age += dt) / 0.1), list = f.hill ? 17 * E : 0, h = d.H - 2 * d.Y - 13 * E, w = Math.min(d.W - 2 * d.X - (list ? list + E : 0), h * 1.55), x = Math.round(d.W / 2 - (w + (list ? list + E : 0)) / 2), y = d.Y + 7.4 * E; d.fade *= k
    this.title(d, mapOf(map)?.name ?? '', MODES[mode].name, x, y, w); radar.whole(d, f, x, y + 2.4 * E, w, h); if (list) { this.title(d, 'Rotation', '', x + w + E, y, list); this.rotation(d, f, x + w + E, y + 2.6 * E, list) }
  }
  private title(d: Ink, a: string, b: string, x: number, y: number, w: number) { const { E } = d; d.slab(x, y, w, 2.2 * E, NIGHT, 0.86); d.text('bold', a, x + 0.9 * E, y + 1.1 * E, INK, 1, 0, 1.1); d.text('body', b, x + w - 0.9 * E, y + 1.1 * E, SOFT, 1, 1) }
  private rotation(d: Ink, f: Frame, x: number, y: number, w: number) {
    const { E } = d, q = f.hill!, h = 1.62 * E
    for (const [i, o] of order(q.at, q.many, q.left).entries()) {
      const c = i ? (i === 1 ? HOT : SOFT) : INK, mid = y + i * (h + 0.13 * E) + h / 2; d.slab(x, mid - h / 2, w, h, NIGHT, i < 2 ? 0.86 : 0.66); d.slab(x, mid - h / 2, 1.9 * E, h, i ? NIGHT : INK, i ? 0.4 : 1)
      d.text('bold', say(o.n), x + 0.95 * E, mid, i ? c : DARK, 1, 0.5, 1, i ? 0.85 : 0); d.text('body', f.places[o.n - 1]?.name ?? '', x + 2.7 * E, mid, c); d.text('bold', o.text, x + w - 0.9 * E, mid, c, 1, 1)
    }
  }
  /** Each map of the series with whoever won it. */
  private series(d: Ink, f: Frame, x: number, y: number, w: number) {
    const { E } = d, list = f.series!.plan, gap = 0.3 * E, cw = (w - gap * (list.length - 1)) / list.length, h = 2.6 * E
    for (const [i, m] of list.entries()) {
      const l = x + i * (cw + gap), now = i === f.series!.map - 1, c = m.won === 'ours' ? OURS : m.won === 'theirs' ? THEIRS : now ? INK : SOFT; d.slab(l, y, cw, h, NIGHT, now ? 0.9 : 0.66); d.slab(l, y + h - 0.22 * E, cw, 0.22 * E, c, now || m.won ? 1 : 0.35)
      d.text('bold', mapOf(m.map)?.name ?? '', l + 0.8 * E, y + 0.82 * E, now ? WHITE : m.won ? INK : SOFT, 1); d.text('tiny', MODES[m.mode].name, l + 0.8 * E, y + 1.8 * E, SOFT, now ? 1 : 0.8); if (now || m.won) d.text('tiny', now ? 'Now' : m.won === 'ours' ? 'Won' : 'Lost', l + cw - 0.8 * E, y + 0.85 * E, c, 1, 1)
    }
  }
  private side(d: Ink, rows: Row[], cols: Column[], ours: boolean, points: number, x: number, y: number, w: number) {
    const { E } = d, c = ours ? OURS : THEIRS, h = LINE * E, head = 2.1 * E; d.slab(x, y, w, head, NIGHT, 0.86); d.slab(x, y, 5.4 * E, head, c); d.text('score', say(points), x + 2.7 * E, y + head / 2, WHITE, 1, 0.5, 0.86); d.text('bold', ours ? 'Your team' : 'Enemy team', x + 6.3 * E, y + head / 2, c, 1, 0, 1.1)
    let to = x + w - 0.9 * E; for (const q of [...cols].reverse()) { d.text('tiny', q.name, to, y + head / 2, SOFT, 1, 1); to -= q.wide * E } y += head + 0.14 * E
    for (const r of rows) {
      const mid = y + h / 2, a = r.away ? 0.4 : 1; d.slab(x, y, w, h, r.me ? 0x2a323a : NIGHT, r.me ? 0.94 : 0.76); d.slab(x, y, 0.24 * E, h, r.me ? HOT : c, r.alive ? 1 : 0.35)
      // Who they are: division, name, what they hold in their hands and what they carry.
      let l = x + 0.9 * E; if (r.badge) d.own(r.badge, l + 0.95 * E, mid, 1.95 * E, a); if (r.badge) l += 2.5 * E
      if (!r.alive) { d.sign('skull', l + 0.6 * E, mid, 1.15 * E, SOFT, 0.9 * a); l += 1.6 * E } const nw = d.text('bold', r.name, l, mid, r.me ? HOT : r.alive ? INK : SOFT, a, 0, 1.06); if (r.bot) d.text('tiny', 'BOT', l + nw + 0.6 * E, mid, SOFT, 0.9 * a); else d.sign(r.pad ? 'pad' : 'mouse', l + nw + 1.2 * E, mid, 1.2 * E, SOFT, 0.7 * a)
      let at = x + w - 0.9 * E; for (const q of [...cols].reverse()) { const t = q.of(r); if (t) d.text(q.soft ? 'body' : 'bold', t, at, mid, q.soft ? SOFT : WHITE, a, 1, q.soft ? 0.95 : 1.06); at -= q.wide * E }
      if (r.load) { let g = at - 0.4 * E; for (const i of bits(r.load.perks).reverse()) if (i < PERKS.length) { d.sign(`perk${i}`, g - 0.65 * E, mid, 1.3 * E, SOFT, a); g -= 1.45 * E } if (r.load.gun !== NO_GUN) { const n = `arm${r.load.gun}`; d.flipped(n, g - 0.3 * E - d.across(n, 1.5 * E) / 2, mid, 1.5 * E, WHITE, 0.9 * a) } }
      y += h + 0.14 * E
    }
    if (!rows.length) { d.slab(x, y, w, h, NIGHT, 0.6); d.text('body', 'Nobody yet', x + 0.9 * E, y + h / 2, SOFT); y += h + 0.14 * E }
    return y
  }
}
