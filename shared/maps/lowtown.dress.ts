/** What makes Lowtown a night in a big city: its streets, its lamps, its steam, its signs, the houses behind and the train above. */
import type { Builder, V3 } from '../map.ts'
import { hang } from './lowtown.kit.ts'
import { floorPaint, paving, puddles } from './yards.ts'

const LINE = 0xe8e2cc
export function streets(b: Builder) {
  // Setts under the railway and in both squares, asphalt where cars go, a gutter of granite between them.
  paving(b, 'cobble', -36, -22, -23.5, 15.4, 0xa8b0b4); paving(b, 'cobble', 23.5, -22, 36, 15.8, 0xa8b0b4); paving(b, 'cobble', -23.5, -7.4, 23.5, 4.35, 0xa8b0b4)
  paving(b, 'granite', -23.5, 4.35, 23.5, 4.65, 0xc8ccd0); paving(b, 'asphalt', -23.5, 4.65, 23.5, 8.6, 0x9aa0a4)
  paving(b, 'asphalt', -23.5, 8.6, -13, 15.4, 0x9aa0a4); paving(b, 'asphalt', 13, 8.6, 23.5, 15.8, 0x9aa0a4); paving(b, 'asphalt', -36, 15.4, -24, 21, 0x9aa0a4); paving(b, 'asphalt', 19.6, 15.8, 36, 21, 0x9aa0a4)
  paving(b, 'asphalt', -23.5, -22, -9, -17.4, 0xa8a49c); paving(b, 'asphalt', 9, -22, 23.5, -17.4, 0xa8a49c); paving(b, 'asphalt', -12.5, -17.4, -8.5, -7.4, 0xa8a49c); paving(b, 'asphalt', 8.5, -17.4, 12.5, -7.4, 0xa8a49c)
  for (let x = -21; x <= 21; x += 4.2) floorPaint(b, 'line', x, 6.6, Math.PI / 2, 0.14, 2, LINE, 0.7)
  for (const x of [-13.6, -12.8, -12, 16, 16.8, 17.6]) floorPaint(b, 'line', x, 6.6, 0, 0.42, 3.4, LINE, 0.75)
  for (const [x, z] of [[-18, 5], [4, 5], [19, 8.2]] as const) b.thing('drain', x, 0, z, 0)
  for (const [x, z] of [[-16.4, 7.2], [3.4, 6], [20.6, 13], [-10.6, -12.6], [10.4, -14.8], [-30, 9], [30, -4]] as const) b.thing('manhole', x, 0, z, x)
  puddles(b, [[-21, 9.6, 3.4, 2.4], [-1, 5.4, 4.4, 1.6], [16.2, 13.6, 4, 2.8], [-10.4, -10.4, 2.6, 4], [10.6, -9.4, 2.6, 3.6], [-30, -2, 4.4, 5], [30.4, 6, 4, 5], [-13.4, -19.6, 4, 2.4], [13.2, -18.6, 4, 2.2], [21.6, 6, 3.4, 2]])
}

