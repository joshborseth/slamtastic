/** Makes solid what one sees and shoots through: `bun tools/fit.ts <map> [looks]` writes shared/maps/<map>.fits.json.
 *  It looks about from everywhere one can stand or fly, notes in small cubes where it meets something drawn that no solid stands for and where there is only air, and covers the first with boxes that keep out of the second.
 *  The boxes stop bullets, and those that stand in somebody's way stop bodies too. Solids that stand well in front of what is drawn are left to bodies. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { groundAt, solidsOf, type GameMap, type Solid } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { PROPS } from '../shared/props.ts'
import { Nav } from './nav.ts'
import { drawn, Rules } from './solid.ts'

const root = new URL('..', import.meta.url).pathname, id = process.argv[2] ?? 'stormbreak', looks = +(process.argv[3] ?? 1500000), V = 0.125, SKIP = L.THIN | L.CLIP
const full = wholeMap(id), bare: GameMap = { ...full, solids: full.solids.filter(s => !s.made).map(s => (s.was === undefined ? s : { ...s, flags: s.was })) }
const core = await Core.load(await Bun.file(`${root}public/slam.wasm`).arrayBuffer()), nav = new Nav(core, bare), soup = await drawn(bare, 6), floor: number[] = []
for (let n = 0; n < nav.spots.length / 3; n++) if (nav.reached(n)) floor.push(n * 3)
/** What sways, hangs or is laid out on a wall stays free. */
const soft = bare.props.map(p => /plant|hang/.test(PROPS[p.name]?.wind ?? '') || /rug|poster_|staves/.test(p.name))
/** What a surface of a model sounds like. */
const sounds = (name: string) => (name.startsWith('@') ? name.slice(1) : /rock|boulder/.test(name) ? 'cliff' : /bark|wood|plank/.test(name) ? 'timber' : 'painted')

let seed = 77; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
/** Somebody looks from somewhere, somewhere. */
function look(o: number[], d: number[]) {
  const s = floor[Math.floor(rnd() * floor.length)], k = rnd(), yaw = rnd() * 6.2832, pitch = (rnd() + rnd() - 1) * 1.35
  o[0] = nav.spots[s] + (rnd() - 0.5) * 0.4; o[1] = nav.spots[s + 1] + (k < 0.55 ? 1.62 : k < 0.75 ? 0.4 + rnd() * 1.2 : 1.7); o[2] = nav.spots[s + 2] + (rnd() - 0.5) * 0.4
  if (k >= 0.75) o[1] += Math.max(0, Math.min(rnd() * 3.6, soup.cast(o, [0, 1, 0], 4) - 0.3))
  d[0] = Math.sin(yaw) * Math.cos(pitch); d[1] = Math.sin(pitch); d[2] = Math.cos(yaw) * Math.cos(pitch)
}
const o = [0, 0, 0], d = [0, 0, 0]

/** Whether a point lies in a solid or right on it. */
function within(s: Solid, x: number, y: number, z: number, by: number) {
  if (y < s.a[1] - by || y > s.b[1] + by) return false
  const mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[2] + s.b[2]) / 2, hx = (s.b[0] - s.a[0]) / 2 + by, hz = (s.b[2] - s.a[2]) / 2 + by; let dx = x - mx, dz = z - mz
  if (s.kind === 6) return dx * dx + dz * dz < hx * hx
  if (s.kind === 5) { const c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0); [dx, dz] = [dx * c - dz * n, dx * n + dz * c] }
  if (Math.abs(dx) > hx || Math.abs(dz) > hz) return false
  const k = [0, dx + hx, hx - dx, dz + hz, hz - dz][s.kind] ?? 0
  return s.kind === 0 || s.kind > 4 || y - by < s.a[1] + ((s.b[1] - s.a[1]) * k) / (2 * (s.kind < 3 ? hx : hz))
}

