/** What a street gathers over the years: pipes and wires on its walls, awnings, posters, streaks of rain, and all that people put down beside a door. */
import type { Builder } from '../map.ts'
import { facing, hang } from './lowtown.kit.ts'

const CREAM = 0xefe6d0, PIPE = 0x55666a, COLOURS = [0xc8402a, 0x1f8f94, 0xe0a030, 0x9a3a74, 0x3a6ab0]
export function wear(b: Builder) {
  pipes(b); walls(b); strings(b); goods(b); rooms(b)
}

/** Rain comes down at the corners of the houses, power along their backs. */
function pipes(b: Builder) {
  for (const [x, z, h] of [[-23.36, -7.26, 12.8], [-12.7, -7.26, 12.8], [12.7, -7.26, 12.8], [23.36, -7.26, 12.8], [-8.36, -7.26, 6.8], [8.36, -7.26, 6.8], [-23.3, -17.54, 12.8], [-8.3, -17.54, 6.8], [8.3, -17.54, 6.8], [23.3, -17.54, 12.8], [-32.4, -21.86, 12.8], [-12, -21.86, 12.8], [9.8, -21.86, 12.8], [32.4, -21.86, 12.8]] as const) b.pipe('y', x, 0.12, z, h - 0.12, 0.07, PIPE)
  for (const [x, long, y] of [[-22, 9, 3.3], [13.4, 9, 3.3]] as const) { b.pipe('x', x, y, -17.5, long, 0.045, 0x3a4448); b.pipe('x', x, y + 0.16, -17.48, long, 0.03, 0x8a5a30) }
  for (const s of [-1, 1]) {
    b.pipe('z', s * 12.36, 3.2, -17, 9, 0.05, 0x3a4448); b.pipe('z', s * 8.64, 3.5, -17, 9, 0.06, PIPE); b.pipe('y', s * 34.86, 0.12, 4.6, 10.6, 0.08, PIPE); b.pipe('y', s * 34.86, 0.12, -4.6, 10.6, 0.08, PIPE)
    b.fusebox('z', s * 12.5, -s as 1 | -1, -16.7, 1.1, 3.2, 0x6a7a74); b.fusebox('x', -17.4, -1, s * 21.8, 1.1, 3.3); b.fusebox('x', -22, 1, s * 25.4, 1.2, 5, 0x6a7a74)
    // Under the top deck: the water for the fire, red, and what feeds the lamps.
    b.pipe('x', -12.5, 2.96, s < 0 ? 12.4 : 16.2, 25, s < 0 ? 0.07 : 0.03, s < 0 ? 0xb8301c : 0x8a9296)
  }
}

