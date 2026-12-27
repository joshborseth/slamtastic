/** The two big houses that face each other over the train: the station hall with its cafe, and the hotel with its dining room. A gallery runs along the front of each. */
import type { V3 } from '../map.ts'
import { P, U, type Half, type Hole } from './halden.half.ts'

export const FRONT: readonly Hole[] = [[-1.8, 1, P, 3.8], [4.4, 6.4, P, 3.8], [-7, -5.4, 2, 3.4], [2, 3.6, 2, 3.4], [8.7, 10.3, 2, 3.3], [11.1, 13, P, 3.6]]
export const ABOVE: readonly Hole[] = [[-6.6, -4.8, U + 1, 7.4], [-3.4, -1.6, U + 1, 7.4], [0.4, 2.2, U + 1, 7.4], [4.2, 6, U + 1, 7.4]]
export const TOP = 9
const WEST: readonly Hole[] = [[-18.4, -16.4, P, 3.5], [-13.5, -11.7, U, 7]], EAST: readonly Hole[] = [[-17, -14.7, P, 3.6]], SIDE: readonly Hole[] = [[-17.8, -15.6, P, 3.6], [-13.6, -11.8, 2, 3.3]]
/** Light from old bulbs, from a fire, and from a cold tube. */
export const WARM: V3 = [6.7, 6, 4.9], FIRE: V3 = [10, 4.6, 1.5], COLD: V3 = [5, 6.6, 7.4]

export function house(h: Half) {
  // Oak that has darkened: over a yellow floor under yellow lamps nobody could tell a soldier from the room.
  const oak = { tint: 0xa09c98 }, under = h.of(undefined, oak), floor = h.of('checker', 'parquet'), stone = h.of(0xd6dade, 0xf2ead8), upper = h.of('granite', 'larch')
  // Floors, with the hole for the stairs to the tunnel.
  h.box(floor, -8, -0.2, -21, -5, P, -9.5, under); h.box(floor, -5, -0.2, -21, -2.4, P, -19, under); h.box(floor, -5, -0.2, -12.5, -2.4, P, -9.5, under); h.box(floor, -5, 0.65, -14.4, -2.4, P, -12.5, under); h.box(floor, -2.4, -0.2, -21, 7.8, P, -9.5, under); h.box(h.of('parquet', 'planks'), 7.8, -0.2, -21, 14, P, -9.5, oak)

  // The big room: heavy below, lighter from the gallery on.
  for (const [mat, y0, y1, tint] of [[h.of('granite', 'plaster'), P, U + 0.12, stone], [upper, U + 0.12, TOP, h.of(0xe2e5e8, 0xe0b48c)]] as const) {
    const look = { tint }
    h.wall(mat, 'x', -9.9, -9.5, -8, 8, y0, y1, [...FRONT.slice(0, 4), ...ABOVE], look); h.wall(mat, 'x', -21, -20.6, -8, 8, y0, y1, [], look)
    h.wall(mat, 'z', -8, -7.6, -20.6, -9.9, y0, y1, WEST, look); h.wall(mat, 'z', 7.6, 8, -20.6, -9.9, y0, y1, EAST, look)
  }
  // The small one beside it.
  const low = h.of('granite', 'plaster')
  h.wall(low, 'x', -9.9, -9.5, 8, 14, P, 5, FRONT.slice(4), { tint: stone }); h.wall(low, 'x', -21, -20.6, 8, 14, P, 5, [], { tint: stone }); h.wall(low, 'z', 13.6, 14, -20.6, -9.9, P, 5, SIDE, { tint: stone })
  h.box('planks', 8, 5, -21, 14.2, 5.2, -9.3, { tint: h.of(0xd8c4a0, 0xc89a70) })
  h.stairs('granite', 2, 14, 0, -18, 16.4, P, -15.4)
  inside(h)

  // The gallery, and the stairs that lead up to it along the back wall.
  const deck = h.of('parquet', 'planks'), pale = { tint: h.of(0xa8a098, 0xa89888) }
  h.box(deck, -7.6, U - 0.3, -14.5, 7.6, U, -9.9, pale); h.box(deck, 5.4, U - 0.3, -20.6, 7.6, U, -14.5, pale)
  h.stairs(h.of('granite', 'planks'), 1, -0.4, P, -20.6, 5.4, U, -18.9, { tint: h.of(0xe6e8ea, 0xb98a5c) })
  h.guard(-7.6, U, -14.46, 5.4, -14.46).guard(5.44, U, -18.9, 5.44, -14.46)
  // Boards along the wall under the windows, with a rail on top.
  h.ghost('larch', -7.6, U, -9.95, 7.6, U + 0.92, -9.9, { tint: h.of(0x4f7468, 0xffffff) }).ghost('timber', -7.6, U + 0.92, -9.99, 7.6, U + 0.99, -9.9, { tint: h.of(0x3a4c44, 0x7a4c2c), soft: 0.02 })
  for (const x of [-1.2, 1.8, 5.2]) h.box('ashlar', x - 0.18, P, -14.5, x + 0.18, U - 0.3, -14.14, { tint: 0xe6e4dc, hidden: h.s < 0 })
  // Around the stairs down.
  const curb = h.of('granite', 'larch'), cap = { tint: h.of(0xe6e4dc, 0x7a4c2c), soft: 0.02 }
  h.box(curb, -5.2, P, -19, -5, P + 1, -14.2); h.box(curb, -2.4, P, -19, -2.2, P + 1, -14.2); h.box(curb, -5, P, -14.4, -2.4, P + 1, -14.2)
  h.ghost(h.of('ashlar', 'timber'), -5.24, P + 1, -19, -4.96, P + 1.06, -14.16, cap).ghost(h.of('ashlar', 'timber'), -2.44, P + 1, -19, -2.16, P + 1.06, -14.16, cap).ghost(h.of('ashlar', 'timber'), -4.96, P + 1, -14.44, -2.44, P + 1.06, -14.16, cap)

  // Something to fight around.
  h.block('timber', 0.8, P, -17.3, 3.2, 3.5, -15.7).block('timber', -7.55, P, -12.9, -5.55, P + 0.95, -12.1).block('timber', 2.6, P, -11.4, 3.6, P + 1.15, -10).block('timber', 9.2, P, -13.9, 12, P + 1.1, -13.1).block('timber', 10, P, -20.6, 10.8, P + 1.3, -18.4)
  h.big('hd_desk', -6.55, P, -12.5, Math.PI).big('hd_bar', 10.6, P, -13.5, Math.PI).big('hd_buffet', 10.4, P, -19.5)
  h.thing('hd_cart', 3.1, P, -10.7, 0, { stretch: [0.55, 0.88, 0.63] })
  if (h.s > 0) h.big('hd_kiosk', 2, P, -16.5).thing('hd_papers', 2, P, -16.5)
  else h.block('granite', 1.5, 3.4, -17, 2.5, TOP, -16)
}

