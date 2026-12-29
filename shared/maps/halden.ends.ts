/** The yards at either end, where the tracks run into the mountain, and what keeps everybody in. */
import type { Half } from './halden.half.ts'
import { WARM } from './halden.house.ts'

export const EDGE = { x: 35, z: 21 }

export function ends(h: Half) {
  // Whoever comes in does so behind something big: a shed for shovels and the post bus, a snowcat and a pile of logs.
  h.block('timber', -27.6, 0, -17.6, -25, 2.9, -11.8).block(h.of('metal', 'timber'), 21.6, 0, -18.7, 24.2, 3, -11.7)
  h.big(h.of('hd_snowshed', 'hd_snowcat'), -26.3, 0, -14.7).big(h.of('hd_bus', 'hd_logpile'), 22.9, 0, -15.2)
  h.block('metal', -32, 0, -6.7, -30.4, 1.3, -4.9).block('timber', -30.4, 0, -6.6, -28.2, 1.3, -5).block('timber', 27.2, 0, -7.6, 29.4, 1.3, -6).block('timber', 17.2, 0, -12.6, 18.8, 1.3, -11)
  h.thing('hd_grit', -31.2, 0, -5.8).thing('hd_sleepers', -29.3, 0, -5.8).thing('hd_sleepers', 28.3, 0, -6.8).thing('hd_sleepers', 18, 0, -11.8, 0, { stretch: [0.73, 1, 1] })
  // The mountain, with the mouth of the tunnel in it.
  h.block('cliff', -36, -1, -22, 36, 12, -21).block('cliff', -36, -1, -21, -35, 12, -2.6).block('cliff', 35, -1, -21, 36, 12, -2.6).block('cliff', -36, 5.4, -2.6, -35, 12, 0).block('cliff', 35, 5.4, -2.6, 36, 12, 0)
  // Doors of boards keep the snow out of the tunnel, and everybody with it.
  h.block('timber', 35.12, 0, -2.6, 35.24, 2.98, 2.6)
  h.block('concrete', 36, -1, -3, 48, 6, -2.6).block('concrete', 47, -1, -2.6, 48, 6, 2.6).clip(35, -1, -2.6, 36, 6, 2.6)
  h.big('hd_portal', 35, 0, 0, -Math.PI / 2).light(40.6, 3.2, -1.7, [10, 5, 1.6], 9, false, 0.5)
  for (const x of [27.6, 33.6]) h.thing('track', x, 0.02, 0, 0, { size: 1 })
  h.thing('buffer', 24.1, 0.05, 0, Math.PI / 2)
  // Rock all around the yards, and the slope behind the houses.
  h.big('hd_rock_a', 35, 0, -13.2, -Math.PI / 2).big('hd_rock_b', -35, 0, -13.2, Math.PI / 2).big('hd_rock_b', 23.5, 0, -21, 0, { stretch: [1.16, 1, 1] }).big('hd_rock_a', -28.6, 0, -21, 0, { stretch: [0.9, 1, 1] })
  // Behind the shed the rock has a nook one would not get out of.
  h.clip(-28, 0, -21, -25.4, 2.9, -20.2)
  // Where two of them meet in a corner, one more: the ground behind them rises straight up and would show as one long smear.
  h.thing('hd_rock_b', 34.75, 0, -20.75, -Math.PI / 4, { stretch: [0.34, 0.97, 1], baked: false })
  h.clip(-36, 12, -22, 36, 24, -21); h.clip(-36, 12, -21, -35, 24, 0); h.clip(35, 12, -21, 36, 24, 0); h.clip(-36, 20, -22, 36, 21, 0)
  // Nobody stands on the roofs.
  h.clip(-21, 5.4, -21, -11, 20, -10.5); h.clip(-8, 9.2, -21, 8, 20, -9.5); h.clip(8, 5.2, -21, 14.2, 20, -9.5); h.clip(-8, 4.6, -9.5, 14, 20, -4.4)
  for (const [x, z] of [[-23.4, -10.4], [25.5, -10.3], [-31.6, -2.6 - 1.4], [31.8, -9.4]] as const) { h.thing('hd_lamp', x, 0, z, x, { tint: 0x26352f }); for (const s of [1, -1]) h.light(x + s * 0.42 * Math.cos(x), 3.1, z - s * 0.42 * Math.sin(x), WARM, 8, false, 0.7) }
}
