/** The middle of Halden: two platforms with the train that got stuck between them, and the tunnel that goes under it. */
import { DOWN, P, type Half } from './halden.half.ts'

/** The coach one can walk through: half its length, half its width, the floor in it, and its roof. */
export const COACH = { long: 7, wide: 1.45, floor: P + 0.05, eaves: 3.25 }
/** Where its doors are, and how wide. */
export const DOORS = [-4.9, 4.9] as const, DOOR = 1.4

export function rails(h: Half) {
  // The platform, and the snow between it and the train.
  h.box('cobble', -22, -0.2, -9.5, 22, P, -2.35, { tint: 0xc4ccd4 }).box('ashlar', -22, -0.2, -2.35, 22, P, -1.75, { tint: 0xc8ccd0 })
  h.box('snow', -22, -0.2, -1.75, 22, 0.72, 0)
  h.ramp('trodden', 1, -26, 0, -9.5, -22, P, -1.75); h.ramp('trodden', 2, 22, 0, -9.5, 26, P, -1.75)
  for (const x of [-14.6, 14.6]) h.box('planks', x - 1, 0.72, -1.75, x + 1, P, 0)

  coach(h)
  // What stands behind and before the coach: a wagon of logs and the engine, a wagon under canvas and the plough.
  h.box('timber', 7.6, 0.72, -1.4, 13.5, 3.05, 1.4, { hidden: true }).thing(h.of('hd_logwagon', 'hd_tarpwagon'), 10.55, 0.72, 0, 0, { baked: true, tint: 0x5d6b52 })
  h.box('metal', 15.92, 0.72, -1.5, 22.2, 3.8, 1.5, { hidden: true }).thing(h.of('hd_engine', 'hd_plough'), 19.07, 0.72, 0, 0, { baked: true })

  tunnel(h)

  // On the platform: a hut, goods, a bench. Nothing lets anybody look along all of it.
  h.block('timber', -9, P, -7, -6.4, 3.7, -4.7).block('timber', 9, P, -3.5, 10.7, 2.25, -1.75).block('timber', 15, P, -6.8, 16.8, 2.3, -4.6).block('timber', -13.6, P, -7.45, -12, 2.25, -5.55)
  // Hard cover for whoever holds the platform's hill: trunks by the train, a grit box by the wall. The bench lets bullets through.
  h.block('timber', -2.9, P, -4.5, -1.2, 2.25, -2.75).block('metal', 1.5, P, -9.3, 2.9, 2.3, -7.5)
  h.block('timber', 2.4, P, -5.9, 4.6, 1.95, -5.1).block('timber', -18.5, P, -5.1, -17.3, 3.4, -1.7).block('timber', 19.6, P, -9.5, 20.8, 3.4, -7.1)
  for (const x of [-4.4, 0.2, 4.8, 9.4]) h.post('metal', x, P, -6.4, 0.13, 4.5, { hidden: true })
  h.block('planks', -8, 4.5, -9.5, 14, 4.6, -4.4)
}

function coach(h: Half) {
  const { long, wide, floor, eaves } = COACH, look = { hidden: true }
  if (h.s > 0) h.thing('hd_coach', 0, 0, 0, 0, { baked: true })
  h.box('planks', -long, 0.72, -wide, long, floor, 0, look)
  h.wall('metal', 'x', -wide, -wide + 0.1, -long, long, floor, eaves, [...DOORS.map(x => [x - DOOR / 2, x + DOOR / 2, floor, 3.1] as const), ...[-2.9, -1, 1, 2.9].map(x => [x - 0.75, x + 0.75, 2.02, 2.95] as const), [-6.6, -6, 2.02, 2.95], [6, 6.6, 2.02, 2.95]], look)
  for (const s of [-1, 1]) h.box('metal', s * long - 0.1 * (s > 0 ? 1 : 0), floor, -wide, s * long + 0.1 * (s < 0 ? 1 : 0), eaves, 0, look)
  h.box('metal', -long - 0.1, eaves, -wide - 0.08, long + 0.1, 3.55, 0, look)
  for (const x of DOORS) h.box('tread', x - DOOR / 2, 0.72, -1.76, x + DOOR / 2, P + 0.02, -wide, look)
  for (const x of [1.8, 5]) h.light(x, 3, 0, [5, 3.2, 1.5], 5)
  // Partitions and benches keep to one side in each half, so one winds through.
  h.box('timber', 3.92, floor, -wide + 0.1, 4, eaves, -0.3, look)
  for (const x of [0.5, 2.3]) h.box('timber', x, floor, -wide + 0.1, x + 0.2, 2.05, -0.35, look).box('timber', x + 0.2, floor, -wide + 0.1, x + 0.6, 1.52, -0.36, look)
}

