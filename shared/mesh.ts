/** Turns a map's solids into triangles, and gives everything that stands still its own patch of the light map. */
import { GHOST, groundAt, type GameMap, type Ground, type Prop, type Solid, type V3 } from './map.ts'
import { CLIP } from './layout.ts'
import { PROPS } from './props.ts'

/** How many metres one repeat of each material covers, and how much light it throws back, per channel. `emit` is light of its own, `ground` that it can be a layer of uneven ground. */
export const MATERIALS: Record<string, { tile: number; albedo: V3; gain?: number; ground?: boolean; emit?: V3 }> = {
  concrete: { tile: 3, albedo: [0.36, 0.36, 0.36] }, floor: { tile: 3, albedo: [0.22, 0.22, 0.22], gain: 1.9 }, slab: { tile: 4, albedo: [0.17, 0.16, 0.145], gain: 2.9 },
  asphalt: { tile: 4, albedo: [0.2, 0.2, 0.185], gain: 1.5 }, brick: { tile: 2.2, albedo: [0.3, 0.2, 0.15] }, redbrick: { tile: 1.9, albedo: [0.2, 0.12, 0.1] },
  container: { tile: 2.6, albedo: [0.36, 0.36, 0.36] }, corrugated: { tile: 2.4, albedo: [0.36, 0.36, 0.36] }, plate: { tile: 2.4, albedo: [0.12, 0.1, 0.08] },
  tread: { tile: 1.1, albedo: [0.36, 0.36, 0.36] }, painted: { tile: 2, albedo: [0.36, 0.36, 0.36] }, rust: { tile: 2, albedo: [0.3, 0.12, 0.07] }, worn: { tile: 2, albedo: [0.36, 0.36, 0.36] },
  planks: { tile: 1.8, albedo: [0.2, 0.15, 0.115], gain: 1.8 }, plaster: { tile: 3, albedo: [0.36, 0.36, 0.36] }, shutter: { tile: 1.8, albedo: [0.25, 0.28, 0.3] },
  // Stormbreak: warm masonry, timber, clay and lime.
  fort: { tile: 2.6, albedo: [0.49, 0.413, 0.302] }, ashlar: { tile: 2.4, albedo: [0.505, 0.432, 0.327] }, sandstone: { tile: 2.5, albedo: [0.548, 0.482, 0.364] },
  cobble: { tile: 2.2, albedo: [0.408, 0.362, 0.299] }, flag: { tile: 3, albedo: [0.273, 0.242, 0.168] }, timber: { tile: 2.1, albedo: [0.36, 0.36, 0.36] }, peeling: { tile: 2.4, albedo: [0.18, 0.154, 0.124], gain: 1.2 },
  rooftile: { tile: 4.4, albedo: [0.31, 0.087, 0.027] }, thatch: { tile: 3, albedo: [0.27, 0.19, 0.115] }, whitewash: { tile: 3, albedo: [0.35, 0.35, 0.33], gain: 1 }, cliff: { tile: 4, albedo: [0.386, 0.307, 0.21] }, canvas: { tile: 1, albedo: [0.36, 0.36, 0.36] },
  glass: { tile: 1, albedo: [0.04, 0.05, 0.06] }, glow: { tile: 1, albedo: [0.5, 0.2, 0.05], emit: [9, 2.6, 0.5] }, none: { tile: 1, albedo: [0.2, 0.2, 0.2] },
  // Shines in the colour it is painted. Bare metal, coloured by its paint: bronze, brass, bright steel.
  lamp: { tile: 1, albedo: [0.5, 0.5, 0.5], emit: [5, 5, 5] }, metal: { tile: 2, albedo: [0.6, 0.6, 0.6] }, molten: { tile: 2, albedo: [0.5, 0.2, 0.05], emit: [15, 8, 3] },
  // The yards: glazed tiles, heaps of ore and coal, concrete cast between boards.
  tiles: { tile: 1.6, albedo: [0.62, 0.58, 0.49], gain: 1 }, ore: { tile: 5, albedo: [0.36, 0.36, 0.36] }, slabwall: { tile: 3, albedo: [0.36, 0.36, 0.36] },
  // Halden: grey stone, larch, round logs, chequered tiles, parquet.
  granite: { tile: 2.6, albedo: [0.278, 0.296, 0.319] }, larch: { tile: 2, albedo: [0.331, 0.135, 0.058] }, logs: { tile: 2, albedo: [0.36, 0.36, 0.36] }, checker: { tile: 3.2, albedo: [0.41, 0.406, 0.394] }, parquet: { tile: 2, albedo: [0.366, 0.202, 0.079] },
  // Medina: lime plaster flaking off clay walls, blue wash, square clay tiles, small star tiles.
  stucco: { tile: 3.2, albedo: [0.615, 0.422, 0.226], gain: 1 }, bluewash: { tile: 3, albedo: [0.161, 0.348, 0.459] }, patio: { tile: 1.9, albedo: [0.488, 0.229, 0.104] }, zellij: { tile: 1.5, albedo: [0.396, 0.375, 0.335] },
  // The cushions in the teahouse, in the colour they are painted.
  leather: { tile: 1, albedo: [0.36, 0.36, 0.36] },
  // Ground: layers of uneven ground, and good on solids too.
  sand: { tile: 3.2, albedo: [0.66, 0.44, 0.2], ground: true }, dunes: { tile: 3.6, albedo: [0.72, 0.51, 0.24], ground: true }, grass: { tile: 2.6, albedo: [0.22, 0.24, 0.062], ground: true },
  turf: { tile: 4, albedo: [0.18, 0.22, 0.05], ground: true }, dirt: { tile: 3, albedo: [0.39, 0.2, 0.086], ground: true }, mud: { tile: 3, albedo: [0.167, 0.088, 0.046], ground: true },
  cobbles: { tile: 2.4, albedo: [0.35, 0.3, 0.25], ground: true }, flags: { tile: 3, albedo: [0.366, 0.255, 0.178], ground: true }, gravel: { tile: 2.2, albedo: [0.41, 0.32, 0.21], ground: true },
  rocks: { tile: 5, albedo: [0.28, 0.22, 0.13], ground: true }, snow: { tile: 3.4, albedo: [0.74, 0.77, 0.82], ground: true }, ash: { tile: 4, albedo: [0.15, 0.13, 0.08], ground: true }, trodden: { tile: 2.6, albedo: [0.577, 0.619, 0.672], ground: true },
}
/** What is known about a material. Names that only say what something sounds like are drawn as concrete. */
export const about = (name: string) => MATERIALS[name] ?? MATERIALS.concrete
/** The picture of which way each spot of a surface leans. WebP would keep that only half as fine. */
export const slopes = (name: string) => `/tex/${name}_nor.avif`
export const LIGHT_WIDTH = 2048
/** The first word of a .light file: another shape of the file gets another word. */
export const LIGHT_MARK = 0x354d4c53
/** What the light of a prop is found by: what it is and where it stands. Its number would not do, as every prop put in or taken out moves those after it, and they would wear their neighbour's light. */
export const propKey = (p: Prop) => sum([...[...p.name].map(c => c.charCodeAt(0)), ...p.at, p.yaw, p.size])
const DENSITY = 7

