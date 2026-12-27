/** The Range: a training ground in a high valley. Lanes to shoot down, a hill to break and a wall to learn a gun's kick on, and in the yard a track to learn the slide cancel with a course of walls inside it. */
import { Builder, fitted, type GameMap } from '../map.ts'
import { CLIP } from '../layout.ts'
import { BOARD, onTrack, TRACK } from '../practice/yard.ts'
import { course } from './range.course.ts'
import { dress } from './range.dress.ts'
import { block, container, PAINT } from './yards.ts'
import fits from './range.fits.json'

const b = new Builder()
const CON = 0xd8d2c4
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }

// ---- The lie of the land: flat, with a bank behind the lanes that takes the bullets ----
const LAND = [-22.5, -46.5, 62.25, 14.25] as const
const bank = (x: number, z: number) => x < 22 ? 1.9 * ease((-42.6 - z) / 3.4) * ease((22 - x) / 3) : 0
/** Gravel at each ten metres of the lanes, and along the feet of the walls. */
const strip = (x: number, z: number) => x > 12.4 || x < -4.8 ? 0 : Math.max(...[-9, -19, -29, -39].map(l => ease(1.25 - Math.abs(z - l) / 0.9)))
const foot = (x: number, z: number) => ease(1.5 - Math.min(Math.abs(x + 22.4), Math.abs(x - 22.4), Math.abs(x - 62.4), z + 46.4, 14.4 - z) / 0.9)
/** Where people run all day the grass has gone. */
const worn = (x: number, z: number) => Math.max(bank(x, z) * 0.62, x > 22 ? 0 : Math.max(0.55 * ease(1 - Math.abs(z + 3.2) / 3.4), 0.9 * ease(1.2 - Math.hypot((x + 13.5) / 7.4, (z + 26) / 13)), 0.8 * ease(1.3 - Math.hypot((x - 17.3) / 4.4, (z + 9) / 9))))
b.land(...LAND, 0.75, ['turf', 'gravel', 'dirt', 'sand'],
  // Under the paving of the firing line the ground stays out of the way.
  (x, z) => x < 22.4 && z > 0.1 && z < 14.2 && x > -22.4 ? -0.6 : bank(x, z),
  (x, z, _y, steep) => {
    const out = x > 22.4, round = out ? onTrack(x, z) : { off: 99, s: 0 }, inside = out && round.off < 0 && x > TRACK.x0 && x < TRACK.x1 && z > TRACK.z0 && z < TRACK.z1
    const rim = out ? ease(1.6 - (Math.abs(round.off) - TRACK.half) / 0.6) : 0, stones = Math.max(strip(x, z), foot(x, z) * 0.85, rim), dust = inside ? 1 - rim : worn(x, z)
    return [Math.max(0, 1 - stones - dust), stones, dust + steep * 2, inside ? 0.5 * (0.5 + 0.5 * Math.sin(x * 0.9) * Math.cos(z * 0.7)) : 0]
  })
b.box('floor', -22.5, -2, 0, 23.1, 0, 14.25, { hidden: true })

// ---- Blast walls all around, three metres a piece. Bodies stop at their feet, bullets at the slab. ----
const STEM = 0.13, FOOT = 0.45
function walls(x0: number, z0: number, x1: number, z1: number) {
  const along = x1 > x0, long = along ? x1 - x0 : z1 - z0, n = Math.round(long / 3), step = long / n
  const strip = (half: number, y0: number, y1: number, look = {}) => along ? b.box('slabwall', x0, y0, z0 - half, x1, y1, z0 + half, { hidden: true, ...look }) : b.box('slabwall', x0 - half, y0, z0, x0 + half, y1, z1, { hidden: true, ...look })
  strip(FOOT, -2, 0.34); strip(STEM, 0.34, 3.6); strip(FOOT, 0.34, 24, { mat: 'none', flags: CLIP })
  for (let i = 0; i < n; i++) { const a = (i + 0.5) * step; b.thing('rg_twall', along ? x0 + a : x0, 0, along ? z0 : z0 + a, along ? (i % 2 ? Math.PI : 0) : (i % 2 ? -1 : 1) * Math.PI / 2, { stretch: [step / 3, 1, 1], baked: true }) }
}
walls(-22.4, -46.4, 62.4, -46.4); walls(-22.4, 14.4, 62.4, 14.4); walls(-22.4, -46.4, -22.4, 14.4); walls(62.4, -46.4, 62.4, 14.4); walls(22.4, -46.4, 22.4, 2.7); walls(22.4, 9.3, 22.4, 14.4)
b.thing('rg_gate', 22.4, 0, 6, 0, { baked: true }); b.box('painted', 22.2, 3.6, 2.7, 22.6, 4.7, 9.3, { hidden: true }).clip(22, 4.7, 2.7, 22.8, 24, 9.3)
for (const z of [2.82, 9.18]) b.box('painted', 22.2, 0, z - 0.18, 22.6, 4.7, z + 0.18, { hidden: true })

