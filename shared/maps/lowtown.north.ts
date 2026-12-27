/** The north side: the back alley, and the three houses between it and the market. From west to east the laundrette, the arcade with its gallery, and the noodle bar. */
import { type Builder, GHOST } from '../map.ts'
import { ALLEY, DOOR, facade, hang, type Hole, skin, stand, UP, wall } from './lowtown.kit.ts'
import { paving } from './yards.ts'

const TEAL = 0x18d2c0, PINK = 0xff2f92, WARM = 0xffc070, STEEL = 0x24383c
export function north(b: Builder) {
  alley(b); laundrette(b); arcade(b); noodles(b)
}
/** Lamps in a row under a ceiling. */
const tubes = (b: Builder, places: readonly (readonly [number, number, number])[], tint: number, yaw = 0) => { for (const [x, y, z] of places) b.thing('lt_tube', x, y, z, yaw, { tint }) }

/** Low at both ends, a flight of steps up to its middle. */
function alley(b: Builder) {
  b.box('brick', -36, 0, -23, 36, 13, -22, { tint: 0xd8c8c0 })
  skin(b, 'slabwall', 'x', -22, 1, -35, 35, 0, 0.5, { tint: 0x8d918c, thick: 0.05 }); facade(b, 'x', -22, 1, -35, 35, [6.2, 9.3, 12.1], { every: 3.6, off: [[-2.8, 0.2]] })
  b.box('concrete', -5.8, 0, -22, 5.8, ALLEY, -17.4, { tint: 0xb4b4ae })
  b.stairs('concrete', 1, -9, 0, -22, -5.8, ALLEY, -17.4, { tint: 0xb4b4ae }); b.stairs('concrete', 2, 5.8, 0, -22, 9, ALLEY, -17.4, { tint: 0xb4b4ae })
  // Nobody looks along all of it: the lift house in its middle, bins at both ends.
  b.box('slabwall', -2.8, ALLEY, -22, 0.2, 5.6, -19.4, { tint: 0xc8ccc4 }); b.trim('x', -19.4, -19.36, -2.3, -0.3, ALLEY, 3.9, 'shutter', { tint: 0x2a8a88 }); b.trim('x', -19.42, -19.3, -2.45, -0.15, 3.9, 4.05, 'painted', { tint: STEEL })
  b.trim('x', -22, -19.3, -2.9, 0.3, 5.6, 5.72, 'concrete', { tint: 0x9a9d98, soft: 0.02 }); b.sign('GOODS LIFT', -1.3, 4.5, -19.38, 0, 2, 0.4, '#f0ead8')
  stand(b, 'lt_transformer', 2.8, ALLEY, -20, 4.6, 2.1, -17.4, 'metal', 0, { tint: 0x5f8f7c })
  for (const s of [-1, 1]) {
    stand(b, 'dumpster', s < 0 ? -15.2 : 12.6, 0, -22, s < 0 ? -13 : 14.8, 1.4, -20.8, 'metal', 0, { tint: s < 0 ? 0x2f7a6a : 0x9a4a30, stretch: [1.19, 1.03, 1.1] })
    stand(b, 'lt_bins', s < 0 ? -21.2 : 19.6, 0, -18.8, s < 0 ? -19.4 : 21.4, 1.3, -17.4, 'painted', s < 0 ? 0 : Math.PI)
  }
  for (const [x, y] of [[-17.6, 0.5], [10.9, 0.5], [24.4, 0.5]] as const) b.thing('lt_vent', x, y, -22, 0)
  for (const x of [-27.2, -10.8, 7.4, 17.4, 29]) door(b, 'x', -22, 1, x, x < -9 || x > 9 ? 0 : 0.9)
}
/** A steel door nobody opens tonight, with a lamp over it. */
function door(b: Builder, along: 'x' | 'z', p: number, face: 1 | -1, a: number, y = 0, tint = 0x3a6a70) {
  if (y > 0) return
  skin(b, 'painted', along, p, face, a - 0.62, a + 0.62, y, y + 2.24, { tint: 0x20282b, thick: 0.03 }); skin(b, 'painted', along, p, face, a - 0.52, a + 0.52, y, y + 2.14, { tint, thick: 0.05 }); skin(b, 'metal', along, p, face, a + 0.3, a + 0.42, y + 1, y + 1.08, { tint: 0xc0c4c6, thick: 0.11 })
  hang(b, 'lt_sconce', along, p, face, a, y + 2.7)
}

