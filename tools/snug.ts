/** Makes what stops a body as small as what one sees there: `bun tools/snug.ts <map>` writes shared/maps/<map>.snug.json. Run it after tools/fit.ts, or when props or the boxes in them have moved.
 *  Each unseen solid is cut along its longer side and by height into a few boxes that lie close around what is drawn in it, so nobody runs into the empty corners of a box.
 *  Lids (shared/maps/lids.ts) shrink to the tops they keep people off. A box is never narrower than what is above it up to a head's height, so nobody ends up under something. Solids with nothing in them at all are listed and stay: somebody put them there on purpose. */
import * as L from '../shared/layout.ts'
import { GHOST, groundAt, snug, type GameMap, type Snug, type Solid } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { LIDS, lidOf } from '../shared/maps/lids.ts'
import { cut, drawn } from './solid.ts'

/** How long a slice is, how much room is left around what is drawn, how much floor a cut has to free to be worth it (square metres), what counts as no difference, what a foot goes over without anybody looking down, and how far outside a solid the skin of the thing it stands for may lie. */
const SLICE = 0.2, ROOM = 0.03, WORTH = 0.04, SAME = 0.05, LEVELS = [0.48, 0.95, 1.5, 2.1, 2.8, 3.6, 4.4], LOW = 0.25, TALL = 1.8, SKIN = 0.1
type Span = [number, number] | null
const root = new URL('..', import.meta.url).pathname

const join = (a: Span, b: Span): Span => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])])
const wide = (s: Span) => (s ? s[1] - s[0] : 0)

/** Fewest boxes over slices: each costs as much as `WORTH` square metres of empty floor. `full` says how much of its height each slice fills. */
function pieces(spans: Span[], step: number, full?: number[]) {
  const n = spans.length, cost = [0], from = [0]
  for (let j = 1; j <= n; j++) {
    cost[j] = Infinity; let all: Span = null, area = 0, empty = true, most = 0
    for (let i = j - 1; i >= 0; i--) {
      if (spans[i]) { empty = false; most = Math.max(most, full?.[i] ?? 1) }
      all = join(all, spans[i]); area = wide(all) * (j - i) * step * most
      const c = cost[i] + (empty ? 0 : area + WORTH); if (c < cost[j] - 1e-9) { cost[j] = c; from[j] = i }
    }
  }
  const out: { i: number; j: number; span: [number, number] }[] = []
  for (let j = n; j > 0; j = from[j]) { const span = spans.slice(from[j], j).reduce(join, null); if (span) out.push({ i: from[j], j, span }) }
  return out
}

