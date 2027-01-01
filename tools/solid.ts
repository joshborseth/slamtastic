/** Compares what one sees with what stops a bullet or a body: `bun tools/solid.ts <map> [looks] [rows]`.
 *  From places one can stand on it looks about at random and says on what the drawn and the solid world disagree by more than 12 cm, and by how much. Leaves, cloth and what moves about are left out. */
import { LINED } from '../shared/props.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { type GameMap, type Prop, type V3 } from '../shared/map.ts'
import { buildMap } from '../shared/mesh.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { shape, type Part } from './bake/shapes.ts'
import { Nav } from '../server/bots/nav.ts'

const root = new URL('..', import.meta.url).pathname

/** Where the page puts a point of a prop: turned about z, then x, then y. */
export function placed(p: Prop) {
  const [tx, tz] = p.tilt ?? [0, 0], cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz), k = [0, 1, 2].map(i => p.size * (p.stretch?.[i] ?? 1))
  const m = [cy * cz + sy * sx * sz, sy * sx * cz - cy * sz, sy * cx, cx * sz, cx * cz, -sx, cy * sx * sz - sy * cz, sy * sz + cy * sx * cz, cy * cx]
  return (x: number, y: number, z: number): V3 => { x *= k[0]; y *= k[1]; z *= k[2]; return [m[0] * x + m[1] * y + m[2] * z + p.at[0], m[3] * x + m[4] * y + m[5] * z + p.at[1], m[6] * x + m[7] * y + m[8] * z + p.at[2]] }
}

/** Everything drawn around the place, as triangles with an owner: the number of a prop, -1 for the map's own solids, -3 for the ground. With `all` leaves, nets and what moves count too. */
export async function drawn(map: GameMap, wide = 14, all = false) {
  const tri: number[] = [], own: number[] = [], mat: number[] = [], both: number[] = [], mats: string[] = [], [x0, z0, x1, z1] = map.bounds, kind = (n: string) => { const i = mats.indexOf(n); return i < 0 ? mats.push(n) - 1 : i }
  let now = 0, twice = 0
  const add = (a: V3, b: V3, c: V3, o: number) => {
    if (Math.max(a[0], b[0], c[0]) < x0 - wide || Math.min(a[0], b[0], c[0]) > x1 + wide || Math.max(a[2], b[2], c[2]) < z0 - wide || Math.min(a[2], b[2], c[2]) > z1 + wide) return
    tri.push(...a, ...b, ...c); own.push(o); mat.push(now); both.push(twice)
  }
  for (const [name, g] of buildMap(map).groups) { now = kind(name); const at = (i: number): V3 => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]; for (let i = 0; i < g.idx.length; i += 3) add(at(g.idx[i]), at(g.idx[i + 1]), at(g.idx[i + 2]), -1) }
  const g = map.ground
  if (g) { const at = (j: number): V3 => [g.x0 + (j % g.nx) * g.step, g.h[j], g.z0 + Math.floor(j / g.nx) * g.step]; for (let k = 0; k < g.nz - 1; k++) for (let i = 0; i < g.nx - 1; i++) { const a = k * g.nx + i; add(at(a), at(a + g.nx), at(a + 1), -3); add(at(a + 1), at(a + g.nx), at(a + g.nx + 1), -3) } }
  const shapes = new Map<string, Part[]>()
  for (const p of map.props) if (!shapes.has(p.name)) shapes.set(p.name, (await shape(root, p.name)).filter(s => all || !s.look.alpha))
  map.props.forEach((p, o) => {
    if (!all && p.move && p.move.kind !== 'bob') return
    // Stretched the other way round, its faces wind the other way.
    const at = placed(p), flip = (p.stretch ?? [1, 1, 1]).reduce((a, b) => a * b, 1) < 0
    for (const s of shapes.get(p.name)!) {
      now = kind(s.name); twice = !/^(@|tex:)/.test(s.name) && s.look.double || /^(@|tex:|plain$)/.test(s.name) && !LINED.has(`${p.name} ${s.name}`) ? 1 : 0
      const pos: V3[] = []; for (let j = 0; j < s.pos.length; j += 3) pos.push(at(s.pos[j], s.pos[j + 1], s.pos[j + 2]))
      for (let i = 0; i < s.idx.length; i += 3) add(pos[s.idx[i]], pos[s.idx[i + (flip ? 2 : 1)]], pos[s.idx[i + (flip ? 1 : 2)]], o)
    }
  })
  return new Soup(Float32Array.from(tri), Int32Array.from(own), Uint8Array.from(mat), mats, Uint8Array.from(both))
}