function laundrette(b: Builder) {
  const M = 'plaster', x0 = -23.5, x1 = -12.5, CREAM = 0xe6dfcc
  const n: Hole[] = [[-16.6, -14.2, 0, DOOR]], s: Hole[] = [[-21.8, -19, 0, DOOR], [-17.4, -13.8, 1.1, 2.7]], w: Hole[] = [[-12.4, -9.8, 0, DOOR]], e: Hole[] = [[-16, -13.4, 0, DOOR], [-11.8, -9.6, 1.1, 2.7]] // The window on the east is a second way in: with the door alone the laundrette held itself.
  wall(b, M, 'x', -17.4, -17, x0, x1, 0, 4, n, { tint: CREAM }); wall(b, M, 'x', -7.8, -7.4, x0, x1, 0, 4, s, { tint: CREAM }); wall(b, M, 'z', x0, x0 + 0.4, -17, -7.8, 0, 4, w, { tint: CREAM }); wall(b, M, 'z', x1 - 0.4, x1, -17, -7.8, 0, 4, e, { tint: CREAM })
  b.box('redbrick', x0, 4, -17.4, x1, 13, -7.4, { tint: 0xe0c4b4 })
  house(b, x0, x1, [n, s, w, e], 'tiles', 0x2c9a96, 0xd8dedc, STEEL, 0.24)
  // Inside: white tiles as high as a man, a teal line, cool light.
  inside(b, x0, x1, 0, 4, [n, s, w, e], 'tiles', 0xf2f6f2, 0x2c9a96, 'plaster', 0xbfe0dc)
  paving(b, 'checker', x0 + 0.4, -17, x1 - 0.4, -7.8, 0xcfe4e0); b.box('plaster', x0 + 0.4, 3.94, -17, x1 - 0.4, 4, -7.8, { flags: GHOST, tint: 0xe8eeea })
  tubes(b, [[-21.2, 3.94, -14.6], [-18.2, 3.94, -14.6], [-15, 3.94, -14.6], [-21.2, 3.94, -10], [-18.2, 3.94, -10], [-15, 3.94, -10]], 0xe4f4f0)
  // Washers in the middle, dryers along the north.
  stand(b, 'lt_washers', -20.6, 0, -12.7, -15.8, 1.2, -11.4, 'metal'); stand(b, 'lt_dryers', -22.9, 0, -17, -17.6, 1.9, -16.2, 'metal'); stand(b, 'lt_folding', -16.4, 0, -8.8, -14.6, 0.9, -7.9, 'timber')
  hang(b, 'lt_neon_bubble', 'x', -7.4, 1, -16, 3.62); hang(b, 'lt_flat_open', 'x', -7.42, 1, -18.2, 2.1)
  b.sign('WASH 4   DRY 2', -20.25, 3.5, -16.98, 0, 3, 0.4, '#1f7f80'); b.sign('NO SHOES IN THE DRYERS', -12.92, 3.35, -10.7, -Math.PI / 2, 2.4, 0.3, '#1f7f80')
}
/** A worn step of granite in every doorway: the street ends at the wall and the shop's floor begins behind it. */
function sills(b: Builder, along: 'x' | 'z', p: number, face: 1 | -1, holes: readonly Hole[]) {
  const p0 = Math.min(p, p - face * 0.4), p1 = Math.max(p, p - face * 0.4)
  for (const [h0, h1, y0] of holes) if (!y0) along === 'x' ? paving(b, 'granite', h0, p0, h1, p1, 0xb8bcc0) : paving(b, 'granite', p0, h0, p1, h1, 0xb8bcc0)
}
/** The outside of a house with a shop in it: a coat as high as the hip, frames around the holes, a ledge, windows above. Holes come as north, south, west, east. */
function house(b: Builder, x0: number, x1: number, [n, s, w, e]: readonly Hole[][], coat: string, tint: number, frame: number, ledge: number, balcony: number) {
  const sides = [['x', -17.4, -1, x0, x1, n], ['x', -7.4, 1, x0, x1, s], ['z', x0, -1, -17.4, -7.4, w], ['z', x1, 1, -17.4, -7.4, e]] as const
  for (const [along, p, face, a0, a1, holes] of sides) {
    skin(b, coat, along, p, face, a0, a1, 0, 1, { holes, tint, thick: 0.03 }); skin(b, 'concrete', along, p, face, a0 - 0.1, a1 + 0.1, 3.9, 4.12, { tint: 0xb4ada0, thick: 0.12 })
    facade(b, along, p, face, a0, a1, [5.9, 8.9, 11.7], { balcony: along === 'x' && face > 0 ? 0 : balcony, tint: frame })
    for (const [h0, h1, y0, y1] of holes) b.opening(along, Math.min(p, p - face * 0.4), Math.max(p, p - face * 0.4), h0, h1, y0, y1, ledge)
    sills(b, along, p, face, holes)
    skin(b, 'concrete', along, p, face, a0 - 0.16, a1 + 0.16, 12.86, 13.1, { tint: 0xb4ada0, thick: 0.16 })
  }
}
/** The inside of its walls: a coat up to 1.9, a line, paint above. */
function inside(b: Builder, x0: number, x1: number, y0: number, y1: number, [n, s, w, e]: readonly Hole[][], low: string, tint: number, line: number, high: string, paint: number) {
  for (const [along, p, face, a0, a1, holes] of [['x', -17, 1, x0 + 0.4, x1 - 0.4, n], ['x', -7.8, -1, x0 + 0.4, x1 - 0.4, s], ['z', x0 + 0.4, 1, -17, -7.8, w], ['z', x1 - 0.4, -1, -17, -7.8, e]] as const) {
    skin(b, low, along, p, face, a0, a1, y0, 1.9, { holes, tint }); skin(b, low, along, p, face, a0, a1, 1.9, 2, { holes, tint: line, thick: 0.03 }); skin(b, high, along, p, face, a0, a1, 2, y1, { holes, tint: paint, thick: 0.01 }); skin(b, 'painted', along, p, face, a0, a1, y0, 0.1, { holes, tint: 0x2a3034, thick: 0.035 })
  }
}

