/** The Range: a training ground in a high valley. Lanes with targets at every distance, a ring to fly through, and a yard with one of everything there is to run, slide, climb and ride on. */
import { Builder, fitted, type GameMap, type V3 } from '../map.ts'
import { CLIP, SMOOTH } from '../layout.ts'
import { dress } from './range.dress.ts'
import { block, container, PAINT } from './yards.ts'
import fits from './range.fits.json'

const b = new Builder()
const CON = 0xd8d2c4, WOOD = 0x8d6a45
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }

// ---- The lie of the land: flat lanes with a bank behind them, and the course to the east with a hill, humps and a pool ----
const LAND = [-22.5, -46.5, 62.25, 14.25] as const, HILL = [50, -10, 13, 5.6] as const, POOL = [51, -35, 8, 6.4] as const, TOWER = [31, -38, 2.8, 5.2] as const, WATER = -0.42
const pool = (x: number, z: number) => Math.hypot((x - POOL[0]) / POOL[2], (z - POOL[1]) / POOL[3])
const humps = (x: number, z: number) => ease((x - 25) / 3) * ease((41 - x) / 3) * ease((z + 31) / 3) * ease((-8 - z) / 3)
const bank = (x: number, z: number) => x < 22 ? 1.9 * ease((-42.6 - z) / 3.4) * ease((12.6 - x) / 3) : 0
/** Gravel at each ten metres of the lanes, and along the feet of the walls. */
const strip = (x: number, z: number) => x > 22 ? 0 : Math.max(...[-9, -19, -29, -39].map(l => ease(1.25 - Math.abs(z - l) / 0.9)))
const foot = (x: number, z: number) => ease(1.5 - Math.min(Math.abs(x + 22.4), Math.abs(x - 22.4), Math.abs(x - 62.4), z + 46.4, 14.4 - z) / 0.9)
b.land(...LAND, 0.75, ['turf', 'sand', 'dirt', 'gravel'],
  // Under the paving of the firing line the ground stays out of the way.
  (x, z) => x < 22.4 && z > 0.1 && z < 14.2 && x > -22.4 ? -0.6 : HILL[3] * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.hypot(x - HILL[0], z - HILL[1]) / HILL[2]))) + humps(x, z) * 0.55 * (1 - Math.cos((z + 8) * 0.9)) - (x > 22 ? 1.45 * ease((1.15 - pool(x, z)) / 0.6) : 0) + bank(x, z),
  (x, z, _y, steep) => {
    const out = x > 22.4 ? 1 : 0, shore = out * ease((1.7 - pool(x, z)) / 0.5), path = out * ease(1.4 - Math.abs((z - 5) + (x - 25) * 0.546) / 3) * ease((44 - x) / 6)
    const worn = Math.max(humps(x, z) * 0.9, path, bank(x, z) * 0.62, 0.55 * ease(1 - Math.abs(z + 3.2) / 3.4) * (1 - out)), stones = Math.max(strip(x, z), foot(x, z) * 0.85, out * ease(1 - (Math.hypot(x - TOWER[0], z - TOWER[1]) - TOWER[2]) / 2.5))
    return [Math.max(0, 1 - shore - worn - stones), shore, worn + steep * 2 * (1 - shore), stones]
  })
b.box('floor', -22.5, -2, 0, 23.1, 0, 14.25, { flags: SMOOTH, hidden: true })

// ---- Blast walls all around, three metres a piece. Bodies stop at their feet, bullets at the slab. ----
const STEM = 0.13, FOOT = 0.45
function walls(x0: number, z0: number, x1: number, z1: number) {
  const along = x1 > x0, long = along ? x1 - x0 : z1 - z0, n = Math.round(long / 3), step = long / n
  const strip = (half: number, y0: number, y1: number, look = {}) => along ? b.box('slabwall', x0, y0, z0 - half, x1, y1, z0 + half, { hidden: true, ...look }) : b.box('slabwall', x0 - half, y0, z0, x0 + half, y1, z1, { hidden: true, ...look })
  strip(FOOT, -2, 0.34, { flags: SMOOTH }); strip(STEM, 0.34, 3.6); strip(FOOT, 0.34, 24, { mat: 'none', flags: CLIP | SMOOTH })
  for (let i = 0; i < n; i++) { const a = (i + 0.5) * step; b.thing('rg_twall', along ? x0 + a : x0, 0, along ? z0 : z0 + a, along ? (i % 2 ? Math.PI : 0) : (i % 2 ? -1 : 1) * Math.PI / 2, { stretch: [step / 3, 1, 1], baked: true }) }
}
walls(-22.4, -46.4, 62.4, -46.4); walls(-22.4, 14.4, 62.4, 14.4); walls(-22.4, -46.4, -22.4, 14.4); walls(62.4, -46.4, 62.4, 14.4); walls(22.4, -46.4, 22.4, 2.7); walls(22.4, 9.3, 22.4, 14.4)
b.thing('rg_gate', 22.4, 0, 6, 0, { baked: true }); b.box('painted', 22.2, 3.6, 2.7, 22.6, 4.7, 9.3, { hidden: true }).clip(22, 4.7, 2.7, 22.8, 24, 9.3)
for (const z of [2.82, 9.18]) b.box('painted', 22.2, 0, z - 0.18, 22.6, 4.7, z + 0.18, { hidden: true })

