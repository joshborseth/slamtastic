/** Over the look back through the eyes of whoever took us down: two bars, who it was and with what, and how long until we are back. */
import type { Action } from '../settings.ts'
import { BLACK, FIGHT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import { ease, part } from './say.ts'
import { patchPiece } from './sheet.ts'

export type KillCard = { name: string; ours: boolean; patch: number; gun: number; how: string; more: string[]; hot: string; duel: string; hp: number; /** What was on the gun. */ parts: string }
export class KillShow {
  private card: KillCard | null = null; private on = false; private a = 0; private age = 0; private left = 0
  open(c: KillCard) { this.card = c; this.on = true; this.age = 0; this.left = 0 }
  get shown() { return this.a }
  /** How long until we are back in play. */
  count(left: number) { this.left = left }
  close() { this.on = false }
  clear() { this.on = false; this.a = 0 }
  frame(d: Ink, dt: number, cap: (a: Action) => string) {
    this.a = part(this.a, this.on ? 1 : 0, dt, this.on ? 13 : 20); this.age += dt; const c = this.card; if (this.a < 0.01 || !c) return
    const { E, W, H } = d, a = this.a, bar = 0.085 * H, k = this.on ? ease(this.age / 0.38) : a, side = 0.04 * H, tint = c.ours ? OURS : THEIRS
    d.slab(0, (k - 1) * bar, W, bar, BLACK); d.slab(0, H - bar * k, W, bar + 1, BLACK)
    const t = (k - 1) * bar + bar / 2, b = H - bar * k + bar / 2
    d.arc(side + 0.6 * E, t, 0, 0.55 * E, 0, 4, 0xff2d1a, this.age % 1 < 0.55 ? 1 : 0.2); d.text('word', 'KILLCAM', side + 1.9 * E, t, INK, 1, 0, 0.72)
    const pic = cap('jump'); let x = W - side; x -= d.text('body', 'Skip', x, b, SOFT, a, 1); if (pic) { const w = d.across(pic, 1.5 * E); d.own(pic, x - 0.5 * E - w / 2, b, 1.5 * E, a); x -= w + 0.5 * E } if (this.left > 0) d.text('bold', `Respawn in ${this.left.toFixed(1)}`, x - 10.8 * E, b, WHITE, a, 0, 1.12)
    // The card comes in from the left.
    const s = this.on ? ease((this.age - 0.08) / 0.28) : 1, low = c.parts ? 1.45 * E : 0, pw = 7.2 * E, h = 6.8 * E + low, name = d.wide('word', c.name, 1.04), arm = c.gun >= 0 ? `arm${c.gun}` : '', aw = arm ? d.across(arm, 1.62 * E) + 0.7 * E : 0
    let how = aw + d.wide('body', c.how); if (c.hot) how += d.wide('bold', c.hot) + 0.8 * E; for (const m of c.more) how += d.wide('body', m) + 0.8 * E
    const tw = Math.max(25 * E, name + 4 * E, how + 4 * E, d.wide('body', c.parts, 0.95) + 4 * E), w = pw + tw, l = W / 2 - w / 2 - (1 - s) * 3 * E, y = H - bar - 0.9 * E - h, f = a * s
    d.slab(l + pw, y, tw, h, NIGHT, 0.9 * f, LEAN); d.slab(l + pw - LEAN * (h / 2 - 0.14 * E), y + h - 0.28 * E, tw, 0.28 * E, tint, f, LEAN); d.slab(l, y, pw, h, NIGHT, 0.95 * f, LEAN); d.slab(l, y, pw, h, tint, 0.62 * f, LEAN); d.own(patchPiece(c.patch), l + pw / 2, y + h / 2, 5.4 * E, f)
    const tx = l + pw + 1.8 * E; d.text('word', c.name, tx + 0.25 * E, y + 1.55 * E, INK, f, 0, 1.04)
    let hx = tx; const hy = y + 3.85 * E; if (arm) { d.sign(arm, hx + (aw - 0.7 * E) / 2, hy, 1.62 * E, WHITE, f); hx += aw } hx += d.text('body', c.how, hx, hy, INK, f) + 0.8 * E; if (c.hot) hx += d.text('bold', c.hot, hx, hy, FIGHT, f) + 0.8 * E; for (const m of c.more) hx += d.text('body', m, hx, hy, SOFT, f) + 0.8 * E
    if (low) d.text('body', c.parts, tx - 0.15 * E, y + 5.25 * E, SOFT, f, 0, 0.95)
    const sy = y + 5.4 * E + low; let sx = tx - 0.25 * E; sx += d.text('body', 'You', sx, sy, SOFT, f, 0, 0.95) + 0.6 * E; sx += d.text('bold', c.duel, sx, sy, WHITE, f) + 1.1 * E
    if (c.hp > 0) { d.slab(sx, sy - 0.24 * E, 6 * E, 0.48 * E, WHITE, 0.18 * f, LEAN); d.slab(sx, sy - 0.24 * E, (6 * E * c.hp) / 100, 0.48 * E, tint, f, LEAN); d.text('body', `${c.hp} health left`, sx + 6.7 * E, sy, SOFT, f, 0, 0.95) }
  }
}