/** Two floors in one room: the landing at the alley's height, steps down to the machines, stairs up to the gallery and out onto the footbridge. */
function arcade(b: Builder) {
  const M = 'redbrick', x0 = -8.5, x1 = 8.5, WALL = { tint: 0xc4b4c4 }
  const n: Hole[] = [[-1.5, 1.5, ALLEY, ALLEY + DOOR]], s: Hole[] = [[-6.9, -4.3, 0, DOOR], [4.3, 6.9, 0, DOOR], [-2.6, 2.6, 1.1, 2.7], [-1.5, 1.5, UP, UP + DOOR]], w: Hole[] = [[-12.6, -10, 0, DOOR]]
  wall(b, M, 'x', -17.4, -17, x0, x1, 0, 7, n, WALL); wall(b, M, 'x', -7.8, -7.4, x0, x1, 0, 7, s, WALL)
  for (const k of [-1, 1]) wall(b, M, 'z', k < 0 ? x0 : x1 - 0.4, k < 0 ? x0 + 0.4 : x1, -17, -7.8, 0, 7, w, WALL)
  b.box('concrete', x0, 7, -17.4, x1, 7.3, -7.4, { tint: 0x8d918c })
  // Outside: plum tiles, a line of light along the top of them and along the roof.
  for (const [along, p, face, a0, a1, holes] of [['x', -17.4, -1, x0, x1, n], ['x', -7.4, 1, x0, x1, s], ['z', x0, -1, -17.4, -7.4, w], ['z', x1, 1, -17.4, -7.4, w]] as const) {
    skin(b, 'tiles', along, p, face, a0, a1, 0, 1, { holes, tint: 0x9a3a74, thick: 0.03 }); skin(b, 'concrete', along, p, face, a0 - 0.12, a1 + 0.12, 7, 7.36, { tint: 0x6a6474, thick: 0.14 }); skin(b, 'lamp', along, p, face, a0, a1, 6.86, 6.9, { tint: PINK, thick: 0.05 })
    for (const [h0, h1, y0, y1] of holes) b.opening(along, Math.min(p, p - face * 0.4), Math.max(p, p - face * 0.4), h0, h1, y0, y1, 0x3a2a4a)
    sills(b, along, p, face, holes)
  }
  // Inside: lilac paint that lets every colour of armour stand out, dark skirting, bright lines.
  for (const [along, p, face, a0, a1, holes] of [['x', -17, 1, -8.1, 8.1, n], ['x', -7.8, -1, -8.1, 8.1, s], ['z', -8.1, 1, -17, -7.8, w], ['z', 8.1, -1, -17, -7.8, w]] as const) {
    skin(b, 'plaster', along, p, face, a0, a1, 0, 7, { holes, tint: 0xa9a0dc, thick: 0.01 }); skin(b, 'painted', along, p, face, a0, a1, 0, 0.16, { holes, tint: 0x241c34, thick: 0.035 })
    skin(b, 'lamp', along, p, face, a0, a1, 2.92, 2.96, { holes, tint: TEAL, thick: 0.03 }); skin(b, 'painted', along, p, face, a0, a1, 6.2, 7, { tint: 0x2c2444, thick: 0.03 })
  }
  paving(b, 'checker', -8.1, -17, 8.1, -7.8, 0xa89ad0)
  for (const x of [-6, -2, 2, 6]) b.box('lamp', x - 0.03, 6.94, -16.6, x + 0.03, 6.97, -8.2, { flags: GHOST, tint: Math.abs(x) > 4 ? 0x7a1a4a : 0x0c6a62 })
  tubes(b, [[-3.6, 7, -14], [1.6, 7, -14], [5.6, 7, -14.6], [-1, 7, -11.4], [4, 7, -11.6], [-6.6, 7, -12.4]], 0xf0eaff)
  b.box('slab', -2, 0, -17, 2, ALLEY, -14.4, { tint: 0xb8b0d8 }); b.stairs('slab', 4, -2, 0, -14.4, 2, ALLEY, -11.6, { tint: 0xb8b0d8 })
  // Up to the gallery on the west, along it, and over the front to the bridge. In the east it ends above the machines.
  b.stairs('tread', 2, -5.2, ALLEY, -17, -2, UP, -15, { tint: 0xb4b8d0 })
  b.box('slab', -8.1, UP - 0.3, -17, -5.2, UP, -7.8, { tint: 0xb8b0d8 }); b.box('slab', -5.2, UP - 0.3, -10.4, 5.4, UP, -7.8, { tint: 0xb8b0d8 })
  b.box('lamp', -5.2, UP - 0.2, -10.42, 5.4, UP - 0.14, -10.4, { flags: GHOST, tint: TEAL }); b.box('lamp', -5.2, UP - 0.2, -15, -5.18, UP - 0.14, -10.4, { flags: GHOST, tint: TEAL }); b.box('lamp', 5.4, UP - 0.2, -10.4, 5.42, UP - 0.14, -7.8, { flags: GHOST, tint: TEAL })
  for (const [u0, v0, u1, v1] of [[-5.2, -15, -5.2, -10.4], [-5.2, -10.4, 5.4, -10.4], [5.4, -10.4, 5.4, -7.8]] as const) b.rail(u0, UP, v0, u1, v1, 0xd8d4e8)
  // Machines one climbs by, and rows of them for cover.
  stand(b, 'lt_cabpair', 7.24, 0, -9.9, 8.07, 1.9, -8.3, 'painted', -Math.PI / 2); stand(b, 'lt_prizes', -4.1, 0, -10.35, -1.7, 1.2, -9.15, 'metal'); stand(b, 'lt_pushers', -8, 0, -15.4, -6.4, 1.3, -13.4, 'metal')
  // Three in the way of a look from door to door: both sides stood in it after four seconds.
  stand(b, 'lt_cabs', -5.2, 0, -13.6, -3.6, 1.9, -11.6, 'painted'); stand(b, 'lt_cabs', 3.6, 0, -12.7, 5.2, 1.9, -10.7, 'painted'); stand(b, 'lt_cabtrio', -1.05, 0, -10.73, 1.05, 1.9, -9.92, 'painted')
  hang(b, 'lt_neon_comet', 'x', -7.4, 1, -5.1, 5.1, { size: 0.8 }); hang(b, 'lt_flat_arrow', 'x', -7.4, 1, 3.1, 4.6, { size: 1.3 }); hang(b, 'lt_flat_open', 'x', -7.42, 1, 3.4, 2.1)
  b.sign('MACHINES ON TWO FLOORS', 5.3, 3.4, -7.36, 0, 4, 0.42, '#ffe2f0', 'board'); b.sign('CHANGE', 8.06, 1.7, -14.6, -Math.PI / 2, 1.3, 0.4, '#ffe08a')
}