// Which solids stand in the air. Floors and slopes people stand on stay as they are.
const list = solidsOf(bare), struck = new Uint32Array(list.length), vain = new Uint32Array(list.length), first = new Rules(core, nav.w), stood = new Set<number>()
for (const s of floor) { const b = first.cast([nav.spots[s], nav.spots[s + 1] + 0.2, nav.spots[s + 2]], [0, -1, 0], 1, SKIP); if (b < 1 && first.brush < list.length) stood.add(first.brush) }
for (let n = 0; n < looks / 4; n++) { look(o, d); const b = first.cast(o, d, 60, SKIP), i = first.brush; if (b < 60 && i < list.length) { struck[i]++; if (soup.cast(o, d, 60) > b + 0.12) vain[i]++ } }
const off = list.filter((s, i) => s.hidden && struck[i] > 12 && vain[i] > struck[i] * 0.25 && !(stood.has(i) && (s.b[1] - s.a[1] < 0.4 || (s.kind > 0 && s.kind < 5)))), gone = new Set(off)
console.log(`${off.length} solids left to bodies: ${[...new Set(off.map(s => s.mat))].map(m => `${off.filter(s => s.mat === m).length} ${m}`).join(', ')}`)
const kept_ = bare.solids.map(s => (gone.has(s) ? { ...s, flags: s.flags | L.THIN } : s)), rules = new Rules(core, core.world({ ...bare, solids: kept_ }))

// Cubes: what is drawn in each, whether a solid stands for it, how often somebody shot through it, and whether one can look through.
const [bx0, bz0, bx1, bz1] = bare.bounds, x0 = bx0 - 4, y0 = -1.6, z0 = bz0 - 4, nx = Math.ceil((bx1 - bx0 + 8) / V), ny = Math.ceil(19 / V), nz = Math.ceil((bz1 - bz0 + 8) / V)
const many = new Uint16Array(nx * ny * nz), free = new Uint8Array(nx * ny * nz), rim = new Map<number, Float32Array>(), kind = new Map<number, number>()
const cube = (x: number, y: number, z: number) => { const i = Math.floor((x - x0) / V), j = Math.floor((y - y0) / V), k = Math.floor((z - z0) / V); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (j * nz + k) * nx + i }
const around = new Map<number, Solid[]>(), square = (x: number, z: number) => Math.floor(x + 500) * 1000 + Math.floor(z + 500)
for (const s of solidsOf({ solids: kept_ } as GameMap)) if (!(s.flags & SKIP)) {
  const r = s.kind === 5 ? Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]) / 2 : 0, mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[2] + s.b[2]) / 2, box = r ? [mx - r, mz - r, mx + r, mz + r] : [s.a[0], s.a[2], s.b[0], s.b[2]]
  for (let x = Math.max(-60, Math.floor(box[0] - 0.1)); x <= Math.min(60, box[2] + 0.1); x++) for (let z = Math.max(-60, Math.floor(box[1] - 0.1)); z <= Math.min(60, box[3] + 0.1); z++) { const k = square(x, z); around.set(k, [...(around.get(k) ?? []), s]) }
}
const FREE = 1, DRAWN = 2, MET = 3
for (let t = 0; t < soup.own.length; t++) {
  const who = soup.own[t], q = t * 9, g = soup.tri
  if (who === -3 || (who >= 0 && soft[who])) continue
  const e = [0, 1, 2].map(c => g[q + 3 + c] - g[q + c]), f = [0, 1, 2].map(c => g[q + 6 + c] - g[q + c]), n = Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(e[0] - f[0], e[1] - f[1], e[2] - f[2])) / 0.055)
  for (let i = 0; i <= n; i++) for (let k = 0; k <= n - i; k++) {
    const u = i / n, v = k / n, x = g[q] + e[0] * u + f[0] * v, y = g[q + 1] + e[1] * u + f[1] * v, z = g[q + 2] + e[2] * u + f[2] * v, c = cube(x, y, z)
    if (c < 0) continue
    if (free[c] !== DRAWN && around.get(square(x, z))?.some(s => within(s, x, y, z, 0.06))) { free[c] = free[c] || MET; continue }
    free[c] = DRAWN
    const r = rim.get(c)
    if (!r) { rim.set(c, Float32Array.of(x, y, z, x, y, z)); kind.set(c, soup.mark[t]); continue }
    if (x < r[0]) r[0] = x; if (y < r[1]) r[1] = y; if (z < r[2]) r[2] = z; if (x > r[3]) r[3] = x; if (y > r[4]) r[4] = y; if (z > r[5]) r[5] = z
  }
}
let bad = 0
for (let n = 0; n < looks; n++) {
  look(o, d)
  const a = soup.cast(o, d, 60), who = soup.owner, b = rules.cast(o, d, 60, SKIP)
  for (let t = 0; t < Math.min(a, 40) - V; t += V * 0.6) { const c = cube(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (c >= 0 && !free[c]) free[c] = FREE }
  if (a >= 60 || a > b - 0.08 || who === -3 || (who >= 0 && soft[who])) continue
  const c = cube(o[0] + d[0] * a, o[1] + d[1] * a, o[2] + d[2] * a)
  if (c < 0) continue
  bad++; if (many[c] < 65000) many[c]++
}
// Next to what somebody shot through, what is drawn counts too.
const need = new Uint8Array(many.length)
for (const c of rim.keys()) { let n = 0; for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) for (const i of [-1, 0, 1]) n += many[c + (j * nz + k) * nx + i] ?? 0; if (n) need[c] = 1 }
console.log(`${((100 * bad) / looks).toFixed(1)} % of ${looks} looks met something that is not solid; ${rim.size} cubes, ${need.reduce((a, b) => a + b, 0)} of them seen`)

