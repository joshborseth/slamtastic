/** The south side: a parking deck with cars below and above, its ramp in the west, its stairs in the east, and the yards at both of its ends. */
import { type Builder, GHOST } from '../map.ts'
import { facade, hang, type Hole, skin, stand, UP, wall } from './lowtown.kit.ts'
import { floorPaint, paving } from './yards.ts'

const STONE = 0xd4d8d2, BLUE = 0x2a6ab8, YELLOW = 0xf0b828, CARS = [0x2a4a6a, 0x8a2a2a, 0xc8c4b8, 0x2f6a5a, 0x5a5f66, 0xb87a2a, 0x3a3f5a, 0x9ab0b8]
export function deck(b: Builder) {
  const M = 'slabwall', S = UP - 0.3, C = { tint: STONE }
  b.box('redbrick', -36, 0, 21, 36, 9, 22, { tint: 0xd8c4b8 }); facade(b, 'x', 21, -1, -35, 35, [2.6, 5.7, 8.2], { every: 3.4, off: [[-24, -13], [13, 19.6], [-13, 13]] }); facade(b, 'x', 21, -1, -13, 13, [5.7, 8.2], { every: 3.4, balcony: 0.2 })
  const n: Hole[] = [[-10.6, -7.2, 0, S], [7.2, 10.6, 0, S], [-5.8, -2.6, 1.1, 2.6], [2.6, 5.8, 1.1, 2.6]], w: Hole[] = [[9.4, 12.6, 0, S]], e: Hole[] = [[12.4, 15.4, 0, S]]
  wall(b, M, 'x', 8.6, 9, -13, 13, 0, S, n, C); wall(b, M, 'z', -13, -12.6, 9, 21, 0, S, w, C); wall(b, M, 'z', 12.6, 13, 9, 21, 0, S, e, C)
  b.box('concrete', -13, S, 8.6, 13, UP, 21, C)
  b.box(M, -2.2, 0, 11.4, 2.2, S, 16.8, C); b.box(M, -2.2, S, 13.6, 2.2, 6.2, 16.8, C)
  for (const s of [-1, 1]) b.box(M, s * 7.4 - 0.35, 0, 14.6, s * 7.4 + 0.35, S, 15.3, C)
  stand(b, 'lt_booth', -11.4, 0, 11.2, -10, 2.4, 12.6, 'metal', 0, { tint: 0x1a525c })
  // The edge upstairs, open where the bridge, the ramp and the stairs come in.
  wall(b, M, 'x', 8.6, 8.85, -13, 13, UP, UP + 1.05, [[-1.5, 1.5, UP, 9]], C)
  wall(b, M, 'z', -13, -12.75, 8.85, 21, UP, UP + 1.05, [[15.4, 19.6, UP, 9]], C); wall(b, M, 'z', 12.75, 13, 8.85, 21, UP, UP + 1.05, [[15.8, 19, UP, 9]], C)
  paint(b, n, w, e, S)
  // Cars.
  let k = 0
  const car = (x: number, y: number, z: number, along: 'x' | 'z', cover = false) => {
    const w = along === 'x' ? 2.2 : 0.9, d = along === 'x' ? 0.9 : 2.2, c = along === 'x' ? [1.2, 0.8] : [0.8, 1.2], i = k++, yaw = (along === 'x' ? Math.PI / 2 : 0) + (i % 3 ? 0 : Math.PI)
    b.box('metal', x - w, y, z - d, x + w, y + 0.95, z + d, { hidden: true }); b.box('metal', x - c[0], y + 0.95, z - c[1], x + c[0], y + 1.45, z + c[1], { hidden: true })
    if (cover) b.thing('coveredcar', x, y, z, yaw, { tint: 0x9ab0b8 }); else b.thing('lt_sedan', x, y, z, yaw, { tint: CARS[i % 8], stretch: [1.02, 1.13, 0.98] })
  }
  car(-10.2, 0, 18.7, 'z'); car(-4.6, 0, 18.7, 'z', true); car(4.6, 0, 18.7, 'z'); car(10.2, 0, 18.7, 'z'); car(-6.2, 0, 14, 'x'); stand(b, 'lt_van', 4, 0, 11.2, 8.6, 2.1, 13, 'metal', Math.PI / 2, { stretch: [0.92, 1.07, 0.98], tint: 0x2f7a8a })
  car(-7.6, UP, 11.4, 'z'); car(7.6, UP, 11.4, 'z', true); car(-5, UP, 18.7, 'z'); car(5, UP, 18.7, 'z')
  // The ramp for the cars, the stairs for everybody.
  b.ramp('concrete', 1, -24, 0, 15.4, -13, UP, 19.6, C); b.box('redbrick', -24, 0, 19.6, -13, 9, 21, { tint: 0xd8c4b8 }); facade(b, 'x', 19.6, -1, -24, -13, [5.9, 8.2], { every: 2.75, balcony: 0.4 })
  wall(b, M, 'x', 15.15, 15.4, -19, -13, 0, UP + 1, [], C)
  b.stairs('concrete', 2, 13, 0, 15.8, 19.6, UP, 19, C); b.box('redbrick', 13, 0, 19, 19.6, 9, 21, { tint: 0xd8c4b8 }); facade(b, 'x', 19, -1, 13, 19.6, [5.9, 8.2], { every: 2.2 })
  b.rail(13, UP, 15.8, 13.1, 15.8, YELLOW)
  // The yards.
  for (const x of [-19.7, -18.3]) stand(b, 'lt_crates', x - 0.7, 0, 10.4, x + 0.7, 1.3, 12, 'timber', x < -19 ? 0 : Math.PI)
  stand(b, 'lt_freezers', 18.2, 0, 10, 21, 1.3, 11.6, 'metal', 0, { stretch: [1, 1, 0.8] })
  // A van between the yard and the deck: whoever holds the yard is not shot from the road, the lower door and the upper floor at once.
  stand(b, 'lt_van', 14.8, 0, 9.25, 16.6, 2.1, 13.45, 'metal', 0, { tint: 0x9cc4b8 })
}

