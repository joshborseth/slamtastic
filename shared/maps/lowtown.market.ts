/** The middle: stalls between the posts of the railway, the road along the parking deck, and the footbridge over both. */
import { type Builder, GHOST } from '../map.ts'
import { THIN } from '../layout.ts'
import { stand, UP } from './lowtown.kit.ts'

/** The railway's steel: pale enough for anybody to stand out before it. */
const STEEL = 0x9fc4ba, STALLS = ['lt_stall_dumpling', 'lt_stall_trinket', 'lt_stall_fruit', 'lt_stall_fish'], CLOTH = [0xc8402a, 0x1f8f94, 0xe0a030, 0x9a3a74, 0x3a6ab0, 0xd86a30, 0x2f8a5a]
/** A colour with less light in it. */
const shade = (c: number, k: number) => [16, 8, 0].reduce((o, at) => o | Math.round((c >> at & 255) * k) << at, 0)
export function market(b: Builder) {
  // The railway stands on pairs of posts and keeps the rain off the stalls.
  b.box('metal', -84, 7.6, -4.2, 84, 8.8, 4.2, { hidden: true })
  for (let x = -84; x <= 84; x += 7) b.thing('lt_span', x, 0, 0, 0, { tint: STEEL, baked: Math.abs(x) < 36 })
  for (let x = -24.5; x <= 24.5; x += 7) for (const z of [-3.4, 3.4]) stand(b, 'lt_post', x - 0.45, 0, z - 0.45, x + 0.45, 7.6, z + 0.45, 'metal', 0, { tint: STEEL, baked: true })
  // Stalls: a counter as high as the hip.
  for (const [i, [x, z]] of ([[-14, -3.4], [-7, -3.4], [14, -3.4], [21, -3.4], [-14, 3.4], [-21, 3.4], [7, 3.4]] as const).entries()) {
    stand(b, STALLS[i % 4], x - 1.5, 0, z - 0.6, x + 1.5, 1.1, z + 0.6, 'timber', z < 0 ? 0 : Math.PI, { tint: CLOTH[i] })
    // Its back is shut toward the middle, so the middle is a street of its own.
    if (Math.abs(x) < 20) continue
    const back = z < 0 ? z + 0.6 : z - 0.7, dark = shade(CLOTH[i], 0.66)
    b.box('canvas', x - 1.6, 0, back, x + 1.6, 2.4, back + 0.1, { tint: CLOTH[i] })
    // Striped like an awning, but quietly, for people fight before it: a hem at the ground, and a patch where it was torn once.
    for (let k = 0; k < 4; k++) b.trim('x', back - 0.005, back + 0.105, x - 1.2 + k * 0.8, x - 0.8 + k * 0.8, 0.14, 2.4, 'canvas', { tint: dark })
    b.trim('x', back - 0.012, back + 0.112, x - 1.61, x + 1.61, 0, 0.14, 'canvas', { tint: shade(CLOTH[i], 0.4) })
    b.trim('x', back - 0.012, back + 0.112, x + 0.62, x + 1.06, 0.52, 0.94, 'canvas', { tint: shade(CLOTH[(i + 4) % 7], 0.8) })
  }
  // Closed ones as high as a door, each half a street further along than the one across.
  for (const s of [-1, 1]) {
    stand(b, 'lt_kiosk', s * 17.6 - 1.4, 0, s * 2.5 - 1.3, s * 17.6 + 1.4, 2.5, s * 2.5 + 1.3, 'painted', s < 0 ? 0 : Math.PI, { tint: s < 0 ? 0x5fa8a4 : 0xc86a48 })
    stand(b, 'lt_freezers', s * 8.6 - 1.4, 0, s * -1.6 - 1, s * 8.6 + 1.4, 1.3, s * -1.6 + 1, 'metal', s < 0 ? 0 : Math.PI)
  }
  // On the hill itself: a counter in the north, a row of machines toward the road, a cart at either end.
  stand(b, 'lt_stall_trinket', -3, 0, -3.9, -0.4, 1.1, -2.9, 'timber', 0, { stretch: [0.867, 1, 0.833], tint: 0x6a3ab0 })
  b.box('metal', -1.7, 0, 3, 2.8, 1.9, 3.8, { hidden: true }); for (let i = 0; i < 5; i++) b.thing('lt_claw', -1.25 + i * 0.9, 0, 3.4, i % 2 ? Math.PI : 0, { tint: [0xff9a50, 0xff8ac0, 0x5ad0d8, 0xffc850, 0xa080f0][i] })
  stand(b, 'lt_cart', 1, 0, -1.2, 2.2, 1.15, 0.6, 'metal', 0, { stretch: [0.923, 1, 1.125], tint: 0xc83a2a }); stand(b, 'lt_cart', -3.1, 0, 0.2, -1.7, 1.15, 1.6, 'metal', Math.PI, { stretch: [1.077, 1, 0.875], tint: 0x1f8f94 })
  b.clip(-1.7, 1.9, 3, 2.8, 3.1, 3.8)
  // The pillar in the middle ends the looks from corner to corner through the whole market, and holds what it hides.
  stand(b, 'lt_column', -0.4, 0, 0.7, 0.9, 2.7, 2, 'concrete')
  // Live fish to the west and to the east of it: whoever holds the hill is not shot at down the whole row.
  stand(b, 'lt_tanks', -5.2, 0, -1.4, -4.4, 1.9, 0.6, 'concrete', -Math.PI / 2); stand(b, 'lt_tanks', 4.4, 0, -0.8, 5.2, 1.9, 1.2, 'concrete', Math.PI / 2)
  for (const [x, z] of [[-4.8, -0.4], [4.8, 0.2]] as const) b.clip(x - 0.4, 1.9, z - 1, x + 0.4, 4, z + 1)
  // What stands in the walk along the houses: nobody looks down all of it.
  stand(b, 'lt_photobooth', -11.2, 0, -7.4, -9.8, 2.2, -5.2, 'painted'); stand(b, 'lt_phones', 9.8, 0, -5.9, 11.2, 2.2, -3.9, 'metal', 0, { tint: 0x2f9a94 }); stand(b, 'lt_lockers', -19.6, 0, -5.4, -18.2, 1.9, -3.9, 'metal', 0, { tint: 0xd8dcd4 }); stand(b, 'lt_crates', 16.8, 0, -7.4, 18.2, 1.3, -5.8, 'timber')
  for (const [x, z, yaw] of [[-3.92, -6.88, 1], [-3.08, -5.93, -1]]) b.thing('vending', x, 0, z, yaw * Math.PI / 2, { solid: true })
  b.clip(-3.9, 1.9, -7.37, -3.1, 4, -5.44)
  // The bridge.
  b.box('tread', -1.5, UP - 0.25, -7.4, 1.5, UP, 8.6, { hidden: true }); b.thing('lt_bridge', 0, UP, -7.4, 0, { tint: STEEL, baked: true })
  for (const x of [-1.5, 1.5]) b.box('none', x - 0.04, UP, -7.4, x + 0.04, UP + 1.05, 8.6, { flags: THIN, hidden: true })
  // Vans at the kerb: the long look along the road stays open beside them.
  stand(b, 'lt_wagon', -10.6, 0, 6.8, -5.8, 2.1, 8.6, 'metal', Math.PI / 2, { stretch: [0.94, 0.96, 1.15], tint: 0xd8c8a0 }); stand(b, 'lt_van', 9.4, 0, 4, 14.2, 2.1, 5.9, 'metal', -Math.PI / 2, { stretch: [0.94, 1.07, 1.03], tint: 0xc8d0d0 })
  // Over their heads: the market's name, lanterns from one row of posts to the other.
  for (const x of [-10.5, 10.5]) b.thing('lt_arch', x, 5.3, 0, Math.PI / 2, { stretch: [0.96, 1, 1] })
  for (const [i, x] of [-21, -17.5, -14, -7, -3.5, 3.5, 7, 14, 17.5, 21].entries()) b.thing('lt_lanterns', x, 4.75, 0, Math.PI / 2, { tint: [0xd84a24, 0xd88a30, 0xc03a70][i % 3], move: { kind: 'swing', far: 0.025, every: 4 + i % 3 } })
  for (let x = -24.5; x <= 24.5; x += 7) for (const z of [-3.4, 3.4]) b.thing('lt_sconce', x, 3.3, z - Math.sign(z) * 0.44, z < 0 ? 0 : Math.PI, {})
  b.box('lamp', -35, 7.52, 4.16, 35, 7.58, 4.24, { flags: GHOST, tint: 0x0fa89c }); b.box('lamp', -35, 7.52, -4.24, 35, 7.58, -4.16, { flags: GHOST, tint: 0xb0246a })
}
