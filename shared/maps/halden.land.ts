/** The snow of Halden: trodden paths through the yards, and the mountain that rises behind rocks and houses. Under the houses and the tunnel it drops away, out of the picture. */
import type { Builder } from '../map.ts'

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = ease(0, 1, x - i), v = ease(0, 1, z - j), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 2 - 1 }
export const rough = (x: number, z: number) => noise(x * 0.31, z * 0.31) * 0.6 + noise(x * 0.83 + 9, z * 0.83) * 0.4

/** Where people walk, in the station's numbers: from place to place. */
const PATHS = [[-33, -14.6, -24, -15.8], [-32.6, -10.6, -25.5, -8.6], [-25.5, -8.6, -22, -5.5], [-33, 14.4, -25.5, 8.4], [-25.5, 8.4, -22, 5.5], [-26, 9.5, -19.4, 10.6], [-19.4, 10.6, -16.6, 16.8], [-30, -8, -31, 8], [-24.2, -7, -24.2, 7]] as const
function trodden(x: number, z: number) {
  let near = 9
  for (const s of [1, -1]) for (const [x0, z0, x1, z1] of PATHS) { const dx = x1 - x0, dz = z1 - z0, t = Math.min(1, Math.max(0, ((x * s - x0) * dx + (z * s - z0) * dz) / (dx * dx + dz * dz))); near = Math.min(near, Math.hypot(x * s - x0 - dx * t, z * s - z0 - dz * t)) }
  return 1 - ease(0.5, 1.5, near + 0.5 * rough(x * 3, z * 3))
}
export function high(x: number, z: number) {
  // Around the tunnel and its stairs there is none.
  if (Math.abs(x) < 6.2 && Math.abs(z) < 20.4) return -3.6
  const sx = z < 0 ? x : -x, yard = Math.abs(x) > 35.4 || sx < -21 || sx > 16.4
  // Behind the rocks it starts later, so that it never swallows them.
  const back = yard ? 1.4 : 0, out = Math.max(Math.abs(x) - 35.4, Math.abs(z) - 21.4) - back
  // Level with the foot of the ramps.
  const foot = Math.abs(z) < 9.8 ? ease(24.6, 25.8, Math.abs(x)) * (1 - ease(26, 27.4, Math.abs(x))) * ease(1.6, 2, Math.abs(z)) : 0
  if (out <= 0) return (rough(x, z) * 0.06 - 0.02 - 0.05 * trodden(x, z)) * (1 - foot) + 0.012 * foot
  // The way into the mountain stays free.
  if (Math.abs(z) < 3.2 && Math.abs(x) > 34) return -0.3
  return (yard ? 10.3 : 2.2) + out * (yard ? 0.42 : 0.95) + rough(x * 0.5, z * 0.5) * Math.min(1.6, out * 0.4)
}
export function land(b: Builder) {
  b.land(-50, -34, 50, 34, 0.5, ['snow', 'trodden', 'rocks', 'gravel'], high, (x, z, _y, steep) => { const inside = Math.abs(x) < 35.4 && Math.abs(z) < 21.4, path = inside ? trodden(x, z) : 0; return [1 - Math.max(path, steep * 2), path, steep * 2, inside && Math.abs(z) < 1.5 && Math.abs(x) > 22 ? 0.35 + 0.5 * rough(x * 3, z * 3) : 0] })
}
