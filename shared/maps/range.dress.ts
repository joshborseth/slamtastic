/** What makes the Range a place and is only for the eye: the valley around it, the forest, the camp, paint, flags and grass. */
import { type Builder, GHOST } from '../map.ts'
import { floorPaint, ivy, PAINT, paveAround, paving, pick, puddles, weeds } from './yards.ts'

const W = -22.4, E = 62.4, N = -46.4, S = 14.4, IN = 0.15, YELLOW = 0xf2b81c, WHITE = 0xece7da
export function dress(b: Builder) {
  // ---- The valley: mountains, a radar station on its knoll, meadows ----
  b.thing('rg_peaks', 0, -0.1, 0).thing('rg_forest', 0, -0.1, 0).thing('rg_station', 0, 0, 0)
  // What the whole valley is about: ALDER 2 on its stand. Everybody who starts here has it before his eyes.
  b.thing('rg_launch', -20, 0, -120)
  b.alive('steam', -15, 13, -117, { r: 5, h: 17, to: [1, 0.05, 0.25] }).alive('steam', -27, 30, -119, { r: 2.6, h: 9, to: [-0.6, 0.25, 0.5], every: 7 }).alive('smoke', -44, 17.5, -126, { r: 0.8, h: 16 })
  for (const [x0, z0, x1, z1] of [[-110, -140, W, 110], [E, -140, 140, 110], [W, -140, E, N], [W, S, E, 110]] as const) b.box('turf', x0, -2, z0, x1, -0.04, z1, { flags: GHOST })

  // ---- The forest. Close to the walls single trees, further out they stand together. ----
  const clear = (x: number, z: number) => [[-34, 4, 9], [-36, -9, 9], [-28.5, 9.5, 5], [-33, -24, 8], [34, 26, 9], [12, 25, 7], [0, -52, 6], [22, -53, 5], [0, 21, 12], [-26, -16, 4], [-14, -76, 11], [-18, -104, 24], [-8, -60, 7]].some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)
  let put = 0
  for (let i = 0; put < 230 && i < 1500; i++) {
    const a = pick(i) * Math.PI * 2, far = pick(i + 5000), out = 3.2 + far * far * 62, c = Math.cos(a), s = Math.sin(a)
    // From the wall outward, on the way a ray from the middle of the ground goes.
    const k = Math.min((c > 0 ? 42.4 : 42.4) / Math.max(1e-6, Math.abs(c)), 30.4 / Math.max(1e-6, Math.abs(s))) + out, x = 20 + c * k, z = -16 + s * k, clump = Math.sin(x * 0.13 + 1.7) * Math.sin(z * 0.11 + 0.4)
    if (clear(x, z) || clump < -0.25 - out * 0.006 || (z < N && Math.abs(x - 50) < 13 && out < 40)) continue
    const kind = pick(i + 900); b.thing(kind < 0.45 ? 'rg_fir_a' : kind < 0.8 ? 'rg_fir_b' : 'rg_fir_c', x, -0.06, z, pick(i + 77) * 6.28, { size: 0.85 + pick(i + 31) * 0.55 }); put++
  }

  // ---- The camp ----
  b.thing('rg_tower', -28.5, 0, 9.5, Math.PI / 2)
  for (const [x, z, yaw] of [[-34, 4, 0.02], [-36, -9, 0.06], [34, 26, 0.04]] as const) b.thing('rg_hut', x, 0, z, yaw + Math.PI / 2 * (x < 0 ? 1 : 0))
  b.thing('truck', 12, 0, 24, 1.3, { tint: PAINT.green }); b.thing('floodtower', -26, 0, -30, Math.PI / 2 + 0.3); b.thing('floodtower', 26, 0, -52, 0.2); b.thing('floodtower', 66, 0, 2, -Math.PI / 2 - 0.3)
  b.alive('smoke', -34, 6.4, 4, { r: 0.25, h: 7 }); b.alive('smoke', -36, 6.4, -9, { r: 0.25, h: 7 })
  // Range control looks over the wall behind the firing line. A windsock on either side of the ground.
  b.thing('rg_control', 0, 0, 19.4).thing('rg_sock', -25.6, 0, -16, -0.7).thing('rg_sock', 65.4, 0, -22, 2.4).thing('siren', -3.4, 3.4, 14.2, Math.PI)
  b.thing('sb_camptent', -31.5, 0, -19, 1.2).thing('ropemast', 20, 0, 18.4, 0)
  // Three flags where everybody looks: over the bank at the end of the lanes.
  for (const [x, color, second, emblem] of [[-5.2, 0x14508f, 0xe9e3d2, 'vanguard'], [0, 0xe0a81a, 0x23282b, undefined], [5.2, 0xb3301c, 0xe9e3d2, 'redline']] as const) { b.thing('rg_pole', x, 0, -49); b.cloth('banner', x + 0.95, 8.75, -49, 0, 1.7, 3.6, color, { second, emblem }) }
  for (const [x0, x1] of [[-12.6, -1.5], [1.5, 12.6]] as const) b.cloth('flags', x0, 3.75, 0.28, 0, 0.26, 0.34, 0xe0a81a, { to: [x1, 3.75, 0.28], second: 0xe9e3d2 })
  b.cloth('flags', 22.4, 5.0, 2.8, 0, 0.3, 0.42, 0xb3301c, { to: [36, 5.2, 14.2], second: 0xe9e3d2 }); b.cloth('flags', 22.4, 5.0, 9.2, 0, 0.3, 0.42, 0x14508f, { to: [27, 4.7, -2.7], second: 0xe9e3d2 })

  // ---- The firing line. Its ground: a pale floor with asphalt laid into it, steel under the rig, and what grows and stands in the cracks. ----
  const STAND = 0xe9e2d3, LOTS = [[W - 0.1, 9.5, 13.4, 11.3], [-19.6, 1.2, -14.6, 5.4], [13.6, 0.9, 18.4, 4.4], [3.2, 11.9, 9.6, S - 0.15], [-1.75, 0, 1.75, 9.5]] as const
  paveAround(b, 'floor', W - 0.1, 0, 23.1, S - 0.15, LOTS, STAND); for (const [i, p] of LOTS.entries()) paving(b, i > 3 ? 'slab' : 'asphalt', p[0], p[1], p[2], p[3], i === 1 ? 0xb0afac : 0xe6e2da)
  for (const x of [-12.6, 2.4, 12.8]) b.thing('drain', x, 0.004, 9.45); b.thing('manhole', -18, 0.004, 9, 1).thing('manhole', 19.4, 0.004, 5.4, 2)
  puddles(b, [[-12.4, 9.9, 2.6, 1.5], [3.1, 10.3, 2, 1.1], [18.8, 8.2, 2.2, 1.6], [-20.4, 2.6, 1.8, 2.4]], 0.004); b.decal('scorch', 16.6, 0.006, 11.2, 0.4, 3.6, 3.4, { up: 1 }).decal('scorch', 16.6, 0.007, 9.8, 1.4, 2, 1.8, { up: 1 })
  floorPaint(b, 'box', 16.6, 11.7, 0, 5, 4.4, YELLOW, 0.75, 0.005); floorPaint(b, 'text:TEST 4', 16.6, 8.9, Math.PI, 2.2, 0.6, YELLOW, 0.8, 0.006); floorPaint(b, 'circle', 0, 7, 0, 2.6, 2.6, WHITE, 0.6, 0.005)
  weeds(b, W + 0.7, 0.4, W + 0.7, 13.4, 13, 1); weeds(b, -21.4, S - 0.7, 21.6, S - 0.7, 34, 1); weeds(b, 21.6, 10, 21.6, 13.6, 5, 1); weeds(b, -9.2, 11.4, -9.2, 13.4, 4, 0.7)
  ivy(b, [[-21, S - 0.2, 1.6], [-19.6, S - 0.2, 1.1], [20.4, S - 0.2, 1.5], [9.6, S - 0.2, 0.9]], Math.PI); ivy(b, [[W + 0.2, 12.6, 1.5], [W + 0.2, 0.6, 1.2], [W + 0.2, -24, 1.7], [W + 0.2, -26, 1.2]], Math.PI / 2)
  // The shade where one waits: a net over the ammunition, a bench before the board, steel men who are done.
  b.thing('rg_net', -16.4, 0, 11, 0.04).thing('bench', -5.8, 0, 10.9, 0, { tint: PAINT.orange }).thing('lockers', -10.2, 0, 13.35, Math.PI, { tint: PAINT.blue }).thing('gasrack', 20.8, 0, 13.4, Math.PI).thing('pallet', 9.4, 0, 13.1, 0.1).thing('munitions', 9.4, 0.15, 13.1, 0.1).thing('paint', 8, 0, 13.5, 2.6).thing('cabledrum', -20.8, 0, 8.6, 1.2, { size: 0.8, tint: PAINT.gold })
  for (const [z, color, second, emblem] of [[3.2, 0x14508f, 0xe9e3d2, 'vanguard'], [7.4, 0xb3301c, 0xe9e3d2, 'redline']] as const) b.cloth('banner', W + 0.2, 3.5, z, Math.PI / 2, 1.5, 2.7, color, { second, emblem })
  b.cloth('banner', 10.9, 3.5, S - 0.2, Math.PI, 1.3, 2.6, 0xe0a81a, { second: 0x23282b })
  b.decal('line', 0, 0.004, 0.62, 0, 44.6, 0.14, { up: 1, tint: YELLOW })
  for (const [i, x] of [-9, 0, 9].entries()) { b.decal(`text:${i + 1}`, x, 0.006, 3.4, Math.PI, 0.9, 1.2, { up: 1, tint: WHITE }); for (const s of [-1, 1]) b.decal('line', x + s * 1.75, 0.005, 4, 0, 0.1, 4.6, { up: 1, tint: WHITE }) }
  b.decal('oil', -15, 0.005, 5, 0.4, 2.2, 1.8, { up: 1 }).decal('crack', 14.6, 0.005, 10.8, 0.9, 3, 2.4, { up: 1 }).decal('crack', -4, 0.005, 11.4, 2.2, 3.2, 2.6, { up: 1 })
  b.decal('arrow', 18.6, 0.006, 6, -Math.PI / 2, 1.5, 2.2, { up: 1, tint: YELLOW }).decal('arrow', 20.6, 0.006, 6, -Math.PI / 2, 1.5, 2.2, { up: 1, tint: YELLOW })
  for (const x of [-7, 7]) for (const z of [3.1, 6.5]) b.light(x, 3, z, [3.4, 2.7, 1.8], 7, false)
  for (const [x, z, yaw] of [[-13.6, 12.9, 0.1], [-12.1, 13, -0.08], [-13.4, 11.4, 1.5]] as const) b.thing('munitions', x, 0, z, yaw)
  b.thing('shelves', -16.2, 0, 13.55, Math.PI).thing('toolchest', -17.6, 0, 13.5, Math.PI, { tint: PAINT.red }).thing('bags', -20.6, 0, 11.9, 0.8).thing('gas', -20.2, 0, 10.6, 0.8)
  b.thing('genset', 20.4, 0, 12.6, 0.02, { tint: PAINT.gold }).thing('cone', 21.2, 0, 2.2, 0).thing('cone', 21.2, 0, 9.9, 1).thing('cone', 23.8, 0, 2.2, 0).thing('cone', 23.8, 0, 9.9, 1)

  // ---- Boards that say how far it is, and paint on the walls ----
  for (const m of [10, 20, 30, 40]) {
    const z = 1 - m; b.thing('rg_marker', 10.7, 0, z, 0); b.sign(`${m}`, 10.7, 1.6, z + 0.05, 0, 1.2, 0.5, '#f4f0e4', 'paint'); b.decal('line', 0, 0.012, z, 0, 21, 0.1, { up: 1, tint: WHITE })
    b.decal(`text:${m}`, W + IN, 2.3, z, Math.PI / 2, 2.2, 1.3, { tint: PAINT.navy })
  }
  b.sign('COURSE', 22.23, 4.12, 6, -Math.PI / 2, 3.6, 0.74, '#f4f0e4', 'paint').sign('LANES', 22.57, 4.12, 6, Math.PI / 2, 3.2, 0.74, '#f4f0e4', 'paint')
  b.sign('FORT ALDER', 0, 2.35, S - IN, Math.PI, 6.4, 1.05, '#2b4268', 'paint').sign('LIVE FIRE', -8.4, 2.4, S - IN, Math.PI, 2.6, 0.9, '#ffffff', 'hazard')
  b.decal('emblem:vanguard', -14.2, 2.15, S - IN, Math.PI, 2, 2).decal('emblem:redline', 14.2, 2.15, S - IN, Math.PI, 2, 2)
  for (const [x, id] of [[8.4, 0], [-19.4, 1], [18.6, 4]] as const) b.decal(`poster:${id}`, x, 1.9, S - IN, Math.PI, 0.9, 1.3)
  // A band of colour along the walls, navy at the lanes and orange at the course, with a thin white line under it.
  const band = (x: number, z: number, yaw: number, long: number, tint: number) => { for (let i = 0, n = Math.round(long / 9); i < n; i++) { const a = -long / 2 + (i + 0.5) * long / n, px = x + Math.cos(yaw) * a, pz = z - Math.sin(yaw) * a; b.decal('line', px, 3.12, pz, yaw, long / n, 0.42, { tint, fade: 0.9 }).decal('line', px, 2.8, pz, yaw, long / n, 0.09, { tint: WHITE, fade: 0.8 }) } }
  band(W + IN, -16, Math.PI / 2, 60.4, PAINT.navy); band(0, N + IN, 0, 44.4, PAINT.navy); band(0, S - IN, Math.PI, 44.4, PAINT.navy); band(22.4 - IN, -22, -Math.PI / 2, 48.4, PAINT.navy)
  band(22.4 + IN, -22, Math.PI / 2, 48.4, PAINT.orange); band(42.4, N + IN, 0, 39.6, PAINT.orange); band(42.4, S - IN, Math.PI, 39.6, PAINT.orange); band(E - IN, -16, -Math.PI / 2, 60.4, PAINT.orange)
  b.decal('emblem:vanguard', W + IN, 2.2, -4, Math.PI / 2, 2, 2).decal('stripes', 22.4 - IN, 1.1, -3, -Math.PI / 2, 6, 0.4)
  for (const [x, z, yaw] of [[26, N + IN, 0], [44, N + IN, 0], [E - IN, -40, -Math.PI / 2], [E - IN, -18, -Math.PI / 2]] as const) b.decal('arrow', x, 2.2, z, yaw, 1.4, 1.8, { tint: PAINT.orange, turn: yaw === 0 ? -Math.PI / 2 : Math.PI / 2 })
  for (let i = 0; i < 46; i++) {
    const t = pick(i + 300), side = i % 4, along = side < 2 ? W + 2 + t * 80 : N + 2 + t * 56, kind = (['leak', 'dirt', 'moss', 'crack', 'leak', 'moss'] as const)[i % 6], w = 1.6 + pick(i + 400) * 2.4, h = kind === 'leak' ? 2 : 1.3, y = kind === 'leak' ? 2.5 : kind === 'crack' ? 1.8 : 0.95
    side === 0 ? b.decal(kind, along, y, N + IN, 0, w, h) : side === 1 ? b.decal(kind, along, y, S - IN, Math.PI, w, h) : side === 2 ? b.decal(kind, W + IN, y, along, Math.PI / 2, w, h) : b.decal(kind, E - IN, y, along, -Math.PI / 2, w, h)
  }
  // Edges to see from afar.
  for (const [x0, y, z0, x1, z1] of [[13, 2.6, -42, 18, -38], [14, 4.8, -41, 18, -38.6]] as const) b.decal('stripes', (x0 + x1) / 2, y - 0.14, z1 + 0.01, 0, x1 - x0, 0.28).decal('stripes', x0 - 0.01, y - 0.14, (z0 + z1) / 2, -Math.PI / 2, z1 - z0, 0.28)
  b.decal('text:A1', 16, 1.3, -37.98, 0, 2, 1.2, { tint: PAINT.navy }).decal('stripes', -10.75, 0.03 + 1.58, -6.02, 0, 2.5, 0.01).decal('text:B4', -9.48, 0.8, -7.5, Math.PI / 2, 1.6, 0.9, { tint: PAINT.navy })

  // Where shells came down: burnt rings, stones thrown out of them, and the tank they were meant for.
  for (const [x, z, r] of [[-19.6, -30.8, 3], [-12.6, -34.4, 2.6], [-3, -24.6, 2.2], [10, -31, 2.8], [1.4, -34.6, 2], [-17.4, -36.2, 6.4], [19.6, -30.4, 2.4]] as const) { b.decal('scorch', x, b.high(x, z) + 0.01, z, x, r, r, { up: 1 }); if (r < 3) for (let i = 0; i < 4; i++) { const a = pick(i + x * 9) * 6.3, d = r * (0.3 + pick(i + z) * 0.35); b.thing('pebbles', x + Math.cos(a) * d, 0, z + Math.sin(a) * d, a, { size: 0.2 + pick(i + 60) * 0.2 }) } }
  b.thing('oil', -14.2, 0, -34.2, 0.6).thing('tyre', -20.6, 0.02, -33.6, 0.4).thing('tyre', -20.4, 0.24, -33.5, 1.4)

  // ---- The course ----
  b.thing('rg_net', 39.4, 0, 11.4, 0.06).thing('bench', 38.4, 0, 12.2, 0, { tint: PAINT.green }).thing('munitions', 41.4, 0, 12.6, 0.2).thing('toolchest', 40.2, 0, 13.3, Math.PI, { tint: PAINT.orange }).thing('jerry', 36.6, 0, 12.8, 0.6).thing('jerry', 36.2, 0, 12.5, 1.1)
  b.cloth('banner', 39.4, 3.5, S - 0.2, Math.PI, 1.5, 2.6, 0xdd6420, { second: 0xe9e3d2 }).cloth('banner', E - 0.2, 3.5, -10, -Math.PI / 2, 1.5, 2.6, 0x14508f, { second: 0xe9e3d2, emblem: 'vanguard' })
  ivy(b, [[E - 0.2, -28, 1.7], [E - 0.2, -30, 1.2], [E - 0.2, 6, 1.4]], -Math.PI / 2); ivy(b, [[34, N + 0.2, 1.6], [36, N + 0.2, 1.1], [54.6, N + 0.2, 1.8]], 0); ivy(b, [[22.6, -14, 1.6], [22.6, -36, 1.8], [22.6, -34, 1.1]], Math.PI / 2)
  for (let i = 0; i < 5; i++) { const a = 1.1 + i * 0.5, x = 50 + Math.cos(a) * 11.6, z = -10 + Math.sin(a) * 11.6; b.thing('rg_crib', x, b.high(x, z) - 0.25, z, Math.PI / 2 - a) }
  for (const [x, z] of [[27.6, -31.4], [38.6, -31.6], [27.4, -7.4], [39.2, -7.2]] as const) b.thing('conepost', x, b.high(x, z), z)
  for (const [x, z, yaw] of [[24.8, -20, 0.4], [24.6, -22.4, 1.1], [60.8, -8, 0.3], [60.6, -10.2, 2], [24.9, -44.6, 0.7]] as const) b.thing('tyre', x, b.high(x, z), z, yaw, { size: 1.05 })
  for (const [x, z, yaw] of [[60.6, 12.4, 0.2], [58.9, 12.9, 0.5]] as const) b.thing('crate12', x, 0, z, yaw)
  b.thing('driftwood', 44.4, 0.05, -33.6, 0.5)
  for (const [x, z, size] of [[60.2, -42.6, 0.8], [58.4, -44.6, 1.1], [60.6, -22.4, 0.7], [24.6, 12.8, 0.8], [45.4, 12.9, 0.9], [47, 13.3, 0.6], [60.9, -16, 0.6], [25, -33.6, 0.6]] as const) b.thing('rg_fir_c', x, b.high(x, z) - 0.05, z, x * 3, { size })

  // ---- Grass and flowers ----
  b.grow('grass', -12, -20, 15, 11000, [0.6, 1.1]).grow('grass', 2, -22, 16, 11000, [0.6, 1.1]).grow('grass', 12, -34, 14, 7000, [0.6, 1.1]).grow('grass', -14, -36, 12, 7000, [0.6, 1.1])
  b.grow('meadow', 50, -10, 14, 11000, [0.7, 1.2]).grow('meadow', 34, -4, 13, 5000, [0.7, 1.1]).grow('meadow', 54, 6, 11, 5000, [0.8, 1.3]).grow('meadow', 42, -38, 18, 8000, [0.7, 1.2]).grow('meadow', 29, -38, 10, 3000, [0.7, 1.1])
  b.grow('reeds', 57, -39, 4.5, 260, [0.5, 0.85]).grow('reeds', 46, -30.6, 3, 90, [0.45, 0.75])
}
