/** Everything one can hide behind, and where the modes happen. Heights are taken from the ground, so things stand on it. */
import { CLIP, SMOOTH } from '../layout.ts'
import { returns } from './returns.ts'
import type { Kit } from './stormbreak.kit.ts'
import { DECK, height, YARD } from './stormbreak.land.ts'
import { MAST, NEST, PIER } from './stormbreak.shore.ts'

const Y = YARD, D = DECK

/** What stands for each kind of cover, and its own size. */
const SIZE = { sb_box_a: [1.2, 1.2, 1.2], sb_box_b: [1.1, 0.8, 0.8], sb_pallet: [2.2, 1.18, 1.2], sb_bags_a: [2.2, 1.02, 0.7], sb_bags_b: [1.6, 1.02, 0.7], sb_stall: [2.6, 1.05, 0.9], sb_cart: [2.3, 1.1, 1.3], sb_boat: [4.3, 0.95, 1.5], cannon: [0.94, 0.78, 2.3] } as const
/** The boards of both ends are faded: fresh red and blue belong to the players in front of them. */
const RED = 0x8f5a48, BLUE = 0x4f6f94, TEAL = 0x2c8f8a

export function cover(b: Kit) {
  /** A thing to hide behind: `w` by `d` on the ground, `h` high. Its solid is a box, its shape a prop pulled to that size. */
  const put = (name: keyof typeof SIZE, mat: string, x: number, z: number, w: number, h: number, d: number, yaw = 0, y = height(x, z), look: { tint?: number; bare?: boolean } = {}) => {
    const s = SIZE[name], along = (name === 'cannon' ? w > d : w < d) ? 1 : 0, [l, k] = along ? [d, w] : [w, d]
    if (yaw) b.turned(mat, x, y - 0.3, z, w, h + 0.3, d, yaw, SMOOTH); else b.block(mat, x - w / 2, y - 0.3, z - d / 2, x + w / 2, y + h, z + d / 2, SMOOTH)
    b.thing(name, x, y - 0.02, z, yaw + along * Math.PI / 2, { stretch: [l / s[0], h / s[1], k / s[2]], baked: true, tint: look.tint })
  }
  const bags = (x: number, z: number, w: number, d: number, yaw = 0, y?: number) => put(Math.max(w, d) > 1.8 ? 'sb_bags_a' : 'sb_bags_b', 'canvas', x, z, w, 1.05, d, yaw, y)
  const box = (x: number, z: number, w: number, yaw = 0, y?: number, h = w) => put('sb_box_a', 'planks', x, z, w, h, w, yaw, y)
  const stack = (x: number, z: number, w: number, yaw: number, y = height(x, z)) => { box(x, z, w, yaw, y, 1.2); box(x + 0.05, z - 0.04, w * 0.9, yaw + 0.22, y + 1.19, 1.1) }
  const load = (x: number, z: number, w: number, h: number, d: number, yaw = 0, y?: number) => put('sb_pallet', 'planks', x, z, w, h, d, yaw, y)
  /** A boulder: its solids are the boxes its shape is made of. */
  const rock = (name: string, x: number, z: number, size: number, yaw: number, y = height(x, z) - 0.12) => { const from = b.solids.length; b.thing(name, x, y, z, yaw, { size, baked: true, solid: true }); for (const s of b.solids.slice(from)) s.mat = 'cliff' }

  // Yard, west half: a gun post, crates, the well.
  bags(-10.6, -6.6, 2.6, 0.7); bags(-9.6, -5.4, 0.7, 1.6)
  stack(-12.2, -1.1, 1.3, 0.2); box(-12.4, 0.3, 1.1, -0.1)
  b.round('fort', -8.2, Y - 0.4, 2.7, 1.2, 1.35); b.made('well', { x: -8.2, z: 2.7 })
  b.box('planks', -9.6, 5.35, 1.75, -6.7, 6.7, 3.75, { kind: 3, flags: SMOOTH | CLIP, hidden: true })
  bags(-12.2, 5.2, 0.7, 2.2, 0.1)
  // Yard, middle and east half: a cart, the old tree in its ring of stone, market stalls.
  put('sb_cart', 'planks', 0.9, 4.1, 2.3, 1.1, 1.3, 0.25)
  b.round('fort', 6.2, Y - 0.4, 2.3, 1.45, 1); b.round('timber', 6.2, Y, 2.3, 0.34, 3.4); b.made('planter', { x: 6.2, z: 2.3 })
  put('sb_stall', 'planks', 13.4, -6.9, 2.6, 1.05, 0.9, 0, undefined, { tint: RED }); put('sb_stall', 'planks', 14.4, -2.2, 0.9, 1.05, 2.6, 0, undefined, { tint: TEAL }); put('sb_stall', 'planks', 8.2, -2.7, 2.6, 1.05, 0.9, 0, undefined, { tint: 0xd9962c })
  stack(11.1, -4.6, 1.2, 0.4); box(11.6, 0.9, 1.15, 0.1)
  // Screens of boards on the wall walks, so the two walls do not look at each other all the time. Their long sides are good to run along.
  const screen = (x: number, z: number, side: 1 | -1, tint: number) => { b.block('planks', x - 0.1, D, z - 1.3, x + 0.1, D + 2.3, z + 1.3); b.thing('sb_hoard', x, D, z, (side * Math.PI) / 2, { baked: true, tint }) }
  for (const z of [-5.4, -0.2, 5.3]) screen(-16.24, z, 1, BLUE)
  for (const z of [-6.6, -2.3, 1.3]) screen(16.24, z, -1, RED)
  // The gallery.
  box(-9.2, 11.8, 1.2, 0.1, Y); bags(-3.7, 9.6, 0.7, 2, 0, Y); load(1.2, 12.1, 2.2, 1.5, 1.1, 0, Y); b.turned('fort', 10.4, Y, 9.6, 2.2, 0.9, 1.9, 0.4, SMOOTH); box(13.7, 9.5, 1.2, 0.3, Y)
  // The battery: four guns, and two stacks that break the long look along it.
  for (const x of [-11, -5.5, 0, 5.5]) put('cannon', 'plate', x, 9, 1, 0.95, 2.4, 0, D, { tint: 0xc4a888 })
  stack(2.7, 10, 1.2, 0.04, D); stack(2.75, 11.3, 1.2, -0.06, D); stack(-8.4, 9.2, 1.2, 0.1, D)
  bags(-8.3, 11.9, 2.2, 0.7, 0.1, D); bags(6.9, 13.6, 2.2, 0.7, -0.2, D)
  // The terraces on both sides of the lighthouse.
  bags(-13.2, 13.4, 0.7, 2.2, 0.15); load(-7.2, 15.9, 1.6, 1.25, 1.1, 0.3)
  load(11.4, 17.9, 2.4, 1.4, 1.4, -0.1); bags(13.6, 13.2, 0.7, 2)
  // West beach.
  put('sb_boat', 'timber', -13.4, -12.2, 4.4, 0.95, 1.5, 0.35, height(-13.4, -12.2) - 0.02, { tint: BLUE }); rock('rock_a', -18.6, -14, 0.75, 0.6); rock('rock_b', -9.2, -14.6, 0.72, 0.2); box(-14.6, -10.4, 1.1, 0.2)
  box(-8.4, -19.6, 1, 0.3, PIER); box(-19.2, -18.4, 1, 0.1, PIER)
  // Under the sea wall, and the cove.
  rock('rock_b', -0.6, -12.2, 0.78, 0.4); rock('rock_c', 5.6, -11.9, 1.0, 1); rock('rock_a', 12.2, -11.9, 0.85, 0.3); rock('rock_b', 15.6, -16.4, 1.05, 0.9); rock('rock_a', 14.6, -20.4, 0.9, 0.2)
  put('sb_boat', 'timber', 22, -19.3, 1.5, 1.2, 4, 0.05, 0.3, { tint: 0xc9962e }); box(24.4, -14.6, 1.1, 0.1, 1.35)
  box(4.4, -17.6, 1.1, 0.3, 0.4); box(10.8, -15.4, 1.1, 0.1, 3.5)
  // The ways out of both ends.
  bags(-23.4, -6.6, 0.7, 2.4, 0.2); box(-23.2, 0.6, 1.3, 0.3); rock('rock_a', -23.6, 12.2, 0.75, 0.5); load(-27.4, -4.6, 2.2, 1.2, 1.2, 0.1); rock('rock_a', -27, -11.2, 0.8, 0.1)
  bags(23.4, 5.2, 0.7, 2.2, -0.1); box(23, -1.4, 1.3, 0.2); rock('rock_a', 24, -9.8, 0.85, 0.4); load(27.6, 0.2, 2.2, 1.2, 1.2, -0.1); box(27.2, 13.4, 1.2, 0.3)
  // Gallows for the two rings.
  for (const [x, z] of [[-24.4, -3.75], [24.4, 2.25]] as const) { for (const s of [-1, 1]) b.round('timber', x, 1.8, z + s * 2.3, 0.17, 7.6); b.made('gallows', { x, z, top: 9.4 }) }
}