// ---- The firing line: two roofs, and three benches in a row ----
for (const x of [-9, 0, 9]) block(b, 'rg_bench', x, 0, 1.65, 0, [3.2, 1.05, 0.5], 'planks', { baked: true })
for (const x of [-7, 7]) {
  b.thing('rg_canopy', x, 0, 4.7, 0, { baked: true }); b.box('painted', x - 5.4, 3.38, 0.3, x + 5.4, 3.6, 9.1, { hidden: true })
  for (const px of [-5.05, 0, 5.05]) for (const z of [1.4, 8.9]) b.box('painted', x + px - 0.1, 0, z - 0.1, x + px + 0.1, 3.38, z + 0.1, { hidden: true })
}

// The board of client/match/board.ts: only what stops a shot and a body.
{ const { x, z, yaw, w, h, low } = BOARD, c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c] as const, [px, pz] = at(0, -0.07)
  b.askew('painted', px, low - 0.07, pz, w + 0.14, low + h + 0.07, 0.2, yaw, { hidden: true }); for (const side of [-1, 1]) { const [qx, qz] = at(side * w * 0.36, -0.2); b.askew('painted', qx, 0, qz, 0.14, low, 0.14, yaw, { hidden: true }) } }

/** Something to stand behind so that only a head shows: as high as a chin. */
const chin = (name: 'sandwall' | 'jersey', x: number, z: number, yaw = 0) => block(b, name, x, 0, z, yaw, [2.4, 1.42, 0.8], name === 'jersey' ? 'concrete' : 'canvas', { baked: true, stretch: name === 'jersey' ? [0.86, 1.11, 1] : [0.98, 1.27, 1] })

// ---- The lanes: open up to nine metres, then cover that shows heads and nothing else ----
for (const [x, z, name] of [[-2.6, -11, 'sandwall'], [3.2, -14.4, 'jersey'], [9, -11.6, 'sandwall'], [0.2, -20.6, 'jersey'], [6.4, -22.6, 'sandwall'], [-2.8, -28.4, 'sandwall'], [3.8, -31.8, 'jersey'], [10, -27.6, 'jersey']] as const) chin(name, x, z)

// ---- The wall that shows the kick of a gun. ----
b.box('slabwall', 13.6, 0, -16.6, 21, 3.7, -16.2, { tint: CON, soft: 0.04 })
for (const x of [13.7, 20.9]) b.box('painted', x - 0.16, 0, -16.2, x + 0.16, 3.9, -15.7, { tint: PAINT.navy, soft: 0.03 })