/** A patch of the light map. `kind` says what it lies on: a flat face, the side of a cylinder, the ground or a prop. */
export type Patch = { x: number; y: number; w: number; h: number } & (
  /** A corner in the world, and what one texel to the right and one down add to it. */
  | { kind: 'flat'; o: V3; du: V3; dv: V3; n: V3 }
  | { kind: 'round'; mid: V3; r: number; tall: number }
  | { kind: 'ground'; ground: Ground }
  | { kind: 'prop'; prop: number }
)
export type Group = { pos: number[]; nor: number[]; uv: number[]; uv2: number[]; col: number[]; face: number[]; idx: number[] }
export type MapMesh = {
  groups: Map<string, Group>; patches: Patch[]; height: number
  /** The patch of the ground, and of each baked prop by its place in the map's list. */
  ground?: Patch; props: Map<number, Patch>
  /** Changes when anything with a patch moves: light baked for another number belongs to another map. */
  key: number
}

/** Where light and props lie, without the triangles. */
export type Patches = Omit<MapMesh, 'groups'>

const srgb = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const linear = (hex: number): V3 => [srgb(((hex >> 16) & 255) / 255), srgb(((hex >> 8) & 255) / 255), srgb((hex & 255) / 255)]
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

type Face = { s: Solid; index: number; o: V3; u: V3; v: V3; n: V3; w: number; h: number; tri?: 0 | 1 | 2; disc?: boolean; round?: boolean; patch?: Patch }

