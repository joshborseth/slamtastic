/** What people brought to Medina: the market, the teahouse, the bakery, the embassy, the dyers, and who lives upstairs. */
import type { Prop, V3 } from '../map.ts'
import type { Kit } from './stormbreak.kit.ts'
import { BALCONY, HIGH, MID, rise, ROOF } from './medina.kit.ts'

/** Ways to face: north is the sea. */
export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2
export const TEAL = 0x1f7f86, SUN = 0xd9972e, CREAM = 0xf0e4c8, BLUE = 0x2a6796, BRICK = 0xb0452c, GREEN = 0x4d7a48
export type More = Partial<Omit<Prop, 'name' | 'at' | 'yaw'>>

export function goods(b: Kit) {
  const at = (name: string, x: number, y: number, z: number, yaw = 0, more: More = {}) => { b.thing(name, x, y, z, yaw, more) }
  /** Something one can bump into. */
  const stand = (name: string, x: number, z: number, yaw = 0, y = rise(z), more: More = {}) => { b.thing(name, x, y, z, yaw, { ...more, solid: true }) }
  /** A brass lantern that hangs from a beam, and its light. */
  const lantern = (x: number, y: number, z: number, power = 1, reach = 8) => { at('md_lampa', x, y, z, x * 3); b.light(x, y - 0.68, z, [3.2 * power, 1.75 * power, 0.75 * power], reach, false, 0.45) }
  /** A carpet on a floor. */
  const rug = (name: 'md_rug_a' | 'md_rug_b', x: number, y: number, z: number, yaw: number, size = 1) => at(name, x, y + 0.004, z, yaw, { size })
  /** A name on painted boards. `yaw` is the way it faces. */
  const name = (text: string, x: number, y: number, z: number, yaw: number, size = 1) => { at('sb_board', x, y, z, yaw, { size }); b.sign(text, x + Math.sin(yaw) * 0.054 * size, y, z + Math.cos(yaw) * 0.054 * size, yaw, 1.66 * size, 0.42 * size, '#f3e6c6') }
  const awning = (x: number, y: number, z: number, yaw: number, w: number, h: number, color: number, lean = 0.45) => b.cloth('awning', x, y, z, yaw, w, h, color, { second: CREAM, lean })

  market(); houses(); embassy(); dyers(); washing(); roofs(); names()

  function market() {
    const T = MID + 1.05
    // On the counters: fruit in the west, spices and pots in the east.
    for (const [n, x, y, z, yaw] of [
      ['sb_oranges', -15.1, T, -1.12, 0.05], ['sb_limes', -14.4, T, -1.1, -0.05], ['sb_mangoes', -13.7, T, -1.14, 0.06], ['basket_a', -11.2, MID + 1.2, -1.1, 0.4], ['bananas', -10.8, MID + 1.2, -0.8, 1.2], ['basket_b', -22.5, MID + 1.2, 1.3, 0.3], ['sb_limes', -22.5, MID + 1.2, 1.75, 0],
      ['sb_spices', 14.4, T, -1.12, 0], ['jug', 13.5, T, -1.2, 1], ['vase', 15.3, T, -1.1, 0], ['jug', 11, MID + 1.2, -1.2, 0.4], ['vase', 10.8, MID + 1.2, -0.8, 1], ['basket_a', 22.4, MID + 1.2, 1.2, 1], ['vase', 22.7, MID + 1.2, 1.8, 0], ['jug', 22.3, MID + 1.2, 1.7, 2],
    ] as const) at(n, x, y, z, yaw)
    // Before the booths and between the pillars.
    for (const [n, x, z, yaw] of [
      ['sb_pots', -17.1, 2.9, 0.4], ['sb_basket', -13.4, 3.1, 0.2], ['sb_oranges', -12.8, 3.15, 0.1], ['sb_basket', -20.6, -5.4, 1], ['sb_coconuts', -20, -5.5, 0.3], ['sb_mangoes', -12.9, -5.5, 0],
      ['sb_pots', 13.6, 3, 1.4], ['sb_spices', 17.4, 3, 0.1], ['sb_basket', 20.6, -5.5, 0.5], ['sb_pots', 13, -5.3, 2.2], ['sb_basket', 24.5, -5.4, 2],
    ] as const) stand(n, x, z, yaw)
    // The carts wait by the sea: between the market's pillars nobody would get past them.
    stand('sb_cart', -26.4, -20.05, 0, 0, { tint: BLUE }); stand('sb_cart', 26.4, -20.05, Math.PI, 0, { tint: BRICK })
    for (const s of [-1, 1]) {
      // Striped canopies over the seaside fish kiosks, and cloth roofs before the market booths.
      awning(s * 16.9, 2.6, -18.85, N, 2.75, 1.3, s < 0 ? TEAL : SUN, 0.32)
      awning(s * 15, MID + 2.55, 1.05, N, 2.4, 1, s < 0 ? BLUE : SUN); awning(s * 14.9, MID + 2.55, -2.65, S, 2, 1, s < 0 ? SUN : TEAL); awning(s * 18.4, MID + 2.4, -0.25, S, 2.2, 0.9, s < 0 ? BRICK : BLUE); awning(s * 14.4, MID + 2.62, -1.3, S, 2.7, 1.7, s < 0 ? GREEN : BRICK, 0.3)
      for (const [x, z] of [[14.5, -4.4], [18.3, -4.6], [18.3, 1.9], [12, 1.8], [23, -2.6]] as const) lantern(s * x, 5.12, z, 1, 7)
      // Carpets over the lintels and on the walls.
      at('sb_rug_a', s * 20.2, 3.5, 3.56, N); at('sb_rug_b', s * 14.4, 4.5, 3.56, N); at('sb_rug_a', s * 24.94, 3.6, 2.4, s < 0 ? E : W)
    }
    at('md_skeins', 19.4, 4.6, -4.2, 0.2); at('md_skeins', -12.2, 4.7, 2.2, 0.1)
  }

  function houses() {
    const y = MID
    // The teahouse: low tables, cushions, carpets, a kettle on the counter.
    for (const [x, z] of [[-14, -12.2], [-19.4, -7.8], [-13.9, -7.6]] as const) { stand('md_lowtable', x, z, 0.4, y); at('md_teapot', x, y + 0.505, z, x); for (let i = 0; i < 3; i++) { const t = x + i * 2.1; at('md_pouf', x + Math.cos(t) * 0.78, y, z + Math.sin(t) * 0.78, t) } }
    rug('md_rug_a', -14, y, -11.9, 0.1, 1.3); rug('md_rug_a', -19.3, y, -8, 1.5, 1.25); rug('md_rug_b', -16.6, y, -8.4, 0.05, 1.7); at('md_teapot', -16, y + 1.05, -10.1, 1); at('jug', -17.3, y + 1.05, -10.2, 0.3); at('basket_b', -16.8, y + 1.05, -10.05, 0.3); at('md_rug_b', -19.6, 3.7, -13.42, S); at('md_rug_a', -20.42, 3.2, -10.2, E)
    stand('sb_pots', -19.6, -12.7, 0.4, y); lantern(-16.5, 4.36, -11.4, 1.2, 9); lantern(-14.2, 4.36, -8.2, 1, 8); lantern(-19, 4.36, -8.3, 1, 8)
    // The bakery: loaves, flour, wood for the oven.
    for (const [x, z, yaw] of [[15.8, -10.2, 0.1], [17, -10.12, -0.1]] as const) at('md_bread', x, y + 1.05, z, yaw)
    at('basket_a', 16.4, y + 1.05, -10, 0.5); for (const [x, z, yaw] of [[13.3, -12.9, 0.2], [13.5, -12.3, 1.3], [13.3, -12.6, 0.8]] as const) at('sacks', x, y + (yaw === 0.8 ? 0.17 : 0), z, yaw); at('sacks', 13.95, y, -12.8, 0.5)
    stand('sb_basket', 19.9, -7.2, 0.3, y); at('md_bread', 13, y, -7.2, 0.4); stand('sb_box_b', 13.6, -7.3, 0.05, y, { size: 0.8 }); at('md_bread', 13.6, y + 0.64, -7.3, 0.2); at('sb_rug_b', 13.2, 3.6, -13.42, S)
    b.light(18.2, 2.3, -12, [4.6, 1.7, 0.4], 6, false, 0.7); lantern(16.5, 4.36, -11.4, 1, 8); lantern(14.4, 4.36, -8.4, 1, 8); lantern(18.6, 4.36, -7.9, 1, 8)
    // The guard's room and the clockmaker's, left and right of the gate.
    stand('table', -6.9, -7.2, 0, y); at('radio', -6.9, y + 0.8, -7.2, 0.4); at('ammo', -5.3, y + 1.1, -11, 0.4); at('case', -5.7, y + 1.1, -11.2, 1.2); stand('case', -4.1, -13, 0.1, y); stand('sb_box_a', -7.2, -12.6, 0.1, y); lantern(-5.6, 4.34, -10, 1, 8)
    stand('table', 6.9, -7.2, 0, y); at('toolbox', 6.9, y + 0.8, -7.2, 0.3); at('jug', 5.4, y + 1.1, -11, 0.2); stand('chest', 7.2, -12.9, 0, y); at('sb_coil', 4.2, y, -13, 0.3); lantern(5.6, 4.34, -10, 1, 8)
    lantern(0, 4.7, -10, 1.3, 9)
  }

  function embassy() {
    const y = HIGH
    rug('md_rug_a', 0, y, 11.4, 0, 1.9); at('radio', 2.2, y + 1.05, 15, 2.8); at('oil', 6.6, y + 1.1, 14, 1); at('basket_b', -6.3, y + 1.1, 14, 0.4); at('toolbox', 6.2, y + 1.1, 14.1, 0.3)
    for (const s of [-1, 1]) {
      stand('lockers', s * 7.4, 17.12, 0, y, { size: 0.92 }); stand('vase', s * 3.7, 10.3, s, y, { size: 2 }); stand('vase', s * 3.7, 17, s, y, { size: 2 }); at('broad_a', s * 3.7, y + 0.8, 10.3, s, { size: 0.8 }); at('broad_b', s * 3.7, y + 0.8, 17, s * 2, { size: 0.9 })
      lantern(s * 2.4, 5.2, 11.6, 0.9, 8); lantern(s * 6.7, 5.2, 11.4, 1, 8); lantern(s * 6.7, 5.2, 15.6, 0.8, 7); stand('bench', s * 5.6, 10.9, s * -0.02, y, { size: 0.8, stretch: [1, 1, 0.6] })
      b.cloth('banner', s * 5.05, BALCONY - 0.05, 6.46, N, 1.2, 2.3, TEAL, { second: 0xe8c14a, emblem: 'star' })
      for (const x of [2, 4.9, 8.2]) at('vase', s * x, BALCONY + 0.95, 6.66, x, { size: 0.8 })
    }
    b.light(0, 5, 15.6, [2.6, 1.6, 0.8], 8, false, 0.4)
    // What the ambassador left behind: the flag on the back wall, armchairs, maps, a clock.
    b.cloth('banner', 0, 5.05, 17.4, N, 1.7, 2.3, TEAL, { second: 0xe8c14a, emblem: 'star' }); rug('md_rug_b', -6.7, y, 13.4, 0, 1.3); rug('md_rug_b', 6.4, y, 11.9, 1.57, 1.1)
    for (const s of [-1, 1]) { stand('hd_armchair', s * 5.1, 16.9, N - s * 0.4, y); stand('sb_charts', s * 8.35, 13.2, s < 0 ? E : W, y) }
    at('md_flagpole', 0, 9.05, 11, 0); b.cloth('banner', 0, 17.2, 10.97, N, 2, 3.2, TEAL, { second: 0xe8c14a, emblem: 'star' })
    // Sandbags where the guards stood.
    for (const s of [-1, 1]) stand('sb_bags_b', s * 5, 8.75, s * 0.05, y)
  }

  function dyers() {
    // Wet wool on lines from the house to the back wall, and across the street.
    for (const [x, at_] of [[14.7, [15.4, 18.2]], [17.3, [16, 19]], [19.7, [15.2, 17.9]], [22.9, [16.6]]] as const) {
      at('md_line', x, 4.75, 17.5, E, { stretch: [1.4, 1, 1] }); for (const z of at_) at('md_skeins', x, 4.62, z, E + 0.03)
    }
    for (const z of [5.4, 12.4]) { at('md_line', 12.3, 5, z, 0, { stretch: [0.7, 1, 1] }); at('md_skeins', 12.5, 4.88, z, 0.04) }
    stand('table', 15.6, 8.8, 0, MID); at('basket_b', 15.6, MID + 0.8, 8.8, 0.2); stand('sb_pots', 16.9, 13.05, 0.3, MID); stand('bucket', 20, 8.6, 1, MID); at('md_skeins', 17.5, 4.6, 12.9, 0); at('md_skeins', 17.4, 4.6, 9.2, 0.05); stand('cask', 15.1, 9.3, 0.3, MID); lantern(17.5, 4.95, 10.8, 1.2, 9)
    at('bucket', 14.9, MID, 15.6, 0.4); at('bucket', 19.9, MID, 15.2, 2); stand('sb_basket', 22.6, 18.9, 0.3, MID)
  }

  /** Washing over the alleys, dishes and tanks on the roofs. */
  function washing() {
    const colors = [0xe9e2d0, 0xb5482f, 0x2f6a94, 0xe2b04a, 0xd9d0bd, 0x3f8078, 0xc9774a]; let n = 0
    /** A line between two walls with clothes on it. */
    const line = (a: V3, c: V3, many: number) => {
      const dx = c[0] - a[0], dz = c[2] - a[2], long = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx); at('md_line', (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, yaw, { stretch: [long / 5, 1, 1] })
      for (let i = 0; i < many; i++) { const t = (i + 0.75) / (many + 0.5), w = 0.5 + ((n * 37) % 10) / 22, h = 0.7 + ((n * 53) % 10) / 16; b.cloth('sail', a[0] + dx * t, a[1] + (c[1] - a[1]) * t - 0.56 * t * (1 - t), a[2] + dz * t, yaw, w, h, colors[n++ % colors.length]) }
    }
    for (const s of [-1, 1]) {
      line([s * 8.6, 5.9, -12.8], [s * 12.1, 5.5, -12.5], 4); line([s * 8.6, 5.6, -7.6], [s * 12.1, 5.3, -7.2], 3); line([s * 10.6, 6.6, 9], [s * (s < 0 ? 12.6 : 14.1), 5.3, 9.2], 2)
      line([s * 25.5, 4.9, -9], [s * 29.1, 4.9, -8.6], 4); line([s * 25.5, 4.8, 5], [s * 29.1, 4.9, 5.4], 4); line([s * 13, 6.6, -13], [s * 13.2, 6.5, -7], 6)
      at('md_dish', s * 20.4, ROOF, -13.3, s * 0.5); at('md_tank', s * 20.2, ROOF + 0.05, -7.4, 0); at('md_dish', s * 7.6, 7.38, -7.2, -0.6); at('md_dish', s * 31, 5.4, -9, 0.3); at('md_tank', s * 33, 5.4, -10, 1); at('md_dish', s * 33.4, 5.4, 4.2, 0.9); at('md_tank', s * 31.2, 5.4, 5.6, 2); at('md_dish', s * 7.2, 9.05, 16.4, 0.7)
    }
    at('md_tank', 15.6, 5.4, 9.2, 0); at('md_dish', 19, 5.4, 12.4, 0.2); at('md_dish', -6.8, 7.38, -12.6, 0.9); line([-9, 6.2, 18.9], [-14.6, 5, 20.9], 5); line([9, 6.3, 18.6], [14, 5.1, 20.9], 5); line([-4.6, 7.4, 18.1], [-4, 6.2, 21], 3); line([4.4, 7.2, 18.1], [4.8, 6.1, 21], 3)
    // Striped cloth over the alleys: deep shade beside the sun.
    awning(-10.3, 4.55, -10.6, E, 3, 3.3, BLUE, 0.15); awning(10.3, 4.55, -10.2, W, 3, 3.3, BRICK, 0.15)
  }

  /** People live on their roofs: carpets, a low table, crates and jars along the walls, a bed of sacks. */
  function roofs() {
    for (const s of [-1, 1]) {
      rug(s < 0 ? 'md_rug_a' : 'md_rug_b', s * 17.2, ROOF, -9.6, 0.1, 1); rug(s < 0 ? 'md_rug_b' : 'md_rug_a', s * 14.6, ROOF, -11.2, 1.5, 0.9); stand('md_lowtable', s * 17.2, -9.5, 0.4, ROOF)
      at('md_teapot', s * 17.2, ROOF + 0.33, -9.5, 1); at('md_pouf', s * 16.2, ROOF, -9.3, 0); at('md_pouf', s * 18.1, ROOF, -9.9, 1); at('md_pouf', s * 17.3, ROOF, -8.6, 2)
      stand('sb_box_a', s * 18.9, -13.1, 0.05, ROOF); stand('sb_pots', s * 16.4, -13.2, 0.2, ROOF); at('sb_basket', s * 15.4, ROOF, -13.3, 0.4); at('jug', s * 13, ROOF, -6.8, 0.3); stand('sb_pots', s * 14, -6.8, 1.3, ROOF); at('basket_b', s * 17.8, ROOF, -6.7, 0.7)
      rug(s < 0 ? 'md_rug_b' : 'md_rug_a', s * 5.2, BALCONY, 8.2, 1.57, 0.8); stand('sb_pots', s * 8.4, 9, 0.6, BALCONY); at('sb_basket', s * 1.4, BALCONY, 8.95, 0.3)
    }
  }

  function names() {
    name('TEAHOUSE', -18.55, 4.18, -5.97, S, 0.9); name('TEAHOUSE', -12.03, 4.2, -8.8, E, 0.9); name('TEA', -15.1, 4.22, -14.03, N, 0.9)
    name('BAKERY', 18.55, 4.18, -5.97, S, 0.9); name('BAKERY', 11.97, 4.2, -8.8, W, 0.9); name('BREAD', 15.1, 4.22, -14.03, N, 0.9)
    name('WEST MARKET', -8.97, 4.72, -4, E, 1); name('EAST MARKET', 8.97, 4.72, -3.6, W, 1); name('DYES', 18.9, 4.4, 14.03, S, 0.9); name('DYE WORKS', 13.97, 4.4, 12, W, 0.9); name('GARDEN', -12.2, 4.72, 4.13, S, 0.9); name('GARDEN', -22.4, 4.72, 4.13, S, 0.8); name('MARKET', -12.2, 4.72, 3.57, N, 0.9); name('MARKET', 12.2, 4.72, 3.57, N, 0.9)
    name('HARBOUR GATE', 0, 5.36, -14.05, N, 1.15); name('OLD TOWN', 0, 5.42, -5.95, S, 1)
    b.sign('EMBASSY', 0, 5.32, 9.26, N, 1.9, 0.34, '#d9b45a', 'stencil')
  }
}