/** The part of a triangle or polygon on one side of a plane. */
export function cut(p: number[][], ax: number, at: number, keep: 1 | -1) {
  const out: number[][] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = (a[ax] - at) * keep, db = (b[ax] - at) * keep
    if (da >= 0) out.push(a)
    if (da * db < 0) { const t = da / (da - db); out.push(a.map((v, c) => v + (b[c] - v) * t)) }
  }
  return out
}

/** Triangles in a tree of boxes. */
export class Soup {
  readonly order: Uint32Array; private box: number[] = []; private node: number[] = []; owner = -1; mat = 0
  constructor(readonly tri: Float32Array, readonly own: Int32Array, readonly mark: Uint8Array, readonly mats: string[], readonly both = new Uint8Array(own.length)) {
    const n = own.length, mid = new Float32Array(n * 3); this.order = Uint32Array.from({ length: n }, (_, i) => i)
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mid[i * 3 + c] = tri[i * 9 + c] + tri[i * 9 + 3 + c] + tri[i * 9 + 6 + c]
    const build = (a: number, b: number): number => {
      const at = this.node.length / 2, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ml = [1e9, 1e9, 1e9], mh = [-1e9, -1e9, -1e9]
      for (let i = a; i < b; i++) { const t = this.order[i]; for (let c = 0; c < 3; c++) { for (let v = 0; v < 9; v += 3) { const q = tri[t * 9 + v + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q } const m = mid[t * 3 + c]; if (m < ml[c]) ml[c] = m; if (m > mh[c]) mh[c] = m } }
      this.box.push(...lo, ...hi); this.node.push(a, b)
      const ax = [0, 1, 2].reduce((p, c) => (mh[c] - ml[c] > mh[p] - ml[p] ? c : p), 0)
      if (b - a <= 6 || mh[ax] - ml[ax] < 1e-6) return at
      const cut = (ml[ax] + mh[ax]) / 2; let i = a, k = b - 1
      while (i <= k) if (mid[this.order[i] * 3 + ax] < cut) i++; else { const s = this.order[i]; this.order[i] = this.order[k]; this.order[k--] = s }
      if (i === a || i === b) return at
      build(a, i); const right = build(i, b); this.node[at * 2] = -1; this.node[at * 2 + 1] = right
      return at
    }
    build(0, n)
  }
  /** Whether anything drawn reaches into a box. */
  within(lo: ArrayLike<number>, hi: ArrayLike<number>) {
    const { tri, box, node, order } = this, todo = [0]
    while (todo.length) {
      const n = todo.pop()!, q = n * 6; if ([0, 1, 2].some(c => box[q + c] > hi[c] || box[q + 3 + c] < lo[c])) continue
      if (node[n * 2] < 0) { todo.push(node[n * 2 + 1], n + 1); continue }
      for (let i = node[n * 2]; i < node[n * 2 + 1]; i++) {
        const t = order[i] * 9; let p = [0, 3, 6].map(v => [tri[t + v], tri[t + v + 1], tri[t + v + 2]])
        for (let c = 0; c < 3 && p.length; c++) { p = cut(p, c, lo[c], 1); if (p.length) p = cut(p, c, hi[c], -1) }
        if (p.length) return true
      }
    }
    return false
  }
  /** How far a ray goes before it meets something drawn. `owner` says whose that was. With `front` only what the page paints counts: the back of a face that has but one side is not there. */
  cast(o: ArrayLike<number>, d: ArrayLike<number>, max: number, front = false) {
    const { tri, box, node, order } = this, todo = [0]; let best = max; this.owner = -2
    const ix = 1 / (d[0] || 1e-9), iy = 1 / (d[1] || 1e-9), iz = 1 / (d[2] || 1e-9)
    while (todo.length) {
      const n = todo.pop()!, q = n * 6, ax = (box[q] - o[0]) * ix, bx = (box[q + 3] - o[0]) * ix, ay = (box[q + 1] - o[1]) * iy, by = (box[q + 4] - o[1]) * iy, az = (box[q + 2] - o[2]) * iz, bz = (box[q + 5] - o[2]) * iz
      if (Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz), 0) > Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz), best)) continue
      if (node[n * 2] < 0) { todo.push(node[n * 2 + 1], n + 1); continue }
      for (let i = node[n * 2]; i < node[n * 2 + 1]; i++) {
        const t = order[i] * 9, e1x = tri[t + 3] - tri[t], e1y = tri[t + 4] - tri[t + 1], e1z = tri[t + 5] - tri[t + 2], e2x = tri[t + 6] - tri[t], e2y = tri[t + 7] - tri[t + 1], e2z = tri[t + 8] - tri[t + 2]
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-12 || (front && det < 0 && !this.both[order[i]])) continue
        const k = 1 / det, sx = o[0] - tri[t], sy = o[1] - tri[t + 1], sz = o[2] - tri[t + 2], u = (sx * px + sy * py + sz * pz) * k
        if (u < 0 || u > 1) continue
        const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, v = (d[0] * rx + d[1] * ry + d[2] * rz) * k
        if (v < 0 || u + v > 1) continue
        const h = (e2x * rx + e2y * ry + e2z * rz) * k
        if (h > 1e-4 && h < best) { best = h; this.owner = this.own[order[i]]; this.mat = this.mark[order[i]] }
      }
    }
    return best
  }
}