function tunnel(h: Half) {
  const wall = 'tiles', deep = DOWN - 0.4
  // Down from the hall, and along to the room under the train.
  h.box('floor', -5.3, deep, -19.3, -2.1, DOWN, -3.4); h.box('floor', -5.3, deep, -3.7, 5.3, DOWN, 0)
  h.box(wall, -5.3, DOWN, -19.3, -5, -0.2, 0); h.box(wall, -2.4, DOWN, -19.3, -2.1, -0.2, -3.7); h.box(wall, -2.4, DOWN, -3.7, 5.3, -0.2, -3.4); h.box(wall, 5, DOWN, -3.4, 5.3, -0.2, 0)
  h.stairs('concrete', 4, -5, DOWN, -19, -2.4, P, -12.5)
  h.box('tiles', 1.2, DOWN, -1.5, 2.4, -0.2, -0.3)
  for (const z of [-11, -6.4]) h.light(-3.7, -0.5, z, [6.8, 6.8, 6.2], 8, false).ghost('lamp', -3.95, -0.24, z - 0.5, -3.45, -0.2, z + 0.5, { tint: 0xffe2b0 })
  h.light(3.6, -0.5, -1.7, [6.8, 6.8, 6.2], 8, false).ghost('lamp', 3.1, -0.24, -1.95, 4.1, -0.2, -1.45, { tint: 0xffe2b0 })
  h.ghost('tiles', -5.002, -1.2, -13, -4.99, -1.05, -3.4, { tint: 0x2c4d44 }).ghost('tiles', -2.41, -1.2, -13, -2.398, -1.05, -3.7, { tint: 0x2c4d44 })
  h.sign(h.of('HOTEL', 'STATION'), -4.985, -0.86, -8, Math.PI / 2, 1.3, 0.3, '#f0e6d0', 'board')
  // A whitewashed ceiling on ribs of concrete, a dark foot to the tiles, a pipe that keeps the frost out.
  h.ghost('plaster', -5, -0.24, -12.5, -2.4, -0.2, -3.4, { tint: 0xe6dfd0 }).ghost('plaster', -5, -0.24, -3.4, 5, -0.2, 0, { tint: 0xe6dfd0 })
  // Over the foot of the stairs the floor of the hall is thin, or nobody could go down upright.
  h.ghost('plaster', -5, 0.61, -14.4, -2.4, 0.65, -12.5, { tint: 0xe6dfd0 }).ghost('plaster', -5, -0.2, -12.52, -2.4, 0.61, -12.5, { tint: 0xe6dfd0 }).ghost('plaster', -5, -0.2, -14.4, -4.98, 0.61, -12.5, { tint: 0xe6dfd0 }).ghost('plaster', -2.42, -0.2, -14.4, -2.4, 0.61, -12.5, { tint: 0xe6dfd0 })
  h.ghost('tiles', -5, -0.2, -19, -4.98, P, -14.4).ghost('tiles', -2.42, -0.2, -19, -2.4, P, -14.4).ghost('tiles', -4.98, 0.61, -14.42, -2.42, P, -14.4)
  for (const z of [-12.3, -9.6, -7.9, -4.9]) h.ghost('concrete', -5, -0.42, z - 0.14, -2.4, -0.24, z + 0.14, { soft: 0.02 })
  for (const x of [-2.5, 0.2, 2.9]) h.ghost('concrete', x - 0.14, -0.42, -3.4, x + 0.14, -0.24, 0, { soft: 0.02 })
  for (const [x0, z0, x1, z1] of [[-5, -12.4, -4.975, 0], [-2.425, -12.4, -2.4, -3.7], [-2.4, -3.4, 5, -3.375], [4.975, -3.4, 5, 0]] as const) h.ghost('granite', x0, DOWN, z0, x1, DOWN + 0.28, z1, { tint: 0x8a9096 })
  h.ghost('painted', -4.95, -0.62, -12.4, -4.83, -0.5, 0, { tint: 0x9a4a2c, soft: 0.05 }).ghost('tiles', -2.4, -1.2, -3.402, 5, -1.05, -3.39, { tint: 0x2c4d44 }).ghost('tiles', 4.99, -1.2, -3.4, 5.002, -1.05, 0, { tint: 0x2c4d44 })
  h.decal(`travel:${h.of(3, 1)}`, -2.42, -1.35, -8.8, -Math.PI / 2, 0.9, 1.3).decal(`travel:${h.of(0, 0)}`, 0.6, -1.35, -3.38, 0, 0.9, 1.3).decal(`travel:${h.of(2, 3)}`, 4.97, -1.35, -1.9, -Math.PI / 2, 0.9, 1.3)
  h.sign(h.of('PLATFORM 1', 'PLATFORM 2'), -3.7, -0.62, -12.45, Math.PI, 1.6, 0.34, '#f0e6d0', 'board')
  for (const [x, z, w] of [[-3.6, -11, 2], [-3.9, -5, 1.6], [1, -2.4, 2.4]] as const) h.decal('puddle', x, DOWN + 0.012, z, x, w, w * 0.6, { up: 1, fade: 0.7 })
}
