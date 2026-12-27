/** The two small houses at either end: the goods shed and the cable car's. Between each and its big neighbour is a gap with stairs up to the gallery. */
import { P, U, type Half, type Hole } from './halden.half.ts'
import { COLD, WARM } from './halden.house.ts'

const FRONT: readonly Hole[] = [[-18.2, -15.2, P, 3.9], [-13.8, -12.2, 2, 3.2]], WEST: readonly Hole[] = [[-17.4, -14.2, P, 3.9]], EAST: readonly Hole[] = [[-13.5, -11.4, P, 3.5]]

export function shed(h: Half) {
  const mat = h.of('timber', 'slabwall'), look = { tint: h.of(0x7a4f38, 0xdfe2e4) }
  h.box(h.of('planks', 'floor'), -21, -0.2, -21, -11, P, -9.5); h.box('cobble', -11, -0.2, -21, -8, P, -9.5, { tint: 0xc4ccd4 })
  h.wall(mat, 'x', -10.8, -10.5, -21, -11, P, 5.2, FRONT, look); h.wall(mat, 'x', -21, -20.7, -21, -11, P, 5.2, [], look)
  h.wall(mat, 'z', -21, -20.7, -20.7, -10.8, P, 5.2, WEST, look); h.wall(mat, 'z', -11.3, -11, -20.7, -10.8, P, 5.2, EAST, look)
  h.box(h.of('planks', 'corrugated'), -21, 5.2, -21, -11, 5.3, -10.5, { tint: h.of(0xa88460, 0xd0d6da) }).block('metal', -21.4, 5.2, -21, -11, 5.4, -10)
  h.big(h.of('hd_goods', 'hd_cable'), 0, 0, 0, 0, { tint: h.of(0x7a4f38, 0x2a343c) })
  h.ramp('concrete', 1, -24.4, 0, -17.4, -21, P, -14.2)
  // Goods here, the engine of the ropes there.
  h.block(h.of('timber', 'metal'), -17.6, P, -16.4, -16.2, P + 1.25, -14.6).block('metal', -14.2, P, -20.2, -13, 3.4, -16.8).block('timber', -20.2, P, -12.4, -19, P + 1.25, -11.2).block('timber', -18.8, P, -20.4, -17.2, P + 1.25, -19.4)
  h.big('hd_rack', -13.6, P, -18.5).thing('hd_rackgoods', -13.6, P, -18.5)
  if (h.s > 0) h.thing('hd_trunks', -16.9, P, -15.5, 0, { stretch: [0.82, 1, 1.03] })
  else h.big('hd_motor', -16.9, P, -15.5)
  h.thing('crate12', -19.6, P, -11.8, 0.02, { size: 1.02 }).thing('hd_trunks', -18, P, -19.9, Math.PI / 2, { stretch: [0.58, 1, 0.92] })
  for (const [x, z] of [[-18.4, -13], [-13.6, -13.4], [-18.4, -18]] as const) { h.thing('hd_pendant', x, 3.9, z, 0, { stretch: [1, 1.08, 1], tint: h.of(0x3a4448, 0xc23a28) }); h.light(x, 3.7, z, h.of(WARM, COLD), 8.5) }

  // The gap: outside stairs, and a bridge to the gallery's door.
  h.stairs('tread', 3, -10.95, P, -19.8, -9.5, U, -14); h.box('tread', -10.95, U - 0.2, -14, -8, U, -11.2)
  h.rail(-10.95, U, -11.24, -8, -11.24, 0x3a4a46); h.rail(-9.46, U, -14, -8, -14, 0x3a4a46)
  h.wall(h.of('granite', 'plaster'), 'x', -21, -20.6, -11, -8, P, 6)
  h.light(-9.6, 3.9, -12.8, WARM, 7).thing('hd_pendant', -9.6, 4.05, -12.8, 0, { stretch: [1, 0.3, 1], tint: 0x3a4a46 })
}