function facesOf(s: Solid, index: number): Face[] {
  const [x0, y0, z0] = s.a, [x1, y1, z1] = s.b
  const w = x1 - x0, h = y1 - y0, d = z1 - z0
  // u runs right and v runs up as seen from outside, so every face winds the same way.
  const f = (o: V3, u: V3, v: V3, n: V3, fw: number, fh: number, tri?: 1 | 2): Face => ({ s, index, o, u, v, n, w: fw, h: fh, tri })
  if (s.kind === 6) {
    const r = w / 2, x = x0 + r, z = (z0 + z1) / 2
    return [
      { ...f([x, y0, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], Math.PI * 2 * r, h), round: true },
      { ...f([x - r, y1, z + r], [1, 0, 0], [0, 0, -1], [0, 1, 0], w, w), disc: true }, { ...f([x - r, y0, z - r], [1, 0, 0], [0, 0, 1], [0, -1, 0], w, w), disc: true },
    ]
  }
  const left = f([x0, y0, z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], d, h), right = f([x1, y0, z1], [0, 0, -1], [0, 1, 0], [1, 0, 0], d, h)
  const front = f([x0, y0, z1], [1, 0, 0], [0, 1, 0], [0, 0, 1], w, h), back = f([x1, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, -1], w, h)
  const top = f([x0, y1, z1], [1, 0, 0], [0, 0, -1], [0, 1, 0], w, d), bottom = f([x0, y0, z0], [1, 0, 0], [0, 0, 1], [0, -1, 0], w, d)
  if (s.kind === 0 || s.kind === 5) return [left, right, front, back, top, bottom]
  const run = s.kind < 3 ? w : d, len = Math.hypot(run, h), up = h / len, on = run / len
  if (s.kind === 1) return [right, { ...front, tri: 1 }, { ...back, tri: 2 }, f([x0, y0, z1], [on, up, 0], [0, 0, -1], [-up, on, 0], len, d), bottom]
  if (s.kind === 2) return [left, { ...front, tri: 2 }, { ...back, tri: 1 }, f([x0, y1, z1], [on, -up, 0], [0, 0, -1], [up, on, 0], len, d), bottom]
  if (s.kind === 3) return [front, { ...left, tri: 1 }, { ...right, tri: 2 }, f([x0, y0, z0], [0, up, on], [1, 0, 0], [0, on, -up], len, w), bottom]
  return [back, { ...left, tri: 2 }, { ...right, tri: 1 }, f([x0, y1, z0], [0, -up, on], [1, 0, 0], [0, on, up], len, w), bottom]
}

/** Turns a point or a direction the way a solid is turned. */
const spun = (s: Solid) => {
  if (s.kind !== 5 || !s.yaw) return null
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[2] + s.b[2]) / 2
  return { dir: (v: V3): V3 => [v[0] * c + v[2] * n, v[1], v[2] * c - v[0] * n], at: (p: V3): V3 => { const x = p[0] - mx, z = p[2] - mz; return [mx + x * c + z * n, p[1], mz + z * c - x * n] } }
}

const holds = (s: Solid, p: V3) => s.kind === 0 && p[0] > s.a[0] && p[0] < s.b[0] && p[1] > s.a[1] && p[1] < s.b[1] && p[2] > s.a[2] && p[2] < s.b[2]

type Finder = (lo: V3, hi: V3, not: Solid) => Solid[]
/** Finds the blocks that touch a box. They are kept by squares of four metres, so that nobody has to ask all of them. */
function finder(solids: Solid[]): Finder {
  const CELL = 4, cells = new Map<number, number[]>(), asked = new Int32Array(solids.length), at = (x: number, z: number) => x * 4096 + z; let round = 0
  solids.forEach((s, i) => { if (s.kind === 0) for (let x = Math.floor(s.a[0] / CELL); x <= Math.floor(s.b[0] / CELL); x++) for (let z = Math.floor(s.a[2] / CELL); z <= Math.floor(s.b[2] / CELL); z++) { const k = at(x, z), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]) } })
  return (lo, hi, not) => {
    const out: Solid[] = []; round++
    for (let x = Math.floor(lo[0] / CELL); x <= Math.floor(hi[0] / CELL); x++) for (let z = Math.floor(lo[2] / CELL); z <= Math.floor(hi[2] / CELL); z++) for (const i of cells.get(at(x, z)) ?? []) {
      const s = solids[i]; if (asked[i] === round) continue
      asked[i] = round; if (s !== not && s.a[0] < hi[0] && s.b[0] > lo[0] && s.a[1] < hi[1] && s.b[1] > lo[1] && s.a[2] < hi[2] && s.b[2] > lo[2]) out.push(s)
    }
    return out
  }
}