/** Everything flat: bands of colour, bays, numbers as high as a man, strips of light under the slab. */
function paint(b: Builder, n: Hole[], w: Hole[], e: Hole[], S: number) {
  paving(b, 'floor', -13, 8.6, 13, 21, 0xd8dcd8)
  for (const [along, p, face, a0, a1, holes] of [['x', 9, 1, -12.6, 12.6, n], ['z', -12.6, 1, 9, 21, w], ['z', 12.6, -1, 9, 21, e], ['x', 21, -1, -12.6, 12.6, []]] as const) {
    skin(b, 'plaster', along, p, face, a0, a1, 0, S, { holes, tint: 0xe2e8e6, thick: 0.01 }); skin(b, 'painted', along, p, face, a0, a1, 0, 1.1, { holes, tint: BLUE, thick: 0.02 }); skin(b, 'painted', along, p, face, a0, a1, 1.1, 1.18, { holes, tint: YELLOW, thick: 0.025 })
  }
  for (const [along, p, face, a0, a1, holes] of [['x', 8.6, -1, -13, 13, n], ['z', -13, -1, 8.6, 21, w], ['z', 13, 1, 8.6, 21, e]] as const) { skin(b, 'painted', along, p, face, a0, a1, S - 0.02, UP + 0.1, { tint: BLUE, thick: 0.03 }); skin(b, 'lamp', along, p, face, a0, a1, UP + 0.1, UP + 0.14, { tint: 0x2a78ff, thick: 0.05 }); if (along === 'x') for (const [h0, h1, y0, y1] of holes) b.opening('x', 8.6, 9, h0, h1, y0, y1, 0x24344a) }
  // The core: yellow below, blue above, and what floor this is.
  for (const [y0, y1, z0, tint, text] of [[0, S, 11.4, YELLOW, '1'], [UP, 6.2, 13.6, BLUE, '2']] as const) {
    for (const [along, p, face, a0, a1] of [['x', z0, -1, -2.2, 2.2], ['x', 16.8, 1, -2.2, 2.2], ['z', -2.2, -1, z0, 16.8], ['z', 2.2, 1, z0, 16.8]] as const) { skin(b, 'painted', along, p, face, a0, a1, y0, y1, { tint, thick: 0.012 }); skin(b, 'painted', along, p, face, a0, a1, y0, y0 + 0.14, { tint: 0x20282c, thick: 0.03 }) }
    for (const [x, z, yaw] of [[0, z0 - 0.03, Math.PI], [0, 16.83, 0], [-2.23, (z0 + 16.8) / 2, -Math.PI / 2], [2.23, (z0 + 16.8) / 2, Math.PI / 2]] as const) b.sign(text, x, y0 + 1.55, z, yaw, 1.7, 2, y0 ? '#f4f0e4' : '#1a2430', 'paint')
  }
  // Its door, on both floors, and what hangs beside the numbers.
  for (const y of [0, UP]) { skin(b, 'painted', 'x', 16.8, 1, 1.04, 2.06, y, y + 2.2, { tint: 0x20282c, thick: 0.03 }); skin(b, 'metal', 'x', 16.8, 1, 1.12, 1.98, y, y + 2.12, { tint: 0xa8b0b4, thick: 0.05 }); skin(b, 'painted', 'x', 16.8, 1, 1.52, 1.58, y, y + 2.12, { tint: 0x20282c, thick: 0.055 }); b.sign('LIFT RESTS TODAY', 1.55, y + 2.38, 16.83, 0, 1.3, 0.2, y ? '#f4f0e4' : '#1a2430') }
  for (const s of [-1, 1]) for (const [i, z] of [12.1, 16].entries()) b.decal(`poster:${(i * 3 + s + 6) % 6}`, s * 2.216, 1.75, z, s * Math.PI / 2, 0.8, 1.15)
  b.trim('x', 13.5, 16.9, -2.3, 2.3, 6.2, 6.32, 'concrete', { tint: 0x9a9d98, soft: 0.02 }); b.thing('lt_neon_park', 0, 6.3, 15.2, 0)
  for (const s of [-1, 1]) {
    b.trim('z', s * 7.4 - 0.37, s * 7.4 + 0.37, 14.58, 15.32, 0, 1.2, 'painted', { tint: YELLOW }); b.trim('z', s * 7.4 - 0.375, s * 7.4 + 0.375, 14.575, 15.325, 0.5, 0.75, 'painted', { tint: 0x20282c })
    for (const x of [4.4, 9.6]) for (const z of [11, 14, 17.4]) b.thing('lt_tube', s * x, S, z, z === 14 ? 0 : Math.PI / 2, { tint: 0xf2f8f4 })
    for (const x of [2.2, 7.4, 12]) floorPaint(b, 'line', s * x, 18.8, 0, 0.12, 4.2, 0xf2eedc, 0.8)
    for (const x of [2.6, 7.4, 12]) floorPaint(b, 'line', s * x, 18.8, 0, 0.12, 4.2, 0xf2eedc, 0.8, UP); for (const x of [5, 10]) floorPaint(b, 'line', s * x, 11.2, 0, 0.12, 4.2, 0xf2eedc, 0.8, UP)
    floorPaint(b, `text:${s < 0 ? 'A' : 'B'}`, s * 10.2, 14.4, s < 0 ? -Math.PI / 2 : Math.PI / 2, 1.5, 1.7, 0xf2eedc, 0.75, UP); floorPaint(b, 'arrow', s * 11.2, 15, s < 0 ? 0 : Math.PI, 0.9, 2.2, 0xf2eedc, 0.7)
    b.thing('lt_barrier', s * 13.3, 0, s < 0 ? 9.1 : 15.7, s < 0 ? -Math.PI / 2 : Math.PI / 2)
  }

  hang(b, 'lt_flat_arrow', 'x', 8.6, -1, -9.1, 3.85, { size: 1.1 }); b.sign('PARKING   2 FLOORS', 5.2, 3.86, 8.56, Math.PI, 4.4, 0.5, '#e8f0ff', 'board'); b.sign('MIND YOUR HEAD  3.0', 9, 3.3, 8.53, Math.PI, 3, 0.3, '#ffd23a')
  b.box('lamp', -13, S - 0.03, 9.02, 13, S, 9.06, { flags: GHOST, tint: 0x2a78ff })
  // The long wall of the ramp, seen from the whole square: the house's blue band goes on over it, and it says where the ramp goes.
  skin(b, 'painted', 'x', 15.15, -1, -19, -13, S - 0.02, UP + 0.5, { tint: BLUE, thick: 0.012 }); skin(b, 'painted', 'x', 15.15, -1, -19, -13, 0, 0.32, { tint: YELLOW, thick: 0.012 })
  b.sign('UP TO THE TOP DECK', -16, S + 0.39, 15.12, Math.PI, 4.6, 0.42, '#f4f0e4'); for (const x of [-18.2, -13.9]) hang(b, 'lt_flat_arrow', 'x', 15.2, -1, x, 2.5, { size: 0.9 })
}
