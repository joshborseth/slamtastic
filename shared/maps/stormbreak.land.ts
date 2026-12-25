/** The lie of the land: a beach in the north, the fort's yard above it, the ramparts higher still, and jungle hills behind. */
import type { Ground } from '../map.ts'

export const YARD = 2.4, DECK = 6.6
/** Where the lighthouse stands. */
export const TOWER = [0.8, 17.6] as const
const X0 = -80, Z0 = -48, X1 = 80, Z1 = 72, STEP = 1

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** A smooth line through points [x, y]. */
const line = (p: readonly (readonly [number, number])[], x: number) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return mix(p[i - 1][1], p[i][1], ease(p[i - 1][0], p[i][0], x)); return p.at(-1)![1] }
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = ease(0, 1, x - i), v = ease(0, 1, z - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1 }
export const rough = (x: number, z: number) => noise(x * 0.31, z * 0.31) * 0.6 + noise(x * 0.83 + 9, z * 0.83) * 0.4

/** Where the sand meets the sea. */
const SHORE = [[-80, -9], [-52, -13], [-38, -16.4], [-30, -15.6], [-20, -14.6], [-9, -13.2], [2, -12.4], [11, -12.9], [16, -15.2], [23, -17.6], [32, -17.8], [46, -14], [80, -6]] as const
/** How the open ends rise from the beach inland. */
const RISE = [[-14, 0.5], [-9, 1.25], [-4, 2.1], [0, 2.4], [8, 2.55], [14, 2.9], [20, 3.4]] as const

type Way = { p: [number, number, number][]; w: number; soft: number }
/** Paths that keep their own height: x, z, height. */
const WAYS: Way[] = [
  { p: [[-26.5, 11, 2.7], [-24, 14.6, 3.2], [-20.6, 17.4, 5], [-17.2, 17.8, 6.5], [-13, 17.4, 6.6]], w: 2, soft: 1.7 },
  { p: [[27, 12.4, 2.7], [25.2, 15, 2.75], [23.2, 16.5, 2.8], [16.6, 16.5, 6.6], [13, 16.8, 6.6]], w: 1.8, soft: 1.3 },
  { p: [[-6.3, -14.5, 0.35], [-6.3, -11.6, 1.05], [-6.2, -8.4, 2.25], [-6, -6.4, 2.4]], w: 1.6, soft: 0.8 },
  { p: [[8.5, -14, 0.25], [8.5, -11.8, 1.2], [8.5, -8.6, 2.36], [8.5, -7, 2.4]], w: 1.5, soft: 0.9 },
  { p: [[-25, -3.75, 2.2], [-20.6, -3.75, 2.4], [-15, -3.75, 2.4]], w: 2, soft: 1.5 },
  { p: [[25, 2.25, 2.4], [20.6, 2.25, 2.4], [15, 2.25, 2.4]], w: 2, soft: 1.5 },
  { p: [[-24, 9.7, 2.55], [-20, 9.7, 2.42], [-15, 9.7, 2.4]], w: 1.4, soft: 1 },
  { p: [[24, 11.3, 2.6], [20, 11.5, 2.42], [15, 11.6, 2.4]], w: 1.4, soft: 1 },
]
function way(w: Way, x: number, z: number): [number, number] {
  let near = 1e9, h = 0
  for (let i = 1; i < w.p.length; i++) {
    const [ax, az, ah] = w.p[i - 1], [bx, bz, bh] = w.p[i], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < near) { near = d; h = mix(ah, bh, t) }
  }
  return [near, h]
}

export function height(x: number, z: number) {
  const ax = Math.abs(x), d = z - line(SHORE, x), bumps = rough(x, z)
  // The coast: a beach that flattens out under water, then falls away.
  let h = d > 0 ? Math.min(1.35, d * 0.17) : Math.max(d * 0.1, -0.62) - Math.max(0, -d - 6.5) * 0.4
  h = Math.max(h, -7)
  // Both ends climb to the height of the yard.
  if (d > 0) h = Math.max(h, mix(h, line(RISE, z), ease(-13.5, -8, z)))
  h += bumps * 0.13 * ease(-9, 1, d)
  // A sandbar holds the wreck.
  h = Math.max(h, mix(-9, 0.32 + bumps * 0.08, 1 - ease(0.72, 1.35, Math.hypot((x - 4.2) / 10.2, (z + 17.4) / 3.9))))
  // Inside the walls.
  if (ax < 18.6 && z > -9.1) h = YARD + (z < 7 ? bumps * 0.05 : 0)
  // The hill the fort is built into, and the ramparts on top of it.
  if (z > 13.5) h = Math.max(h, mix(h, DECK + ease(17, 22, z) * 0.7 + bumps * 0.12, 1 - ease(16.2, 21.5, ax)))
  // Wild land beyond the edges.
  h += ease(21.6, 40, z + bumps) * 13 + ease(40, 70, z) * 9
  h += ease(32.5, 48, ax + bumps * 1.4) * ease(-6, 12, z) * (7 + bumps * 1.5)
  for (const w of WAYS) { const [n, at] = way(w, x, z); if (n < w.w + w.soft) h = mix(at, h, ease(w.w, w.w + w.soft, n)) }
  return h
}

/** Sand, grass, cobbles, bare rock: how much of each lies at a place. `steep` is 0 where it is flat and 1 on a cliff. */
function cover(x: number, z: number, h: number, steep: number): [number, number, number, number] {
  const ax = Math.abs(x), n = rough(x * 1.7 + 40, z * 1.7), inside = ax < 17 && z > -8.4 && z < 13.4
  // The gallery and the room at the foot of the lighthouse are paved.
  if ((z > 7 && inside) || Math.hypot(x - TOWER[0], z - TOWER[1]) < 3.7) return [0, 0, 1, 0]
  if (inside) { const stone = ease(-0.75, 0.15, n + 0.55 - ease(4, 9, Math.abs(z + 1) + ax * 0.12) * 0.5), grass = (1 - stone) * ease(-0.2, 0.3, n); return [1 - stone - grass, grass, stone, 0] }
  let near = 1e9
  for (const w of WAYS) near = Math.min(near, way(w, x, z)[0] - w.w)
  // Where people walk, the sand comes through.
  const rock = ease(0.16, 0.3, steep + n * 0.05) * ease(0, 0.8, h), trod = 1 - ease(-1.2, 0.5, near + n * 0.7), grass = ease(1.35, 2.35, h + n * 0.55) * (1 - trod * 0.85) * (1 - rock)
  return [Math.max(0, 1 - grass - rock), grass, 0, rock]
}

export function land(): Ground {
  const nx = (X1 - X0) / STEP + 1, nz = (Z1 - Z0) / STEP + 1, h = new Float32Array(nx * nz), kinds = new Uint8Array(nx * nz * 4)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.round(height(X0 + i * STEP, Z0 + j * STEP) * 1000) / 1000
  const at = (i: number, j: number) => h[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const steep = 1 - 1 / Math.hypot((at(i + 1, j) - at(i - 1, j)) / 2 / STEP, 1, (at(i, j + 1) - at(i, j - 1)) / 2 / STEP)
    cover(X0 + i * STEP, Z0 + j * STEP, at(i, j), steep).forEach((v, c) => { kinds[(j * nx + i) * 4 + c] = Math.round(v * 255) })
  }
  return { x0: X0, z0: Z0, step: STEP, nx, nz, h, mix: kinds, layers: ['sand', 'grass', 'cobbles', 'rocks'] }
}