/** Paper, water and age. */
function walls(b: Builder) {
  const N = Math.PI, S = 0, on = (kind: string, along: 'x' | 'z', p: number, face: 1 | -1, a: number, y: number, w: number, h: number, fade?: number) =>
    b.decal(kind, along === 'x' ? a : p + face * 0.008, y, along === 'x' ? p + face * 0.008 : a, facing(along, face), w, h, fade ? { fade } : {})
  // Posters where people wait: beside the doors, in the gaps between the houses, on the deck. One, two or three together.
  for (const [i, [along, p, face, a, y, many]] of ([['x', -7.4, 1, -22.6, 1.8, 1], ['x', -7.4, 1, -13.2, 1.8, 1], ['x', -7.4, 1, -7.7, 1.8, 1], ['x', -7.4, 1, -3.45, 1.8, 1], ['x', -7.4, 1, 7.6, 1.8, 1], ['x', -7.4, 1, 22.5, 1.8, 1], ['z', -12.5, 1, -12.6, 1.8, 1], ['z', -12.5, 1, -8.5, 1.75, 1], ['z', 12.5, -1, -12.4, 1.8, 2], ['z', 12.5, -1, -9.6, 1.8, 3], ['z', -8.5, -1, -15, 1.8, 3], ['z', -8.5, -1, -9, 1.75, 1], ['z', 8.5, 1, -14.6, 1.8, 2], ['z', 8.5, 1, -9, 1.8, 1],
    ['x', 8.6, -1, -12.3, 1.8, 2], ['x', 15.15, -1, -16.6, 1.7, 3], ['x', 8.6, -1, 11.5, 1.8, 2], ['x', 8.6, -1, -6.5, 1.75, 1], ['x', 8.6, -1, 6.5, 1.75, 1], ['x', 8.6, -1, -0.5, 1.8, 3], ['z', -13, -1, 13.5, 1.8, 2], ['z', 13, 1, 9.6, 1.8, 3], ['x', 21, -1, -29, 1.8, 3], ['x', 21, -1, 26, 1.8, 2], ['x', -22, 1, -24.6, 1.8, 2], ['x', -22, 1, 21.6, 1.8, 3], ['x', -17.4, -1, -21, 1.8, 2], ['x', -17.4, -1, 18.4, 1.8, 2], ['x', -17.4, -1, -4, 3.1, 2]] as const).entries())
    for (let k = 0; k < many; k++) on(`poster:${(i + k * 2) % 6}`, along, p, face, a + [0, 0.92, 0.46][k], y - [0, 0.06, -0.98][k], k > 1 ? 0.62 : 0.8, k > 1 ? 0.88 : 1.15)
  // Rain runs down under every sill, and gathers at the feet of the walls.
  for (const [i, x] of [-30, -22.4, -15.4, -4.6, 5.2, 14, 22.8, 30.6].entries()) { on('leak', 'x', -22, 1, x, 4.4, 1.7, 3.2, 0.8); on(i % 2 ? 'moss' : 'crack', 'x', -22, 1, x + 1.6, i % 2 ? 0.8 : 2.6, i % 2 ? 3.4 : 1.6, i % 2 ? 1.5 : 1.3, 0.8) }
  for (const x of [-20, -12.9, 12.9, 20.6]) { on('leak', 'x', -17.4, -1, x * 0.98, 3, 1.1, 2.4, 0.8); on('leak', 'x', -7.4, 1, x + 0.6, 5.2, 1.4, 2, 0.6) }
  on('leak', 'x', 15.15, -1, -14.6, 2.9, 1.4, 2.6, 0.7); on('crack', 'x', 15.15, -1, -18.2, 1.2, 1.6, 1.3, 0.8)
  for (const s of [-1, 1]) {
    const f = -s as 1 | -1
    for (const [z, y] of [[-15.9, 5.6], [-10.6, 6], [10.4, 5.6], [17.4, 5]] as const) on('leak', 'z', s * 35, f, z, y, 1.5, 2.8, 0.7)
    on('rust', 'z', s * 12.5, f, -11, 3.6, 1.2, 1.2, 0.7); on('leak', 'z', s * 8.5, s as 1 | -1, -16, 5, 1.6, 3, 0.7); on('crack', 'z', s * 8.5, s as 1 | -1, -11.4, 3.6, 1.5, 1.2, 0.8)
    on('leak', 'x', 21, -1, s * 30, 4.6, 1.8, 3, 0.8); on('moss', 'x', 21, -1, s * 27.4, 0.7, 4, 1.4, 0.8)
    b.decal('oil', s * 10.2, 0.012, 16.4, s, 1.5, 1.2, { fade: 0.8 }); b.decal('oil', s * 5, 3.412, 16.2, s, 1.4, 1.2, { fade: 0.7 }); b.decal('dirt', s * 22, 0.012, 9.6, s, 3.4, 2.6, { fade: 0.7 }); b.decal('oil', s * 7.8, 0.012, 7.4, s * 2, 1.5, 1.1, { fade: 0.8 }); b.decal('dirt', s * 16, 0.012, -19.2, 0, 4, 2.4, { fade: 0.8 })
  }
  b.sign('LAUNDRY ONLY', -18.3, 2.3, -17.42, N, 1.9, 0.3, '#e8e2cc'); b.sign('DELIVERIES KNOCK TWICE', 19.2, 2.3, -17.42, N, 2.6, 0.3, '#e8e2cc'); b.sign('STAFF', -10.8, 2.36, -21.93, S, 0.8, 0.26, '#e8e2cc'); b.sign('NO BALL GAMES', 28.55, 2.7, 20.98, N, 1.7, 0.34, '#e8e2cc')
}

/** Overhead: awnings on the shops, bulbs and small flags from wall to wall. */
function strings(b: Builder) {
  for (const s of [-1, 1]) {
    for (const [i, z] of [-18.6, -7.8, 13.2].entries()) b.cloth('awning', s * 34.85, 2.74, z, -s * Math.PI / 2, 4.3, 1.25, COLOURS[(i * 2 + (s < 0 ? 0 : 1)) % 5], { second: CREAM, lean: 0.4 })
    for (const z of [-12.2, 14.6]) b.thing('bulbs', s * 31, 4.9, z, 0); b.thing('bulbs', s * 10.5, 4.4, -9, 0, { stretch: [0.5, 0.8, 1] }); b.thing('bulbs', s * 10.5, 4.4, -15.4, 0, { stretch: [0.5, 0.8, 1] })
    b.cloth('flags', s * 27, 4.1, -6, 0, 0.3, 0.4, COLOURS[s < 0 ? 1 : 0], { second: CREAM, to: [s * 34.9, 5.6, -11] }); b.cloth('flags', s * 13, 4.4, 12.4, 0, 0.3, 0.4, COLOURS[2], { second: COLOURS[3], to: [s * 24.6, 3.2, 10.6] })
  }
  b.cloth('awning', -20.4, 2.98, -7.38, 0, 3.4, 1.15, 0x1f8f94, { second: CREAM, lean: 0.36 }); b.cloth('awning', 20.4, 2.98, -7.38, 0, 3.4, 1.15, 0xc8402a, { second: CREAM, lean: 0.36 })
  // Washing over the alley.
  for (const [x, y] of [[-24, 5], [22.6, 5.2]] as const) b.cloth('flags', x, y, -21.9, 0, 0.5, 0.62, 0xd8dcd4, { second: 0x8ab0c0, to: [x + 1.4, y - 0.2, -17.5] })
}