export function lights(b: Builder) {
  const lamp = (x: number, y: number, z: number, c: V3, reach: number, halo = 0.7) => b.light(x, y, z, c, reach, false, halo)
  const WARM: V3 = [10, 6.6, 3.6], WHITE: V3 = [11, 11.6, 11.4], TEAL: V3 = [1.4, 8.4, 8], PINK: V3 = [10, 1.6, 5.4]
  // Under the railway: a lamp on every post, warm, toward the middle, and the stalls' own bulbs.
  for (let x = -24.5; x <= 24.5; x += 7) for (const z of [-3.4, 3.4]) lamp(x, 3.2, z - Math.sign(z) * 0.95, WARM, 9, 0.6)
  for (const [x, z] of [[-14, -3.4], [-7, -3.4], [14, -3.4], [21, -3.4], [-14, 3.4], [-21, 3.4], [7, 3.4], [-1.7, -3.4]] as const) lamp(x, 2, z, [8, 5.6, 3.2], 6, 0)
  // Along the houses, and along the road.
  for (const x of [-20.4, -5.6, 5.6, 20.4]) lamp(x, 3, -6.6, WHITE, 9, 0)
  for (const x of [-21, -11, 0.6, 7, 17.6]) lamp(x, 5.6, 6.8, [15, 15.4, 16], 13, 0)
  // Lamps on the walls of the deck and the yards: whoever crosses there is seen.
  for (const s of [-1, 1]) { for (const x of [6.5, 11.9]) { hang(b, 'lt_sconce', 'x', 8.6, -1, s * x, 2.9); lamp(s * x, 2.6, 7.9, [8, 7.4, 6], 7, 0.4) } for (const [z, y] of [[10.6, 2.8], [14.4, 2.8]] as const) if (s * z !== 14.4) { hang(b, 'lt_sconce', 'z', s * 13, s as 1 | -1, z === 10.6 && s < 0 ? 9.15 : z, y); lamp(s * 13.8, 2.5, z, [8, 7.4, 6], 8, 0.4) } }
  for (const [x, z] of [[-33, 21], [-27.4, 21], [-21, 19.6], [22.4, 21], [27.6, 21], [33, 21], [16.4, 19]] as const) { hang(b, 'lt_sconce', 'x', z, -1, x, 3.3); lamp(x, 3, z - 0.8, [11, 9.6, 7], 10, 0.4) }
  // Signs throw their colour on the wet street.
  lamp(-5.1, 5, -6.3, PINK, 9, 0); lamp(-3.4, 4.4, -6.3, TEAL, 7, 0); lamp(-16, 3.7, -6.5, TEAL, 9, 0); lamp(16, 3.7, -6.5, [12, 4.2, 1.6], 9, 0); lamp(0, 8.6, 14.4, [2.6, 5.4, 12], 13, 0)
  // Rooms.
  for (const x of [-21.2, -18.2, -15]) for (const z of [-14.6, -10]) lamp(x, 3.5, z, [5.4, 6, 5.8], 8, 0)
  for (const [x, z] of [[-3.6, -14], [1.6, -14], [5.6, -14.6], [-1, -11.4], [4, -11.6], [-6.6, -12.4]] as const) lamp(x, 6.4, z, [12, 11.4, 13], 12, 0)
  for (const [x, z] of [[-5.6, -9], [0, -9], [4.4, -9], [-7, -12]] as const) lamp(x, 2.9, z, [8.4, 7, 9.4], 7, 0)
  for (const x of [16.6, 17.8, 19, 20.2]) lamp(x, 2.5, -12.4, [7, 4.2, 2], 6, 0.4); lamp(15.5, 2.5, -9.2, [7, 4.4, 2.2], 6, 0.4); for (const [x, z] of [[19, -15], [21.6, -15], [21.4, -10.4]] as const) lamp(x, 3.4, z, [11, 9.4, 7], 8, 0)
  // The deck, below and above.
  for (const s of [-1, 1]) { for (const x of [4.4, 9.6]) for (const z of [11, 14, 17.4]) lamp(s * x, 2.7, z, [8.4, 9.2, 9], 8, 0); lamp(s * 11.8, 6.6, 20, [15, 14, 11.6], 14, 0.9); lamp(s * 6.6, 6.4, 9.4, [10, 11, 12], 12, 0.7) }
  lamp(0, 5.6, 12.6, [11, 11.4, 11.4], 9, 0.5); lamp(0, 2.7, 19.4, [8, 9, 9], 8, 0)
  // Alley, gaps between the houses, squares.
  for (const x of [-27.2, -10.8, 17.4, 29]) lamp(x, 2.6, -21.2, [15, 10.4, 6], 10); lamp(-1.3, 4.4, -18.9, WHITE, 9); lamp(6.6, 4.4, -21, WHITE, 10); lamp(-7.6, 4.4, -21, WHITE, 10); lamp(12, 4, -20.8, TEAL, 8); lamp(-18.6, 4, -20.8, PINK, 8)
  for (const s of [-1, 1]) { lamp(s * 10.5, 4.2, -9.4, [13, 12.6, 11], 10); lamp(s * 10.5, 4.2, -15, [13, 12.6, 11], 10); lamp(s * 25, 3.6, -14.6, [12, 10, 7], 9); lamp(s * 31, 4.6, -18.6, [12, 11, 9], 10); for (const z of [-16, -5, 5, 10.4, 16.4]) lamp(s * 34, 3.2, z, WARM, 10); lamp(s * 29.4, 5.6, -9.6, [17, 16.6, 15], 14); lamp(s * 21.6, 5.4, 12.4, [19, 17, 13], 14); lamp(s * 18.4, 5.6, 17.4, [13, 13, 12.6], 11); lamp(s * 28.6, 5, 5, [16, 16, 15], 14, 0); lamp(s * 30.4, 5, 14.6, [14, 13, 11], 12) }
}

