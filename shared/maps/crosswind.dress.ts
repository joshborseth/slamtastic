/** What makes Crosswind a place and is only for the eye: the valley, the planes that wait beyond the fence, paint, flags and weeds. */
import { type Builder, GHOST } from '../map.ts'
import { COATS, EDGE, HANGAR } from './crosswind.kit.ts'
import { floorPaint, ivy, PAINT, paveAround, paving, pick, puddles, weeds } from './yards.ts'

const WHITE = 0xece7da, YELLOW = 0xf2b81c, STRIP = -13.4
export function dress(b: Builder) {
  // ---- The valley, the same as around the Range: mountains, a radar station, the rocket on its stand, a forest. ----
  b.thing('rg_peaks', 0, -0.1, 0).thing('rg_forest', 0, -0.1, 0).thing('rg_station', 0, 0, 0).thing('rg_launch', -84, 0, -116)
  b.alive('steam', -79, 13, -113, { r: 5, h: 17, to: [1, 0.05, 0.25] }).alive('smoke', -108, 17.5, -122, { r: 0.8, h: 16 })
  for (const [x0, z0, x1, z1] of [[-126, -126, 126, -54], [-126, -44, 126, -27.4], [-126, 27, 126, 126], [-126, -12, -42.6, 27], [42.6, -12, 126, 27]] as const) b.box('turf', x0, -2, z0, x1, -0.04, z1, { flags: GHOST })
  // The runway goes on beyond both ends, and a taxiway lies beyond the fence.
  for (const s of [-1, 1]) paving(b, 'asphalt', Math.min(s * 42.6, s * 126), -27.4, Math.max(s * 42.6, s * 126), -12, 0xc9c9c6)
  paving(b, 'concrete', -126, -54, 126, -44, 0xd8d4c8)
  let put = 0
  for (let i = 0; put < 210 && i < 1600; i++) {
    const a = pick(i) * Math.PI * 2, far = pick(i + 5000), c = Math.cos(a), s = Math.sin(a), out = 4 + far * far * 58, k = Math.min(43 / Math.max(1e-6, Math.abs(c)), (s > 0 ? 28 : 60) / Math.max(1e-6, Math.abs(s))) + out, x = c * k, z = s * k
    if ((z < -8 && z > -60) || Math.abs(x) > 124 || Math.abs(z) > 124 || Math.hypot(x + 84, z + 116) < 34 || Math.sin(x * 0.13 + 1.7) * Math.sin(z * 0.11 + 0.4) < -0.25 - out * 0.006) continue
    const kind = pick(i + 900); b.thing(kind < 0.45 ? 'rg_fir_a' : kind < 0.8 ? 'rg_fir_b' : 'rg_fir_c', x, -0.06, z, pick(i + 77) * 6.28, { size: 0.85 + pick(i + 31) * 0.55 }); put++
  }
  // Two more planes wait there, the control tower looks over the whole field.
  b.thing('cw_plane', 25, 0, -47, -2.5).thing('cw_plane', 62, 0, -48, -2.7).thing('rg_control', -25, 0, -40, Math.PI).thing('rg_hut', -48, 0, -40, 0.03).thing('rg_hut', -64, 0, -40, -0.02)
  b.thing('truck', 4, 0, -35, 1.2, { tint: PAINT.gold }).thing('truck', -10.6, 0, -34.4, 1.9, { tint: PAINT.green }).thing('rg_sock', 12.4, 0, -31.4, 0.5).thing('rg_sock', -47, 0, -30.4, 0.7)
  for (const [x, z, yaw] of [[-46.5, 30.5, 2.4], [46.5, 30.5, -2.4], [-45.6, -31, 0.7], [45.6, -31, -0.7]] as const) b.thing('floodtower', x, 0, z, yaw)
  for (const x of [-60, 60]) b.thing('rg_tower', x, 0, 12, x < 0 ? Math.PI / 2 : -Math.PI / 2)
  for (const [x, z, r, n] of [[-32, -31, 6, 1700], [-14, -31.4, 5, 1300], [6, -31.6, 5, 1300], [22, -31.4, 5, 1300], [37, -31, 6, 1700]] as const) b.grow('meadow', x, z, r, n, [0.5, 1])

  // ---- The runway. ----
  paving(b, 'asphalt', -42.6, -27.4, 42.6, STRIP, 0xc9c9c6)
  for (let i = -3; i <= 3; i++) if (i) b.decal('line', i * 9.6, 0.004, -20.4, 0, 5.4, 0.42, { up: 1, tint: WHITE, fade: 0.82 })
  for (const z of [-26.2, -14.1]) for (const x of [-28, 0, 28]) b.decal('line', x, 0.004, z, 0, 28, 0.3, { up: 1, tint: WHITE, fade: 0.8 })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) b.decal('line', s * 39, 0.005, -25 + i * 1.36, 0, 3.4, 0.62, { up: 1, tint: WHITE, fade: 0.78 })
    floorPaint(b, s < 0 ? 'text:09' : 'text:27', s * 30.4, -20.3, -s * Math.PI / 2, 5, 4.2, WHITE, 0.8, 0.005)
    b.decal('scorch', s * 14, 0.004, -22.8, 0.1, 9, 1, { up: 1, fade: 0.5 }).decal('scorch', s * 20, 0.004, -18.6, 0, 10, 0.9, { up: 1, fade: 0.45 }).decal('crack', s * 9, 0.005, -15.8, s, 3.4, 2.6, { up: 1 }).decal('crack', s * 23, 0.005, -24.8, 2 * s, 3.2, 2.4, { up: 1 })
  }

  // ---- The apron: slabs with a stand for the plane painted on them, and a yellow line that leads into the hangar. ----
  const { n, s: back, u } = HANGAR, LOTS = [[-u, n, u, back], [-33, 10, -u, 26.6], [u, 10, 33, 26.6]] as const
  paveAround(b, 'slab', -42.6, STRIP, 42.6, 27, LOTS, 0xe2dccd); paving(b, 'floor', -u, n, u, back, 0xd9d3c6); for (const [x0, z0, x1, z1] of LOTS.slice(1)) paving(b, 'asphalt', x0, z0, x1, z1, 0xdcd8d0)
  b.decal('line', 0, 0.004, STRIP + 0.4, 0, 60, 0.18, { up: 1, tint: YELLOW }).decal('line', 0, 0.004, STRIP + 0.8, 0, 60, 0.18, { up: 1, tint: YELLOW })
  b.decal('line', 0, 0.004, 9.6, Math.PI / 2, 7.6, 0.18, { up: 1, tint: YELLOW }).decal('line', 0, 0.006, 14, Math.PI / 2, 5, 0.18, { up: 1, tint: YELLOW })
  for (const s of [-1, 1]) {
    b.decal('line', s * 14.2, 0.004, -1.6, Math.PI / 2, 17, 0.16, { up: 1, tint: PAINT.red }).decal('line', s * 9.4, 0.004, 6.9, 0, 9.6, 0.16, { up: 1, tint: PAINT.red }).decal('line', s * 9.4, 0.004, -10.1, 0, 9.6, 0.16, { up: 1, tint: PAINT.red })
    b.decal('oil', s * 5.6, 0.005, -4.4, s, 2.4, 2, { up: 1 }).decal('oil', s * 18.6, 0.005, 1.2, s * 2, 1.8, 1.6, { up: 1 }); b.thing('conepost', s * 13.3, 0, -3.4, 0).thing('cone', s * 4.7, 0, -8.9, 1)
    floorPaint(b, 'arrow', s * 31.2, -4.4, s < 0 ? -Math.PI / 2 : Math.PI / 2, 1.5, 2.3, YELLOW, 0.8, 0.005); floorPaint(b, 'arrow', s * 30.6, 15.8, s < 0 ? -Math.PI / 2 : Math.PI / 2, 1.5, 2.3, YELLOW, 0.8, 0.005)
  }
  puddles(b, [[-17.4, -2.6, 2.6, 1.7], [8.6, 8.6, 2.2, 1.3], [26.8, 3.4, 2.8, 1.8], [-29.6, 13, 2.4, 1.8], [18.8, 22, 2.6, 1.7], [-37, 1.6, 2.2, 1.6], [37.6, -14.8, 2.4, 1.5]], 0.004)
  for (const x of [-20, 20]) for (const z of [-12.4, 9.4]) b.thing('drain', x, 0.004, z)
  b.thing('manhole', -11, 0.004, 9, 1).thing('manhole', 29.6, 0.004, 1.8, 2)

  // ---- The hangar from inside: whatever stands along its walls. ----
  const wall = back - 0.3
  b.thing('shelves', -13.9, 0, wall - 0.27, Math.PI).thing('shelves', -12.7, 0, wall - 0.27, Math.PI).thing('toolchest', 13.8, 0, wall - 0.4, Math.PI, { tint: PAINT.red }).thing('lockers', 12.4, 0, wall, Math.PI, { tint: PAINT.blue })
  b.thing('gasrack', -14.2, 0, 13, Math.PI / 2).thing('cabledrum', 14, 0, 13.2, 0.3, { size: 0.8, tint: PAINT.gold }).thing('munitions', -14.3, 0, 22.4, 1.5).thing('munitions', -14.3, 0.46, 22.4, 1.45).thing('tyre', 14.3, 0.02, 22.4, 0.4).thing('tyre', 14.2, 0.24, 22.4, 1.2)
  b.thing('munitions', -8.4, 3.1, wall - 0.4, 0.1).thing('gas', 8.8, 3.1, wall - 0.3, 0).thing('bags', 7.8, 3.1, wall - 0.4, 0.7)
  b.sign('TOOLS BACK BY SIX', 0, 4.1, wall - 0.02, Math.PI, 4.2, 0.6, '#f4f0e4', 'paint')
  for (const [x, id] of [[-3.4, 0], [3.6, 1], [-10.4, 4]] as const) b.decal(`poster:${id}`, x, 1.9, wall, Math.PI, 0.9, 1.3)
  for (const [x, color, second, emblem] of [[-7.4, 0x14508f, 0xe9e3d2, 'vanguard'], [7.4, 0xb3301c, 0xe9e3d2, 'redline']] as const) b.cloth('banner', x, 4.86, wall - 0.05, Math.PI, 1.3, 1.6, color, { second, emblem })
  for (const s of [-1, 1]) b.decal('stripes', s * 4.86, 0.004, 11.2, 0, 0.3, 0.3, { up: 1 })
  b.decal('stripes', 0, 0.005, 11.15, 0, 10, 0.3, { up: 1 })

  // ---- Each half has its colour: blue in the west, orange in the east. ----
  for (const s of [-1, 1]) {
    const coat = s < 0 ? COATS.w : COATS.e, main = coat[0], out = s < 0 ? -Math.PI / 2 : Math.PI / 2, name = s < 0 ? 'WEST' : 'EAST'
    // The tower.
    b.decal('line', s * 21.99, 2.62, -11.5, -out, 2, 0.34, { tint: main }).decal('line', s * 21.99, 5.75, -9.5, -out, 6, 0.34, { tint: main }).decal('line', s * 28.01, 5.75, -9.5, out, 6, 0.34, { tint: main }).decal('line', s * 25, 5.75, -6.49, 0, 6, 0.34, { tint: main })
    b.sign(`TOWER ${name}`, s * 25, 3.66, -6.47, 0, 3.4, 0.62, '#2b4268', 'paint').decal(`text:${s < 0 ? 'W' : 'E'}`, s * 25, 3.55, -14.31, Math.PI, 1, 0.8, { tint: main })
    b.decal(s < 0 ? 'emblem:vanguard' : 'emblem:redline', s * 22.9, 1.75, -6.49, 0, 0.8, 0.8).decal('leak', s * 27, 2, -6.49, 0, 1.2, 1.6).decal('moss', s * 21.99, 0.5, -7.6, -out, 1.8, 0.9)
    b.thing('siren', s * 25, 6.4, -6.3, 0).cloth('flags', s * 22, 6.2, -6.4, 0, 0.3, 0.42, main, { to: [s * 15, 4.9, 11], second: WHITE })
    b.thing('lockers', s * 27.68, 3.1, -11.6, -out, { tint: coat[1] }).thing('munitions', s * 22.6, 3.1, -7.2, 0.1).thing('gas', s * 22.6, 0, -12, 0)
    // What a gate is called, over its blast walls and along the edges.
    const E = s * (EDGE.u - 0.14)
    for (const [z, w, text] of [[-14, 6, 'FORT ALDER'], [4.6, 6, `${name} GATE`], [19, 6, 'SLAMTASTIC']] as const) b.decal(`text:${text}`, E, 2.05, z, -out, w, 0.9, { tint: main })
    for (let z = -23; z < 26; z += 8) b.decal('line', E, 3.12, z, -out, 8, 0.4, { tint: main, fade: 0.9 }).decal('line', E, 2.82, z, -out, 8, 0.09, { tint: WHITE, fade: 0.8 })
    for (const z of [-7, 11]) b.cloth('banner', s * (EDGE.u - 0.2), 3.5, z, -out, 1.5, 2.6, s < 0 ? 0x14508f : 0xb3301c, { second: 0xe9e3d2, emblem: s < 0 ? 'vanguard' : 'redline' })
    b.sign('RUNWAY', s * 33.55, 2.5, -17, out, 2.6, 0.6, '#2b4268', 'paint'); b.decal('arrow', s * 33.55, 1.7, -17, out, 1.1, 1.4, { tint: main, turn: s < 0 ? -Math.PI / 2 : Math.PI / 2 })
    // Along the bricks.
    for (const [u0, kind, w, h, y] of [[20, 'leak', 2.4, 2.4, 3], [26, 'moss', 3, 1.2, 0.6], [30.4, 'dirt', 3, 1.4, 0.8], [37, 'leak', 2, 2.2, 3.2]] as const) b.decal(kind, s * u0, y, EDGE.s, Math.PI, w, h)
    b.decal(`text:YARD ${name}`, s * 22.6, 2.7, EDGE.s, Math.PI, 5.4, 1, { tint: WHITE, fade: 0.9 }); ivy(b, [[s * 29, EDGE.s, 1.5], [s * 30.4, EDGE.s, 1.1], [s * 38.4, EDGE.s, 1.6]], Math.PI)
    weeds(b, s * 16, EDGE.s - 0.25, s * 41, EDGE.s - 0.25, 22, 1); weeds(b, s * 15.25, 12, s * 15.25, 16.6, 4, 0.7); weeds(b, s * 41.3, -26, s * 41.3, 26, 26, 1); weeds(b, s * 22, -6.3, s * 23.2, -6.3, 2, 0.7)
    b.thing('pallet', s * 31.6, 0, 25.6, 0.1).thing('barrel', s * 16.1, 0, 12.2, 0).thing('barrel', s * 16.2, 0, 12.9, 1).thing('cabledrum', s * 41, 0, 25.4, 0.4, { size: 0.8, tint: coat[1] }).thing('bench', s * 40.8, 0, -23, -out, { tint: main })
    b.decal('crack', s * 30, 0.005, 20, s, 3, 2.4, { up: 1 }).decal('crack', s * 37, 0.005, 11, 2 * s, 3, 2.6, { up: 1 }).decal('oil', s * 26, 0.005, 14, 0.4, 2.4, 1.8, { up: 1 })
  }
  b.thing('genset', -20.4, 0, 25.6, Math.PI / 2, { tint: PAINT.gold }); b.thing('palletjack', 20.6, 0, 25.6, 0.1, { tint: PAINT.gold })
}