// ---- The firing line: two roofs, and three benches in a row ----
for (const x of [-9, 0, 9]) block(b, 'rg_bench', x, 0, 1.65, 0, [3.2, 1.05, 0.5], 'planks', { baked: true })
for (const x of [-7, 7]) {
  b.thing('rg_canopy', x, 0, 4.7, 0, { baked: true }); b.box('painted', x - 5.4, 3.38, 0.3, x + 5.4, 3.6, 9.1, { hidden: true })
  for (const px of [-5.05, 0, 5.05]) for (const z of [1.4, 8.9]) b.box('painted', x + px - 0.1, 0, z - 0.1, x + px + 0.1, 3.38, z + 0.1, { hidden: true, flags: SMOOTH })
}

// ---- The lanes: things to hide behind, a gap between two walls, then ledges ----
for (const [x, z, name] of [[-3, -12, 'sandwall'], [4, -20, 'jersey'], [-4, -30, 'jersey'], [6, -36, 'sandwall']] as const) block(b, name, x, 0, z, 0, [2.4, 1.15, 0.8], name === 'jersey' ? 'concrete' : 'canvas', { baked: true, stretch: name === 'jersey' ? [0.86, 0.9, 1] : [0.98, 1.03, 1] })
for (const [x, z, tint] of [[12.3, -21, PAINT.orange], [17.9, -17, PAINT.blue]] as const) {
  for (const s of [-1, 1]) b.thing('rg_runwall', x, 0, z + s * 6.5, Math.PI / 2, { tint, baked: true, stretch: [1.3, 1.3334, 1] })
  b.box('painted', x - 0.3, 0, z - 13, x + 0.3, 5.86, z + 13, { hidden: true })
}
b.box('slabwall', 13, 0, -42, 18, 2.6, -38, { tint: CON, soft: 0.05 }); b.box('slabwall', 14, 2.6, -41, 18, 4.8, -38.6, { tint: CON, soft: 0.05 })
container(b, 1, -16, 0, -14, 'z', PAINT.teal); container(b, 0, -16, 2.6, -14, 'z', PAINT.red, -1); container(b, 2, -16, 0, -26, 'x', PAINT.gold)
b.ramp('slabwall', 4, -12, 0, -6, -9.5, 1.6, -2, { tint: CON }); b.box('slabwall', -12, 0, -9, -9.5, 1.6, -6, { tint: CON, soft: 0.04 })
b.prop('drum', -20, 0, 6, 1); b.prop('barrel', -19.2, 0, 6.3, 2); b.prop('case', 19.9, 0, 10.9, 1.5, 1.6)
// The old tank in the corner of the lanes, the rig for jet packs beside the firing line, the board, and steel men against the wall.
const HULK = [-17.4, -36.2, 0.42] as const
b.askew('painted', HULK[0], 0, HULK[1], 6, 1.4, 3.2, HULK[2], { hidden: true }); b.askew('painted', HULK[0], 1.4, HULK[1], 2.7, 2.15, 1.9, HULK[2] - 0.32, { hidden: true }); b.thing('rg_hulk', HULK[0], 0, HULK[1], HULK[2], { baked: true })
b.thing('rg_rig', 16.6, 0, 11.9, Math.PI, { solid: true }); block(b, 'rg_board', -5.9, 0, 13.3, Math.PI, [2.8, 2.25, 0.3], 'planks'); block(b, 'rg_shotup', 5.7, 0, 13.62, Math.PI, [2.9, 1.8, 0.4], 'painted')
block(b, 'longcrate', 12.3, 1.2, 12.9, 0.1, [1.2, 0.5, 0.5], 'planks'); block(b, 'crate12', 12.3, 0, 12.9, 0, [1.2, 1.2, 1.2], 'planks')

