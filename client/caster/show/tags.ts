/** Names over the heads, through any wall, and the cross in the middle of whoever's eyes we look out of. */
import { ALARM, FIGHT, HOT, NIGHT, WHITE, type Ink } from '../../hud/ink.ts'
import { sideColour } from './bar.ts'
import type { Shown } from './types.ts'

export type Box = [x: number, y: number, w: number, h: number]
/** Whether something would lie over what is there already. */
export const meets = (l: readonly Box[], [x, y, w, h]: Box) => l.find(b => x < b[0] + b[2] && b[0] < x + w && y < b[1] + b[3] && b[1] < y + h)

export class Tags {
  private hit = 9; private dead = false; private head = false
  struck(head: boolean, dead: boolean) { if (this.hit < 0.2 && this.dead && !dead) return; this.hit = 0; this.dead = dead; this.head = head }
  frame(d: Ink, s: Shown, dt: number) {
    const { E } = d
    // Whoever is near keeps their name where it belongs. Names behind it move up until they can be read.
    const taken: Box[] = []
    if (s.tags) for (const p of [...s.players].sort((a, b) => a.far - b.far)) {
      if (!p.up || !p.seen || p.seat === s.hidden) continue
      const k = Math.max(0.72, Math.min(1.1, 14 / Math.max(1, p.far))), c = sideColour(p.team), w = d.wide('bold', p.name, k) + 2.1 * E * k, h = 1.35 * E * k, x = Math.round(p.px - w / 2), a = p.seat === s.seat ? 1 : 0.92; let y = Math.round(p.py - 1.5 * E * k - h)
      for (let i = 0, b; i < 7 && (b = meets(taken, [x, y, w, h + 0.3 * E])); i++) y = Math.round(b[1] - h - 0.5 * E); taken.push([x, y, w, h + 0.3 * E])
      d.slab(x, y, w, h, NIGHT, 0.6 * a); d.slab(x, y, 1.45 * E * k, h, c, a); d.text('bold', `${p.key}`, x + 0.72 * E * k, y + h / 2, WHITE, 1, 0.5, k * 0.95); d.text('bold', p.name, x + 1.8 * E * k, y + h / 2, WHITE, a, 0, k)
      d.slab(x, y + h, w, 0.26 * E, NIGHT, 0.8 * a); d.slab(x, y + h, (w * p.hp) / 100, 0.26 * E, p.hp < 35 ? FIGHT : c, a); if (p.carry) d.sign(s.mode === 1 ? 'bomb' : 'core', p.px, y - 0.9 * E, 1.3 * E, HOT)
    }
    this.hit += dt; if (s.hidden < 0) return
    const me = s.of(s.hidden), seen = s.at.seen.find(q => q.seat === s.hidden), ads = seen?.ads ?? 0, x = Math.round(d.W / 2), y = Math.round(d.H / 2), t = Math.max(2, Math.round(E / 8)), l = Math.round(0.6 * E), gap = Math.round((0.75 + 0.5 * (seen ? Math.min(1, Math.hypot(seen.vx, seen.vz) / 6) : 0)) * E), a = me?.carry && s.mode === 2 ? 0 : Math.max(0, 1 - ads * 1.6 - (seen?.sprint ?? 0))
    if (a > 0.02) for (const [w, col, al] of [[1, 0, 0.6 * a], [0, WHITE, a]] as const) { d.slab(x + gap - w, y - t / 2 - w, l + 2 * w, t + 2 * w, col, al); d.slab(x - gap - l - w, y - t / 2 - w, l + 2 * w, t + 2 * w, col, al); d.slab(x - t / 2 - w, y + gap - w, t + 2 * w, l + 2 * w, col, al); d.slab(x - t / 2 - w, y - gap - l - w, t + 2 * w, l + 2 * w, col, al) }
    const long = this.dead ? 0.4 : 0.18; if (this.hit < long) { const al = 1 - this.hit / long, c = this.dead ? ALARM : this.head ? HOT : WHITE, w = (this.dead ? 0.22 : 0.16) * E; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) d.line(x + i * 0.45 * E, y + j * 0.45 * E, x + i * 1.05 * E, y + j * 1.05 * E, w, c, al) }
  }
}