/** Whether something else covers the whole face. */
function covered(f: Face, find: Finder, ground?: Ground) {
  if (f.n[1] === -1) {
    if (!ground) { if (f.o[1] <= 0) return true }
    else if ([[0.03, 0.03], [0.97, 0.03], [0.5, 0.5], [0.03, 0.97], [0.97, 0.97]].every(([a, b]) => (groundAt(ground, f.o[0] + f.w * a, f.o[2] + f.h * b)?.y ?? -99) > f.o[1] - 0.01)) return true
  }
  if (f.s.kind > 4) return false
  const lo: V3 = [0, 0, 0], hi: V3 = [0, 0, 0], end = add(add(f.o, f.u, f.w), f.v, f.h)
  for (let i = 0; i < 3; i++) { lo[i] = Math.min(f.o[i], end[i]) - 0.02; hi[i] = Math.max(f.o[i], end[i]) + 0.02 }
  const near = find(lo, hi, f.s)
  if (!near.length) return false
  // Close enough together that no gap between two pieces of trim slips through.
  const steps = (l: number) => Math.max(5, Math.min(90, Math.ceil(l / 0.11))), na = steps(f.w), nc = steps(f.h)
  const along = (i: number) => f.w * (0.02 + (0.96 * i) / (na - 1)), up = (k: number) => f.h * (0.02 + (0.96 * k) / (nc - 1))
  const iu = f.u.findIndex(v => v), iv = f.v.findIndex(v => v)
  if (f.u.filter(v => v).length > 1 || f.v.filter(v => v).length > 1) {
    for (let i = 0; i < na; i++) for (let k = 0; k < nc; k++) { const p = add(add(add(f.o, f.u, along(i)), f.v, up(k)), f.n, 0.012); if (!near.some(s => holds(s, p))) return false }
    return true
  }
  // A face that is square to the world: what each neighbour hides of it is a rectangle, so whole rows are ticked off at once.
  const flat = 3 - iu - iv, deep = f.o[flat] + f.n[flat] * 0.012, seen = new Uint8Array(na * nc); let left = na * nc
  const span = (n: number, at: (i: number) => number, a: number, b: number) => { let from = 0; while (from < n && !(at(from) > a && at(from) < b)) from++; let to = from; while (to < n && at(to) > a && at(to) < b) to++; return [from, to] }
  for (const s of near) {
    if (!(deep > s.a[flat] && deep < s.b[flat])) continue
    const [i0, i1] = span(na, i => f.o[iu] + f.u[iu] * along(i), s.a[iu], s.b[iu]), [k0, k1] = span(nc, k => f.o[iv] + f.v[iv] * up(k), s.a[iv], s.b[iv])
    for (let i = i0; i < i1; i++) for (let k = k0; k < k1; k++) if (!seen[i * nc + k]) { seen[i * nc + k] = 1; if (!--left) return true }
  }
  return false
}