// ---- The hill to break: a square in the open, and what its three defenders stand behind ----
container(b, 1, -14, 0, -13.4, 'x', PAINT.teal); container(b, 0, -14, 2.6, -13.4, 'x', PAINT.red, -1); container(b, 2, -20, 0, -27, 'z', PAINT.gold)
chin('sandwall', -8.4, -23.4); chin('jersey', -14.6, -32.4); chin('sandwall', -9.2, -29.4, Math.PI / 2)
b.box('slabwall', -11.4, 0, -39.6, -6.2, 1.5, -36.4, { tint: CON, soft: 0.04 }); b.ramp('slabwall', 2, -6.2, 0, -39.2, -2.6, 1.5, -36.8, { tint: CON })
const HULK = [-17.4, -37.2, 0.42] as const
b.askew('painted', HULK[0], 0, HULK[1], 6, 1.4, 3.2, HULK[2], { hidden: true }); b.askew('painted', HULK[0], 1.4, HULK[1], 2.7, 2.15, 1.9, HULK[2] - 0.32, { hidden: true }); b.thing('rg_hulk', HULK[0], 0, HULK[1], HULK[2], { baked: true })
// Hill and lanes are two places: a row of sandbags between them.
for (const z of [-7.2, -14.6, -21.8, -33]) block(b, 'sandwall', -5.2, 0, z, Math.PI / 2, [2.4, 1.15, 0.8], 'canvas', { baked: true, stretch: [0.98, 1.03, 1] })

// ---- The room behind the wall of the kick: a door, two windows and half a roof, to throw things into ----
const room = (x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = 3) => b.box('slabwall', x0, y0, z0, x1, y1, z1, { tint: 0xe2d8c4, soft: 0.03 })
room(13.6, -38, 13.9, -25); room(20.9, -38, 21.2, -25); room(13.9, -38, 20.9, -37.7)
for (const [x0, x1] of [[13.9, 14.8], [16.3, 18.2], [19.9, 20.9]] as const) room(x0, -25.3, x1, -25)
room(14.8, -25.3, 16.3, -25, 0, 1.05); room(14.8, -25.3, 16.3, -25, 2.3, 3); room(18.2, -25.3, 19.9, -25, 2.35, 3)
b.opening('x', -25.3, -25, 14.8, 16.3, 1.05, 2.3, PAINT.orange).opening('x', -25.3, -25, 18.2, 19.9, 0, 2.35, PAINT.orange)
b.box('corrugated', 13.6, 3, -38, 21.2, 3.12, -32.6, { tint: PAINT.slate })
block(b, 'crate12', 15, 0, -30.4, 0, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate12', 20, 0, -36.6, 0, [1.2, 1.2, 1.2], 'planks')

// ---- Behind the firing line ----
b.prop('drum', -20, 0, 6, 1); b.prop('barrel', -19.2, 0, 6.3, 2); b.prop('case', 19.9, 0, 10.9, 1.5, 1.6)
block(b, 'rg_board', -5.9, 0, 13.3, Math.PI, [2.8, 2.25, 0.3], 'planks'); block(b, 'rg_shotup', 5.7, 0, 13.62, Math.PI, [2.9, 1.8, 0.4], 'painted')
block(b, 'longcrate', 12.3, 1.2, 12.9, 0.1, [1.2, 0.5, 0.5], 'planks'); block(b, 'crate12', 12.3, 0, 12.9, 0, [1.2, 1.2, 1.2], 'planks')

course(b)

b.spawn(0, 0, 6, 0); b.spawn(0, -6, 8, 0)
for (const [x, z, sx] of [[-2, -7.4, 0], [3.4, -8.2, 2.4], [8, -17, 0], [1.4, -17.4, 3], [6.4, -26.4, 2.4], [-1.6, -36, 0], [8.4, -39.6, 2]] as const) b.spot(7, 1, [x, 0, z], [sx, 1, 0], Math.PI)
b.spot(2, 0, [-13.5, 0, -25.4], [3.6, 3, 3.4]).spot(3, 0, [17.4, 0, -31.2], [2.6, 3, 3])
dress(b)

/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits)

export const range: GameMap = {
  id: 'range', name: 'Range', place: 'Fort Alder', sky: 'noon',
  sun: [0.62, 0.42, 0.5], sunColor: [6.6, 5.0, 3.5], skyPower: 1.9, haze: 0x9fc0d4, hazeFar: 3200, exposure: 0.56,
  air: { mist: 0.002, ground: 5, floor: 0, shafts: 0.8, lamps: 0.3 }, grade: { contrast: 1.12, saturation: 1.12 },
  bounds: [-23, -47, 63, 15], zones: ['Hill'], sites: ['A', 'B'], ground: b.ground,
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life,
}
