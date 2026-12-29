/** What makes Halden a place: the valley and its village, firs, the cable car, snow shovelled aside, lamps, signs, flags and what lies about. */
import type { Builder } from '../map.ts'
import { P, U, type Half } from './halden.half.ts'
import { WARM } from './halden.house.ts'

const dice = (i: number) => { const s = Math.sin(i * 78.233 + 4.1) * 43758.5453; return s - Math.floor(s) }

/** What is seen over the roofs. */
export function valley(b: Builder) {
  b.thing('rg_peaks', 0, 8, 0, 0.6, { size: 1.1 }).thing('hd_valley', 0, 0, 0)
  for (const [kind, x, z, yaw] of [['a', -30, -49, 0.2], ['b', -8, -58, -0.1], ['c', 12, -50, 0.3], ['b', 30, -64, 0.1], ['c', -52, -70, 0], ['a', 52, 46, 3], ['b', 34, 62, 3.3], ['c', 66, 60, 2.8], ['c', -20, 54, 3.2], ['b', -44, 58, 3.4]] as const) b.thing(`hd_house_${kind}`, x, slope(x, z) + 0.4, z, yaw, { tint: 0x9a6a34 })
  for (const [x, z] of [[-30, -49], [34, 62], [-8, -58]] as const) b.alive('smoke', x + 2, slope(x, z) + 9, z, { r: 0.7, h: 14, tint: 0xdfe6ee })
}
/** How high the valley's side is, as `hd_valley` has it, without its bumps. */
const slope = (x: number, z: number) => 12 + Math.max(0, Math.abs(z) - 32) * 0.5 + Math.max(0, Math.abs(x) - 48) * 0.16

export function dress(h: Half) {
  const b = h.b
  // Firs behind the houses and on the rocks.
  for (let i = 0; i < 34; i++) {
    const x = -34 + 68 * ((i + dice(i + h.s)) / 34), z = -25 - dice(i * 3 + 7 * h.s) * 7
    if (Math.abs(x + 9.6) < 3.2 && h.s > 0 || Math.abs(x + 16) < 4.4 && h.s < 0) continue
    h.thing(dice(i * 5) < 0.4 ? 'rg_fir_a' : dice(i * 5) < 0.75 ? 'rg_fir_b' : 'rg_fir_c', x, b.high(x * h.s, z * h.s) - 0.2, z, dice(i) * 6, { size: 0.75 + dice(i * 11) * 0.5 })
  }
  for (const [x, z, size] of [[38, -8, 1], [41, -13, 1.2], [38.4, -18, 0.8], [44, -6.4, 1.1], [-38.6, -7, 0.9], [-42, -12, 1.2], [-38, -16.4, 1]] as const) h.thing('rg_fir_b', x, b.high(x * h.s, z * h.s) - 0.2, z, x, { size })
  // Snow shovelled off the platform and away from the doors.
  for (const [x, z, yaw, kind] of [[-20, -9.9, 0, 'a'], [-13, -10.42, 0, 'b'], [15.6, -9.4, 0.1, 'a'], [19.6, -9.2, -0.1, 'b']] as const) h.thing(`hd_bank_${kind}`, x, z < -9.8 ? P : 0.9, z, yaw, { baked: false })
  for (const [x, z, yaw, kind] of [[-24.7, -14.4, Math.PI / 2, 'a'], [24.5, -14.4, Math.PI / 2, 'b'], [21.3, -17, -Math.PI / 2, 'a'], [14.3, -12.6, Math.PI / 2, 'b'], [-29, -20.7, 0, 'a'], [28, -20.7, 0, 'b'], [-21.3, -19.2, -Math.PI / 2, 'b']] as const) h.thing(`hd_bank_${kind}`, x, 0, z, yaw)
  // And off the ramps, to both sides.
  for (const [x, z, yaw, kind] of [[-23.8, -9.46, Math.PI, 'b'], [23.8, -9.46, Math.PI, 'a'], [-23.7, -1.78, 0, 'a'], [23.7, -1.78, 0, 'b']] as const) h.thing(`hd_bank_${kind}`, x, 0, z, yaw, { stretch: [1.1, 1.3, 0.8] })
  if (h.s > 0) h.thing('hd_tower', 0, 0, 0, 0, { tint: 0x8c8474 })
  platform(h); rooms(h)
}

function platform(h: Half) {
  h.big(h.of('hd_hut', 'hd_stall'), -7.7, P, -5.85, 0, { tint: 0xffd39a }).thing(h.of('hd_hut_in', 'hd_stall_in'), -7.7, P, -5.85).light(-7.7, 2.6, -4.2, WARM, 7).light(-6, 2.6, -5.8, WARM, 5)
  h.thing('hd_seat', 3.5, P, -5.5).thing('hd_trunks', -2.05, P, -3.62).thing('hd_grit', 2.2, P, -8.4).thing('hd_trunks', 9.85, P, -2.62).thing('hd_cart', 15.9, P, -5.7).thing('hd_trunks', -12.8, P, -6.5, 0, { stretch: [0.94, 1, 1.08] })
  // Racks for luggage at both ends of a platform, higher than a head: without them one saw from yard to yard and was hit two seconds into a round.
  h.big('hd_rack', -17.9, P, -3.4).thing('hd_rackgoods', -17.9, P, -3.4).big('hd_rack', 20.2, P, -8.3, 0, { stretch: [1, 1, 0.7] }).thing('hd_rackgoods', 20.2, P, -8.3, 0, { stretch: [1, 1, 0.7] })
  h.big(h.of('hd_canopy', 'hd_veranda'), 0, 0, 0, 0, { tint: 0x2c4d44 })
  for (const x of [-19.4, -12.2, 15.6, 21.3]) { h.thing('hd_lamp', x, P, -8.9, 0, { tint: 0x26352f }); for (const s of [1, -1]) h.light(x + s * 0.42, P + 3.1, -8.9, WARM, 8, false, 0.7) }
  // Lamps under the roof, over the edge of the platform.
  for (const x of [-6.6, -2.1, 2.5, 7.1, 11.7]) { h.thing('hd_pendant', x, 3.75, -5.2, 0, { stretch: [1, 0.6, 1], tint: h.of(0x2c4d44, 0x7a3a22) }); h.light(x, 3.6, -5.2, WARM, 7.5, false, 0.5) }
  // What a traveller has to know.
  h.sign(h.of('1', '2'), -10.6, 3.6, -9.42, 0, 0.8, 0.8, '#f0e6d0', 'board').sign(h.of('PLATFORM 1', 'PLATFORM 2'), 13.2, 4.05, -9.36, 0, 1.4, 0.34, '#f0e6d0', 'board')
  h.decal('line', 0, P + 0.01, -2.05, 0, 44, 0.12, { up: 1, tint: 0xe8c23a })
  for (const [x, z, w] of [[-3, -7.8, 3], [6.6, -7.6, 2.6], [-15, -6, 3.4], [13.6, -4.6, 3]] as const) h.decal('puddle', x, P + 0.012, z, x, w, w * 0.7, { up: 1, fade: 0.7 })
}

