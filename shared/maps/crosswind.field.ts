/** Crosswind's middle: the runway, the apron with the plane on it, the hangar behind. */
import { type Builder } from '../map.ts'
import { THIN } from '../layout.ts'
import { EDGE, HANGAR, type Side } from './crosswind.kit.ts'
import { block, PAINT } from './yards.ts'

const PALE = 0xe4e0d2, SHEET = 0xd6d8cf, IRON = 0x1d3a66
export function field(b: Builder) {
  // ---- What one walks on. It is painted in crosswind.dress.ts. ----
  b.box('asphalt', -43, -1, -28, 43, 0, -13.4, { hidden: true }); b.box('concrete', -43, -1, -13.4, 43, 0, 27.2, { hidden: true })

  // ---- The plane: its nose toward the runway, its ramp toward the hangar, a door on each side. One runs through it. ----
  b.thing('cw_plane', 0, 0, 0, 0, { baked: true })
  const hull = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat = 'metal') => b.box(mat, x0, y0, z0, x1, y1, z1, { hidden: true })
  hull(-1.62, 0.44, -8.5, 1.62, 1, 1, 'tread'); b.ramp('tread', 4, -1.62, 0, 1, 1.62, 1, 5.5, { hidden: true })
  // Its nose gets lower and narrower, in steps.
  hull(-1.95, 0.5, -9.4, 1.95, 4.05, -8.5); hull(-1.7, 0.75, -10.4, 1.7, 3.75, -9.4); hull(-1.4, 0.95, -11.2, 1.4, 3.3, -10.4); hull(-0.95, 1.15, -11.9, 0.95, 2.8, -11.2); hull(-0.42, 1.45, -12.42, 0.42, 2.15, -11.9); hull(-0.34, 0, -10.3, 0.34, 0.95, -9.7, 'painted')
  hull(-1.7, 3.55, -8.5, 1.7, 4.08, 5.5)
  for (const s of [-1, 1]) {
    const side = (a: number, y0: number, z0: number, c: number, y1: number, z1: number, mat?: string) => hull(Math.min(s * a, s * c), y0, z0, Math.max(s * a, s * c), y1, z1, mat)
    side(1.64, 0.55, -8.5, 2, 3.55, -6.6); side(1.64, 2.7, -6.6, 2, 3.55, -5.2); side(1.62, 0.55, -6.6, 2.1, 1, -5.2, 'tread'); side(1.64, 0.55, -5.2, 2, 3.55, 1)
    // Over the ramp its sides end higher and higher.
    for (const [z0, z1, y] of [[1, 1.9, 1.2], [1.9, 2.8, 1.62], [2.8, 3.7, 2.04], [3.7, 4.6, 2.46], [4.6, 5.5, 2.88]] as const) side(1.78, y + 0.12, z0, 1.98, 3.6, z1)
    side(1.7, 0, -3.6, 2.4, 1.36, 0.2, 'painted')
    // Steps up to the door.
    b.stairs('tread', s < 0 ? 1 : 2, s < 0 ? -3.95 : 2.1, 0, -6.55, s < 0 ? -2.1 : 3.95, 1, -5.25, { tint: 0xd8b23a })
  }
  // Nobody walks on its back or its wings: from the ground they are out of reach.
  b.clip(-2, 4.1, -12.4, 2, 24, 9.7); b.clip(-13.4, 4.6, -6.2, 13.4, 24, -1.6)
  for (const z of [-7.4, -3.4, 0]) b.light(0, 3.35, z, [7, 6.2, 4.8], 6, false)

  // ---- The hangar: its front is open to the plane, a door on each side leads to the yards. ----
  const { n, s: back, u, high } = HANGAR
  b.box('floor', -u, -0.9, n, u, 0.001, back, { hidden: true })
  b.box('slabwall', -u, 0, back - 0.3, u, 1.1, back, { tint: PALE }); b.box('corrugated', -u, 1.1, back - 0.3, u, high, back, { tint: SHEET })
  b.box('corrugated', -5, 4.4, n, 5, high, n + 0.3, { tint: SHEET })
  b.thing('cw_roof', 0, 0, n, 0, { baked: true });
  // The arch as bodies meet it, a strip at a time, and the two ends under it. For bullets tools/fit.ts knows it better.
  const arch = (x: number) => 8.6 - 33.05 + Math.sqrt(33.05 ** 2 - x * x)
  for (let x = -u; x < u; x += 1.5) b.clip(x, arch(Math.max(Math.abs(x), Math.abs(x + 1.5))) - 0.08, n - 0.5, x + 1.5, 24, back + 0.4)
  b.clip(-u, high, n, u, 24, n + 0.3).clip(-u, high, back - 0.3, u, 24, back)
  // The gallery along its back, one flight of steps to each side.
  b.box('planks', -11.4, 2.9, 22.6, 11.4, 3.1, back - 0.3, { tint: 0xf2d6ae }); b.rail(-9.6, 3.1, 22.6, 9.6, 22.6, PAINT.gold)
  for (const x of [-7.6, 0, 7.6]) b.box('painted', x - 0.12, 0, 22.7, x + 0.12, 2.9, 22.94, { tint: IRON, soft: 0.02 })
  b.box('painted', -11.4, 2.72, 22.56, 11.4, 2.92, 22.72, { tint: IRON, flags: 256, soft: 0.01 })
  // A load as high as two crates stands where one could look from one side door to the other.
  for (const y of [0, 1.2]) block(b, 'crate34', 0, y, 18.5, y ? -Math.PI / 2 : Math.PI / 2, [3.4, 1.2, 1.2], 'planks')
  for (const x of [-8, 0, 8]) for (const z of [14.6, 22.9]) b.light(x, 5.7, z, [9, 7.4, 5.4], 13, false); for (const x of [-6.4, 0, 6.4]) for (const z of [14.6, 18.8, 23]) b.light(x, 7.3, z, [6.4, 8.2, 9.4], 14, false)

  // ---- The runway: one long look from end to end. What stands on it is low, but for the bowser in the middle. ----
  b.thing('truck', 0, 0, -23, Math.PI / 2, { tint: PAINT.red, solid: true })

  // ---- The edges, all of them drawn where they stop somebody. ----
  for (let x = -40.5; x < 42; x += 3) b.thing('cw_fence', x, 0, EDGE.n, 0, { baked: true })
  b.box('slabwall', -EDGE.u, 0, EDGE.n - 0.16, EDGE.u, 0.98, EDGE.n + 0.16, { hidden: true }); b.box('none', -EDGE.u, 0.98, EDGE.n - 0.06, EDGE.u, 3.95, EDGE.n + 0.06, { hidden: true, flags: THIN }); b.clip(-EDGE.u, 3.95, EDGE.n - 0.3, EDGE.u, 24, EDGE.n + 0.06)
}

