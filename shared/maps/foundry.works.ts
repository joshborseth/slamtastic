/** Around Foundry's hall: the alley with its railway, the yard with the loading dock, and the two gates with their towers. */
import { type Builder, GHOST } from '../map.ts'
import { CLIP } from '../layout.ts'
import { block, container, PAINT, paveAround, paving, weeds } from './yards.ts'

const P = PAINT, STEEL = 0x2c6a66, IRON = 0x454b4c, STONE = 0xc9c0ac, CON = 0xd8d2c4, RUST = 0xa8553a, LINE = 0xc07e08
/** A heap of ore against the wall behind it: slopes, so one runs up over it. */
function heap(b: Builder, x: number, z: number, size: number, tint: number) {
  b.thing('heap', x, 0, z, 0, { tint, size })
  const slope = (kind: 1 | 2 | 4, x0: number, x1: number, long: number, high: number) => b.ramp('ore', kind, x + x0 * size, 0, z, x + x1 * size, high * size, z + long * size, { hidden: true })
  slope(4, -0.8, 0.8, 2.9, 1.72); slope(4, -1.5, 1.5, 2.6, 1.2); slope(4, -2.05, 2.05, 2.4, 0.62); slope(1, -2.5, -0.6, 0.9, 1.3); slope(2, 0.6, 2.5, 0.9, 1.3)
}
export function works(b: Builder) {
  b.box('asphalt', -34, -2, -21, 34, 0, 21, { hidden: true })
  paveAround(b, 'asphalt', -33, -15.6, 33, 8.5, [[-13, -8, 13, 8]], 0x9aa0a4); paving(b, 'cobble', -33, 8.5, 33, 20, 0xa9b2ba); paving(b, 'ore', -33, -20, 33, -15.6, 0x857b74)
  for (let i = 0; i < 11; i++) b.thing('track', -30 + i * 6, 0, -17.4)

  // Walls all around. The rules have four, the eye gets concrete and iron to the north, brick to the south, gates at the ends.
  for (const s of [-1, 1]) {
    b.box('redbrick', -34, 0, s > 0 ? 20 : -21, 34, 8.5, s > 0 ? 21 : -20, { hidden: true }); b.box('redbrick', s > 0 ? 33 : -34, 0, -20, s > 0 ? 34 : -33, 8.5, 20)
    b.box('concrete', -34.2, 8.5, s > 0 ? 19.8 : -21.2, 34.2, 8.8, s > 0 ? 21.2 : -19.8, { tint: STONE, soft: 0.04, flags: GHOST }); b.box('concrete', s > 0 ? 32.8 : -34.2, 8.5, -21.2, s > 0 ? 34.2 : -32.8, 8.8, 21.2, { tint: STONE, soft: 0.04, flags: GHOST })
  }
  b.box('slabwall', -34, 0, -21, 34, 3.3, -20, { tint: 0xcfccc2, flags: GHOST }); b.box('corrugated', -34, 3.3, -20.9, 34, 8.5, -20.1, { tint: 0x74b0a8, flags: GHOST }); b.box('concrete', -34, 3.2, -21, 34, 3.42, -19.9, { tint: STONE, soft: 0.03, flags: GHOST })
  for (let x = -30; x <= 30; x += 6) {
    b.box('painted', x - 0.14, 0, -20.02, x + 0.14, 8.5, -19.74, { tint: STEEL, soft: 0.015, flags: GHOST }); b.box('concrete', x - 0.4, 0, -20, x + 0.4, 0.7, -19.6, { tint: STONE, soft: 0.05, flags: GHOST })
    b.box('painted', x - 0.07, 5.3, -19.9, x + 0.07, 5.42, -18.9, { tint: IRON, flags: GHOST }); b.box('painted', x - 0.07, 6.5, -19.9, x + 0.07, 6.62, -19.1, { tint: IRON, flags: GHOST })
  }
  b.pipe('x', -33, 5.76, -19.26, 66, 0.34, 0xd8dcd6, 'corrugated', 6); b.pipe('x', -33, 6.78, -19.42, 66, 0.16, P.gold, 'painted', 6); b.pipe('x', -33, 6.74, -19.05, 66, 0.1, 0x3f9080, 'painted', 6); b.pipe('x', -33, 5.52, -18.8, 66, 0.08, RUST, 'painted', 6)

  // North: the alley. Two long walls close together, wagons on the line between them.
  for (const s of [-1, 1]) {
    const own = s < 0 ? P.teal : P.gold
    b.box('slabwall', s * 14 - 6, 0, -14.6, s * 14 + 6, 5.4, -13.8, { tint: CON }); b.box('concrete', s * 14 - 6.1, 5.4, -14.7, s * 14 + 6.1, 5.62, -13.7, { tint: STONE, soft: 0.03, flags: GHOST })
    for (let x = -6; x <= 6; x += 3) { const a = s * 14 + Math.max(-5.85, Math.min(5.85, x)); b.trim('x', -14.66, -13.74, a - 0.15, a + 0.15, 0, 5.4, 'concrete', { tint: STONE, soft: 0.02 }) }
    b.trim('x', -14.606, -13.794, s * 14 - 6.004, s * 14 + 6.004, 1.3, 1.62, 'painted', { tint: own }); b.trim('x', -14.606, -13.794, s * 14 - 6.004, s * 14 + 6.004, 1.7, 1.76, 'painted', { tint: own }); b.trim('x', -14.64, -13.76, s * 14 - 6.05, s * 14 + 6.05, 0, 0.3, 'concrete', { tint: 0x8f8a7e, soft: 0.03 })
    block(b, 'ingots', s * 23.7, 0, -12.8, 0, [2.6, 1.16, 0.9], 'metal'); block(b, 'pipes', s * 25.4, 0, -12.8, Math.PI / 2, [0.9, 1.16, 0.84], 'metal', { tint: P.gold, stretch: [0.4, 1.12, 1] })
    block(b, 'wagon', s * 27.6, 0, -17.4, 0, [6.1, 2.6, 2.44], 'metal', { tint: s < 0 ? 0x3c7f86 : P.wine, baked: true })
    // Nobody may look from one end to the other: loads higher than a head stand off from each other in every lane.
    for (const y of [0, 1.2]) block(b, 'crate34', s * 8, y, -16.3, s * (y ? Math.PI / 2 : -Math.PI / 2), [3.4, 1.2, 1.2], 'planks')
    for (const [dx, y, r, t] of [[0, 6.5, 0.17, 0xb8c4c4], [0.55, 6.42, 0.1, 0xa8553a], [0.9, 6.42, 0.07, 0x3f9080]] as const) b.pipe('z', s * 9.6 + dx, y, -20, 11.4, r, t)
    b.sign(s < 0 ? 'WEST PIPES' : 'EAST PIPES', s * 14, 3.4, -13.79, 0, 3.6, 0.8, '#38423f'); b.sign(s < 0 ? 'RAILS' : 'SIDINGS', s * 14, 3.4, -14.61, Math.PI, 3, 0.9, '#38423f')
    b.thing('siren', s * 7.96, 4.4, -14.2, s < 0 ? Math.PI / 2 : -Math.PI / 2)
  }
  block(b, 'timber', 1.75, 0, -12.35, 0, [3.3, 1.2, 0.9], 'planks', { stretch: [1.08, 1, 1.05] }); block(b, 'timber', -1.75, 0, -12.8, 0, [3, 2.1, 1.4], 'planks', { stretch: [1, 1.75, 1.75] })
  block(b, 'wagon', 0, 0, -17.4, 0, [6.1, 2.6, 2.44], 'metal', { tint: 0xd8842c, baked: true })
  block(b, 'skip', 26.1, 0, -10.7, 0.0, [5.1, 2.4, 2.46], 'metal', { size: 0.86, tint: P.gold })

  // South: the yard, with a raised loading dock.
  b.box('slabwall', -6, 0, 14.8, 6, 1.3, 20, { tint: CON }); b.box('concrete', -6.04, 1.18, 14.76, 6.04, 1.306, 20, { tint: STONE, soft: 0.03, flags: GHOST })
  b.ramp('concrete', 1, -10, 0, 16.4, -6, 1.3, 19, { tint: CON }); b.ramp('concrete', 2, 6, 0, 16.4, 10, 1.3, 19, { tint: CON })
  b.box('corrugated', -6.4, 5.2, 16.4, 6.4, 5.36, 20, { tint: 0x74b0a8 }); b.box('painted', -6.45, 5.02, 16.36, 6.45, 5.22, 16.44, { tint: STEEL, soft: 0.015, flags: GHOST })
  for (const x of [-6, 5.8]) b.box('painted', x, 1.3, 16.5, x + 0.2, 5.2, 16.7, { tint: STEEL })
  for (const x of [-4, 0, 4]) b.box('painted', x - 0.05, 5.08, 16.5, x + 0.05, 5.2, 20, { tint: STEEL, flags: GHOST })
  b.box('painted', -6.02, 1.2, 14.74, 6.02, 1.312, 14.95, { tint: P.gold, soft: 0.015, flags: GHOST })
  for (const x of [-4.6, -2.6, 2.6, 4.6]) b.box('painted', x - 0.16, 0.45, 14.62, x + 0.16, 1.15, 14.8, { tint: 0x1b1c1d, soft: 0.04, flags: GHOST })
  b.prop('case', -2.4, 1.3, 18.6, 0.2, 1.7); b.thing('crate09', 2.2, 1.3, 18.8, Math.PI / 2, { solid: true }); b.thing('munitions', 2.25, 2.2, 18.8, 1.45, { solid: true }); b.thing('palletjack', -5.1, 1.3, 19.55, 0.05, { solid: true })
  // Loads that wait to be fetched: whoever holds the dock has something between himself and the hall's door, and either ramp.
  block(b, 'timber', 0, 1.3, 15.75, 0, [3, 1.2, 0.8], 'planks'); block(b, 'tote', -3.7, 1.3, 18.7, 0, [1.2, 1.16, 1], 'plastic')
  // The wall behind it: brick with lit windows, a rolling door, and a tiled office to look into.
  const south = (x0: number, y0: number, x1: number, y1: number, mat = 'redbrick', tint = 0xffffff) => b.box(mat, x0, y0, 20, x1, y1, 21, { tint, flags: GHOST })
  south(-34, 0, -4.55, 8.5); south(-4.55, 0, -0.45, 1.3); south(-4.55, 3.98, -0.45, 8.5); south(-0.45, 0, 34, 8.5)
  b.thing('controlroom', -2.5, 1.32, 20.02, Math.PI, { tint: STEEL, baked: true })
  b.box('shutter', 0.8, 1.3, 19.93, 4.4, 4.6, 20, { flags: GHOST, tint: 0xf4c878 }); for (const a of [0.68, 4.4]) b.box('painted', a, 1.3, 19.82, a + 0.12, 4.7, 20, { tint: STEEL, soft: 0.015, flags: GHOST }); b.box('painted', 0.68, 4.55, 19.72, 4.52, 4.95, 20, { tint: STEEL, soft: 0.02, flags: GHOST })
  b.sign('B', 2.6, 6.4, 19.95, Math.PI, 1.6, 1.6, '#ffc530'); b.sign('LOADING', 2.6, 4.75, 19.7, Math.PI, 1.4, 0.36, '#efe6cd'); b.sign('DOCK', -2.5, 4.6, 19.95, Math.PI, 2.2, 0.8, '#efe6cd')
  b.thing('highbay', -2.5, 5.2, 17.1, 0, { tint: STEEL }); b.thing('highbay', 2.6, 5.2, 17.1, 0, { tint: STEEL }); b.light(-2.5, 3.9, 17.1, [11, 8.6, 5.6], 9); b.light(2.6, 3.9, 17.1, [11, 8.6, 5.6], 9)
  // Rails for the carts, sunk into the cobbles.
  for (const z of [10.1, 10.86]) b.box('painted', -33, 0, z, 33, 0.016, z + 0.07, { tint: 0x8a8d90, flags: GHOST })

  for (const s of [-1, 1]) {
    container(b, s < 0 ? 1 : 2, s * 15.6, 0, 13, 'z', s < 0 ? P.gold : P.teal, s < 0 ? 1 : -1); container(b, s < 0 ? 0 : 3, s * 15.6, 2.6, 13, 'z', s < 0 ? P.navy : P.white, s < 0 ? -1 : 1)
    if (s < 0) block(b, 'bigtarp', -8.6, 0, 10.9, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: 0x8a7340, stretch: [1, 1.09, 0.95] }); else for (const y of [0, 1.2]) block(b, 'crate34', 8.6, y, 10.9, y ? Math.PI / 2 : -Math.PI / 2, [3.4, 1.2, 1.2], 'planks')
    block(b, 'bigtarp', s * 10, 0, -10, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: s < 0 ? 0x4d7f9c : 0xa8603c, stretch: [1, 1.09, 0.95] }); block(b, 'timber', s * 18, 0, 16.6, Math.PI / 2, [3, 2.1, 1.4], 'planks', { stretch: [1, 1.75, 1.75] })
    // Something to hold the hills in the yard and by the pipes from: concrete, for boards let rounds through.
    block(b, 'jersey', s * 12.2, 0, 13.2, s < 0 ? 0 : Math.PI, [2.8, 1.2, 0.8], 'concrete'); block(b, 'jersey', s * 13.5, 0, -11.35, Math.PI / 2, [2.2, 1.2, 0.8], 'concrete', { stretch: [0.79, 1, 1] })
    block(b, 'jersey', s * 20, 0, 10.9, Math.PI / 2, [2.9, 1.2, 0.8], 'concrete', { tint: P.white, stretch: [1.05, 0.91, 1] })
    // The ends, each with a tower to look out from and a lit control room in its foot.
    const x0 = s * 24 - 2, x1 = s * 24 + 2, back = s < 0 ? x0 : x1
    b.box('redbrick', x0, 0, -2.4, x1, 3, 2.4, { hidden: true }); b.box('concrete', x0 - 0.15, 3, -2.55, x1 + 0.15, 3.2, 2.55, { tint: STONE, soft: 0.03 })
    for (const z of [-2.4, 2.06]) b.box('redbrick', x0, 0, z, x1, 3, z + 0.34, { flags: GHOST })
    b.box('redbrick', back - (s < 0 ? 0 : 0.3), 0, -2.06, back + (s < 0 ? 0.3 : 0), 3, 2.06, { flags: GHOST }); b.box('concrete', x0 + 0.05, 2.7, -2.06, x1 - 0.05, 3, 2.06, { flags: GHOST, tint: STONE })
    b.thing('controlroom', s * 22.05, 0.02, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, { tint: s < 0 ? P.teal : P.gold, baked: true })
    b.light(s * 23, 2.1, 0, [5, 6, 6.4], 5, false)
    for (const z of [-2.4, 2.02]) for (const x of [x0 - 0.05, x1 - 0.33]) b.box('concrete', x, 0, z < 0 ? -2.45 : 2.07, x + 0.38, 3, z < 0 ? -2.07 : 2.45, { tint: STONE, soft: 0.025, flags: GHOST })
    b.ramp('tread', 3, s * 24 - 1, 0, -8, s * 24 + 1, 3.2, -2.55, { hidden: true }); b.thing('stair', s * 24, 0, -2.55, Math.PI, { stretch: [1, 0.936, 0.94], tint: s < 0 ? P.teal : P.gold, baked: true })
    b.trim('x', 2.4, 2.45, s * 24 - 0.95, s * 24 + 0.95, 0.02, 2.3, 'shutter', { tint: 0xf4c878 }); for (const a of [-1, 0.92]) b.trim('x', 2.4, 2.49, s * 24 + a, s * 24 + a + 0.08, 0, 2.38, 'painted', { tint: STEEL, soft: 0.01 }); b.trim('x', 2.4, 2.52, s * 24 - 1.05, s * 24 + 1.05, 2.3, 2.55, 'painted', { tint: STEEL, soft: 0.015 })
    b.sign(s < 0 ? 'WEST GATE' : 'EAST GATE', s * 21.84, 3.1, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.01, 0.01)
    // Higher than a head, right in the line of the hall's two side doors: without it one sees from one team's end to the other's.
    block(b, 'bigtarp', s * 17, 0, 4.9, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: s < 0 ? 0x4d7f9c : 0xa8603c, stretch: [1, 1.09, 0.95] }); b.prop('barrier', s * 18.4, 0, -5.4, 1.5, 1.3)
    b.prop('gas', s * 31.8, 0, 6, 0, 1.2); b.prop('gas', s * 31.8, 0, 6.6, 1, 1.2); b.prop('bags', s * 31.6, 0, -8, 0.4, 1.1, false); b.prop('bin', s * 32, 0, 12, 0, 1, false)
    // The second way up the tower, besides its stairs.
    block(b, 'crate12', s * 23.2, 0, 3.15, 0, [1.2, 1.2, 1.2], 'planks'); b.thing('crate09', s * 24.5, 0, 3, 0.1, { solid: true })

    // The gate and the brick around it.
    const wx = s * 33, wz = s * 20, face = (d: number) => [Math.min(wx, wx - s * d), Math.max(wx, wx - s * d)] as const
    b.thing('worksgate', wx - s * 0.02, 0, 0, -s * Math.PI / 2, { tint: s < 0 ? P.teal : P.gold, baked: true }); b.sign(s < 0 ? 'WEST GATE' : 'EAST GATE', wx - s * 0.12, 6.4, 0, -s * Math.PI / 2, 5, 0.9, '#efe6cd')
    b.trim('z', ...face(0.08), -20, -3.7, 0, 0.55, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('z', ...face(0.08), 3.7, 20, 0, 0.55, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('z', ...face(0.16), -20, 20, 7.9, 8.14, 'redbrick')
    for (const [a0, a1] of [[-20, -3.7], [3.7, 20]] as const) { b.trim('z', ...face(0.014), a0, a1, 0.55, 2.3, 'peeling', { tint: s < 0 ? 0x4fa6a8 : 0xd9a544 }); b.trim('z', ...face(0.05), a0, a1, 2.3, 2.42, 'concrete', { tint: STONE, soft: 0.015 }) }
    for (const z of [-14.5, -8.7, 8.7, 14.5]) { b.trim('z', ...face(0.28), z - 0.45, z + 0.45, 0, 7.9, 'redbrick'); if (z < 14) { const a = z < 0 ? z + 1.4 : z + 1.4; b.window('z', s < 0 ? -33.2 : 33, s < 0 ? -33 : 33.2, a, a + 3, 4.8, 7.4, STEEL, 5, 4, STONE) } }
    if (s > 0) {
      for (const [a0, a1] of [[-33, -10], [10, 33]] as const) b.trim('x', 19.92, 20, a0, a1, 0, 0.55, 'concrete', { tint: STONE, soft: 0.03 })
      b.trim('x', 19.84, 20, -33, 33, 7.9, 8.14, 'redbrick')
      for (let x = -29; x <= 29; x += 5.8) { if (Math.abs(x) > 6.5) b.trim('x', 19.72, 20, x - 0.45, x + 0.45, 0, 7.9, 'redbrick'); if (x < 29 && Math.abs(x + 2.9) > 5.5) b.window('x', 20, 20.2, x + 1.4, x + 4.4, 4.8, 7.4, STEEL, 5, 4, STONE) }
      for (const x of [-29, -17.4, 17.4, 29]) b.pipe('y', x + 0.62, 0, 19.88, 8, 0.075, 0x8d9c9a)
      for (const x of [-24.4, 25.2]) b.fusebox('x', wz, -1, x, 1.2, 4.4, 0xc9d2c8)
    }
    for (const [x, y] of [[11.2, 7.1], [11.5, 7.0], [2.6, 7.15]] as const) b.trim('z', s * x - 0.015, s * x + 0.015, 8.5, 20, y - 0.015, y + 0.015, 'painted', { tint: 0x1c1e1f })
  }

  // What stands about.
  b.thing('forklift', -23, 0, 15.2, 2.2, { solid: true, tint: 0xffffff }); b.thing('truck', 27.6, 0, 18.3, -Math.PI / 2, { size: 0.9, solid: true })
  b.thing('cabledrum', -24.8, 0, 17.6, 0.4, { solid: true, size: 0.8, tint: P.orange }); block(b, 'tote', 22.4, 0, 18.6, 0, [1.2, 1.16, 1], 'plastic'); block(b, 'dumpster', -11.7, 0, 18.9, 0, [1.84, 1.36, 1.08], 'metal')
  for (const [x, z, r] of [[-18.2, 9.4, 0.3], [-17.4, 9.1, 1.3], [12.4, 9.2, 0]] as const) b.thing('cone', x, 0, z, r)
  for (const [x, z, r] of [[-31.4, 17.6, 0.8], [31.6, -13, 2]] as const) b.thing('hydrant', x, 0, z, r)
  for (const s of [-1, 1]) { b.thing('quaylamp', s * 20.4, 0, 19.3, Math.PI, { tint: STEEL }); b.thing('quaylamp', s * 20.6, 0, -11, 0, { tint: STEEL }) }
  for (const s of [-1, 1]) {
    // Gas leaves the hall for the holders outside.
    for (const x of [18.6, 28.4]) b.thing('gasmain', s * x, 7.1, -10.6, 0, { tint: P.gold, baked: true })
    b.box('plate', s > 0 ? 13.5 : -33, 6.6, -11.05, s > 0 ? 33 : -13.5, 7.62, -10.15, { hidden: true })
    for (const x of [17.4, 29.2]) { b.thing('trestle', s * x, 0, -10.6, 0, { stretch: [1.2, 0.652, 0.72] }); for (const z of [-11.65, -9.55]) b.box('concrete', s * x - 0.3, 0, z - 0.3, s * x + 0.3, 0.25, z + 0.3, { tint: STONE, soft: 0.04 })
      // Its legs lean together a little. Bullets pass between them, people do not.
      for (const z of [-11.8, -9.7]) b.box('plate', s * x - 0.18, 0.25, z, s * x + 0.18, 6.6, z + 0.3, { hidden: true })
      b.box('none', s * x - 0.1, 0, -11.5, s * x + 0.1, 6.6, -9.7, { hidden: true, flags: CLIP })
    }
    b.thing('buffer', s * 31.9, 0, -17.4, s < 0 ? 0 : Math.PI, { solid: true })
    heap(b, s * 20.6, -19.7, 0.9, 0x3a3634); heap(b, s * 14.8, -19.75, 0.8, 0x7a4a36)
    // Paint on the ground.
    for (const [z, w] of [[8.9, 0.12], [-9.4, 0.12]] as const) b.box('painted', s > 0 ? 14.2 : -32.6, 0, z, s > 0 ? 32.6 : -14.2, 0.006, z + w, { tint: LINE, flags: GHOST })
    for (let i = 0; i < 9; i++) b.askew('painted', s * 15.2 + 0, 0, 3.4 + i * 0.36, 1.7, 0.006, 0.12, 0.5 * s, { kind: 5, tint: LINE, flags: GHOST })
    weeds(b, s * 32.7, -13.2, s * 32.7, -4.2, 9); weeds(b, s * 32.7, 4.2, s * 32.7, 19.4, 12); weeds(b, s * 11, 19.6, s * 32, 19.6, 14); weeds(b, s * 8.4, -14.75, s * 19.8, -14.75, 8, 0.8); weeds(b, s * 3, -19.5, s * 32, -19.5, 16)
    weeds(b, s * 22.2, 2.7, s * 26, 2.7, 4, 0.8); weeds(b, s * 13.9, -8, s * 13.9, -5.8, 3, 0.8); weeds(b, s * 13.9, -1.4, s * 13.9, 2.9, 5, 0.8); weeds(b, s * 1, 8.72, s * 5, 8.72, 4, 0.7)
    b.thing('hydrant', s * 32.3, 0, 3.9, s); b.thing('steps', s * 32.8, 0, -4.4, s < 0 ? Math.PI / 2 : -Math.PI / 2, { size: 1.4 })
    for (const [x, z] of [[13.72, -3.7], [13.72, 4.8]] as const) b.thing('walllamp', s * x, 3.2, z + 1.7, s < 0 ? -Math.PI / 2 : Math.PI / 2, { size: 0.8 })
  }
  // Along the walls, where nobody runs.
  b.thing('shelves', -30.6, 0, 19.6, Math.PI, { size: 1.1 }); block(b, 'timber', -27.2, 0, 19.3, 0, [3, 1.2, 0.8], 'planks'); block(b, 'bigtarp', -14.6, 0, 18.9, 0, [2.5, 1.9, 1.5], 'planks', { tint: 0x4f8f6a }); block(b, 'crate12', 16.1, 0, 19.2, 0.0, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate09', 14.95, 0, 19.3, 0, [0.9, 0.9, 0.8], 'planks')
  b.thing('coils', 21, 0, 9.4, 0, { solid: true, size: 0.9 }); b.thing('pallet', -13.2, 0, 17.4, 0.2); b.thing('pallet', -13.2, 0.216, 17.45, 0.34); b.thing('genset', 30.6, 0, -18.9, Math.PI / 2, { solid: true, tint: 0xffffff }); b.thing('compressor', -31.6, 0, 3.4, 0.2, { solid: true })
  for (const [x, z] of [[-31.9, -14.4], [-31.3, -14.8], [14.4, 7.6]] as const) b.prop('drum', x, 0, z, x)
}