export async function snugs(map: GameMap) {
  const soup = await drawn(map, 6, true), { tri, own } = soup, rows: Snug = [], empty: Solid[] = []; let freed = 0, whole = 0
  const list = [...new Set(map.solids.map(s => s.of ?? s))].filter(s => s.hidden && !(s.flags & (L.CLIP | L.SHOT | GHOST)) && (s.kind === 0 || s.kind === 5) && s.b[1] - s.a[1] > 0.45)
  const many = own.length, lo = new Float32Array(many * 3), hi = new Float32Array(many * 3)
  for (let t = 0; t < many; t++) for (let c = 0; c < 3; c++) { const v = [tri[t * 9 + c], tri[t * 9 + 3 + c], tri[t * 9 + 6 + c]]; lo[t * 3 + c] = Math.min(...v); hi[t * 3 + c] = Math.max(...v) }
  // Which triangles come near to each square of four metres.
  const squares = new Map<number, number[]>(), square = (i: number, k: number) => i * 4096 + k, at = (v: number) => Math.floor(v / 4) + 2048
  for (let t = 0; t < many; t++) if (own[t] !== -3) for (let i = at(lo[t * 3]); i <= at(hi[t * 3]); i++) for (let k = at(lo[t * 3 + 2]); k <= at(hi[t * 3 + 2]); k++) { const l = squares.get(square(i, k)); if (l) l.push(t); else squares.set(square(i, k), [t]) }
  for (const s of list) {
    const size = [0, 1, 2].map(i => s.b[i] - s.a[i]), mid = [0, 1, 2].map(i => (s.a[i] + s.b[i]) / 2), cos = s.kind === 5 ? Math.cos(s.yaw ?? 0) : 1, sin = s.kind === 5 ? Math.sin(s.yaw ?? 0) : 0
    const rx = (Math.abs(cos) * size[0] + Math.abs(sin) * size[2]) / 2, rz = (Math.abs(sin) * size[0] + Math.abs(cos) * size[2]) / 2
    if (Math.max(size[0], size[2]) > 24) continue
    // Along `al` in slices, across `ac`, both as seen from the middle of the box along its own sides.
    const al = size[0] >= size[2] ? 0 : 2, ac = 2 - al, n = Math.max(1, Math.round(size[al] / SLICE)), step = size[al] / n, y0 = s.a[1], ys = [y0, ...LEVELS.map(v => y0 + v).filter(v => v < s.b[1] - 0.12), s.b[1]], tops = ys.length - 1
    const grid: Span[][] = Array.from({ length: tops }, () => Array(n).fill(null)), high = Array.from({ length: tops }, () => Array(n).fill(-1e9)); let peak = -1e9
    const near = new Set<number>(); for (let i = at(mid[0] - rx - SKIN); i <= at(mid[0] + rx + SKIN); i++) for (let k = at(mid[2] - rz - SKIN); k <= at(mid[2] + rz + SKIN); k++) for (const t of squares.get(square(i, k)) ?? []) near.add(t)
    for (const t of near) {
      if (lo[t * 3] > mid[0] + rx + SKIN || hi[t * 3] < mid[0] - rx - SKIN || lo[t * 3 + 2] > mid[2] + rz + SKIN || hi[t * 3 + 2] < mid[2] - rz - SKIN || lo[t * 3 + 1] > s.b[1] + SKIN || hi[t * 3 + 1] < y0 + 0.02) continue
      let p = [0, 3, 6].map(c => { const dx = tri[t * 9 + c] - mid[0], dz = tri[t * 9 + c + 2] - mid[2]; return [dx * cos - dz * sin, tri[t * 9 + c + 1], dx * sin + dz * cos] })
      for (const ax of [0, 2]) { p = cut(p, ax, -size[ax] / 2 - SKIN, 1); if (p.length) p = cut(p, ax, size[ax] / 2 + SKIN, -1); if (!p.length) break }
      p = p.map(v => [Math.max(-size[0] / 2, Math.min(size[0] / 2, v[0])), v[1], Math.max(-size[2] / 2, Math.min(size[2] / 2, v[2]))])
      if (p.length) p = cut(p, 1, y0 + 0.02, 1); if (p.length) p = cut(p, 1, s.b[1] + SKIN, -1); if (!p.length) continue
      // The boards of a floor lie on top of the solid they stand for.
      p = p.map(v => [v[0], Math.min(v[1], s.b[1] - 0.001), v[2]])
      peak = Math.max(peak, ...p.map(v => v[1]))
      for (let k = 0; k < tops; k++) {
        let q = cut(p, 1, k ? ys[k] : Math.min(y0 + LOW, s.b[1] - 0.1), 1); if (q.length) q = cut(q, 1, ys[k + 1], -1); if (!q.length) continue
        const from = Math.min(...q.map(v => v[al])), to = Math.max(...q.map(v => v[al]))
        for (let i = Math.max(0, Math.floor((from + size[al] / 2) / step - 1e-6)); i < n && i * step - size[al] / 2 <= to + 1e-6; i++) {
          let r = cut(q, al, i * step - size[al] / 2, 1); if (r.length) r = cut(r, al, (i + 1) * step - size[al] / 2, -1); if (!r.length) continue
          const v = r.map(x => x[ac]); grid[k][i] = join(grid[k][i], [Math.min(...v), Math.max(...v)]); high[k][i] = Math.max(high[k][i], ...r.map(x => x[1]))
        }
      }
    }
    if (peak < -1e8) { empty.push(s); continue }
    // Nobody stands under what is above: each level is as wide as those up to a head's height over it.
    for (let k = tops - 2; k >= 0; k--) for (let u = k + 1; u < tops && ys[u] < ys[k] + TALL; u++) for (let i = 0; i < n; i++) grid[k][i] = join(grid[k][i], grid[u][i])
    // Where nothing is above, a level ends where what is drawn does.
    for (let k = 0; k < tops; k++) for (let i = 0; i < n; i++) if (grid[k + 1]?.[i] || high[k][i] > ys[k + 1] - 0.05) high[k][i] = ys[k + 1]
    // Levels that hardly differ are one.
    const levels: { y0: number; y1: number; spans: Span[]; high: number[] }[] = []
    for (let k = 0; k < tops; k++) {
      const last = levels.at(-1), like = last && last.spans.reduce((sum, a, i) => sum + Math.abs(wide(join(a, grid[k][i])) - wide(grid[k][i])) * step, 0) < WORTH
      if (last && like) { last.y1 = ys[k + 1]; last.spans = last.spans.map((a, i) => join(a, grid[k][i])); last.high = last.high.map((v, i) => Math.max(v, high[k][i])) } else levels.push({ y0: ys[k], y1: ys[k + 1], spans: grid[k], high: high[k] })
    }
    const to: number[][] = [], half = [size[al] / 2, size[ac] / 2], cm = (v: number) => Math.round(v * 100); let left = 0
    for (const l of levels) for (const { i, j, span } of pieces(l.spans, step, l.high.map(v => (v - l.y0) / (l.y1 - l.y0)))) {
      let a0 = i * step - half[0], a1 = j * step - half[0], c0 = Math.max(-half[1], span[0] - ROOM), c1 = Math.min(half[1], span[1] + ROOM)
      if (c0 + half[1] < SAME) c0 = -half[1]; if (half[1] - c1 < SAME) c1 = half[1]
      if (c1 - c0 < 0.08) { const m = (c0 + c1) / 2; c0 = m - 0.04; c1 = m + 0.04 }
      const m = [0, 0, 0], h = [0, 0, 0]; m[al] = (a0 + a1) / 2; m[ac] = (c0 + c1) / 2; h[al] = (a1 - a0) / 2; h[ac] = (c1 - c0) / 2
      const x = mid[0] + m[0] * cos + m[2] * sin, z = mid[2] - m[0] * sin + m[2] * cos, most = Math.max(...l.high.slice(i, j)), top = Math.min(l.y1, most + 0.02)
      if (top - l.y0 < 0.03) continue
      to.push([x - h[0], l.y0, z - h[2], x + h[0], top, z + h[2]].map(cm)); left += (a1 - a0) * (c1 - c0) * (top - l.y0)
    }
    const all = size[0] * size[1] * size[2]; whole += all
    // A cut that frees next to nothing is not worth another box.
    if (!to.length || all - left < 0.04 || (left > all * 0.96 && all - left < 0.2)) continue
    freed += all - left; rows.push({ from: [...s.a, ...s.b].map(cm), to })
  }
  rows.push(...lidded(map, rows))
  return { rows, empty, freed, whole }
}

