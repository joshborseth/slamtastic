/** What the range says about our shooting: the read-out at the top, the clock of a run, its result, and how much each hit took. */
import * as THREE from 'three'
import { BLACK, HOT, INK, LEAN, NIGHT, SOFT, WHITE, type Ink } from './ink.ts'
import { ease, say } from './say.ts'

export type Training = {
  title: string; time: string; best: string; count: number; pips: [number, number] | null; cells: [string, string][]
  card: { title: string; time: string; rank: number; name: string; best: boolean; gap: number; wanted: string; cells: [string, string][] } | null
}
const p = new THREE.Vector3(), RANK = [SOFT, INK, 0xffe38a, 0xffb8a6], ZONES = [[0xb9c4ca, 0.92], [WHITE, 1], [HOT, 1.3]] as const
export class TrainerHud {
  private pool = Array.from({ length: 18 }, () => ({ at: new THREE.Vector3(), n: 0, age: 9, x: 0, zone: 1, dead: false })); private next = 0; private card: Training['card'] = null; private age = 0
  /** So much damage, there. */
  number(at: THREE.Vector3, n: number, zone: number, dead: boolean) { const q = this.pool[this.next++ % this.pool.length]; q.at.copy(at); q.age = 0; q.n = n; q.zone = zone; q.dead = dead; q.x = (Math.random() - 0.5) * 1.8 + (this.next % 2 ? 0.9 : -0.9) }
  clear() { for (const q of this.pool) q.age = 9; this.card = null }

  frame(d: Ink, t: Training | null, dt: number, camera: THREE.PerspectiveCamera) {
    if (!t) return
    const { E } = d, x = d.W / 2, top = d.H * 0.017
    for (const q of this.pool) {
      if (q.age > 0.95) continue
      q.age += dt; p.copy(q.at).project(camera); if (p.z > 1) continue
      const [c, size] = ZONES[q.zone] ?? ZONES[1], k = q.age / 0.95; d.text('count', say(q.n), ((p.x + 1) / 2) * d.W + q.x * E, ((1 - p.y) / 2) * d.H - (1 + q.age * 2.5) * E, c, k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4, 0.5, (q.dead ? 1.05 : 0.7 * size) * (1.7 - 0.7 * ease(k / 0.14)), 1)
    }
    if (t.card !== this.card) { this.card = t.card; this.age = 0 } this.age += dt
    if (t.pips || !t.card) {
      const run = !!t.pips, cells = t.cells.map(([n, v]) => Math.max(3.6 * E, d.wide('lead', v), d.wide('tiny', n))), head = Math.max(d.wide('word', t.title.toUpperCase(), 0.62), d.wide('tiny', t.best)), clock = run ? 7.4 * E : 0, w = 3.6 * E + head + 3 * E + clock + cells.reduce((a, b) => a + b + 1.5 * E, 0) - 1.5 * E, h = (run ? 3.9 : 3.5) * E, y = top + h / 2
      let l = x - w / 2; d.slab(l, top, w, h, NIGHT, 0.64, LEAN); l += 1.8 * E; d.text('word', t.title.toUpperCase(), l, t.best ? y - 0.65 * E : y, INK, 1, 0, 0.62); d.text('tiny', t.best, l, y + 0.95 * E, HOT); l += head + 1.5 * E; d.slab(l, top + 0.5 * E, Math.max(1, 0.09 * E), h - E, INK, 0.25); l += 1.5 * E
      if (run) { d.text('count', t.time, l + clock / 2 - 0.7 * E, y, HOT, 1, 0.5, 1.2); l += clock }
      for (const [i, [n, v]] of t.cells.entries()) { const c = l + cells[i] / 2; d.text('lead', v, c, y - 0.55 * E, INK, 1, 0.5, 0.96); d.text('tiny', n, c, y + 0.95 * E, SOFT, 1, 0.5, 0.92); l += cells[i] + 1.5 * E }
      if (t.pips) { const [done, many] = t.pips, step = w / Math.max(1, many); for (let i = 0; i < many; i++) d.slab(x - w / 2 - 0.35 * E + i * step, top + h + 0.12 * E, step - 0.2 * E, 0.5 * E, i < done ? HOT : NIGHT, i < done ? 1 : 0.7, LEAN) }
    }
    const k = t.card; if (!k) return
    const a = ease(this.age / 0.3), y = top + (t.pips ? 6.2 : 0.6) * E, line = k.best ? (k.gap ? `New best, ${Math.abs(k.gap).toFixed(2)} s faster` : 'First time on the board') : `${k.gap.toFixed(2)} s off your best`, cells = k.cells.map(([n, v]) => Math.max(3.4 * E, d.wide('lead', v), d.wide('tiny', n))), main = Math.max(13 * E, d.wide('big', k.time), d.wide('body', k.title), d.wide('bold', line)), w = 9 * E + main + 2 * E + cells.reduce((s, c) => s + c + 1.4 * E, 0) + 1.4 * E, h = 8 * E
    let l = x - w / 2; d.slab(l, y, w, h, NIGHT, 0.86 * a, LEAN); d.slab(l, y, 0.24 * E, h, HOT, a, LEAN); if (k.rank) d.own(`rank${k.rank}`, l + 4.6 * E, y + 3.3 * E, 4.8 * E, a, Math.max(0, 1 - this.age / 0.4)); d.text('bold', k.name, l + 4.6 * E, y + 6.6 * E, RANK[k.rank] ?? INK, a, 0.5)
    l += 9 * E; d.text('body', k.title, l, y + 1.4 * E, SOFT, a); d.text('big', k.time, l, y + 3.9 * E, HOT, a); d.text('bold', line, l, y + 6.5 * E, k.best ? WHITE : SOFT, a); l += main + 2 * E
    for (const [i, [n, v]] of k.cells.entries()) { const c = l + cells[i] / 2; d.text('lead', v, c, y + 3.4 * E, INK, a, 0.5); d.text('tiny', n, c, y + 5 * E, SOFT, a, 0.5); l += cells[i] + 1.4 * E }
    if (k.wanted) { const ww = d.wide('body', k.wanted, 0.9) + 1.8 * E; d.slab(x + w / 2 - ww - 0.8 * E, y + h + 0.2 * E, ww, 1.8 * E, BLACK, 0.72 * a, LEAN); d.text('body', k.wanted, x + w / 2 - ww / 2 - 0.8 * E, y + h + 1.1 * E, HOT, a, 0.5, 0.9) }
  }
}
