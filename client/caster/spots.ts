/** Places to look on from: one for every place that is fought over, found by asking what can be seen from where, and those a caster keeps. */
import * as L from '../../shared/layout.ts'
import type { GameMap, Spot } from '../../shared/map.ts'
import { endsOf } from '../../shared/modes.ts'
import type { Cast } from '../gfx/soldier.ts'
import { clamp, V } from '../match/util.ts'

/** `own` is one the caster made. */
export type Place = { name: string; at: [number, number, number]; yaw: number; pitch: number; across: number; own?: boolean }
/** Under a roof one has to be near and low. */
const FAR = [3.5, 5.5, 8, 11, 15, 19], HIGH = [2, 2.6, 4, 6, 8.5], ROUND = 20
const way = new V(), from = new V(), none = new V(), to = new V()

/** The best place to see all of a spot from: near enough to know people, high enough to look over what stands in it. */
function vantage(cast: Cast, map: GameMap, s: Spot, name: string): Place | null {
  const [w, , d] = s.size, points: V[] = [[0, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([x, z]) => new V(s.at[0] + x * w, s.at[1] + 1.2, s.at[2] + z * d)), mid = points[0], size = Math.hypot(w, d)
  const free = (a: V, b: V) => { way.copy(b).sub(a); const l = way.length(); return cast(a, way.multiplyScalar(1 / l), l, none) >= l - 0.05 }, [x0, z0, x1, z1] = map.bounds
  let best = -9, out: V | null = null
  // Where a fountain stands in the middle, the next point that is not in stone and is seen from somewhere counts.
  for (const heart of [...points.filter(p => free(p, to.copy(p).setY(p.y + 0.5))), mid]) if (out) break; else for (const far of FAR) for (const high of HIGH) for (let i = 0; i < ROUND; i++) {
    const a = (i / ROUND) * 2 * Math.PI, r = far + size * 0.5; to.set(mid.x + Math.sin(a) * r, s.at[1] + high, mid.z + Math.cos(a) * r)
    if (to.x < x0 + 1 || to.x > x1 - 1 || to.z < z0 + 1 || to.z > z1 - 1 || !free(heart, to)) continue
    // Right in front of a wall half the picture is wall.
    let open = 0; for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (cast(to, from.set(x, 0, z), 1.2, none) >= 1.19) open++
    let seen = 0; for (const p of points) if (free(p, to)) seen++
    const score = seen / points.length + open * 0.05 - Math.abs(r - 14) * 0.012 - Math.abs(high - 5) * 0.03
    if (score > best) { best = score; out = to.clone() }
  }
  return out && look(name, out, mid)
}
function look(name: string, at: V, mid: V): Place {
  way.copy(mid).sub(at); const flat = Math.hypot(way.x, way.z)
  return { name, at: [at.x, at.y, at.z], yaw: Math.atan2(-way.x, -way.z), pitch: Math.atan2(way.y, flat) + 0.03, across: 88 }
}
/** What is fought over in a mode, by the numbers of the spots. */
const ABOUT: Record<number, number> = { [L.M_ZONE]: 2, [L.M_FUSE]: 3, [L.M_DUNK]: 4, [L.M_CTRL]: 9 }
export function placesOf(map: GameMap, mode: number, cast: Cast): Place[] {
  const kind = ABOUT[mode] ?? 2, about = map.spots.filter(s => s.kind === kind), names = kind === 2 ? map.zones : kind === 4 ? about.map(s => `${endsOf(map.id)[s.team]} goal`) : kind === 3 ? map.sites : (map.points ?? map.sites), out: Place[] = []
  about.forEach((s, i) => { const p = vantage(cast, map, s, names[i] ?? `Place ${i + 1}`); if (p) out.push(p) })
  // One for each side coming out of its end, and one from high up over all of it.
  for (const team of [0, 1]) {
    const l = map.spots.filter(s => s.kind === 1 && s.team === team); if (!l.length) continue
    const mid = l.reduce((o, s) => o.add(way.set(...s.at)), new V()).multiplyScalar(1 / l.length), p = vantage(cast, map, { kind: 1, team, at: [mid.x, mid.y, mid.z], yaw: 0, size: [3, 2, 3] }, team ? 'Redline end' : 'Vanguard end'); if (p) out.push(p)
  }
  const [x0, z0, x1, z1] = map.bounds, mid = new V((x0 + x1) / 2, 0, (z0 + z1) / 2); out.push(look('Overview', new V(mid.x + (x1 - x0) * 0.42, Math.max(16, (x1 - x0) * 0.42), z1 - 1), mid))
  return out.slice(0, 9)
}
const KEY = 'slam.places', MOST = 9
/** The places a caster made on a map stay in the browser. */
export function kept(map: string): Place[] { try { const l = JSON.parse(localStorage.getItem(`${KEY}.${map}`) ?? '[]') as Place[]; return Array.isArray(l) ? l.filter(p => Array.isArray(p?.at) && p.at.every(Number.isFinite)).slice(0, MOST).map(p => ({ ...p, own: true })) : [] } catch { return [] } }
export function keep(map: string, l: readonly Place[]) { try { localStorage.setItem(`${KEY}.${map}`, JSON.stringify(l.slice(-MOST))) } catch {} }
export const across = (n: number) => clamp(n, 25, 110)