/** How far below a lid the tops may lie that it keeps people off, and how much wider than them it is: less, and somebody it pushes off would stay on the edge. */
const UNDER = 0.75, OVER = 0.04
/** Lids no larger than what one could stand on under them. */
function lidded(map: GameMap, cuts: Snug): Snug {
  const now = [...new Set(map.solids.map(s => s.of ?? s))]; snug(now, cuts)
  const cm = (v: number) => Math.round(v * 100), tops = now.filter(s => !(s.flags & (L.SHOT | GHOST)) && (!(s.flags & L.CLIP) || s.b[1] < 20)), out: Snug = []
  for (const l of (LIDS[map.of ?? map.id] ?? []).map(lidOf)) {
    const of = now.find(s => s.flags & L.CLIP && s.a.every((v, i) => cm(v) === cm(l.a[i])) && s.b.every((v, i) => cm(v) === cm(l.b[i]))); if (!of) continue
    const y = l.a[1], mx = (l.a[0] + l.b[0]) / 2, mz = (l.a[2] + l.b[2]) / 2, hx = (l.b[0] - l.a[0]) / 2, hz = (l.b[2] - l.a[2]) / 2, c = Math.cos(l.yaw ?? 0), n = Math.sin(l.yaw ?? 0), long = hx >= hz, ha = long ? hx : hz, hc = long ? hz : hx
    const few = Math.max(1, Math.round((ha * 2) / SLICE)), step = (ha * 2) / few, near = tops.filter(s => { const r = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]) / 2 + hx + hz; return s.b[1] > y - UNDER && Math.abs((s.a[0] + s.b[0]) / 2 - mx) < r && Math.abs((s.a[2] + s.b[2]) / 2 - mz) < r }), spans: Span[] = Array(few).fill(null)
    for (let i = 0; i < few; i++) for (let u = 0; u < 3; u++) for (let v = 0, fine = Math.max(2, Math.ceil((hc * 2) / 0.04)); v <= fine; v++) {
      const a = (i + (u + 0.5) / 3) * step - ha, d = (v / fine) * hc * 2 - hc, lx = long ? a : d, lz = long ? d : a, x = mx + lx * c + lz * n, z = mz - lx * n + lz * c
      if (near.some(s => over(s, x, z)) || (map.ground && (groundAt(map.ground, x, z)?.y ?? -99) > y - UNDER)) spans[i] = join(spans[i], [d - OVER, d + OVER])
    }
    const to = pieces(spans, step).map(({ i, j, span }) => {
      const a0 = i * step - ha, a1 = j * step - ha, c0 = Math.max(-hc, span[0]), c1 = Math.min(hc, span[1]), ma = (a0 + a1) / 2, mc = (c0 + c1) / 2, qx = (long ? a1 - a0 : c1 - c0) / 2, qz = (long ? c1 - c0 : a1 - a0) / 2, lx = long ? ma : mc, lz = long ? mc : ma, x = mx + lx * c + lz * n, z = mz - lx * n + lz * c
      return [x - qx, y, z - qz, x + qx, l.b[1], z + qz].map(cm)
    })
    const left = to.reduce((sum, r) => sum + (r[3] - r[0]) * (r[5] - r[2]) / 1e4, 0); if (left < hx * hz * 4 - 0.03) out.push({ from: [...l.a, ...l.b].map(cm), to })
  }
  return out
}
/** Whether a place lies over a solid, as seen on the plan. */
function over(s: Solid, x: number, z: number) {
  const dx = x - (s.a[0] + s.b[0]) / 2, dz = z - (s.a[2] + s.b[2]) / 2, hx = (s.b[0] - s.a[0]) / 2, hz = (s.b[2] - s.a[2]) / 2, c = s.kind === 5 ? Math.cos(s.yaw ?? 0) : 1, n = s.kind === 5 ? Math.sin(s.yaw ?? 0) : 0
  return s.kind === 6 ? Math.hypot(dx, dz) <= hx : Math.abs(dx * c - dz * n) <= hx && Math.abs(dx * n + dz * c) <= hz
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'drydock', { rows, empty, freed, whole } = await snugs(wholeMap(id))
  await Bun.write(`${root}shared/maps/${id}.snug.json`, `[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]\n`)
  console.log(`${id}: ${rows.length} solids cut into ${rows.reduce((n, r) => n + r.to.length, 0)}, ${freed.toFixed(0)} of ${whole.toFixed(0)} cubic metres freed`)
  for (const s of empty) console.log(`  nothing is drawn in ${s.mat}${s.made ? ' fit' : ''} ${[...s.a, ...s.b].map(v => v.toFixed(1)).join(' ')}`)
}
