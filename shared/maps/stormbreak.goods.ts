/** What people brought to the fort: the market, the army's gear, boats, names on boards, colours on the walls, and what stands on the horizon. */
import { GHOST, type Prop, type V3 } from '../map.ts'
import { SMOOTH } from '../layout.ts'
import type { Kit } from './stormbreak.kit.ts'
import { DECK, height, YARD } from './stormbreak.land.ts'
import { MAST, PIER } from './stormbreak.shore.ts'

const Y = YARD, D = DECK, N = 0, E = -Math.PI / 2, S = Math.PI, W = Math.PI / 2
/** The two factions, and the island's own colours. */
const VAN = 0x1a56b8, RED = 0x93402c, CREAM = 0xf0e4c8, TEAL = 0x1f8f88, SUN = 0xe8a52c
/** Low things whose middle is inside their own solid, where a light probe sees nothing: they get a patch of the baked light. */
const DARK = new Set(['arms_b', 'sb_charts'])
type More = Partial<Omit<Prop, 'name' | 'at' | 'yaw'>>

export function goods(b: Kit) {
  const at = (name: string, x: number, y: number, z: number, yaw = 0, more: More = {}) => { b.thing(name, x, y, z, yaw, more) }
  const on = (name: string, x: number, z: number, yaw = 0, more: More = {}) => at(name, x, height(x, z) - 0.02, z, yaw, more)
  /** Something one can stand behind or bump into. */
  const stand = (name: string, x: number, z: number, yaw = 0, y = height(x, z) - 0.02, more: More = {}) => { b.thing(name, x, y, z, yaw, { baked: DARK.has(name), ...more, solid: true, flags: SMOOTH }) }
  /** A lantern that stands or hangs, and its light. */
  const lantern = (x: number, y: number, z: number, power = 1, reach = 7) => { at('sb_lantern', x, y, z, x * 3); b.light(x, y + 0.3, z, [3 * power, 1.7 * power, 0.75 * power], reach, false, 0.5) }
  /** The name of a place on painted boards. `yaw` is the way it faces. */
  const name = (text: string, x: number, y: number, z: number, yaw: number, size = 1) => { at('sb_board', x, y, z, yaw, { size }); b.sign(text, x + Math.sin(yaw) * 0.052 * size, y, z + Math.cos(yaw) * 0.052 * size, yaw, 1.66 * size, 0.42 * size, '#f3e6c6') }
  const guide = (text: string, x: number, z: number, yaw: number, y = height(x, z)) => { at('sb_poster', x, y, z, yaw); b.sign(text, x + Math.sin(yaw) * 0.066, y + 1.49, z + Math.cos(yaw) * 0.066, yaw, 1.36, 0.5, '#f3e6c6') }
  const banner = (x: number, y: number, z: number, yaw: number, w: number, h: number, team: 0 | 1) => b.cloth('banner', x + Math.sin(yaw) * 0.12, y, z + Math.cos(yaw) * 0.12, yaw, w, h, team ? RED : VAN, team ? { second: 0xffc23a, emblem: 'redline' } : { second: 0xe8f0ff, emblem: 'vanguard' })

  market(); camp(); village(); harbour(); inside(); ramparts(); names(); colours(); horizon()

  function market() {
    const T = Y + 1.05
    for (const [n, x, z, yaw] of [
      ['sb_oranges', 12.5, -6.9, 0.05], ['sb_limes', 13.3, -6.86, -0.04], ['sb_mangoes', 14.1, -6.92, 0.08],
      ['sb_fish', 14.36, -3, W], ['sb_fish', 14.42, -2.45, W + 0.06], ['basket_b', 14.4, -1.9, 0.4], ['sb_coconuts', 14.4, -1.35, W],
      ['bananas', 7.4, -2.7, 0.4], ['bananas', 7.8, -2.5, 2.2], ['jug', 8.3, -2.8, 1], ['vase', 8.65, -2.6, 0], ['basket_a', 9.05, -2.7, 0.3],
    ] as const) at(n, x, T, z, yaw)
    stand('sb_spices', 11.2, -7.65, 0.1, Y); stand('sb_pots', 15.45, -7.5, 0.6, Y); stand('cask', 15.65, 0, 0.4, Y); at('sb_oranges', 12.9, Y - 0.02, -7.7, 0.1); at('sb_mangoes', 13.7, Y - 0.02, -7.72, -0.1); at('sb_basket', 10.2, Y - 0.02, -2.4, 0.7); at('sb_coconuts', 6.5, Y - 0.02, -3.2, 0.5)
    at('sb_rug_a', 16.02, 4.5, -3.7, E); at('sb_rug_b', 2.8, D + 1.25, 6.98, S); at('sb_rug_b', 4.05, D + 1.25, 6.98, S)
    b.cloth('awning', 14.9, 5.1, -4.6, E, 3.2, 2.3, SUN, { second: CREAM })
  }

  /** Vanguard's things: the tent, the mast, boats on the sand, a gun post in the yard. */
  function camp() {
    stand('sb_bunk', -28.86, 5.3, W, 2.52, { tint: 0x5a6b8a }); stand('sb_bunk', -28.86, 8, W, 2.52, { tint: 0x5a6b8a }); stand('sb_charts', -26.14, 6.7, W, 2.52); at('radio', -26.2, 3.28, 7.3, -1.9); lantern(-26.1, 3.3, 6, 0.8, 6); at('jerry', -25.9, 2.5, 8.6, 0.4); at('toolbox', -26, 2.5, 5.2, 1.2)
    stand('arms_b', -25.7, -4.8, 0.3); at('arms_a', -25.6, height(-25.6, -4.8) + 0.44, -4.8, 0.5); stand('sb_box_b', -29.9, 0.1, 1.5); at('jerry', -26.1, height(-26.1, -3.9), -3.9, 1.1); at('jerry', -26.3, height(-26.3, -3.6), -3.6, 0.7)
    on('sb_aerial', -30.2, 2.4, 0.4); stand('sb_compressor', -19.2, 3.6, 0.05); at('toolbox', -19.3, height(-19.3, 2.4), 2.4, 0.6); at('jerry', -19.6, height(-19.6, 4.8), 4.8, 2)
    stand('sb_raft', -28.9, -13.9, -1.2); at('sb_raft', -33.4, 0.02, -19.6, 0.6, { move: { kind: 'bob', far: 0.09, every: 4.2 } })
    for (const [x, z, yaw] of [[-31.6, -16.8, 0.4], [-26, -17.3, 1.3], [-13.2, -15.4, 2.2], [-19.4, -16.9, 0.9]] as const) stand('sb_hedgehog', x, z, yaw, height(x, z) - 0.2)
    // The gun post in the yard, under a net.
    at('sb_camo', -11.6, Y - 0.05, -5.7, 0.06, { stretch: [0.82, 0.95, 0.82], baked: true }); stand('arms_b', -12.4, -7.75, 0.02, Y); at('radio', -12.6, Y + 0.45, -7.7, 0.2); stand('sb_box_b', -14.6, -7.55, 0.06, Y); at('ammo', -11.4, Y, -7.8, 0.3); at('ammo', -11.15, Y, -7.75, 0.1); at('case', -13.4, Y, -7.8, 0.05)
  }

  /** Redline's village: a fire, nets, casks. */
  function village() {
    stand('firepit', 25.9, -4.6, 0.3); b.light(25.9, height(25.9, -4.6) + 0.6, -4.6, [5, 2, 0.5], 9, false, 0.8); stand('log', 26.4, -7, 0.25)
    stand('sb_rack', 27.8, -11.6, 0.2); stand('sb_rack', 29.9, -12.6, -0.5); at('sb_basket', 25.4, height(25.4, -11.9), -11.9, 1); at('sb_fish', 25.9, height(25.9, -12.1), -12.1, 0.4); at('sb_coil', 28.3, height(28.3, -12.2), -12.2, 2)
    // Under the stairs of the house.
    for (const [x, z] of [[23.88, 10.05], [24.58, 10.1], [24.2, 10.85]] as const) at('cask', x, height(x, z) - 0.02, z, x + z, { size: 0.9 })
    stand('cask', 29.4, 5.4, 0.2); stand('cask', 29.5, 6.3, 1.4); at('staves', 28.4, height(28.4, 5.3), 5.3, 1); stand('sb_box_b', 26, 8.9, 0.2); at('bucket', 24.4, height(24.4, 4.2), 4.2, 1); at('sb_basket', 23.3, 4.76, 9, 0.6)
    stand('table', 29.3, 5.4, 0, 4.76); at('jug', 29.2, 5.56, 5.4, 1); at('basket_a', 29.6, 5.56, 5.5, 0.4); stand('chest', 25.8, 9.05, S, 4.76); lantern(29, 5.56, 5.3, 1, 7); at('sb_rug_a', 27.7, 6.7, 9.38, S)
    stand('sb_boat', 29.3, -14.8, 1.9, undefined, { tint: 0xc23a24 }); at('sb_boat', 30.4, 0.02, -21.6, 0.8, { tint: TEAL, move: { kind: 'bob', far: 0.08, every: 3.7 } })
  }

  /** The pier, the wreck and the cove. */
  function harbour() {
    const P = PIER
    stand('cask', -7.5, -18.35, 0.3, P); at('sb_coil', -10.1, P, -20, 0.6); at('sb_coil', -20.2, P, -19.8, 2.4); at('sb_basket', -10.7, P, -18.9, 0.3); at('sb_fish', -18.4, P, -19.9, 0.2); at('sb_fish', -17.9, P + 0.01, -19.4, 0.9); stand('sb_box_b', -22.9, -14.4, W, P); at('bucket', -21.5, P, -15.2, 0.4)
    // The net hut.
    stand('table', -12.15, -20.6, W, P); at('sb_fish', -12.15, P + 0.8, -20.6, W); stand('cask', -16, -21.7, 0.8, P); at('sb_rug_a', -13.9, 3.9, -21.98, N); at('sb_basket', -15.9, P, -17.4, 0.4); lantern(-12.2, P + 0.8, -21.1, 1.3, 7); b.light(-14.1, 3.9, -19.4, [2.6, 1.5, 0.7], 8, false, 0.4); at('sb_lantern', -14.1, 3.62, -19.4, 1)
    // The hold of the wreck, and the captain's cabin.
    // Stores under the ramp.
    at('sb_pallet', 9.05, 0.24, -19.75, 0); at('sb_box_b', 8.4, 1.4, -19.75, 0.1)
    stand('cask', 11.9, -15, 0.4, 0.22); stand('cask', 11.95, -15.85, 2, 0.22); at('cask', 11.9, 1.12, -15.4, 1.1); at('staves', 4.9, 0.3, -19.9, 0.5); stand('chest', 9.2, -14.9, 0.1, 0.28); at('sb_coil', 7.2, 0.3, -14.9, 1); lantern(10.4, 0.28, -14.9, 2.6, 9); lantern(6.4, 0.3, -20.1, 2.6, 9); at('staves', -0.4, 0.3, -19.4, 2.2)
    stand('sb_charts', 11.9, -19.6, W, 3.5); lantern(11.8, 4.3, -20.1, 1.8, 7); at('chest', 10, 3.5, -20.1, 0.1); stand('anchor', -3.3, -13.5, 0.8, height(-3.3, -13.5) - 0.12)
    // The boathouse and the cove.
    const F = 1.35
    stand('cask', 19.15, -14.2, 0.4, F); stand('cask', 19.2, -15.05, 1.6, F); stand('sb_rack', 24, -13.22, S + Math.PI, height(24, -13.2), { size: 0.9 }); at('ladder', 25.1, F, -18.2, E); at('sb_coil', 24.7, F, -16.2, 0.7); at('jerry', 19, F, -18.8, 1.2); at('toolbox', 19.1, F, -18.2, 0.2); b.light(22, 3.9, -16.6, [6.6, 4.1, 1.9], 9, false, 0.5); at('sb_lantern', 22, 3.6, -16.6, 0.4)
    stand('anchor', 17.2, -12.4, 2.2, height(17.2, -12.4) - 0.1); at('pebbles', 13.2, height(13.2, -14.4) - 0.16, -14.4, 1); at('pebbles', -20, height(-20, -11.6) - 0.16, -11.6, 2); at('pebbles', 1.6, height(1.6, -11.4) - 0.16, -11.4, 0.4); at('log', 20.7, height(20.7, -10.3) - 0.1, -10.3, 0.5, { size: 0.55 })
  }

  /** The gallery, the chapel, and the lighthouse. */
  function inside() {
    for (const [x, z, y] of [[-5.4, 12.35, 0], [-4.6, 12.4, 1], [3.9, 12.38, 2]] as const) stand('cask', x, z, y, Y)
    at('cask', -5, Y + 0.9, 12.36, 2.5); stand('arms_b', -13.3, 12.45, 0.03, Y); stand('arms_b', -13.25, 12.42, -0.04, Y + 0.45); at('arms_a', -11.8, Y, 12.5, 0.1); at('oil', -11.8, Y + 0.33, 12.5, 0.1); stand('sb_box_b', 8.3, 12.3, 0.04, Y); at('sb_coil', 0.2, Y, 12.3, 1); at('staves', 14.8, Y, 12.2, 0.8); at('bucket', 6.1, Y, 9.9, 0.3)
    at('gate', -9.05, Y, 12.72, N); at('gate', 2.5, Y, 12.72, N)
    stand('chest', 2.35, -4.95, 0.05, Y); at('vase', 2.4, Y, -4.2, 0.4); at('staves', -2.3, Y, -4.9, 1.7); lantern(1.75, Y, -5.05, 1.1); lantern(-2.55, Y, -0.45, 1); lantern(2.6, Y, -0.4, 0.8); at('sb_basket', -1.9, Y, -4.95, 1)
    stand('sb_charts', 0.8, 20.05, 0, D + 0.02); at('radio', 1.45, D + 0.8, 20.1, 0.3); stand('arms_b', -1.4, 19.3, 0.7, D + 0.02); at('sb_lamp', 0.8, 9.3, 20.98, S); b.light(0.8, 8.98, 20.45, [4.4, 2.5, 1.1], 10, false, 0.5)
  }

  /** The battery and the wall walks. */
  function ramparts() {
    for (const x of [-11, -5.5, 0, 5.5]) { for (const [dx, dz, up] of [[0, 0, 0], [0.145, 0, 0], [0.07, 0.125, 0], [0.07, 0.042, 0.118]] as const) at('shot', x + 0.85 + dx, D + 0.02 + up, 8.2 + dz); at('bucket', x - 0.8, D, 8.3, x) }
    stand('cask', -13.4, 8.4, 0.3, D); stand('cask', 10.6, 13.5, 0.3, D); at('sb_coil', -7, D, 8.3, 0.4); at('sb_coil', 3.9, D, 8.4, 2); stand('arms_b', -2.9, 13.5, 0.1, D); at('ammo', -2.6, D + 0.46, 13.5, 0.3)
    on('sb_aerial', -15.2, 19.6, 1); stand('searchlight', -17.2, -11.4, 2.6, 6.2, { size: 1.15 }); stand('searchlight', 16.7, -10.4, -2.7, 6.2, { size: 1.15 }); at('sb_coil', -18.4, 6.2, -10.6, 1); at('ammo', 17.4, 6.2, -10.2, 0.3)
    // What the ropes to ride are tied to. The posts are thin, but a shoulder feels them.
    for (const [x, y, z, yaw, high] of [[-17.4, 9.3, 2.6, E, 2.75], [17.4, 9.3, 4.4, W, 2.75], [13.2, 9.3, 9.6, 0.32, 2.75], [-19, 5.3, -18.7, S + 0.56, 3.62]] as const) { at('sb_zippost', x, y - high, z, yaw, { stretch: [1, high / 2.75, 1] }); b.round('timber', x + Math.sin(yaw) * 0.3, y - high, z + Math.cos(yaw) * 0.3, 0.1, high + 0.15) }
  }

  function names() {
    name('WEST GATE', -16.02, 6.12, -3.75, W); name('WEST GATE', -20.5, 6.14, -3.75, E); name('EAST GATE', 16.02, 6.12, 2.25, E); name('EAST GATE', 20.5, 6.14, 2.25, W)
    name('GALLERY', -1.2, 5.86, 6.9, S); name('BATTERY', -16.02, 5.2, 1.1, W); name('MARKET', 11.8, 5.35, -8.12, N); name('CHAPEL', -3.68, 5.28, -4, E, 0.9); name('CHAPEL', 1.6, 5.28, -6.08, S, 0.9); name('LIGHTHOUSE', 0.8, 9.62, 13.02, S)
    name('WATER GATE', 8.5, 5.5, -8.12, N, 0.9); name('WATER GATE', 8.5, 5.5, -9.68, S, 0.9); name('BOATHOUSE', 18.42, 4.0, -16.5, E); name('BOATHOUSE', 21.6, 4.0, -13.42, N); name('NET HUT', -16.56, 4.14, -19.65, E, 0.8)
    guide('PIER', -20.7, -9.9, 2.4); guide('WRECK', 4.6, -11.2, S + 0.25); guide('LIGHTHOUSE', 22.7, 13.4, 0.9); guide('BATTERY', -22.5, 13.1, -0.6); guide('BOATHOUSE', 22.9, -10.7, 0.2)
  }

  /** Banners, awnings, strings of flags, a torn sail, and posters. */
  function colours() {
    banner(-20.4, 7.6, -6.25, E, 1.3, 2.4, 0); banner(-20.4, 7.6, -1.15, E, 1.3, 2.4, 0); banner(-16.1, 6.75, -6.6, W, 1.1, 1.65, 0); banner(-3.6, 5.6, -0.7, E, 1.1, 2.7, 0); banner(-12.6, 6.1, -8.2, N, 1.2, 2.7, 0); banner(-13.75, 6.75, 7, S, 1.1, 1.65, 0)
    banner(20.4, 7.6, -0.3, W, 1.3, 2.4, 1); banner(20.4, 7.6, 4.85, W, 1.3, 2.4, 1); banner(16.1, 6.75, 4.65, E, 1.1, 1.65, 1); banner(3.6, 5.6, -4, W, 1.1, 2.7, 1); banner(14.4, 6.1, -8.2, N, 1.2, 2.7, 1); banner(6.35, 6.4, 7, S, 1.1, 2.6, 1)
    banner(-1.8, 5.6, -9.6, S, 1.3, 3, 0); banner(3.2, 5.6, -9.6, S, 1.3, 3, 1)
    const flags = (a: V3, to: V3, color: number, second: number) => b.cloth('flags', a[0], a[1], a[2], 0, 0.26, 0.34, color, { second, to })
    flags([3.6, 6.4, -5.6], [15.9, 6.3, -6.2], RED, SUN); flags([3.6, 5.6, -0.2], [16, 5.9, -0.9], SUN, TEAL); flags([-3.6, 6.6, -4.9], [-16, 6.2, -7.6], VAN, CREAM); flags([-3.6, 6.6, -0.2], [-14.4, 7.6, 7.2], VAN, SUN)
    flags([25, 7.2, 4.4], [20.5, 7.6, 5.6], RED, CREAM); flags([-24.8, 5.4, 3.7], [-20.5, 7.7, -0.4], VAN, CREAM); flags([MAST[0], 8.2, MAST[1]], [12.8, 6.4, -14.3], CREAM, RED); flags([-11.5, 4.9, -17], [-6.9, 4.4, -17.9], TEAL, SUN)
    b.cloth('sail', MAST[0] - 0.4, 10.9, MAST[1] - 3.3, W, 2, 3.4, 0xd8ccb0); b.cloth('sail', MAST[0] - 0.4, 10.9, MAST[1] + 3.4, W, 1.5, 2.1, 0xd8ccb0)
    b.cloth('awning', 23.2, 7.05, 7, E, 4.6, 1.7, TEAL, { second: CREAM })
    const poster = (kind: number, x: number, y: number, z: number, yaw: number, size = 1) => b.decal(`poster:${kind}`, x, y, z, yaw, 0.8 * size, 1.1 * size, { turn: Math.sin(x * 9) * 0.03 })
    poster(0, -9.9, 4, -8.15, N, 1.15); poster(2, -10.9, 3.9, -8.15, N); poster(3, 5, 4, -8.15, N); poster(1, 6, 4.05, -8.15, N, 1.15); poster(4, 0.5, 3.9, 6.95, S); poster(5, -9.3, 3.9, 6.95, S); poster(2, 16.05, 4.1, -1.1, E); poster(1, 20.45, 4.1, -0.7, W); poster(0, -20.45, 4.1, -6.6, E); poster(4, 25.27, 3, -14.4, E)
  }

  /** The bay: a green island with a town on it, tall ships at anchor, buoys. A rope on floats says how far one can swim. */
  function horizon() {
    // The boards under the pier, see shore.
    for (let i = 0; i < 5; i++) at('sb_hoard', -22.4 + i * 2.22, -0.98, -18.4, Math.PI, { stretch: [0.85, 1, 1] })
    for (let x = -34; x < 34; x += 3.4) {
      at('cask', x, -0.38, -23.52, x * 5, { size: 0.9, move: { kind: 'bob', far: 0.05, every: 3.4, from: (x * 0.37) % 1 } })
      b.box('canvas', x, -0.02, -23.49, x + 3.4, 0.06, -23.41, { flags: GHOST, tint: 0xe0c08a, soft: 0.04 })
    }
    at('sb_isle', 95, -1.2, -345, 0.05); at('tallship', -46, -0.4, -92, 0.5, { move: { kind: 'bob', far: 0.16, every: 7 } }); at('tallship', 62, -0.4, -190, 2.4, { move: { kind: 'bob', far: 0.16, every: 8, from: 0.4 } })
    at('sb_buoy', -24, 0.05, -31, 0, { move: { kind: 'bob', far: 0.14, every: 3.9 } }); at('sb_buoy', 14, 0.05, -34, 1, { move: { kind: 'bob', far: 0.14, every: 4.3, from: 0.3 } }); at('marker', 31, -0.6, -38, 0.6, { move: { kind: 'bob', far: 0.1, every: 5 } })
  }
}
