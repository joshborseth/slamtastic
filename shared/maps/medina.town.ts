/** Medina's streets and houses: the seafront, the row of houses behind it with the gate and the clock tower, the covered market, the camps' walls. */
import type { Kit } from './stormbreak.kit.ts'
import { bay, blind, CAMP, door, EDGE, half, MID, pane, part, ROOF, T } from './medina.kit.ts'

const P = 'plaster'
export function town(b: Kit) {
  // The seafront ends at a wall one can look over, with the sea behind it.
  b.wall(P, 'x', -21.6, -21, -EDGE, EDGE, -3, 1.05, [], { style: 'sea' }); part(b, 'seafront')
  b.wall(P, 'x', 21, 21.8, -EDGE, EDGE, 0, 6.4, [], { style: 'outer' })
  for (const [x, col] of [[-27.4, 0x2a6796], [-15.4, 0x7a4a2a], [-3, 0x2a6796], [9.8, 0x1f6f78], [16.2, 0x9a4e2a], [28.9, 0x1f6f78]] as const) blind(b, 'door', 'x', 21, -1, x, MID, 1.5, 2.6, { col })
  for (const x of [-30.6, -21.6, -9, 3.2, 22.6]) blind(b, 'window', 'x', 21, -1, x, 3.5, 1, 1.4)
  bay(b, 'x', 21, -1, -11.9, 3.9); bay(b, 'x', 21, -1, 13, 3.9); part(b, 'outer_s')
  for (const s of [-1, 1]) {
    const h = half(b, s), side = s < 0 ? 'w' : 'e'
    // The outer wall, and the wall between a camp and the town: three ways out.
    h.wz(P, EDGE, EDGE + 0.8, -21.6, 21.8, -1, 6.4, [], 'outer')
    for (const z of [-20, -15.4, 0.6, 13.4]) h.onz('window', EDGE, -1, z, z < -14 ? 2.4 : 3.4, 1, 1.4)
    h.onz('door', EDGE, -1, -1, MID, 1.6, 2.6); h.onz('door', EDGE, -1, 11, MID, 1.6, 2.6, { col: 0x1f6f78 }); part(b, `outer_${side}`)
    h.wz(P, CAMP, CAMP + 0.6, -15.2, 21, -1, 5.2, [door(-3.6, 0.6, MID, 3.3, 1.1), door(7.6, 12, MID, 3.3, 1.1)], 'camp')
    for (const [z, out] of [[-10.6, 1], [4.2, 1], [15.4, 1], [15.8, -1], [-10.2, -1]] as const) h.onz('window', out > 0 ? CAMP + 0.6 : CAMP, out, z, 2.9, 1, 1.3)
    h.block('dwelling', P, 29, EDGE, -12.6, -7.4, -1, 5.4); h.block('dwelling', P, 29, EDGE, 3, 7.2, 0, 5.4); part(b, `camp_${side}`)

    // The corner house: teahouse in the west, bakery in the east. A flight of steps leads to its roof.
    h.wx(P, -14, -14 + T, 12, 21, -1, ROOF, [door(14.2, 16.1), pane(18, 19.8, 2.25)], 'house')
    h.wx(P, -6 - T, -6, 12, 21, 0, ROOF, [door(17.6, 19.5), pane(13.4, 15.4, 2.25)], 'house')
    h.wz(P, 12, 12 + T, -14 + T, -6 - T, -1, ROOF, [door(-9.7, -7.9)], 'house')
    h.wz(P, 21 - T, 21, -14 + T, -6 - T, -1, ROOF, [], 'house')
    h.floor('tiles', 12 + T, 21 - T, -14 + T, -6 - T, MID - 0.3, MID, 'room'); h.floor(P, 12, 21, -14, -6, ROOF - 0.3, ROOF, 'roof')
    h.steps(P, 4, 21, 22.5, -12.4, -6, MID, ROOF, 'roof'); h.block('landing', P, 21, 22.5, -14, -12.4, 0, ROOF)
    h.px(-14, -13.7, 12, 22.5, ROOF, 0.95); h.px(-6.3, -6, 12, 21, ROOF, 1.9)
    h.pz(12, 12.3, -13.7, -9.4, ROOF, 0.95); h.pz(12, 12.3, -7.6, -6.3, ROOF, 0.95); h.pz(22.2, 22.5, -13.7, -12.4, ROOF, 0.95)
    for (const a of [13.6, 16.5, 19.4]) h.onx('tile', -6, 1, a, ROOF + 0.55, 1.5, 0.6)
    h.onz('window', 12, -1, -12, 2.4, 1, 1.4)
    // Steps from the seafront up to its door.
    h.steps(P, 1, 11.6, 14.1, -15.3, -14, 0, MID, 'stoop'); h.floor(P, 14.1, 16.3, -15.3, -14, 0, MID, 'stoop')
    h.block('desk', 'planks', 15.2, 17.8, -10.6, -9.7, 0, MID + 1.05); part(b, s < 0 ? 'tea' : 'bakery')
    // The oven in the bakery's corner is part of its picture: this is what one bumps into.
    if (s > 0) { b.round(P, 19.3, MID, -12.4, 1.12, 1.95); b.block(P, 17.98, MID, -12.38, 18.32, 1.98, -11.42) }

    // The gate houses on both sides of the arch: a small room each, from the alley to the gate.
    h.wx(P, -14, -14 + T, 2.6, 8.6, -1, 7.4, [pane(4.6, 6.6, 2.25)], 'gate'); h.wx(P, -6 - T, -6, 2.6, 8.6, 0, 7.4, [pane(4.6, 6.6, 2.25)], 'gate')
    h.wz(P, 2.6, 2.6 + T, -14 + T, -6 - T, -1, 7.4, [door(-8.8, -7)], 'gate'); h.wz(P, 8.6 - T, 8.6, -14 + T, -6 - T, -1, 7.4, [door(-11.6, -9.8)], 'gate')
    h.floor('tiles', 2.6 + T, 8.6 - T, -14 + T, -6 - T, MID - 0.3, MID, 'room'); h.floor(P, 2.6 + T, 8.6 - T, -14 + T, -6 - T, 4.4, 4.7, 'ceiling')
    // Heads stay below the beams.
    b.clip(Math.min(s * (2.6 + T), s * (8.6 - T)), 4.14, -14 + T, Math.max(s * (2.6 + T), s * (8.6 - T)), 4.4, -6 - T)
    h.block('desk', 'planks', 5, 6, -11.6, -10.6, 0, MID + 1.1)
    bay(b, 'x', -6, 1, s * 5.6, 4.55); h.onx('window', -14, -1, 4.4, 5, 0.9, 1.3); h.onx('window', -14, -1, 6.8, 5, 0.9, 1.3); h.onz('window', 8.6, 1, -8, 4.9, 1, 1.3); h.onz('window', 8.6, 1, -12.2, 4.9, 1, 1.3); part(b, 'gate')

    // The market: a roofed street between the houses and the south row, open to the square through two arches.
    h.wz(P, 9, 9.6, -6, 4.1, 0, 5.4, (s < 0 ? [-5.3, 0.3] : [-4.9, 0.7]).map(z => door(z, z + 2.6, MID, 3.1, 1.1)), 'arcade')
    h.wx(P, 3.6, 4.1, 9.6, CAMP, 0, 5.4, [door(11, 13.4, MID, 3, 1), door(21.2, 23.6, MID, 3, 1)], 'market')
    for (const a of [12.6, 16.4, 20.2]) for (const z of [-3.3, 0.9]) h.round('post', P, a, z, 0.24, 0, 5.4)
    h.onz('tile', 9, -1, -1.2, 2.7, 1.5, 1.1); h.onx('door', 3.6, -1, 18.4, MID, 1.4, 2.5, { col: s < 0 ? 0x1f6f78 : 0x9a4e2a }); h.onx('window', 4.1, 1, 16.4, 2.5, 1, 1.4); h.onx('window', 4.1, 1, 19.4, 2.5, 1, 1.4)
    stalls(b, s); part(b, `souk_${side}`)
  }
  // Over the gate, and the clock tower on the eastern gate house.
  b.wall(P, 'x', -14, -14 + T, -2.6, 2.6, 0, 7.4, [{ a0: -2.6, a1: 2.6, y0: 0, y1: 5, arch: 1.6 }], { style: 'arch' }); b.wall(P, 'x', -6 - T, -6, -2.6, 2.6, 0, 7.4, [{ a0: -2.6, a1: 2.6, y0: 0, y1: 5.2, arch: 1.6 }], { style: 'arch' }); b.floor(P, -2.6, 5.2, -14 + T, 2.6, 5.5, -6 - T, 'vault')
  b.block(P, 3.6, 7.4, -12.4, 7.8, 19, -8.2); b.made('clock', { x0: 3.6, x1: 7.8, z0: -12.4, z1: -8.2, y0: 7.4, y1: 19 }); part(b, 'gate')
}

/** Counters between the posts, and stalls higher than a head that keep the two camps from seeing each other through the arches. */
function stalls(b: Kit, s: number) {
  const h = half(b, s), shut = (a: number, c: number, z0: number, z1: number, high = 2.3) => {
    // Nobody stands on their roofs, with his head among the beams.
    h.stall(a, c, z0, z1, MID, MID + high); b.clip(s < 0 ? -c : a, MID + high, z0, s < 0 ? -a : c, 5.4, z1)
  }
  h.block('counter', 'planks', 13.2, 15.6, -1.6, -0.65, 0, MID + 1.05); if (s < 0) shut(17.4, 19.4, -3.2, -0.6, 2.1); else shut(17.4, 19.4, -1.9, 0.6, 2.1); h.block('counter', 'planks', 10.4, 11.5, -1.6, -0.4, 0, MID + 1.2)
  if (s < 0) { shut(14, 16, 0.7, 3.6); shut(14.2, 15.8, -5, -3) } else { shut(14.6, 16.4, 1.4, 3.6); shut(14, 15.8, -5, -3) }
  h.block('counter', 'planks', 21.9, 23.1, 0.9, 2.1, 0, MID + 1.2)
}