function rooms(h: Half) {
  // Cases somebody left, posters, a map of the runs.
  h.thing('hd_trunks', 6.9, P, -11.2, 0, { stretch: [0.5, 0.6, 0.6] })
  // Tables stand along the walls, out of everybody's way; a stove keeps the small room warm.
  for (const [x, z, yaw] of [[8.9, -10.7, 0.3], [8.9, -18.9, 1.2], [13.1, -18.45, 1.6]] as const) h.thing('hd_table', x, P, z, yaw).block('timber', x - 0.36, P, z - 0.36, x + 0.36, P + 0.76, z + 0.36)
  h.big('hd_stove', 12.7, P, -20).block('tiles', 12.15, P, -20.6, 13.25, P + 0.5, -19.45).block('tiles', 12.28, P + 0.5, -20.5, 13.12, 3.2, -19.66)
  // A place to sit in the middle of each big room, and something beside it.
  h.block(h.of('timber', 'canvas'), 2.45, P, -14.37, 4.35, P + 0.86, -13.55).block(h.of('timber', 'canvas'), 5.15, P, -16.75, 6.05, P + 0.84, -15.85)
  if (h.s > 0) h.thing('hd_seat', 3.4, P, -13.95, 0, { stretch: [0.87, 0.94, 1] }).thing('hd_trunks', 5.6, P, -16.3, 0, { stretch: [0.53, 0.68, 0.5] })
  else h.thing('hd_sofa', 3.4, P, -13.95, Math.PI).thing('hd_armchair', 5.6, P, -16.3, -1.9).thing('hd_skis', -7.58, P, -14.6, Math.PI / 2).thing('hd_skis', 7.58, P, -18.6, -Math.PI / 2)
  for (const [x, n] of [[-7.12, 0], [-0.5, 2]] as const) h.decal(`travel:${n + (h.s > 0 ? 0 : 1)}`, x, 2.6, -20.57, 0, 0.8, 1.15)
  h.decal(`travel:${h.of(2, 1)}`, 7.57, 2.6, -12.4, -Math.PI / 2, 0.9, 1.3).decal(`travel:${h.of(1, 3)}`, 13.57, 2.5, -14.8, -Math.PI / 2, 0.8, 1.15)
  // Upstairs they are larger: between the windows, at the end of the gallery, and on the hotel's long wall.
  h.decal(`travel:${h.of(1, 0)}`, -4.1, U + 1.95, -9.93, Math.PI, 1, 1.45).decal(`travel:${h.of(3, 2)}`, 3.2, U + 1.95, -9.93, Math.PI, 1, 1.45).decal(`travel:${h.of(0, 1)}`, 7.57, U + 1.9, -11.6, -Math.PI / 2, 1.5, 2.17)
  if (h.s < 0) h.decal('travel:2', -4.6, 5.4, -20.57, 0, 1.8, 2.6)
  for (const [x, y, z, w] of [[-0.4, P, -10.8, 2.6], [5.4, P, -10.9, 2.2], [12, P, -11, 2.2], [-6.6, P, -17.4, 2.2]] as const) h.decal('puddle', x, y + 0.012, z, x, w, w * 0.7, { up: 1, fade: 0.32 })
  if (h.s > 0) h.cloth('banner', -6.95, 7.2, -9.98, Math.PI, 0.9, 2.2, 0x2c4d44, { second: 0xe0c078, emblem: 'vanguard' }).cloth('banner', 6.85, 7.2, -9.98, Math.PI, 0.9, 2.2, 0x8a2620, { second: 0xe0c078, emblem: 'redline' })
  else {
    // The cable car: one cabin comes down while the other goes up.
    const [x, y0, z0, y1, z1] = [-18, 9.6, -22, 37.2, -61.4], long = Math.hypot(y1 - y0, z1 - z0), lean = Math.atan2(y1 - y0, z0 - z1)
    h.thing('hd_ropes', 0, 0, 0).thing('hd_pylon', -16, 14, -62)
    for (const [dx, from] of [[0, 0], [4, 0.5]] as const) h.thing('hd_cabin', x + dx, y0, z0, 0, { move: { kind: 'slide', far: long - 3, every: 74, from, along: [0, Math.sin(lean), Math.cos(lean)] } })
  }
  h.light(-1, U + 2.6, -11.6, [5, 3.4, 1.8], 7)
}