export function city(b: Builder) {
  b.thing('lt_city', 0, 0, 0); b.thing('lt_skyline', 0, 0, 0); b.thing('lt_tower', 128, 0, -150)
  b.thing('lt_billboard', -17, 9, 23.6, Math.PI); b.thing('lt_tank', -19.6, 13, -12.4); b.thing('lt_tank', 20, 13, -11, 0.4); b.thing('lt_aerials', -15, 13, -10); b.thing('lt_aerials', 16, 13, -13.4, 0.8); b.thing('lt_aerials', 24, 9, 21.6, 2.8)
  for (const x of [-49, -35, -21, -7, 7, 21, 35, 49]) b.thing('lt_mast', x, 8.8, 0)
  // Every minute the loop line comes through, once each way.
  b.thing('lt_train', -420, 8.96, 1.9, 0, { move: { kind: 'sail', far: 840, every: 58, along: [1, 0, 0] } }); b.thing('lt_train', 420, 8.96, -1.9, Math.PI, { move: { kind: 'sail', far: 840, every: 71, along: [-1, 0, 0], from: 30 } })
  // Names down the house fronts.
  hang(b, 'lt_up_hotel', 'x', -7.4, 1, -23, 6); hang(b, 'lt_up_tea', 'x', -7.4, 1, 13, 5.9); hang(b, 'lt_up_songs', 'x', -7.4, 1, 23, 6); hang(b, 'lt_up_radio', 'x', -7.4, 1, -13, 6)
  hang(b, 'lt_up_baths', 'x', 21, -1, -26.4, 5.4); hang(b, 'lt_up_songs', 'x', 21, -1, 25.4, 5.4); hang(b, 'lt_up_hotel', 'z', 35, -1, -10.4, 6.6); hang(b, 'lt_up_tea', 'z', -35, 1, 10.4, 6.4)
}

export function life(b: Builder) {
  // Pots, grates and kitchens.
  for (const [x, y, z] of [[-14.9, 1.5, -3.4], [-14.3, 1.4, -3.4], [-15, 1.5, 3.4], [16.4, 1.4, -16.4]] as const) b.alive('steam', x, y, z, { h: 1.1, r: 0.35, to: [0, 1, 0] })
  for (const [x, z] of [[-30, 9], [30, -4]] as const) b.alive('steam', x, 0.02, z, { h: 2.2, r: 0.9 }) // out of the covers behind both ends; in the lanes it would hide people
  for (const x of [-17.6, 10.9, 24.4]) b.alive('steam', x, 7.9, -21, { h: 3, r: 1, to: [0.3, 0.6, 1] })
  for (const [x, z] of [[-24.5, -2.4], [-10.5, 2.4], [3.5, -2.4], [17.5, 2.4]] as const) b.alive('moths', x, 3, z, { r: 0.7, many: 7 })
  for (const [x, z, h] of [[-52, -44, 26], [62, 40, 30], [30, -66, 34]] as const) b.alive('smoke', x, h, z, { h: 40, r: 3, tint: 0x4a4f5c })
}
