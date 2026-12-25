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
  return i.boxes.map(b => {
    const x = (b[0] + b[3]) / 2 * k * w[0], z = (b[2] + b[5]) / 2 * k * w[2], hx = (b[3] - b[0]) / 2 * k * w[0], hz = (b[5] - b[2]) / 2 * k * w[2], ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c), mx = p.at[0] + x * c + z * s, mz = p.at[2] + z * c - x * s
    return [[mx - ex, p.at[1] + b[1] * k * w[1], mz - ez], [mx + ex, p.at[1] + b[4] * k * w[1], mz + ez]] as const
  })
}
/** Everything like that on a map. The boxes of a whole building say nothing about its rooms, so they are left out unless asked for. */
export function clutter(map: GameMap, buildings = false): Box[] {
  return [...map.solids.filter(s => s.flags & GHOST).map(s => [s.a, s.b] as const), ...map.props.filter(p => buildings || p.at[1] < 12).flatMap(p => filled(p, buildings)),
    ...(map.cloths ?? []).filter(c => c.kind !== 'flags').map(({ at: [x, y, z], yaw, w, h, kind }) => { const flat = kind !== 'banner', ex = Math.abs(Math.cos(yaw)) * w / 2 + (flat ? h / 2 : 0.1), ez = Math.abs(Math.sin(yaw)) * w / 2 + (flat ? h / 2 : 0.1); return [[x - ex, y - (flat ? 0.9 : h), z - ez], [x + ex, y + 0.3, z + ez]] as const })]
}
/** Whether a place is inside a box, or nearer to it than `r`. */
export const within = ([a, b]: Box, p: V, r = 0) => p.x > a[0] - r && p.x < b[0] + r && p.y > a[1] - r && p.y < b[1] + r && p.z > a[2] - r && p.z < b[2] + r
/** How far along the way from one place to another a box begins, from 0 to 1, or 2 if it does not stand in the way. */
export function between([a, b]: Box, p: V, q: V) {
  let from = 0, to = 1
  for (const [o, e, lo, hi] of [[p.x, q.x, a[0], b[0]], [p.y, q.y, a[1], b[1]], [p.z, q.z, a[2], b[2]]] as const) {
    const d = e - o
    if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return 2; continue }
    const u = (lo - o) / d, v = (hi - o) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v)); if (from > to) return 2
  }
  return from
}