export class Rules {
  private hit
  constructor(readonly core: Core, readonly w: { at: number; count: number }) { this.hit = core.room(L.HitWords) }
  brush = 0
  cast(o: ArrayLike<number>, d: ArrayLike<number>, max: number, skip: number) { this.core.call.slam_cast(this.w.at, this.w.count, o[0], o[1], o[2], d[0], d[1], d[2], max, skip, this.hit.at, 1); this.brush = this.hit.u[L.Hit.brush]; return this.hit.u[L.Hit.hit] ? this.hit.f[L.Hit.t] : max }
}

type Row = { n: number; gap: number; close: number; at: string }
/** Looks about on a map. Shares are of the looks that met something: `through` and `air` everywhere, `near` and `stop` within a step of where one can be. */
export async function compare(core: Core, map: GameMap, looks: number) {
  const nav = new Nav(core, map), rules = new Rules(core, nav.w), soup = await drawn(map)
  let seed = 1234; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const floor: number[] = []; for (let n = 0; n < nav.spots.length / 3; n++) if (nav.reached(n)) floor.push(n)
  const list = map.solids.filter(s => !(s.flags & 256)), [x0, z0, x1, z1] = map.bounds
  const thin = new Map<string, Row>(), air = new Map<string, Row>(), walk = new Map<string, Row>()
  const note = (m: Map<string, Row>, k: string, gap: number, close: boolean, p: number[]) => { const r = m.get(k) ?? { n: 0, gap: 0, close: 0, at: '' }; r.n++; r.gap += Math.min(gap, 5); if (close) { r.close++; if (rnd() < 2 / r.close) r.at = p.map(v => v.toFixed(1)).join(' ') } m.set(k, r) }
  const who = (o: number) => (o === -3 ? 'the ground' : o < 0 ? 'the map itself' : map.props[o].name), what = (b: number) => (b >= 65534 ? 'ground' : `${list[b]?.mat} ${list[b]?.flags & L.SHOT ? 'fit' : 'solid'}`)
  let many = 0, near = 0, seen = 0, body = 0
  const ways: V3[] = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) { const l = Math.hypot(x, y, z); if (l) ways.push([x / l, y / l, z / l]) }
  /** Whether the other world has a surface within 12 cm of a point. */
  const beside = (p: V3, drawn: boolean, skip = L.THIN | L.CLIP) => ways.some(w => { const o = p.map((v, i) => v - w[i] * 0.12), t = drawn ? rules.cast(o, w, 0.24, skip) : soup.cast(o, w, 0.24); return t < 0.24 })
  for (let n = 0; n < looks; n++) {
    const s = floor[Math.floor(rnd() * floor.length)] * 3, tall = n % 3 ? 1.62 : 0.4 + rnd() * 1.2, o = [nav.spots[s] + (rnd() - 0.5) * 0.3, nav.spots[s + 1] + tall, nav.spots[s + 2] + (rnd() - 0.5) * 0.3], yaw = rnd() * 6.2832, pitch = (rnd() - 0.45) * 1.1, d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
    const a = soup.cast(o, d, 60), oa = soup.owner, b = rules.cast(o, d, 60, L.THIN | L.CLIP), ob = rules.brush
    if (a >= 60 && b >= 60) continue
    seen++
    const t = Math.min(a, b), p: V3 = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], in_ = p[0] > x0 - 0.5 && p[0] < x1 + 0.5 && p[2] > z0 - 0.5 && p[2] < z1 + 0.5, m = in_ ? nav.near(p[0], p[1], p[2]) : -1, close = m >= 0 && nav.reached(m) && Math.hypot(nav.spots[m * 3] - p[0], nav.spots[m * 3 + 2] - p[2]) < 1.2 && p[1] - nav.spots[m * 3 + 1] < 2.6
    // What stands in the way of a body, from the knees up.
    if (a < 6 && close && a < rules.cast(o, d, 60, L.SHOT) - 0.12 && p[1] - nav.spots[m * 3 + 1] > 0.35 && p[1] - nav.spots[m * 3 + 1] < 1.8 && !beside(p, true, L.SHOT)) note(walk, oa < 0 ? who(oa) : `${who(oa)} ${map.props[oa].at.map(v => v.toFixed(1)).join(' ')}`, rules.cast(o, d, 60, L.SHOT) - a, close, p)
    // A hand's breadth beside the edge of something is close enough, however far the ray goes on.
    if (Math.abs(a - b) > 0.12 && beside(p, a < b)) continue
    if (a < b - 0.12 && oa !== -2) { many++; if (close) near++; note(thin, who(oa), b - a, close, p) }
    else if (b < a - 0.12) { note(air, `${what(ob)} before ${a >= 60 ? 'sky' : who(oa)}`, a - b, close, p); if (close) body++ }
    
  }
  const all = (m: Map<string, Row>) => [...m.values()].reduce((n, r) => n + r.n, 0)
  return { seen, triangles: soup.own.length, through: many / seen, near: near / seen, air: all(air) / seen, stop: body / seen, thin, walk, stops: air }
}

if (import.meta.main) {
  const id = process.argv[2] ?? 'stormbreak', rows = +(process.argv[4] ?? 24), r = await compare(await Core.load(await Bun.file(`${root}public/slam.wasm`).arrayBuffer()), wholeMap(id), +(process.argv[3] ?? 60000)), part = (v: number, wide = 0) => `${(100 * v).toFixed(wide ? 2 : 1).padStart(wide)} %`
  const show = (title: string, m: Map<string, Row>) => { console.log(title); for (const [k, x] of [...m].sort((a, b) => b[1].n - a[1].n).slice(0, rows)) console.log(`  ${k.padEnd(34)} ${part(x.n / r.seen, 6)}  in reach ${part(x.close / r.seen, 5)}  by ${(x.gap / x.n).toFixed(2)} m  e.g. ${x.at}`) }
  console.log(`${id}: ${r.seen} looks that met something, ${r.triangles} triangles.\n  drawn but shot through ${part(r.through)} (in reach ${part(r.near)}), air that stops shots ${part(r.air)} (in reach ${part(r.stop)})`)
  show('Drawn, and a bullet goes on:', r.thin); show('Drawn between knee and head, and a body goes on:', r.walk); show('Nothing drawn, and a bullet stops:', r.stops)
}
