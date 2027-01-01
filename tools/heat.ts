/** Draws what test players did on a map: where they were, where they fell and who shot them from where, all together and mode by mode. */
import type { GameMap } from '../shared/map.ts'
import { inRounds, MODES } from '../shared/modes.ts'
import type { Facts } from './match.ts'
import type { Nav } from '../server/bots/nav.ts'
import { Paint } from './paint.ts'

/** Dots a metre, the room between two pictures, and what stands above each. */
const SCALE = 10, GAP = 16, HEAD = 34
const BLUE = [72, 138, 255] as const, RED = [255, 78, 66] as const, GOLD = [255, 214, 74] as const, WHITE = [236, 238, 242] as const, GREEN = [96, 226, 150] as const, PINK = [240, 90, 220] as const
type Color = readonly [number, number, number]
/** From nothing to a lot. */
const HEAT: readonly Color[] = [[58, 28, 92], [150, 38, 110], [226, 78, 62], [250, 158, 40], [255, 244, 170]]
const heat = (k: number): Color => { const v = Math.min(0.999, Math.max(0, k)) * (HEAT.length - 1), i = v | 0, p = v - i; return HEAT[i].map((a, n) => a + (HEAT[i + 1][n] - a) * p) as unknown as Color }

export function picture(map: GameMap, nav: Nav, all: readonly Facts[], unused: readonly { cells: readonly number[] }[]) {
  const [x0, z0, x1, z1] = map.bounds, w = Math.ceil((x1 - x0) * SCALE), h = Math.ceil((z1 - z0) * SCALE), modes = [...new Set(all.map(f => f.mode))].sort((a, b) => [0, 1, 5, 2, 4].indexOf(a) - [0, 1, 5, 2, 4].indexOf(b)), panels = 3 + modes.length, rows = Math.ceil(panels / 2)
  const p = new Paint(w * 2 + GAP * 3, rows * (h + HEAD + GAP) + GAP), s = nav.spots, half = 0.25 * SCALE, X = (x: number) => (x - x0) * SCALE, Z = (z: number) => (z - z0) * SCALE
  let low = 1e9, high = -1e9; for (let n = 0; n < s.length / 3; n++) if (nav.reached(n)) { low = Math.min(low, s[n * 3 + 1]); high = Math.max(high, s[n * 3 + 1]) }
  let at = 0
  /** Lays the ground for the next picture: the higher, the lighter. */
  const panel = (title: string, also = '') => {
    const ox = GAP + (at % 2) * (w + GAP), oy = GAP + ((at / 2) | 0) * (h + HEAD + GAP) + HEAD; at++
    p.text(title, ox, oy - HEAD + 8, WHITE, 3); p.text(also, ox + (title.length + 2) * 12, oy - HEAD + 12, [150, 156, 166], 2); p.box(ox, oy, w, h, [24, 27, 33])
    for (let n = 0; n < s.length / 3; n++) if (nav.reached(n)) { const v = 50 + (40 * (s[n * 3 + 1] - low)) / Math.max(1, high - low); p.box(ox + X(s[n * 3]) - half, oy + Z(s[n * 3 + 2]) - half, half * 2, half * 2, [v, v + 3, v + 9]) }
    const cell = (n: number, c: Color, a: number) => p.box(ox + X(s[n * 3]) - half, oy + Z(s[n * 3 + 2]) - half, half * 2, half * 2, c, a)
    return { ox, oy, cell, names: () => { for (const c of (map.calls ?? []).filter(c => c.main)) p.text(c.name, ox + X(c.at[0]) - c.name.length * 4, oy + Z(c.at[2]) - 5, WHITE, 2, true) } }
  }
  /** Soft edges: every place shares with those next to it. */
  const soft = (v: Float32Array) => { const o = new Float32Array(v.length); for (let n = 0; n < v.length; n++) if (nav.reached(n)) { let sum = v[n] * 2, k = 2; for (const [m] of nav.into(n)) if (Math.abs(s[m * 3] - s[n * 3]) + Math.abs(s[m * 3 + 2] - s[n * 3 + 2]) < 1.2) { sum += v[m]; k++ } o[n] = sum / k } return o }
  const top = (v: Float32Array, k = 0.985) => { const l = [...v].filter(x => x > 0).sort((a, b) => a - b); return l[Math.floor(l.length * k)] || 1 }
  const been = (list: readonly Facts[], sides = [0, 1]) => { const v = new Float32Array(s.length / 3); for (const f of list) for (const t of sides) f.walked[t as 0 | 1].forEach((x, n) => { v[n] += x }); return soft(v) }
  /** How many of these points lie around each place. */
  const around = (points: readonly (readonly number[])[]) => { const v = new Float32Array(s.length / 3); for (const [x, y, z] of points) { const n = nav.under(x, y, z); if (n >= 0) v[n]++ } return soft(soft(soft(v))) }

  { const a = panel('EVERYWHERE THEY WENT', `all modes, ${Math.round(all.reduce((n, f) => n + f.secs, 0) / 60)} minutes. Pink: hardly anybody`), v = been(all), m = top(v); v.forEach((x, n) => { if (x > 0) a.cell(n, heat(Math.sqrt(x / m)), 0.85) }); for (const u of unused) for (const n of u.cells) a.cell(n, PINK, 0.55); a.names() }
  { const k = all.flatMap(f => f.kills.filter(k => !k.alone)), a = panel('WHERE THEY FELL', `${k.length} kills`), v = around(k.map(k => k.to)), m = top(v); v.forEach((x, n) => { if (x > 0) a.cell(n, heat(x / m), 0.9) }); a.names() }
  { const k = all.flatMap(f => f.kills.filter(k => !k.alone && Math.hypot(k.from[0] - k.to[0], k.from[2] - k.to[2]) > 20)), a = panel('THE LONG SHOTS', `${k.length} kills over 20 m. Yellow: from where`), few = k.length > 700 ? Math.ceil(k.length / 700) : 1; k.forEach((k, i) => { if (i % few === 0) p.line(a.ox + X(k.from[0]), a.oy + Z(k.from[2]), a.ox + X(k.to[0]), a.oy + Z(k.to[2]), WHITE, 0.16) }); const v = around(k.map(k => k.from)), m = top(v, 0.99); v.forEach((x, n) => { if (x > m * 0.12) a.cell(n, GOLD, Math.min(0.95, x / m)) }); a.names() }
  for (const mode of modes) {
    const list = all.filter(f => f.mode === mode), turns = inRounds(mode), a = panel(MODES[mode].name, turns ? 'Blue attacks, red defends. Dots: who fell' : 'Who holds the ground. Dots: who fell'), b = been(list, [0]), r = been(list, [1]), m = top(been(list))
    b.forEach((x, n) => { const y = r[n], sum = x + y; if (sum > 0) { const k = x / sum; a.cell(n, [RED[0] + (BLUE[0] - RED[0]) * k, RED[1] + (BLUE[1] - RED[1]) * k, RED[2] + (BLUE[2] - RED[2]) * k], Math.min(0.9, 0.12 + 0.8 * Math.sqrt(sum / m))) } })
    if (mode === 2) { const c = new Float32Array(s.length / 3); for (const f of list) f.core.forEach((x, n) => { c[n] += x }); const v = soft(c), most = top(v); v.forEach((x, n) => { if (x > 0) a.cell(n, GREEN, Math.min(0.85, Math.sqrt(x / most))) }) }
    const k = list.flatMap(f => f.kills), few = Math.max(1, Math.ceil(k.length / 900)); k.forEach((k, i) => { if (i % few === 0) p.disc(a.ox + X(k.to[0]), a.oy + Z(k.to[2]), 1.6, k.team ? BLUE : RED, 0.9) })
    let hill = 0, site = 0, zone = 0
    for (const q of map.spots) {
      const frame = (c: Color, name: string) => { p.frame(a.ox + X(q.at[0] - q.size[0]), a.oy + Z(q.at[2] - q.size[2]), q.size[0] * 2 * SCALE, q.size[2] * 2 * SCALE, c, 3); p.text(name, a.ox + X(q.at[0]) - name.length * 4, a.oy + Z(q.at[2]) - 5, WHITE, 2, true) }
      if (q.kind === 2 && mode === 0) frame(GOLD, `P${++hill}`)
      if (q.kind === 3 && mode === 1) frame(GOLD, 'AB'[site++])
      if (q.kind === 9 && mode === 5) frame(GOLD, 'AB'[zone++])
      if (q.kind === 4 && mode === 2) frame(q.team ? RED : BLUE, 'goal')
      if (q.kind === 5 && mode === 2) p.disc(a.ox + X(q.at[0]), a.oy + Z(q.at[2]), 6, GOLD)
      if (q.kind === (mode === 1 ? 6 : 1)) { const c = q.team === 2 ? WHITE : q.team ? RED : BLUE; p.disc(a.ox + X(q.at[0]), a.oy + Z(q.at[2]), 6, [0, 0, 0], 0.7); p.disc(a.ox + X(q.at[0]), a.oy + Z(q.at[2]), 4, c) }
    }
  }
  return p.png()
}