type Swell = Map<Solid, { a: V3; b: V3 }>
/** Two walls in one plane with different paint flicker against each other as one walks. The later one, and trim before any wall, is drawn a few millimetres thicker on that side. Only the picture knows: neither the light nor the rules do. */
function apart(shown: Solid[], find: Finder): Swell {
  const out: Swell = new Map(), rank = new Map(shown.map((s, i) => [s, i + (s.flags & GHOST ? shown.length : 0)])), PLANE = 0.0025, STEP = 0.005
  for (const s of [...shown].sort((p, q) => rank.get(p)! - rank.get(q)!)) {
    const near = s.kind === 0 ? find([s.a[0] - 0.02, s.a[1] - 0.02, s.a[2] - 0.02], [s.b[0] + 0.02, s.b[1] + 0.02, s.b[2] + 0.02], s) : []
    for (const t of near) if ((t.mat !== s.mat || t.tint !== s.tint) && rank.get(t)! < rank.get(s)!) for (let i = 0; i < 3; i++) {
      const u = (i + 1) % 3, v = (i + 2) % 3, u0 = Math.max(s.a[u], t.a[u]), v0 = Math.max(s.a[v], t.a[v]), wide = Math.min(s.b[u], t.b[u]) - u0, tall = Math.min(s.b[v], t.b[v]) - v0
      if (wide < 0.008 || tall < 0.008) continue
      for (const side of ['a', 'b'] as const) if (Math.abs(s[side][i] - t[side][i]) < PLANE) {
        // Most such places are shut away behind a third block.
        const p: V3 = [0, 0, 0]; p[i] = s[side][i] + (side === 'a' ? -0.012 : 0.012)
        if (![[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([x, y]) => { p[u] = u0 + wide * x; p[v] = v0 + tall * y; return !near.some(o => o !== t && holds(o, p)) })) continue
        const mine = out.get(s) ?? { a: [0, 0, 0], b: [0, 0, 0] }; mine[side][i] = Math.max(mine[side][i], Math.min(2 * STEP, (out.get(t)?.[side][i] ?? 0) + STEP)); out.set(s, mine)
      }
    }
  }
  return out
}

const sizeOf = (p: Prop) => p.size * (p.stretch ? Math.cbrt(p.stretch[0] * p.stretch[1] * p.stretch[2]) : 1)

export function buildMap(map: GameMap): MapMesh {
  const shown = map.solids.map((s, i) => [s, i] as const).filter(([s]) => !s.hidden && !(s.flags & CLIP))
  const find = finder(shown.map(([s]) => s))
  const faces = shown.flatMap(([s, i]) => facesOf(s, i)).filter(f => f.w > 0.001 && f.h > 0.001 && !covered(f, find, map.ground))

  const [bx0, bz0, bx1, bz1] = map.bounds
  const away = (x0: number, z0: number, x1: number, z1: number) => x1 < bx0 - 3 || x0 > bx1 + 3 || z1 < bz0 - 8 || z0 > bz1 + 3
  type Job = { w: number; h: number; put(x: number, y: number, w: number, h: number): Patch }
  const jobs: Job[] = faces.map(f => {
    const big = Math.max(f.w, f.h), out = away(f.s.a[0], f.s.a[2], f.s.b[0], f.s.b[2])
    const k = out || big > 80 ? 0.6 : big < 0.4 ? 3 : DENSITY
    return {
      w: Math.min(LIGHT_WIDTH - 2, Math.max(2, Math.ceil(f.w * k))), h: Math.max(2, Math.ceil(f.h * k)),
      put(x, y, w, h) {
        if (f.round) return (f.patch = { x, y, w, h, kind: 'round', mid: f.o, r: f.w / Math.PI / 2, tall: f.h })
        // Texel centres cover the face from edge to edge, so nothing has to be guessed at its rim.
        const su = f.w / (w - 1), sv = f.h / (h - 1), t = spun(f.s), u = t ? t.dir(f.u) : f.u, v = t ? t.dir(f.v) : f.v
        return (f.patch = { x, y, w, h, kind: 'flat', o: t ? t.at(f.o) : f.o, du: [u[0] * su, u[1] * su, u[2] * su], dv: [v[0] * sv, v[1] * sv, v[2] * sv], n: t ? t.dir(f.n) : f.n })
      },
    }
  })
  let ground: Patch | undefined
  const props = new Map<number, Patch>(), g = map.ground
  if (g) {
    const wide = (g.nx - 1) * g.step, deep = (g.nz - 1) * g.step, k = Math.min(5, (LIGHT_WIDTH - 2) / wide)
    jobs.push({ w: Math.ceil(wide * k), h: Math.ceil(deep * k), put: (x, y, w, h) => (ground = { x, y, w, h, kind: 'ground', ground: g }) })
  }
  map.props.forEach((p, i) => {
    const side = PROPS[p.name]?.light
    if (!p.baked || !side) return
    const k = away(p.at[0] - 1, p.at[2] - 1, p.at[0] + 1, p.at[2] + 1) ? 0.4 : 1, s = Math.max(8, Math.min(1024, Math.round(side * sizeOf(p) * k)))
    jobs.push({ w: s, h: s, put(x, y, w, h) { const patch: Patch = { x, y, w, h, kind: 'prop', prop: i }; props.set(i, patch); return patch } })
  })
  jobs.sort((a, b) => b.h - a.h || b.w - a.w)
  const patches: Patch[] = []
  let x = 0, y = 0, row = 0
  for (const j of jobs) {
    if (x + j.w + 2 > LIGHT_WIDTH) { x = 0; y += row; row = 0 }
    patches.push(j.put(x + 1, y + 1, j.w, j.h))
    x += j.w + 2
    row = Math.max(row, j.h + 2)
  }
  const height = Math.ceil((y + row) / 4) * 4

  const groups = new Map<string, Group>(), thicker = apart(shown.map(([s]) => s), find)
  for (const f of faces) {
    let g = groups.get(f.s.mat)
    if (!g) groups.set(f.s.mat, (g = { pos: [], nor: [], uv: [], uv2: [], col: [], face: [], idx: [] }))
    if (f.round) barrel(g, f, height)
    else emit(g, f, height, thicker.get(f.s))
  }
  return { groups, patches, height, ground, props, key: keyOf(patches, map) }
}

/** One number out of everything that decides where light goes. */
function keyOf(patches: Patch[], map: GameMap) {
  const all: number[] = []
  const eat = (v: number) => all.push(v)
  for (const p of patches) {
    eat(p.x); eat(p.y); eat(p.w); eat(p.h)
    if (p.kind === 'flat') { p.o.forEach(eat); p.n.forEach(eat) }
    if (p.kind === 'prop') { const q = map.props[p.prop]; q.at.forEach(eat); eat(q.yaw); eat(q.size) }
  }
  return sum(all)
}
function sum(all: number[]) { let h = 0x811c9dc5; for (const v of all) h = Math.imul(h ^ (Math.round(v * 50) | 0), 0x01000193); return h >>> 0 }

const wearOf = (f: Face) => 0.93 + 0.14 * Math.abs((Math.sin(f.index * 12.9898) * 43758.5453) % 1)

function emit(g: Group, f: Face, height: number, more?: { a: V3; b: V3 }) {
  const tile = about(f.s.mat).tile, p = f.patch!, turn = spun(f.s)
  const c = linear(f.s.tint), wear = wearOf(f)
  const soft = f.s.kind === 0 || f.s.kind === 5 ? Math.min(f.s.soft, f.w / 3, f.h / 3) : 0
  const flat = Math.abs(f.n[1]) > 0.5
  const put = (a: number, b: number, sink: number, n: V3) => {
    const q = add(add(add(f.o, f.u, a), f.v, b), f.n, -sink), r = turn ? turn.at(q) : more ? q.map((c, i) => { const t = (c - f.s.a[i]) / (f.s.b[i] - f.s.a[i]); return c + more.b[i] * t - more.a[i] * (1 - t) }) : q, m = turn ? turn.dir(n) : n
    g.pos.push(r[0], r[1], r[2]); g.nor.push(m[0], m[1], m[2])
    if (flat) g.uv.push((f.n[2] ? q[0] : f.n[0] ? q[2] : q[0]) / tile, (f.n[0] ? q[0] : q[2]) / tile)
    else g.uv.push((f.n[0] ? q[2] * -f.n[0] : q[0] * f.n[2]) / tile, q[1] / tile)
    g.uv2.push((p.x + 0.5 + (a / f.w) * (p.w - 1)) / LIGHT_WIDTH, (p.y + 0.5 + (b / f.h) * (p.h - 1)) / height)
    g.col.push(c[0] * wear, c[1] * wear, c[2] * wear)
    g.face.push(a, b, f.w, flat ? 0 : f.h)
    return g.pos.length / 3 - 1
  }
  if (f.disc) {
    const r = f.w / 2, k = Math.min(f.s.soft, r / 3), n = sides(r), mid = put(r, r, 0, f.n)
    const rim = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return put(r + Math.cos(a) * (r - k), r + Math.sin(a) * (r - k), 0, f.n) })
    for (let i = 0; i < n; i++) g.idx.push(mid, rim[i], rim[(i + 1) % n])
    return
  }
  if (f.tri) {
    const [a, b, d] = f.tri === 1 ? [put(0, 0, 0, f.n), put(f.w, 0, 0, f.n), put(f.w, f.h, 0, f.n)] : [put(0, 0, 0, f.n), put(f.w, 0, 0, f.n), put(0, f.h, 0, f.n)]
    g.idx.push(a, b, d)
    return
  }
  const quad = (a: number, b: number, d: number, e: number) => g.idx.push(a, b, d, a, d, e)
  if (!soft) { quad(put(0, 0, 0, f.n), put(f.w, 0, 0, f.n), put(f.w, f.h, 0, f.n), put(0, f.h, 0, f.n)); return }
  // A rounded edge: each face brings the half of the bevel on its own side, with normals that lean outward.
  const k = soft * 0.42, r = Math.SQRT1_2
  const lean = (u: number, v: number): V3 => {
    const m: V3 = [f.n[0] + f.u[0] * u + f.v[0] * v, f.n[1] + f.u[1] * u + f.v[1] * v, f.n[2] + f.u[2] * u + f.v[2] * v]
    const l = Math.hypot(...m)
    return [m[0] / l, m[1] / l, m[2] / l]
  }
  const s = soft, w = f.w, h = f.h
  const inner = [put(s, s, 0, f.n), put(w - s, s, 0, f.n), put(w - s, h - s, 0, f.n), put(s, h - s, 0, f.n)]
  quad(inner[0], inner[1], inner[2], inner[3])
  const e = s * (1 - r)
  const outer = [put(e, e, k, lean(-1, -1)), put(w - e, e, k, lean(1, -1)), put(w - e, h - e, k, lean(1, 1)), put(e, h - e, k, lean(-1, 1))]
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(outer[i], outer[j], inner[j], inner[i]) }
}

