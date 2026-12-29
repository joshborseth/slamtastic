/** Looks for sheets that were made with a back of their own: `bun tools/lined.ts`. The page paints both sides of what stands in a map, but not of these, or front and back would flicker through each other.
 *  Writes shared/props/lined.json and prints how much of each surface is such a sheet. Run it after adding props: it takes a few minutes. */
import { $ } from 'bun'
import { cpus } from 'node:os'
import { PLACES } from '../shared/maps/index.ts'
import { shape, type Part } from './bake/shapes.ts'

/** So near lie the two layers of a sheet, and so many of a hundred looks at a surface have to find one. */
const NEAR = 0.006, SOME = 4, LOOKS = 1200
type Tri = { v: number[]; n: number[]; area: number }
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], less = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

/** How many of a hundred places on a surface have a second one right behind them that looks the other way, with free air on both sides. */
export function lined(s: Part) {
  const tris: Tri[] = [], grid = new Map<string, number[]>(), sums: number[] = []; let all = 0
  let lo = Infinity, hi = -Infinity; for (const v of s.pos) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  const CELL = Math.max(0.25, (hi - lo) / 60)
  for (let i = 0; i < s.idx.length; i += 3) {
    const v = [0, 1, 2].flatMap(k => [0, 1, 2].map(c => s.pos[s.idx[i + k] * 3 + c])), n = cross(less(v.slice(3, 6), v), less(v.slice(6), v)), l = Math.hypot(...n); if (l < 1e-9) continue
    const t = tris.push({ v, n: n.map(q => q / l), area: l / 2 }) - 1, at = (c: number, f: (...q: number[]) => number, far: number) => Math.floor((f(v[c], v[c + 3], v[c + 6]) + far) / CELL)
    sums.push(all += l / 2)
    for (let x = at(0, Math.min, -NEAR); x <= at(0, Math.max, NEAR); x++) for (let y = at(1, Math.min, -NEAR); y <= at(1, Math.max, NEAR); y++) for (let z = at(2, Math.min, -NEAR); z <= at(2, Math.max, NEAR); z++) { const k = `${x},${y},${z}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t) }
  }
  if (!tris.length) return 0
  const within = (p: number[], { v, n }: Tri) => { for (let e = 0; e < 3; e++) { const a = v.slice(e * 3, e * 3 + 3), f = (e + 1) % 3; if (dot(cross(less(v.slice(f * 3, f * 3 + 3), a), less(p, a)), n) < -1e-9) return false } return true }
  /** Whether the first thing on the way out is the inside of something: then the two only touch. */
  const buried = (p: number[], d: number[]) => { let best = 1e9, inside = false; for (const t of tris) { const down = dot(d, t.n); if (Math.abs(down) < 1e-6) continue; const far = dot(less(t.v, p), t.n) / down; if (far > 0 && far < best && within([p[0] + d[0] * far, p[1] + d[1] * far, p[2] + d[2] * far], t)) { best = far; inside = down > 0 } } return inside }
  let found = 0, seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let m = 0; m < LOOKS; m++) {
    const r = rnd() * all; let lo = 0, hi = sums.length - 1; while (lo < hi) { const c = (lo + hi) >> 1; if (sums[c] < r) lo = c + 1; else hi = c }
    const t = tris[lo]; let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b }
    const p = [0, 1, 2].map(c => t.v[c] + a * (t.v[c + 3] - t.v[c]) + b * (t.v[c + 6] - t.v[c])), twin = grid.get(p.map(q => Math.floor(q / CELL)).join())?.some(o => o !== lo && dot(tris[o].n, t.n) < -0.95 && Math.abs(dot(less(p, tris[o].v), tris[o].n)) < NEAR && within(p, tris[o]))
    if (twin && !buried(p.map((q, c) => q + t.n[c] * 0.012), t.n) && !buried(p.map((q, c) => q - t.n[c] * 0.012), t.n.map(q => -q))) found++
  }
  return (100 * found) / LOOKS
}

if (import.meta.main) {
  const root = new URL('..', import.meta.url).pathname, names = [...new Set(Object.values(PLACES).flatMap(m => m.props.map(p => p.name)))].sort(), [mine, of] = (process.env.PART ?? '').split(':').map(Number), found: string[] = []
  if (!of) {
    // Several at once, each with a share of the props.
    const some = Math.max(1, Math.min(6, cpus().length - 4)), all = await Promise.all(Array.from({ length: some }, (_, i) => $`bun ${import.meta.path}`.env({ ...process.env, PART: `${i}:${some}` }).text()))
    for (const row of all.flatMap(t => t.trim().split('\n')).filter(Boolean).sort()) { const [much, what] = row.split('\t'); console.log(`${much.padStart(4)} % ${what}`); found.push(what) }
    await Bun.write(`${root}shared/props/lined.json`, `${JSON.stringify(found.sort(), null, 1)}\n`)
  } else for (const name of names.filter((_, i) => i % of === mine)) for (const s of await shape(root, name)) if (/^(@|tex:)|^plain$/.test(s.name)) { const much = lined(s); if (much >= SOME) console.log(`${much.toFixed(0)}\t${name} ${s.name}`) }
}