/** What the walls wear indoors, the roof, and the lamps. */
function inside(h: Half) {
  const wall = { tint: h.of(0xe6e2d8, 0xe6e6e2) }, foot = { tint: h.of(0x4f8478, 0x7f8a90) }, low = h.of('tiles', 'larch'), high = h.of(P + 1.5, P + 1.2)
  const rooms = [['x', -9.9, -1, -7.6, 7.6, [...FRONT.slice(0, 4), ...ABOVE]], ['x', -20.6, 1, -7.6, 7.6, []], ['z', -7.6, 1, -20.6, -9.9, WEST], ['z', 7.6, -1, -20.6, -9.9, EAST]] as const
  for (const [along, p, into, a0, a1, holes] of rooms) { h.skin(low, along, p, into, a0, a1, P, high, holes, foot); h.skin(h.of('plaster', 'plaster'), along, p, into, a0, a1, high, TOP, holes, wall) }
  const cafe = { tint: h.of(0x9fb4b4, 0xe2e6e4) }
  for (const [along, p, into, a0, a1, holes] of [['x', -9.9, -1, 8, 13.6, FRONT.slice(4)], ['x', -20.6, 1, 8, 13.6, []], ['z', 8, 1, -20.6, -9.9, EAST], ['z', 13.6, -1, -20.6, -9.9, SIDE]] as const) { h.skin('larch', along, p, into, a0, a1, P, P + 1.1, holes, { tint: 0x8a9296 }); h.skin('plaster', along, p, into, a0, a1, P + 1.1, 5, holes, cafe) }
  if (h.s > 0) {
    // Clear glass: the sun comes through it, bodies, bullets and snow do not.
    h.block('pane', -8, TOP, -21, 8, TOP + 0.2, -9.5)
    h.big('hd_station', 0, 0, 0, 0, { tint: 0x7c7466 }).big('hd_hall').thing('hd_vault', 0, 0, 0, 0, { tint: 0x26323c })
    // Ten past ten, and it goes on from there.
    h.thing('hd_clock', 0.4, 8.0, -15.3)
    for (const s of [1, -1]) for (const [name, every, from] of [['hd_hour', 43200, 0.85], ['hd_minute', 3600, 0.18]] as const) h.thing(name, 0.4, 8.0, -15.3 + s * 0.185, s > 0 ? 0 : Math.PI, { tilt: [Math.PI / 2, 0], move: { kind: 'spin', far: 0, every: -every, from: -from } })
    for (const [name, every, from] of [['hd_hour', 43200, 0.85], ['hd_minute', 3600, 0.18]] as const) h.thing(name, -0.6, 10.75, -9.34, 0, { size: 1.36, tilt: [Math.PI / 2, 0], move: { kind: 'spin', far: 0, every: -every, from: -from } })
    for (const x of [-4.6, 0.4, 5.4]) h.light(x, 6.6, -16.8, [5.2, 4.7, 3.9], 12)
  } else {
    h.box('larch', -8, TOP, -21, 8, TOP + 0.2, -9.5, { tint: 0xb8845c })
    h.big('hd_hotel', 0, 0, 0, 0, { tint: 0x8a5c2c }).big('hd_inn').big('hd_hotelroof')
    for (const x of [-4.2, 4]) { h.thing('hd_wheelamp', x, 7, -16.8, x); h.light(x, 6.7, -16.8, [8.6, 7.4, 5.6], 13) }
    h.light(2, 1.7, -15.4, FIRE, 9).light(2, 1.5, -16.4, [12, 5, 1.5], 4); h.b.alive('fire', ...h.at(2, 1.3, -16.3), { r: 0.5, h: 0.95 })
  }
  // Under the gallery and in the small room.
  for (const x of [-6, -2.6, 0.4, 3.5, 6.4]) { h.thing('hd_pendant', x, 3.2, -12.1, 0, { stretch: [1, 0.92, 1], tint: h.of(0x2c4d44, 0x7a3a22) }); h.light(x, 3, -12.1, WARM, 7) }
  for (const [x, z] of [[9.6, -12], [12, -12], [9.6, -17.6], [12.2, -18.6]] as const) { h.thing('hd_pendant', x, 3.6, z, 0, { stretch: [1, 1.17, 1], tint: h.of(0x9a2f26, 0x2f5d4a) }); h.light(x, 3.4, z, WARM, 7.5) }
  h.light(-3.7, 0.4, -14.9, [5.4, 4.9, 4], 6)
}