// ---- The course ----
for (const [x, z, tint] of [[31.1, -0.4, PAINT.orange], [40.8, -1.5, PAINT.blue]] as const) { b.askew('painted', x, -0.1, z, 10, 4.4, 0.6, 0.5, { hidden: true }); b.thing('rg_runwall', x, 0, z, 0.5, { tint, baked: true }) }
b.post('slabwall', TOWER[0], -0.1, TOWER[1], TOWER[2], TOWER[3], { tint: CON, hidden: true }); b.thing('rg_silo', TOWER[0], 0, TOWER[1], 2.2, { baked: true })
b.askew('planks', 34.6, 0, -36.2, 1.3, 1.25, 1.3, 0.4, { hidden: true }); b.thing('crate12', 34.6, 0, -36.2, 0.4, { size: 1.08 })
b.askew('container', 55, 0, 8.6, 6.1, 2.6, 2.44, -0.3, { hidden: true }); b.thing('boxnorth', 55, 0, 8.6, -0.3, { tint: PAINT.green, baked: true })
b.askew('planks', 50.8, 0, 8.2, 1.2, 1.2, 1.2, 0.9, { hidden: true }); b.thing('crate12', 50.8, 0, 8.2, 0.9)
for (const [x, z, yaw] of [[57.4, -44.6, 0.4], [60.2, -42.4, 1.5], [25.6, -43.4, 0.9]] as const) b.thing('sb_hedgehog', x, b.high(x, z), z, yaw, { solid: true, size: 1.1 })
for (const [x, z, yaw, size, name] of [[43.4, -39, 0.6, 1.2, 'boulder'], [58.6, -30.2, 2.1, 1.5, 'boulder'], [45.6, -29.6, 4, 0.8, 'boulder'], [25.2, -10.4, 0, 1, 'tyre'], [25.2, -12.6, 1.3, 1, 'tyre'], [40.6, -29.4, 0.4, 1, 'tyre'], [24.6, 1.2, 0.2, 1, 'bags'], [59.6, 4.4, 1.7, 1, 'bags']] as const) b.thing(name, x, b.high(x, z), z, yaw, { size, solid: true })
// The rope hangs between two frames, its ends a step behind the middle of the hill and of the tower.
const way = Math.hypot(TOWER[0] - HILL[0], TOWER[1] - HILL[1]), dx = (TOWER[0] - HILL[0]) / way, dz = (TOWER[1] - HILL[1]) / way
const frame = (x: number, y: number, z: number, from: number): V3 => {
  for (const s of [-1.15, 1.15]) b.post('timber', x - dz * s, from, z + dx * s, 0.11, y + 0.12, { tint: WOOD })
  b.askew('timber', x, y - 0.1, z, 2.7, y + 0.1, 0.2, Math.atan2(-dx, -dz), { tint: WOOD, soft: 0.02 })
  return [x, y, z]
}
b.zip(frame(HILL[0] - dx * 1.2, 8.3, HILL[1] - dz * 1.2, 5), frame(TOWER[0] + dx * 1.6, 7.9, TOWER[1] + dz * 1.6, TOWER[3]))

b.spawn(0, 0, 6, 0); b.spawn(0, -6, 8, 0)
for (const [x, z, sx] of [[-3, -8.6, 0], [3, -11, 2.4], [-6, -18, 3], [7, -24, 0], [0, -28, 4], [-8, -38, 0], [9, -41, 2]] as const) b.spot(7, 1, [x, 0, z], [sx, 1, 0], Math.PI)
b.spot(4, 0, [0, 40, 40], [0.1, 0, 0]).spot(4, 1, [15, 6.4, -20], [1.35, 0, 0]).spot(5, 2, [6, 1, 5]).spot(2, 0, [0, 0, -5], [3, 3, 2]).spot(3, 0, [0, -9, 0]).spot(3, 1, [0, -9, 0])
dress(b)

/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits)

export const range: GameMap = {
  id: 'range', name: 'Range', place: 'Fort Alder', sky: 'noon',
  sun: [0.62, 0.42, 0.5], sunColor: [6.6, 5.0, 3.5], skyPower: 1.9, haze: 0x9fc0d4, hazeFar: 3200, exposure: 0.56,
  air: { mist: 0.002, ground: 5, floor: 0, shafts: 0.8, lamps: 0.3 }, grade: { contrast: 1.12, saturation: 1.12 },
  bounds: [-23, -47, 63, 15], zones: ['Range'], sites: ['A', 'B'], water: WATER, sea: { kind: 'lagoon', waves: 0.25, foam: 0.4 }, ground: b.ground, zips: b.zips,
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life,
}
