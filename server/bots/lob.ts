/** How to throw something so that it comes down where it should: up, over, and nothing in between. The numbers are those of `lob` and `bounce` in core/. */
import type { Nav } from './nav.ts'

const SPEED = 18.5, UP = 1.5, TILT = 0.12, PULL = 16
type P3 = readonly [number, number, number]
/** From the hand at `from` to the floor at `to`: which way to look, and how long it is in the air. Null when there is no way through. */
export function lob(g: Nav, from: P3, to: P3, vx = 0, vz = 0): { yaw: number; pitch: number; secs: number } | null {
  // What the legs add has to be taken off again.
  const guess = Math.hypot(to[0] - from[0], to[2] - from[2]) / 14, x = to[0] - vx * 0.4 * guess, z = to[2] - vz * 0.4 * guess, d = Math.hypot(x - from[0], z - from[2]), yaw = Math.atan2(-(x - from[0]), -(z - from[2]))
  if (d < 3 || d > 32) return null
  const at = (a: number, t: number) => from[1] + (SPEED * Math.sin(a) + UP) * t - (PULL / 2) * t * t, miss = (a: number) => at(a, d / (SPEED * Math.cos(a))) - to[1] - 0.1
  let was = miss(-0.6)
  for (let a = -0.57; a < 1.25; a += 0.03) {
    const now = miss(a); if (was < 0 === now < 0) { was = now; continue }
    was = now; const v = SPEED * Math.cos(a), secs = d / v; let last = from, free = true
    for (let k = 1; k <= 5 && free; k++) { const t = (secs * k * 0.94) / 5, p: P3 = [from[0] - Math.sin(yaw) * v * t, at(a, t), from[2] - Math.cos(yaw) * v * t]; free = g.see(last, p); last = p }
    if (free) return { yaw, pitch: a - TILT, secs }
  }
  return null
}