// Boxes, from where it matters most.
const done = new Uint8Array(many.length), size = [nx, ny, nz], boxes: { hits: number; mat: string; r: number[] }[] = [], beside = [1, -1, nx, -nx, nx * nz, -nx * nz]
const NEAR = +(process.env.NEAR ?? 0.8), AIR = +(process.env.AIR ?? 0.12)
const slab = (q: number[], ax: number, at: number) => {
  let want = 0, air = 0, all = 0; const lo = q.slice(0, 3), hi = q.slice(3); lo[ax] = hi[ax] = at
  for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) for (let i = lo[0]; i <= hi[0]; i++) { const c = (j * nz + k) * nx + i; all++; if (free[c] === DRAWN) { if (need[c] && !done[c]) want++ } else if (free[c] === FREE) air += beside.some(b => free[c + b] === DRAWN) ? NEAR : 1 }
  return { want, air, all }
}
for (const c of [...rim.keys()].filter(c => need[c]).sort((a, b) => many[b] - many[a])) {
  if (done[c]) continue
  const i = c % nx, k = Math.floor(c / nx) % nz, j = Math.floor(c / nx / nz), q = [i, j, k, i, j, k]
  for (;;) {
    let best = 0, side = -1
    for (let s = 0; s < 6; s++) {
      const ax = s % 3, at = s < 3 ? q[ax] - 1 : q[ax + 3] + 1
      if (at < 0 || at >= size[ax]) continue
      const { want, air, all } = slab(q, ax, at)
      if (air > all * AIR || want < Math.max(1, all * 0.2)) continue
      if (want > best) { best = want; side = s }
    }
    if (side < 0) break
    q[side] += side < 3 ? -1 : 1
  }
  const r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], mats = new Map<number, number>(); let hits = 0
  for (let j = q[1]; j <= q[4]; j++) for (let k = q[2]; k <= q[5]; k++) for (let i = q[0]; i <= q[3]; i++) {
    const e = (j * nz + k) * nx + i, m = rim.get(e)
    if (!m) continue
    for (let x = 0; x < 3; x++) { r[x] = Math.min(r[x], m[x]); r[x + 3] = Math.max(r[x + 3], m[x + 3]) }
    mats.set(kind.get(e)!, (mats.get(kind.get(e)!) ?? 0) + 1); if (!done[e]) hits += many[e]; done[e] = 1
  }
  // Seen from one side only it is still as thick as a board.
  for (let x = 0; x < 3; x++) if (r[x + 3] - r[x] < 0.04) { r[x] -= 0.01; r[x + 3] = r[x] + 0.04 }
  boxes.push({ hits, mat: sounds(soup.mats[[...mats].sort((a, b) => b[1] - a[1])[0][0]]), r })
}
boxes.sort((a, b) => b.hits - a.hits)
const total = boxes.reduce((n, b) => n + b.hits, 0); for (const at of [500, 1000, 2000, 3000, 4000, 6000, 9000]) console.log(at, ((100 * boxes.slice(0, at).reduce((n, b) => n + b.hits, 0)) / total).toFixed(1))
const most = +(process.argv[4] ?? 5500), kept = boxes.slice(0, most).filter(b => b.hits), sum = (l: typeof boxes) => l.reduce((n, b) => n + b.hits, 0)
console.log(`${boxes.length} boxes, ${kept.length} kept, which stop ${((100 * sum(kept)) / sum(boxes)).toFixed(1)} % of those looks`)
// Posts, rocks and beams somebody on foot would walk into stop bodies as well. Low, small and overhead things do not, nor what already lies in a solid.
// Nor does what stands by a rope: people hang below it, and have to get on and off.
const ropes = (bare.zips ?? []).flatMap(({ a, b }) => Array.from({ length: 60 }, (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / 59)))
const solid = solidsOf(bare), blocks = kept.filter(({ mat, r: [ax, ay, az, bx, by, bz] }) => {
  if (ropes.some(([x, y, z]) => x > ax - 1 && x < bx + 1 && z > az - 1 && z < bz + 1 && y - 3 < by && y + 0.3 > ay)) return false
  if (mat !== 'cliff' && by - ay < 0.35 && (bx - ax) * (bz - az) < 0.1) return false
  // A cone or a table leg gives way.
  if (mat !== 'cliff' && by - ay < 0.75 && (bx - ax) * (bz - az) < 0.05) return false
  const mx = (ax + bx) / 2, mz = (az + bz) / 2
  // Nobody may come into play inside one.
  if (bare.spots.some(({ kind, at: [x, y, z] }) => (kind === 1 || kind === 6 || kind === 8) && x > ax - 0.6 && x < bx + 0.6 && z > az - 0.6 && z < bz + 0.6 && by > y && ay < y + 1.9)) return false
  if (!floor.some(s => { const x = nav.spots[s], y = nav.spots[s + 1], z = nav.spots[s + 2]; return x > ax - 0.7 && x < bx + 0.7 && z > az - 0.7 && z < bz + 0.7 && by > y + 0.5 && ay < y + (mat === 'cliff' ? 2.2 : 1.3) })) return false
  const near = solid.filter(s => { const r = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]) / 2 + 0.2; return Math.abs((s.a[0] + s.b[0]) / 2 - mx) < r + (bx - ax) / 2 && Math.abs((s.a[2] + s.b[2]) / 2 - mz) < r + (bz - az) / 2 })
  // Steps drawn a little above the slope people walk on are not in anybody's way.
  if (near.some(s => { if (s.kind < 1 || s.kind > 4 || ax > s.b[0] || bx < s.a[0] || az > s.b[2] || bz < s.a[2]) return false; const x = s.kind === 1 ? Math.min(bx, s.b[0]) : s.kind === 2 ? Math.max(ax, s.a[0]) : mx, z = s.kind === 3 ? Math.min(bz, s.b[2]) : s.kind === 4 ? Math.max(az, s.a[2]) : mz; return within(s, x, by - 0.4, z, 0.02) })) return false
  // A beam that hangs over stairs, lower than a head, would pin whoever is carried up into it.
  const over = (v: number, lo: number, hi: number) => Math.min(hi - 0.05, Math.max(lo + 0.05, v))
  if (near.some(s => { if (s.kind < 1 || s.kind > 4 || ax > s.b[0] + 0.4 || bx < s.a[0] - 0.4 || az > s.b[2] + 0.4 || bz < s.a[2] - 0.4) return false; let y = s.b[1]; while (y > s.a[1] && !within(s, over(mx, s.a[0], s.b[0]), y, over(mz, s.a[2], s.b[2]), 0.02)) y -= 0.05; return ay > y + 0.4 && ay < y + 1.9 })) return false
  let out = 0
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 5; k++) { const x = ax + ((bx - ax) * (i + 0.5)) / 5, y = ay + ((by - ay) * (j + 0.5)) / 5, z = az + ((bz - az) * (k + 0.5)) / 5; if (!near.some(s => within(s, x, y, z, 0.1)) && y > (bare.ground ? groundAt(bare.ground, x, z)?.y ?? -9 : -9)) out++ }
  return out > 25
})
console.log(`${blocks.length} of them stop bodies too`)
const mats = [...new Set(kept.map(b => b.mat))], cm = (v: number) => Math.round(v * 100), rows = (l: typeof boxes) => l.map(b => JSON.stringify([mats.indexOf(b.mat), ...b.r.map(cm)])).join(',\n'), of = (s: Solid) => [...s.a, ...s.b].map(cm)
await Bun.write(`${root}shared/maps/${id}.fits.json`, `{"mats":${JSON.stringify(mats)},\n"thin":[${off.map(s => JSON.stringify(of(s))).join(',\n')}],\n"posts":[\n${rows(blocks)}],\n"boxes":[\n${rows(kept.filter(b => !blocks.includes(b)))}]}\n`)
