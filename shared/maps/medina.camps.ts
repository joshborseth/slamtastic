/** What the soldiers brought: the checkpoint on the seafront, both camps, and what one sees from here: boats, the bay, the town on its slope. */
import type { Kit } from './stormbreak.kit.ts'
import { E, N, S, W, type More } from './medina.goods.ts'
import { CAMP, MID, rise } from './medina.kit.ts'

const VAN = 0x1a56b8, RED = 0x93402c
export function camps(b: Kit) {
  const at = (name: string, x: number, y: number, z: number, yaw = 0, more: More = {}) => { b.thing(name, x, y, z, yaw, more) }
  const stand = (name: string, x: number, z: number, yaw = 0, y = rise(z), more: More = {}) => { b.thing(name, x, y, z, yaw, { ...more, solid: true }) }
  const banner = (x: number, y: number, z: number, yaw: number, w: number, h: number, team: 0 | 1) => b.cloth('banner', x + Math.sin(yaw) * 0.12, y, z + Math.cos(yaw) * 0.12, yaw, w, h, team ? RED : VAN, team ? { second: 0xffc23a, emblem: 'redline' } : { second: 0xe8f0ff, emblem: 'vanguard' })

  checkpoint(); for (const s of [-1, 1]) camp(s); horizon()

  function checkpoint() {
    stand('truck', 0, -17.6, E, 0); stand('jersey', -7, -16.25, 0, 0); stand('jersey', 8.8, -18.6, W + 0.12, 0)
    at('md_barrier', -3.5, 0, -14.45, 0.02); stand('floodlight', 4.2, -20.5, 0.3, 0); stand('generator', 8.6, -20.4, 0.2, 0); at('jerry', 9.2, 0, -20.1, 0.4); at('jerry', 9.35, 0, -19.8, 1.2)
    stand('sb_hedgehog', -11.2, -17.6, 0.4, 0); stand('sb_hedgehog', 12, -16.4, 1.1, 0); stand('barrel', -4.9, -20.4, 0, 0); stand('barrel', -4.2, -20.5, 1, 0); at('cone', 3.9, 0, -15.4, 0); at('cone', -5.6, 0, -14.7, 1); at('cone', 8.2, 0, -16.8, 2)
    stand('case', 5.9, -20.3, 0.1, 1.15); at('radio', 6.6, 1.15, -20.3, 0.4); at('ammo', 7.1, 1.15, -20.2, 0.2); at('ammo', 7.3, 1.15, -20.35, 0.5)
    for (const [text, x, y, z, yaw, w, h] of [['CHECKPOINT', 5.8, 2.42, -16.42, N, 1.9, 0.26], ['HALT', 5.8, 2.42, -14.08, S, 1.3, 0.26], ['CHECKPOINT', 4.58, 2.42, -15.25, W, 1.9, 0.26], ['HALT', 7.02, 2.42, -15.25, E, 1.3, 0.26]] as const) b.sign(text, x, y, z, yaw, w, h, '#f1ede2', 'stencil')
    b.light(5.8, 2.3, -17, [2.4, 2.6, 2.6], 7, false, 0.4)
    // Fishermen use the wall between the soldiers.
    for (const s of [-1, 1]) { at('sb_fish', s * 11.3, 1.1, -20.4, 0.2); at('sb_fish', s * 12.1, 1.1, -20.3, 0.5); stand('sb_box_a', s * 22.25, -19.9, 0.04, 0); at('sb_coil', s * 20.8, 0, -20.2, 1.3); at('sb_basket', s * 23.6, 0, -20.3, 0.6); at('sb_basket', s * 14.7, 0, -20.4, 1.3); stand('cask', s * 13.9, -20.4, 0.3, 0) }
  }

  function camp(s: number) {
    const team = s < 0 ? 0 : 1, face = s < 0 ? E : W, back = s < 0 ? W : E, x = (a: number) => s * a
    // Off the road by the sea: a car under a sheet, crates, the lamp.
    stand('coveredcar', x(30.3), -13.75, face + 0.03, rise(-13.75)); stand('sb_box_a', x(28), -5, 0.05, MID); stand('sb_pallet', x(28.5), 14, s * 0.02, MID); stand('longcrate', x(34.3), 8.4, 0.2, MID)
    stand('genset', x(33.8), 19.6, E, MID); stand('drum', x(31.6), 20.2, 0, MID); stand('drum', x(30.9), 20.3, 1, MID); stand('munitions', x(26.4), -7.8, 0.1, MID); stand('munitions', x(26.4), 5.3, 0.1, MID); at('ammo', x(26.3), MID + 0.46, 5.3, 0.4); at('jerry', x(26.1), MID, 6.4, 0.2); at('jerry', x(26.1), MID, 6.8, 0.5)
    at('sb_camo', x(31.4), MID + 0.1, 12.6, s < 0 ? 0 : Math.PI, { stretch: [1, 1.05, 1.05], baked: true }); stand('table', x(33.9), 14.6, W, MID); at('radio', x(33.9), MID + 0.8, 14.6, back); stand('sb_charts', x(33.8), 11.2, W, MID)
    stand('tote', x(34), -20.1, 0, 0); stand('sandwall', x(26.55), -12.9, 0, rise(-12.9), { stretch: [0.7, 1, 1] }); stand('floodlight', x(26.6), 19.9, face, MID); at('sb_aerial', x(34.1), MID, 19.8, s)
    banner(x(CAMP + 0.62), 5, -6.6, back, 1.2, 2.7, team); banner(x(CAMP + 0.62), 5, 13.9, back, 1.2, 2.7, team); banner(x(CAMP - 0.02), 4.9, 13.4, face, 1.1, 2.4, team); banner(x(28.94), 5.1, 3.9, back, 1, 2, team)
    b.light(x(30), 4.4, -2, [2.6, 2, 1.3], 12, false, 0.6); b.light(x(30), 4.2, 12.6, [2.6, 2, 1.3], 10, false, 0.5)
  }

  /** Beyond the walls: the town, fishing boats at their moorings, a trawler that comes home, the light on the mole. */
  function horizon() {
    for (const [name, x, z, yaw, tint, from] of [['sb_boat', -26, -26.4, 0.3, 0x2f7fa0, 0], ['sb_boat', -18.4, -25.2, 2.9, 0xb5482f, 0.3], ['sb_boat', 11.8, -25.6, 0.15, 0xe2b04a, 0.6], ['sb_boat', 24.6, -27.2, 3.4, 0x3f8078, 0.8], ['sb_boat', -5.6, -29.8, 0.9, 0xe9e2d0, 0.45]] as const) at(name, x, -2.42, z, yaw, { tint, size: 1.15, move: { kind: 'bob', far: 0.08, every: 4, from } })
    at('boat', -34, -2.9, -40, 0.7, { move: { kind: 'bob', far: 0.12, every: 6 } }); at('trawler', 46, -3.4, -62, 2.7, { move: { kind: 'bob', far: 0.14, every: 7 } }); at('sb_buoy', 4, -2.35, -44, 0, { move: { kind: 'bob', far: 0.14, every: 4.4 } }); at('sb_buoy', -22, -2.35, -52, 1, { move: { kind: 'bob', far: 0.14, every: 3.9, from: 0.4 } })
    at('lighthouse', 88, -2.6, -104, 0.4)
  }
}