export function places(b: Kit) {
  const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z))
  for (const [x, z] of [[-29.6, -9.6], [-29.4, -6.4], [-29.6, -1.8], [-28.6, 1.4], [-29.2, 11.6], [-28, 14.2], [-25.6, -12.2], [-28.8, 17.2]] as const) b.spawn(0, x, z, yawTo(x, z, -16, z * 0.6), height(x, z) + 0.02)
  for (const [x, z] of [[29.6, -10.2], [29.4, -6.6], [29.6, -2.6], [28.4, 2.2], [29.4, 11.8], [28.6, 15.4], [25.8, -11.6], [25.4, 17.6]] as const) b.spawn(1, x, z, yawTo(x, z, 16, z * 0.6), height(x, z) + 0.02)
  // Places in between, for whoever they are safe for.
  b.spawn(2, -14.4, -21.4, yawTo(-14.4, -21.4, -14, -16), PIER + 0.02); b.spawn(2, 14.6, 19.4, yawTo(14.6, 19.4, 6, 12), height(14.6, 19.4) + 0.02); b.spawn(2, -14.4, 19.8, yawTo(-14.4, 19.8, -6, 12), height(-14.4, 19.8) + 0.02); b.spawn(2, 23, -15, yawTo(23, -15, 20, -12), 1.37)
  for (const [x, z] of [[-28.6, -2.4], [-29.4, -4.6], [-28.4, 0.6], [-29.6, 1.8]] as const) b.spawn(0, x, z, yawTo(x, z, -16, -3), height(x, z) + 0.02, 6)
  for (const [x, z] of [[28.4, -2.4], [29.4, -4.8], [28.8, 1.9], [29.8, -0.2]] as const) b.spawn(1, x, z, yawTo(x, z, 16, 2), height(x, z) + 0.02, 6)
  returns(b, 'stormbreak')
  b.spot(2, 0, [0, Y, -2.7], [2.8, 2.6, 2.6]).spot(2, 0, [-2.6, D, 10.6], [5, 2.8, 2.6]).spot(2, 0, [4.6, 0.35, -17.4], [3.6, 2.6, 2.7]).spot(2, 0, [-0.6, Y, 10.5], [4.6, 2.8, 2.2])
  b.spot(3, 0, [0.8, D, 17.6], [2.8, 2.4, 2.8]).spot(3, 1, [22.4, 1.35, -15.7], [2.6, 2.4, 1.9])
  b.spot(4, 0, [-24.4, 7.4, -3.75], [1.35, 0, 0]).spot(4, 1, [24.4, 7.4, 2.25], [1.35, 0, 0])
  b.spot(5, 2, [0, Y + 1, -2.7])
}
/** Ropes to ride: lighthouse to pier, mast to battery, west wall to east gate. */
export const ZIPS = [
  { a: [0.8, 13.2, 13.7], b: [-19, 5.3, -18.7] }, { a: [MAST[0] + 0.8, NEST + 2.6, MAST[1] + 0.6], b: [13.2, 9.3, 9.6] }, { a: [-17.4, 9.3, 2.6], b: [17.4, 9.3, 4.4] },
] as { a: [number, number, number]; b: [number, number, number] }[]