/** Beside the doors: all of it stands at a wall, out of everybody's way. */
function goods(b: Builder) {
  const put = (name: string, x: number, z: number, yaw = 0, y = 0, size = 1) => b.prop(name, x, y, z, yaw, size)
  // Behind the kitchen: gas, oil, boxes. Behind the laundrette: carts and drums of soap.
  for (const [x, z] of [[17.4, -17.7], [17.75, -17.75], [22.4, -17.72]] as const) put('gas', x, z, x)
  for (const [x, z, y, yaw] of [[11.6, -21.6, 0, 0.2], [11.2, -21.55, 0, -0.3], [11.42, -21.6, 0.3, 0.5], [25.8, -17.75, 0, 0.1], [-25.4, -21.6, 0, 0.3], [-25, -21.55, 0.0, -0.2]] as const) put('carton', x, z, yaw, y)
  for (const [x, z] of [[-17.2, -17.8], [-16.9, -21.6], [-22.4, -21.6]] as const) put('drum', x, z, x * 3)
  b.thing('trolley', -13.4, 0, -17.75, Math.PI); b.thing('trolley', 13, 0, -7.05, 0.2); b.thing('tyre', -23.7, 0, 9.2, 0.4); b.thing('bucket', 13.3, 0, -17.65, 1);
  for (const s of [-1, 1]) {
    b.thing('vending', s * 34.5, 0, 9.9, -s * Math.PI / 2, { solid: true }); b.thing('vending', s * 34.5, 0, -10.4, -s * Math.PI / 2, { solid: true })
    for (const z of [9.9, -10.4]) b.clip(Math.min(s * 33.6, s * 35), 1.9, z - 0.5, Math.max(s * 33.6, s * 35), 5, z + 0.5)
    b.thing('front_plant', s * 34.3, 0, s * -5.4, s, { size: 0.9 }); b.clip(Math.min(s * 34.05, s * 35), 0, s * -5.4 - 0.25, Math.max(s * 34.05, s * 35), 2, s * -5.4 + 0.25)
    for (const [x, z] of [[33.2, 20.7], [27.4, 20.7], [33.6, -21.7]] as const) b.thing('weed', s * x, 0, z, x)
    b.thing('cone', s * 13.6, 0, s < 0 ? 12.9 : 12, s); b.thing('cone', s * 23, 0, 8.3, 2); hang(b, 'hosereel', 'x', 9, 1, s * 11.8, 0.7)
  }
  b.thing('cone', -9.6, 3.4, 20.4, 0); b.thing('cone', 9.6, 3.4, 20.4, 1)
}

/** What hangs in the rooms: pictures of far worlds in the arcade, before the plaster, which is a centimetre thick, towels over the dryers, tonight's bowls over the stove. */
function rooms(b: Builder) {
  hang(b, 'lt_mural_ring', 'x', -16.988, 1, 4.9, 4.75, { size: 0.92 }); hang(b, 'lt_mural_rocket', 'x', -16.988, 1, -4.8, 5.1, { size: 0.8 }); hang(b, 'lt_scores', 'z', 8.1, -1, -14.6, 4.7, { size: 1.5 }); hang(b, 'lt_scores', 'z', -8.1, 1, -14.8, 4.9, { size: 0.9 })
  hang(b, 'lt_mural_ring', 'x', -7.812, -1, 5.2, 5.1, { size: 0.72 }); hang(b, 'lt_mural_rocket', 'x', -7.812, -1, -5, 5, { size: 0.72 })
  b.thing('lt_mirrorball', 1.2, 7, -13, 0); b.pipe('x', -8.1, 6.3, -9.3, 16.2, 0.26, 0x8f8ab4, 'metal', 1.8)
  for (const x of [-21.5, -18.8]) hang(b, 'lt_shelf', 'x', -17, 1, x, 2.2)
  hang(b, 'lt_menu', 'x', -17, 1, 20.9, 2.85); b.thing('front_plant', -13.4, 0, -8.35, 1, { size: 0.8 }); b.thing('front_plant', 13.4, 0, -8.35, 2, { size: 0.8 }); b.clip(-13.65, 0, -8.6, -12.9, 2, -7.8); b.clip(12.9, 0, -8.6, 13.65, 2, -7.8)
  for (const [i, [x, z, face, y]] of ([[-8.1, -9, 1, 5], [8.1, -9, -1, 1.7], [-23.1, -14.4, 1, 1.8], [-12.9, -12.6, -1, 1.8], [12.9, -11, 1, 1.9], [23.1, -14.6, -1, 1.9]] as const).entries()) for (const k of i === 3 ? [0] : [0, 1]) b.decal(`poster:${(i + k * 3) % 6}`, x + face * 0.03, y, z + k * 0.9, face * Math.PI / 2, 0.8, 1.15)
}