function noodles(b: Builder) {
  const M = 'plaster', x0 = 12.5, x1 = 23.5, CLAY = 0xe0b494
  const n: Hole[] = [[13.6, 16, 0, DOOR]], s: Hole[] = [[19, 21.8, 0, DOOR], [13.6, 17.4, 1.1, 2.7]], w: Hole[] = [[-16, -13.4, 0, DOOR]], e: Hole[] = [[-12.4, -9.8, 0, DOOR]]
  wall(b, M, 'x', -17.4, -17, x0, x1, 0, 4, n, { tint: CLAY }); wall(b, M, 'x', -7.8, -7.4, x0, x1, 0, 4, s, { tint: CLAY }); wall(b, M, 'z', x0, x0 + 0.4, -17, -7.8, 0, 4, w, { tint: CLAY }); wall(b, M, 'z', x1 - 0.4, x1, -17, -7.8, 0, 4, e, { tint: CLAY })
  b.box('plaster', x0, 4, -17.4, x1, 13, -7.4, { tint: 0xd0c0a4 })
  house(b, x0, x1, [n, s, w, e], 'timber', 0x8a3a2a, 0x5a3a2a, 0x7a2f22, 0.3)
  inside(b, x0, x1, 0, 4, [n, s, w, e], 'timber', 0xc88a5a, 0x7a2f22, 'plaster', 0xf0dcb8)
  paving(b, 'tiles', x0 + 0.4, -17, x1 - 0.4, -7.8, 0x9aa89c); b.box('timber', x0 + 0.4, 3.94, -17, x1 - 0.4, 4, -7.8, { flags: GHOST, tint: 0x9a6a48 })
  for (let z = -16; z < -8; z += 1.6) b.box('timber', x0 + 0.4, 3.74, z - 0.08, x1 - 0.4, 3.96, z + 0.08, { flags: GHOST, tint: 0x6a3a24, soft: 0.01 })
  // The kitchen behind its counter, tables by the window.
  stand(b, 'lt_noodlebar', 16, 0, -12.9, 20.8, 1.15, -12, 'timber'); stand(b, 'lt_kitchen', 17.6, 0, -17, 23, 1.9, -16.2, 'metal'); stand(b, 'lt_table', 14.6, 0, -10.3, 16.4, 0.9, -9.1, 'timber')
  for (const x of [16.6, 17.8, 19, 20.2]) b.thing('lt_pendant', x, 3.94, -12.4, x, { tint: x % 2 > 1 ? 0xd8501f : 0xd89040, move: { kind: 'swing', far: 0.02, every: 5 + x % 3 } })
  b.thing('lt_pendant', 15.5, 3.94, -9.7, 0, { tint: 0xd89040 })
  tubes(b, [[19, 3.74, -15], [21.6, 3.74, -15]], 0xfff0d8)
  hang(b, 'lt_neon_noodles', 'x', -7.4, 1, 16, 3.62); hang(b, 'lt_flat_open', 'x', -7.42, 1, 18.2, 2.1)
  b.sign('BROTH SINCE DUSK', 17.2, 3.25, -16.98, 0, 2.8, 0.42, '#7a2f22'); b.box('lamp', 13.7, 2.62, -7.6, 17.3, 2.66, -7.56, { flags: GHOST, tint: WARM })
}
