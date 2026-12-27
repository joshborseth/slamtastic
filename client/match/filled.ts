/** What stands in a picture although no bullet minds it: props, pipes, cloth. The films steer their cameras around it. */
import { GHOST, type GameMap, type Prop, type V3 } from '../../shared/map.ts'
import { PROPS } from '../../shared/props.ts'
import type { V } from './util.ts'

export type Box = readonly [Readonly<V3>, Readonly<V3>]
/** The boxes a prop fills, as they lie in the world. */
function filled(p: Prop, buildings: boolean): Box[] {
  const i = PROPS[p.name]; if (!i) return [[p.at, [p.at[0], p.at[1] + 1.5, p.at[2]]]]
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = p.size, w = p.stretch ?? [1, 1, 1]
  if (!buildings && Math.max(i.max[0] - i.min[0], i.max[2] - i.min[2]) * k > 9) return []
  // Small things that nobody can hit have no boxes of their own, like a lantern: what they measure is one.
  const [w0, h0, d0] = i.max.map((v, n) => v - i.min[n]), whole = !i.boxes.length && Math.max(w0, d0) < 2.6 && h0 < 2 ? [[...i.min, ...i.max]] : i.boxes
  return whole.map(b => {
    const x = (b[0] + b[3]) / 2 * k * w[0], z = (b[2] + b[5]) / 2 * k * w[2], hx = (b[3] - b[0]) / 2 * k * w[0], hz = (b[5] - b[2]) / 2 * k * w[2], ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c), mx = p.at[0] + x * c + z * s, mz = p.at[2] + z * c - x * s
    return [[mx - ex, p.at[1] + b[1] * k * w[1], mz - ez], [mx + ex, p.at[1] + b[4] * k * w[1], mz + ez]] as const
  })
}
/** Everything like that on a map. The boxes of a whole building say nothing about its rooms, so they are left out unless asked for. */
export function clutter(map: GameMap, buildings = false): Box[] {
  return [...map.solids.filter(s => s.flags & GHOST).map(s => [s.a, s.b] as const), ...map.props.filter(p => buildings || p.at[1] < 12).flatMap(p => filled(p, buildings)),
    ...(map.cloths ?? []).filter(c => c.kind !== 'flags').map(({ at: [x, y, z], yaw, w, h, kind }) => { const flat = kind !== 'banner', ex = Math.abs(Math.cos(yaw)) * w / 2 + (flat ? h / 2 : 0.1), ez = Math.abs(Math.sin(yaw)) * w / 2 + (flat ? h / 2 : 0.1); return [[x - ex, y - (flat ? 0.9 : h), z - ez], [x + ex, y + 0.3, z + ez]] as const })]
}
const known = new WeakMap<GameMap, Box[]>()
/** What stands about on a map, without whole buildings, grass, flat trims and thin decals: only what can hide somebody. It takes a while to list, so that is done once, before anybody dies. */
export function standing(map: GameMap) { let all = known.get(map); if (!all) known.set(map, (all = clutter(map).filter(([a, b]) => Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.35 && b[1] - a[1] > 0.35))); return all }
/** Whether a place is inside a box, or nearer to it than `r`. */
export function within(box: Box, p: V, r = 0) { const a = box[0], b = box[1]; return p.x > a[0] - r && p.x < b[0] + r && p.y > a[1] - r && p.y < b[1] + r && p.z > a[2] - r && p.z < b[2] + r }
let from = 0, to = 1
/** Leaves of the way what lies between two walls, and says whether that is anything. */
function cut(o: number, e: number, lo: number, hi: number) {
  const d = e - o; if (Math.abs(d) < 1e-6) return o >= lo && o <= hi
  const u = (lo - o) / d, v = (hi - o) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v)); return from <= to
}
/** How far along the way from one place to another a box begins, from 0 to 1, or 2 if it does not stand in the way. Asked thousands of times in the picture somebody falls in, so it makes no lists. */
export function between(box: Box, p: V, q: V) {
  const a = box[0], b = box[1]; from = 0; to = 1
  return cut(p.x, q.x, a[0], b[0]) && cut(p.y, q.y, a[1], b[1]) && cut(p.z, q.z, a[2], b[2]) ? from : 2
}
/** Boxes that hundreds of rays are asked about in one picture. Their numbers lie one after the other, and whatever does not come near a way is passed over at a glance. The answers are those of `within` and `between`. */
export class Cover {
  private n = new Float64Array(0); private many = 0
  constructor(list: readonly Box[] = []) { this.take(list) }
  /** These from now on, or only those a place is inside of or nearer to than `r`. */
  take(list: readonly Box[], by?: V, r = 0) {
    if (this.n.length < list.length * 6) this.n = new Float64Array(list.length * 6); let o = 0
    for (const b of list) if (!by || within(b, by, r)) { this.n.set(b[0], o); this.n.set(b[1], o + 3); o += 6 }
    this.many = o; return this
  }
  /** Whether a place is inside one of them, or nearer to it than `r`. */
  holds(p: V, r = 0) {
    const { n, many } = this, { x, y, z } = p
    for (let o = 0; o < many; o += 6) if (x > n[o] - r && x < n[o + 3] + r && y > n[o + 1] - r && y < n[o + 4] + r && z > n[o + 2] - r && z < n[o + 5] + r) return true
    return false
  }
  /** How much of the way from one place to another is open, 1 for all of it. Boxes the first place is inside of, or nearer to than `r`, do not count. With `each` every box that stands in the way takes its part of what the others have left. */
  open(p: V, q: V, r: number, each = false) {
    const { n, many } = this, { x, y, z } = p, ex = q.x, ey = q.y, ez = q.z, x0 = Math.min(x, ex), x1 = Math.max(x, ex), y0 = Math.min(y, ey), y1 = Math.max(y, ey), z0 = Math.min(z, ez), z1 = Math.max(z, ez); let k = 1
    for (let o = 0; o < many; o += 6) {
      const ax = n[o], ay = n[o + 1], az = n[o + 2], bx = n[o + 3], by = n[o + 4], bz = n[o + 5]
      if (x1 < ax || x0 > bx || z1 < az || z0 > bz || y1 < ay || y0 > by || (x > ax - r && x < bx + r && y > ay - r && y < by + r && z > az - r && z < bz + r)) continue
      from = 0; to = 1; if (!cut(x, ex, ax, bx) || !cut(y, ey, ay, by) || !cut(z, ez, az, bz)) continue
      if (each) k = Math.min(k, k * from); else if (from < k) k = from
    }
    return k
  }
}
const covers = new WeakMap<GameMap, Cover>()
/** The same as `standing`, for rays. */
export function cover(map: GameMap) { let h = covers.get(map); if (!h) covers.set(map, (h = new Cover(standing(map)))); return h }
const middle = { x: 0, y: 0, z: 0 }, close = new Cover(); let of: Cover | null = null, reach = 0
/** What of it can stand in a way of so many metres from here. A film asks about dozens of ways from one place in one picture, and hardly anything of a whole map is near it. The answers are the same as from all of it. */
export function around(map: GameMap, p: V, far: number) {
  const all = cover(map), off = Math.max(Math.abs(p.x - middle.x), Math.abs(p.y - middle.y), Math.abs(p.z - middle.z))
  if (of !== all || off + far > reach) { of = all; middle.x = p.x; middle.y = p.y; middle.z = p.z; reach = far + 3; close.take(standing(map), p, reach + 0.01) }
  return close
}
