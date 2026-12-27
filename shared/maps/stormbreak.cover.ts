/** Everything one can hide behind, and where the modes happen. Heights are taken from the ground, so things stand on it. */
import { returns } from './returns.ts'
import type { Kit } from './stormbreak.kit.ts'
import { DECK, height, YARD } from './stormbreak.land.ts'
import { PIER } from './stormbreak.shore.ts'

const Y = YARD, D = DECK

/** What stands for each kind of cover, and its own size. */
const SIZE = { sb_box_a: [1.2, 1.2, 1.2], sb_box_b: [1.1, 0.8, 0.8], sb_pallet: [2.2, 1.18, 1.2], sb_bags_a: [2.2, 1.02, 0.7], sb_bags_b: [1.6, 1.02, 0.7], sb_stall: [2.6, 1.05, 0.9], sb_cart: [2.3, 1.1, 1.3], sb_boat: [4.3, 0.95, 1.5], cannon: [0.94, 0.78, 2.3] } as const
/** The boards of both ends are faded: fresh red and blue belong to the players in front of them. */
const RED = 0x8f5a48, BLUE = 0x4f6f94, TEAL = 0x2c8f8a

export function cover(b: Kit) {
  /** A thing to hide behind: `w` by `d` on the ground, `h` high. Its solid is a box, its shape a prop pulled to that size. */
  const put = (name: keyof typeof SIZE, mat: string, x: number, z: number, w: number, h: number, d: number, yaw = 0, y = height(x, z), look: { tint?: number; bare?: boolean } = {}) => {
    const s = SIZE[name], shaped = name === 'cannon' || name === 'sb_boat', along = (name === 'cannon' ? w > d : w < d) ? 1 : 0, [l, k] = along ? [d, w] : [w, d]
    // Guns and boats have boxes of their own; the rest are as square as they look.
    if (shaped) { const from = b.solids.length; b.thing(name, x, y - 0.02, z, yaw + along * Math.PI / 2, { stretch: [l / s[0], h / s[1], k / s[2]], baked: true, tint: look.tint, solid: true }); for (const p of b.solids.slice(from)) p.mat = mat; return }
    if (yaw) b.turned(mat, x, y - 0.3, z, w, h + 0.3, d, yaw); else b.block(mat, x - w / 2, y - 0.3, z - d / 2, x + w / 2, y + h, z + d / 2)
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
  b.box('planks', -9.6, 5.35, 1.75, -6.7, 6.7, 3.75, { kind: 3, hidden: true })
  bags(-12.2, 5.2, 0.7, 2.2, 0.1)
  // Yard, middle and east half: a cart, the old tree in its ring of stone, market stalls.
  put('sb_cart', 'planks', 0.9, 4.1, 2.3, 1.1, 1.3, 0.25)
  b.round('fort', 6.2, Y - 0.4, 2.3, 1.45, 1); b.round('timber', 6.2, Y, 2.3, 0.34, 3.4); b.made('planter', { x: 6.2, z: 2.3 })
  put('sb_stall', 'planks', 13.4, -6.9, 2.6, 1.05, 0.9, 0, undefined, { tint: RED }); put('sb_stall', 'planks', 13.9, -2.7, 0.9, 1.05, 2.6, 0, undefined, { tint: TEAL }); put('sb_stall', 'planks', 8.2, -2.7, 2.6, 1.05, 0.9, 0, undefined, { tint: 0xd9962c })
  // Under their canvas nobody stands on the counters.
  for (const [x, z, w, d] of [[13.4, -6.9, 2.6, 0.9], [13.9, -2.7, 0.9, 2.6], [8.2, -2.7, 2.6, 0.9]] as const) b.clip(x - w / 2, Y + 1.05, z - d / 2, x + w / 2, Y + 7, z + d / 2)
  stack(11.1, -4.6, 1.2, 0.4); box(11.4, -0.75, 1.15, 0.1)
  // Crates higher than a head, so nobody looks from one gate through the other.
  stack(-6.5, -3.7, 1.3, 0.12); stack(8.6, 1.2, 1.3, -0.08); stack(9.95, 1.35, 1.2, 0.1)
  // Screens of boards on the wall walks, so the two walls do not look at each other all the time.
  const screen = (x: number, z: number, side: 1 | -1, tint: number) => { b.block('planks', x - 0.1, D, z - 1.3, x + 0.1, D + 2.3, z + 1.3); b.thing('sb_hoard', x, D, z, (side * Math.PI) / 2, { baked: true, tint }) }
  for (const z of [-5.4, -0.2, 5.3]) screen(-16.24, z, 1, BLUE)
  for (const z of [-6.6, -2.3, 1.3]) screen(16.24, z, -1, RED)
  // The gallery.
  // The chapel's middle: a load one can fight over, with a way round it from each of the four doors.
  load(0.1, -2.75, 1.7, 1.1, 1, 0.12, Y)
  box(-9.2, 11.8, 1.2, 0.1, Y); bags(-3.7, 9.6, 0.7, 2, 0, Y); load(1.2, 12.1, 2.2, 1.5, 1.1, 0, Y); b.turned('fort', 10.4, Y, 9.2, 2.2, 0.9, 1.9, 0.4); box(13.7, 9.5, 1.2, 0.3, Y)
  // Where the vault has come down, crates on the rubble lead up to the battery.
  stack(11.2, 12.1, 1.3, 0.04, Y)
  // The battery: four guns, and two stacks that break the long look along it.
  for (const x of [-11, -5.5, 0, 5.5]) put('cannon', 'plate', x, 9, 1, 0.95, 2.4, 0, D, { tint: 0xc4a888 })
  stack(2.7, 10, 1.2, 0.04, D); stack(2.75, 11.3, 1.2, -0.06, D); stack(-8.4, 9.2, 1.2, 0.1, D)
  bags(-8.3, 11.9, 2.2, 0.7, 0.1, D); bags(6.9, 13.6, 2.2, 0.7, -0.2, D)
  // The terraces on both sides of the lighthouse.
  bags(-13.2, 13.4, 0.7, 2.2, 0.15); load(-7.2, 15.9, 1.6, 1.25, 1.1, 0.3)
  load(11.4, 17.9, 2.4, 1.4, 1.4, -0.1); box(2.7, 19.2, 1.15, 0.5, D); bags(13.6, 13.2, 0.7, 2)
  // West beach.
  put('sb_boat', 'timber', -13.4, -12.2, 4.4, 0.95, 1.5, 0.35, height(-13.4, -12.2) - 0.02, { tint: BLUE }); rock('rock_a', -16.6, -15.3, 0.75, 0.6); rock('rock_b', -9.2, -14.6, 0.72, 0.2); box(-14.6, -10.4, 1.1, 0.2); stack(-5.95, -13.4, 1.3, 0.3)
  // A step up onto the pier on either side, so the beach has a straight way to the wreck.
  box(-24.25, -14.4, 1.1, 0.06, undefined, 0.9); box(-20.3, -12.4, 1.1, -0.08, undefined, 0.9)
  box(-9.2, -19.9, 1, 0.06, PIER); box(-19.2, -18.4, 1, 0.1, PIER)
  // Under the sea wall, and the cove.
  rock('rock_b', -0.6, -12.2, 0.78, 0.4); rock('rock_c', 5.6, -11.9, 1.0, 1); rock('rock_a', 12.2, -11.9, 0.85, 0.3); rock('rock_b', 15.05, -16.6, 0.95, 0.9); rock('rock_a', 14.6, -20.4, 0.9, 0.2)
  put('sb_boat', 'timber', 22, -19.3, 1.5, 1.2, 4, 0.05, 0.3, { tint: 0xc9962e }); box(24.4, -14.6, 1.1, 0.1, 1.35)
  // Steps to the boathouse's two doors.
  put('sb_box_b', 'planks', 21.6, -13.1, 1.7, 0.42, 0.7); put('sb_box_b', 'planks', 18.02, -16.3, 0.8, 0.7, 1.1)
  box(4.4, -17.6, 1.1, 0.3, 0.4); box(10.8, -15.4, 1.1, 0.1, 3.5)
  // The ways out of both ends.
  bags(-23.4, -6.6, 0.7, 2.4, 0.2); box(-23.2, 0.6, 1.3, 0.3); rock('rock_a', -23.2, 12.95, 0.75, 0.5); load(-27.4, -4.6, 2.2, 1.2, 1.2, 0.1); rock('rock_a', -27, -11.2, 0.8, 0.1)
  bags(23.4, 5.2, 0.7, 2.2, -0.1); box(23, -1.4, 1.3, 0.2); rock('rock_a', 24, -9.8, 0.85, 0.4); load(27.6, 0.2, 2.2, 1.2, 1.2, -0.1); box(27.2, 13.4, 1.2, 0.3)
}

export function places(b: Kit) {
  const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z))
  // Everybody comes in with an arm's length of room and a clear look ahead: x, z, how far they turn from the way to the gate.
  const team = (n: number, gate: (z: number) => [number, number], list: readonly (readonly [number, number, number])[], kind = 1) => { for (const [x, z, turn] of list) b.spawn(n, x, z, yawTo(x, z, ...gate(z)) + turn, height(x, z) + 0.02, kind) }
  team(0, z => [-16, z * 0.6], [[-29.6, -9.6, 0], [-29.6, -6.6, 0.8], [-29.6, -1.8, 0], [-27.6, 1.6, -0.4], [-29.2, 11.6, 0], [-28, 13.6, 0], [-25.4, -12.8, -0.8], [-26.8, -15.4, 0.8]])
  team(1, z => [16, z * 0.6], [[29.6, -10.2, 0], [29.4, -6.6, 0], [29.6, -2.6, 0], [28.4, 2.2, 0], [29.4, 11.8, 0], [28.6, 15.4, 0], [27.2, -10.2, 0.4], [24.4, 17.4, -0.4]])
  // Places in between, for whoever they are safe for.
  b.spawn(2, -14.2, -20.4, yawTo(-14.4, -21.4, -14, -16), PIER + 0.02); b.spawn(2, 13.6, 20, yawTo(14.6, 19.4, 6, 12), height(13.6, 20) + 0.02); b.spawn(2, -13.4, 20.4, yawTo(-14.4, 19.8, -6, 12), height(-13.4, 20.4) + 0.02); b.spawn(2, 22.8, -16.8, yawTo(23, -15, 20, -12) - 0.4, 1.37)
  team(0, z => [-16, z * 0.6], [[-29.6, -9.6, 0], [-29.6, -6.6, 0.8], [-25.4, -12.8, -0.8], [-26.8, -15.4, 0.8]], 6)
  team(1, z => [16, z * 0.6], [[29.4, 11.8, 0], [28.4, 2.2, 0], [29.6, -2.6, 0], [29.4, -6.6, 0]], 6)
  returns(b, 'stormbreak')
  b.spot(2, 0, [-0.4, Y, -2.7], [2.8, 2.6, 2.6]).spot(2, 0, [3, 0.35, -17.4], [3, 2.6, 2.7]).spot(2, 0, [-9.4, Y, 10.5], [4.4, 2.8, 2.2]).spot(2, 0, [10.2, Y, -4.4], [3, 2.6, 3]).spot(2, 0, [0.4, D, 17.6], [3.2, 2.6, 3.2])
  b.spot(3, 0, [0.8, D, 17.6], [1.7, 2.4, 1.7]).spot(3, 1, [9.4, 0.3, -17], [2.3, 2.4, 2])
  // Each can be reached through a gate and down from a terrace. The nearer a goal lies to its gate, the harder it is to score in: here both sides score as often.
  b.spot(4, 0, [-21.4, Y, 3.2], [1.9, 2.4, 1.7]).spot(4, 1, [21.2, Y, 11.6], [1.8, 2.4, 1.6])
  b.spot(9, 0, [0.6, D, 10.5], [3.8, 2.8, 2.2]).spot(9, 1, [13, Y, -1.2], [2.6, 2.6, 2.8])
  // The core lies clear of the load in the middle, as far from the chapel's west door as from its east door.
  b.spot(5, 2, [-0.55, Y + 1, -1.2])
}