/** What stands in each half: a door of the hangar, the tower, the yard, the way out of the end. */
export function half(h: Side) {
  const { b, s } = h, { n, s: back, u, high } = HANGAR, wall = (u0: number, y0: number, z0: number, u1: number, y1: number, z1: number) => h.box('slabwall', u0, y0, z0, u1, y1, z1, { tint: PALE, soft: 0.02 })
  // ---- The hangar's side and its half of the front, with a small door beside the big one. ----
  const sheet = (u0: number, z0: number, u1: number, z1: number, y0 = 1.1) => { if (y0 < 1.2) h.box('slabwall', u0, 0, z0, u1, 1.1, z1, { tint: PALE }); h.box('corrugated', u0, y0, z0, u1, high, z1, { tint: SHEET }) }
  sheet(u - 0.3, n + 0.3, u, 17); sheet(u - 0.3, 17, u, 20, 2.7); sheet(u - 0.3, 20, u, back - 0.3); sheet(5, n, 9.9, n + 0.3); sheet(9.9, n, 11.9, n + 0.3, 2.5); sheet(11.9, n, u, n + 0.3)
  h.hole('z', u - 0.3, u, 17, 20, 0, 2.7).hole('x', n, n + 0.3, 9.9, 11.9, 0, 2.5)
  b.stairs('slabwall', s < 0 ? 2 : 1, s < 0 ? -9.6 : 4, 0, 20.75, s < 0 ? -4 : 9.6, 3.1, 22.2, { tint: 0xf0ebdd })
  h.box('planks', 9.6, 2.9, 20.75, 11.4, 3.1, 22.6, { tint: 0xf2d6ae }).rail(9.6, 3.1, 20.75, 11.4, 20.75).rail(11.4, 3.1, 20.75, 11.4, back - 0.3)
  h.box('painted', 11.16, 0, 20.81, 11.36, 2.9, 21.01, { tint: IRON, soft: 0.02 })
  h.crate('crate12', 6.6, 0, 14.8, 0, [1.2, 1.2, 1.2], 'planks').crate('crate34', 9.4, 0, 18, Math.PI / 2, [3.4, 1.2, 1.2], 'planks').crate('crate12', 3.3, 0, 24.6, 0.0, [1.2, 1.2, 1.2], 'planks')

  // ---- The tower: a room to run through, one above it that looks down the runway and over the apron. Steps lead up from behind, a load of crates from the front. ----
  const T0 = 22, T1 = 28, N = -12.5, S = -6.5, F = 3.1, TOP = 6, t = 0.3
  wall(T0, 0, N, T0 + t, 1.1, S); wall(T0, 1.1, N, T0 + t, 2.9, -10.6); wall(T0, 1.1, -8.4, T0 + t, 2.9, S); wall(T0, 2.4, -10.6, T0 + t, 2.9, -8.4)
  wall(T1 - t, 0, N, T1, 2.9, -10.2); wall(T1 - t, 2.5, -10.2, T1, 2.9, -8.4); wall(T1 - t, 0, -8.4, T1, 2.9, S)
  wall(T0 + t, 0, S - t, 23.4, 2.9, S); wall(23.4, 2.5, S - t, 25.4, 2.9, S); wall(25.4, 0, S - t, T1 - t, 2.9, S)
  wall(T0 + t, 0, N, 24.8, 2.9, N + t); wall(24.8, 2.5, N, 26.8, 2.9, N + t); wall(26.8, 0, N, T1 - t, 2.9, N + t)
  h.hole('z', T0, T0 + t, -10.6, -8.4, 1.1, 2.4).hole('z', T1 - t, T1, -10.2, -8.4, 0, 2.5).hole('x', S - t, S, 23.4, 25.4, 0, 2.5).hole('x', N, N + t, 24.8, 26.8, 0, 2.5)
  h.box('slab', T0, 2.9, N, T1, F, S, { tint: 0xcfcac0 })
  const sill = F + 1.05, head = F + 2.4
  wall(T0, F, N, T0 + t, sill, S); wall(T0, sill, N, T0 + t, TOP, -11.4); wall(T0, sill, -7.8, T0 + t, TOP, S); wall(T0, head, -11.4, T0 + t, TOP, -7.8)
  wall(T1 - t, F, N, T1, TOP, -8.2); wall(T1 - t, head, -8.2, T1, TOP, -6.9); wall(T1 - t, F, -6.9, T1, TOP, S)
  wall(T0 + t, F, S - t, T1 - t, sill, S); wall(T0 + t, sill, S - t, 23.4, TOP, S); wall(26.4, sill, S - t, T1 - t, TOP, S); wall(23.4, head, S - t, 26.4, TOP, S)
  wall(T0 + t, F, N, 24, TOP, N + t); wall(24, head, N, 26, TOP, N + t); wall(26, F, N, T1 - t, TOP, N + t)
  h.hole('z', T0, T0 + t, -11.4, -7.8, sill, head).hole('z', T1 - t, T1, -8.2, -6.9, F, head).hole('x', S - t, S, 23.4, 26.4, sill, head).hole('x', N, N + t, 24, 26, F, head)
  h.box('slab', T0 - 0.35, TOP, N - 0.35, T1 + 0.35, TOP + 0.25, S + 0.35, { tint: 0xcfcac0, soft: 0.03 })
  // Its balcony hangs over the edge of the runway.
  h.box('slab', T0, 2.9, -14.3, T1, F, N, { tint: 0xcfcac0 }); wall(T0, F, -14.3, T1, sill, -14.1); wall(T0, F, -14.1, T0 + 0.2, sill, N); wall(T1 - 0.2, F, -14.1, T1, sill, N)
  for (const x of [T0 + 0.02, T1 - 0.32]) h.box('painted', x, 0, -14.28, x + 0.3, 2.9, -13.98, { tint: h.coat[0], soft: 0.03 })
  // The way up.
  b.stairs('tread', 4, Math.min(s * T1, s * 29.6), 0, -6.7, Math.max(s * T1, s * 29.6), F, -1, { tint: 0xb9c0bd })
  h.box('tread', T1, 2.9, -8.4, 29.6, F, -6.7, { tint: 0xb9c0bd }).rail(29.56, F, -8.4, 29.56, -6.7).rail(T1, F, -8.36, 29.6, -8.36)
  h.box('painted', 29.36, 0, -8.36, 29.56, 2.9, -8.16, { tint: h.coat[0], soft: 0.02 })
  h.crate('bigtarp', 20.9, 0, -9.6, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: h.coat[1], stretch: [1, 1.09, 0.95] })
  b.light(s * 25, 2.6, -9.5, [6, 5, 3.6], 7, false).light(s * 25, 5.6, -9.5, [5, 4.3, 3.2], 7, false)

  // ---- On the runway and the apron: cover to run between, none of it higher than a chest where the long look is. ----
  h.crate('jersey', 6.4, 0, -17.2, 0, [2.8, 1.2, 0.8], 'concrete').crate('jersey', 12.6, 0, -20.8, Math.PI / 2, [2.8, 1.2, 0.8], 'concrete').crate('jersey', 18.6, 0, -16.6, Math.PI / 2, [2.8, 1.2, 0.8], 'concrete')
  h.crate('sandwall', 24.6, 0, -19, Math.PI / 2, [2.4, 1.15, 0.8], 'canvas', { stretch: [0.98, 1.03, 1] }).crate('bigtarp', 10.6, 0, -24.6, 0, [2.75, 2.08, 1.6], 'planks', { tint: h.coat[1], stretch: [1, 1.09, 0.95] })
  h.crate('jersey', 8.6, 0, 0.6, Math.PI / 2, [2.8, 1.2, 0.8], 'concrete').crate('crate34', 14.2, 0, -7.6, 0, [3.4, 1.2, 1.2], 'planks').crate('bigtarp', 16.4, 0, 3.4, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: h.coat[2], stretch: [1, 1.09, 0.95] })
  h.crate('jersey', 21.6, 0, -1.6, 0, [2.8, 1.2, 0.8], 'concrete')

  // ---- The yard beside the hangar. ----
  h.load(0, 24.2, 0, 8.2, 'x', 0, -1).load(1, 24.2, 2.6, 8.2, 'x', 1).load(2, 27.9, 0, 18.5, 'z', 2)
  h.crate('tarp', 19.6, 0, 14.4, 0, [2.2, 1.15, 0.8], 'planks', { tint: h.coat[1] }).crate('pipes', 21.6, 0, 20.4, Math.PI / 2, [2.2, 1.15, 0.8], 'painted', { stretch: [1, 1.1, 1] })
  h.crate('bigtarp', 17.6, 0, 24.4, 0, [2.75, 2.08, 1.6], 'planks', { tint: h.coat[3], stretch: [1, 1.09, 0.95] })

  // ---- Where a side comes in: a row of containers and a blast wall with four ways out. ----
  h.load(3, 33.4, 0, -5.4, 'z', 0).load(0, 33.4, 2.6, -5.4, 'z', 3, -1).load(1, 33.4, 0, 0.8, 'z', 1, -1).load(2, 33.4, 2.6, 0.8, 'z', 0)
  h.load(2, 33.4, 0, 12.6, 'z', 2).load(3, 33.4, 2.6, 12.6, 'z', 1, -1).load(0, 33.4, 0, 23.4, 'z', 3).load(1, 33.4, 2.6, 23.4, 'z', 2, -1)
  blast(b, s * 33.4, -21.5, -12.5)
  b.thing('truck', s * 26.4, 0, -25.4, s * Math.PI / 2, { tint: h.coat[0], solid: true })
  h.crate('jersey', 37, 0, -9, 0, [2.8, 1.2, 0.8], 'concrete').crate('jersey', 37.4, 0, 5.2, 0, [2.8, 1.2, 0.8], 'concrete')

  // ---- The edges: blast walls at the end, bricks in the south. ----
  blast(b, s * EDGE.u, EDGE.n, 26.8)
  h.box('redbrick', u, 0, EDGE.s, 42.5, 4.6, 27, { tint: 0xffffff }).box('concrete', u, 4.6, EDGE.s - 0.08, 42.5, 4.78, 27.08, { tint: 0xe8dcc4, soft: 0.03 })
  h.clip(u, 4.78, EDGE.s - 0.08, 42.5, 24, 27).clip(EDGE.u - 0.13, 3.6, EDGE.n, 43, 24, 27)
}
/** Blast walls along z, three metres a piece: a slab on a foot one can step on. */
function blast(b: Builder, x: number, z0: number, z1: number) {
  const n = Math.round((z1 - z0) / 3), step = (z1 - z0) / n
  b.box('slabwall', x - 0.45, -0.5, z0, x + 0.45, 0.34, z1, { hidden: true }); b.box('slabwall', x - 0.13, 0.34, z0, x + 0.13, 3.6, z1, { hidden: true })
  for (let i = 0; i < n; i++) b.thing('rg_twall', x, 0, z0 + (i + 0.5) * step, (i % 2 ? -1 : 1) * Math.PI / 2, { stretch: [step / 3, 1, 1], baked: true })
}