const sides = (r: number) => Math.max(8, Math.min(40, Math.round((r * Math.PI * 2) / 0.16)))

/** The side of a cylinder, with a rounded rim above and below if it has soft edges. */
function barrel(g: Group, f: Face, height: number) {
  const r = f.w / Math.PI / 2, n = sides(r), p = f.patch!, tile = about(f.s.mat).tile, c = linear(f.s.tint), wear = wearOf(f), k = Math.min(f.s.soft, r / 3, f.h / 3)
  // Whole repeats, so the picture meets itself.
  const round = Math.max(1, Math.round(f.w / tile)), first = g.pos.length / 3
  const rows = k ? [[0, r - k, -0.7], [k, r, 0], [f.h - k, r, 0], [f.h, r - k, 0.7]] : [[0, r, 0], [f.h, r, 0]]
  for (const [y, out, up] of rows) for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, s = Math.sin(a), t = Math.cos(a), l = Math.hypot(1, up)
    g.pos.push(f.o[0] + s * out, f.o[1] + y, f.o[2] + t * out); g.nor.push(s / l, up / l, t / l)
    g.uv.push((i / n) * round, (f.o[1] + y) / tile); g.uv2.push((p.x + 0.5 + (i / n) * (p.w - 1)) / LIGHT_WIDTH, (p.y + 0.5 + (y / f.h) * (p.h - 1)) / height)
    g.col.push(c[0] * wear, c[1] * wear, c[2] * wear); g.face.push(f.w / 2, y, f.w, f.h)
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = first + j * (n + 1) + i, b = a + n + 1; g.idx.push(a, a + 1, b + 1, a, b + 1, b) }
}

/** The grid of light probes: where it starts, how far apart they are and how many there are along each axis. */
export function probeGrid(map: GameMap) {
  const [x0, z0, x1, z1] = map.bounds, high = Math.max(...map.solids.filter(s => !s.hidden && !(s.flags & (CLIP | GHOST)) && s.b[0] > x0 && s.a[0] < x1 && s.b[2] > z0 && s.a[2] < z1).map(s => s.b[1]), 6)
  let low = 0
  if (map.ground) for (let k = 0; k < map.ground.nz; k++) for (let i = 0; i < map.ground.nx; i++) {
    const x = map.ground.x0 + i * map.ground.step, z = map.ground.z0 + k * map.ground.step
    if (x > x0 && x < x1 && z > z0 && z < z1) low = Math.min(low, map.ground.h[k * map.ground.nx + i])
  }
  low = Math.max(low, (map.water ?? -99) - 1, -6)
  const step: V3 = [2, 1.6, 2]
  const n: V3 = [Math.ceil((x1 - x0) / step[0]) + 1, Math.min(12, Math.max(7, Math.ceil((high + 3 - low) / step[1]))), Math.ceil((z1 - z0) / step[2]) + 1]
  return { o: [x0, 0.35 + low, z0] as V3, step, n }
}
