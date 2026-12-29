/** Opens up the scope the Anvil comes with, on our own gun: the window grows, the frame round it gets thin, and the foot stays on the rail. Real sights are too narrow for a picture this size. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** `z` is where along the barrel the sight lies, `foot` the height below which nothing changes, `mid` the middle of the window and `half` half its size, across and up. `grow` is how much larger it gets, `wall` how much of the frame's thickness is left.
 *  `arch`: straight at the sides and below, round on top. `long`: how much of the tube's length is left, from its near end on, `flare` how much wider still its far end gets, so that it hides behind the near one.
 *  `rim`: the window is round, and knobs and shoulders of the housing stand out no further than this beyond it.
 *  `fold`: what of the housing is nearer to the eye than this is pressed flat onto the rim behind it, for an eyepiece whose shape is torn. `cut`: posts of iron sights that would stand in the window, by where along the barrel they are and how high they may still be. */
export type Sight = { z: [number, number]; foot: number; mid: [number, number]; half: [number, number]; grow: number; wall: number; arch?: boolean; long?: number; flare?: number; fold?: number; cut?: [number, number, number][]; rim?: number }
/** The other guns come with iron sights instead: irons.ts. */
export const SIGHTS: Record<string, Sight> = {
  anvil: { z: [-0.217, -0.028], foot: 0.136, mid: [0, 0.169], half: [0.0139, 0.0139], grow: 1.42, wall: 0.25, rim: 0.0022, long: 0.4, flare: 0.5, fold: -0.047, cut: [[-0.54, -0.462, 0.095], [-0.462, -0.34, 0.112]] },
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** How far the real window reaches this way: an ellipse, or straight sides below an arch. */
const reach = (s: Sight, cos: number, sin: number) => { const [w, h] = s.half; return s.arch && sin < 0 ? Math.min(w / Math.max(Math.abs(cos), 1e-6), h / Math.max(-sin, 1e-6)) : 1 / Math.hypot(cos / w, sin / h) }
/** Where a corner goes. `p` is in metres and is changed in place. `glass` is a pane and no housing. */
export function widened(s: Sight, p: THREE.Vector3, glass = false) {
  for (const [a, b, top] of s.cut ?? []) if (p.z > a && p.z < b && p.y > top) p.y = top
  if (p.z < s.z[0] || p.z > s.z[1] || p.y < s.foot) return p
  const dx = p.x - s.mid[0], dy = p.y - s.mid[1]; let r = Math.hypot(dx, dy); if (r < 1e-6) return p
  const cos = dx / r, sin = dy / r, grow = s.grow * (1 + (s.flare ?? 0) * (s.z[1] - p.z) / (s.z[1] - s.z[0]))
  const inner = reach(s, cos, sin), open = inner * grow
  if (s.fold && p.z > s.fold && !glass) { p.z = s.fold; r = Math.max(r, inner) }
  const foot = sin < 0 ? (s.mid[1] - s.foot) / -sin : 9, down = smooth(0, 0.6, -sin), wall = s.wall + ((foot - open) / Math.max(foot - inner, 1e-6) - s.wall) * down
  const k = (r < inner ? r * grow : open + Math.min((r - inner) * wall, (s.rim ?? 9) + smooth(0.78, 0.98, -sin))) / r
  p.x = s.mid[0] + cos * r * k; p.y = s.mid[1] + sin * r * k
  if (s.long) p.z = s.z[1] + (p.z - s.z[1]) * s.long
  return p
}
/** Whether a place on the opened sight stands in its window: a splinter of the housing, or the comb in front of the glass. Those are left out. */
export function splinter(s: Sight, p: THREE.Vector3) {
  if (p.z < s.z[0] || p.z > s.z[1]) return false
  const dx = p.x - s.mid[0], dy = p.y - s.mid[1], r = Math.hypot(dx, dy), flare = (s.flare ?? 0) * (s.z[1] - p.z) / ((s.z[1] - s.z[0]) * (s.long ?? 1))
  return r < 1e-6 || r < reach(s, dx / r, dy / r) * s.grow * (1 + flare) * 0.97
}
/** The glass of a round window. The one it was made with may be square or too small, and its edge would show. */
export function glazed(s: Sight, pane: THREE.BufferGeometry, both: boolean) {
  pane.computeBoundingBox(); const z = pane.boundingBox!.getCenter(new THREE.Vector3()).z, flare = (s.flare ?? 0) * (s.z[1] - z) / ((s.z[1] - s.z[0]) * (s.long ?? 1)), r = s.half[0] * s.grow * (1 + flare) + (s.rim ?? 0) / 2
  const g = new THREE.CircleGeometry(r, 40), all = both ? mergeGeometries([g, g.clone().rotateY(Math.PI)]) : g
  return all.translate(s.mid[0], s.mid[1], z)
}
