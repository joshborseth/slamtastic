/** Medina's south: the square with its fountain, the embassy above it, the palm garden in the west, the dye works in the east, the alley behind them. */
import type { Kit } from './stormbreak.kit.ts'
import { BALCONY, blind, door, half, HIGH, MID, pane, part, T } from './medina.kit.ts'

const P = 'plaster'
export function south(b: Kit) {
  // The embassy: a terrace over the square with steps in the middle, a hall with three doors, a balcony one gets to from both sides.
  b.floor(P, -9, 0, 6.5, 9, HIGH, 9.3, 'terrace'); b.steps(P, 3, -2.6, MID, 4.2, 2.6, HIGH, 6.5, { solid: true, style: 'front' })
  b.floor('tiles', -9, 0, 9.3, 9, HIGH, 18, 'hall'); b.floor(P, -10.6, BALCONY - 0.35, 6.5, 10.6, BALCONY, 9.6, 'balcony'); b.floor(P, -9, BALCONY - 0.35, 9.6, 9, BALCONY, 18, 'roof')
  // Heads stay below the hall's beams.
  b.clip(-9 + T, 5.29, 9.3 + T, 9 - T, BALCONY - 0.35, 18 - T)
  b.wall(P, 'x', 9.3, 9.3 + T, -9, 9, HIGH, 9.4, [door(-1.4, 1.4, HIGH, 2.9, 0), pane(-7.4, -5.4, 3.45), pane(5.4, 7.4, 3.45)], { style: 'embassy' })
  b.wall(P, 'x', 18 - T, 18, -9, 9, HIGH, 9.4, [pane(-3.6, -1.8, 3.45), pane(1.8, 3.6, 3.45)], { style: 'embassy' })
  b.parapet('x', 6.5, 6.8, -10.6, 10.6, BALCONY, 0.95, 0.95, []); b.parapet('x', 6.5, 6.75, -9, -2.6, HIGH, 0.5, 0.5, []); b.parapet('x', 6.5, 6.75, 2.6, 9, HIGH, 0.5, 0.5, [])
  const blue = 0x23466e
  for (const x of [-3.1, 3.1]) blind(b, 'door', 'x', 9.3, -1, x, BALCONY, 1.5, 2.6, { col: blue })
  for (const x of [-6.6, 6.6]) { blind(b, 'window', 'x', 9.3, -1, x, 6.7, 1.1, 1.7, { col: blue }); blind(b, 'window', 'x', 18, 1, x, 6.4, 1.1, 1.7, { col: blue }); blind(b, 'window', 'x', 18, 1, x, 3.3, 1.1, 1.6, { col: blue }) }
  blind(b, 'window', 'x', 18, 1, 0, 6.4, 1.1, 1.7, { col: blue })
  for (const s of [-1, 1]) {
    const h = half(b, s)
    // Low walls beside the steps.
    h.block('capwhite', P, 2.6, 3, 4.2, 6.5, 0, HIGH + 0.5)
    h.wz(P, 9 - T, 9, 9.3 + T, 18 - T, HIGH, 9.4, [door(9.85, 11.5, HIGH, 2.6, 0)], 'embassy')
    // Two walls divide the hall, open toward its back.
    h.wz(P, 4.2, 4.5, 9.3 + T, 18 - T, HIGH, BALCONY - 0.35, [door(12.8, 15.6, HIGH, 2.8, 0.8)], 'inner')
    for (const z of [11, 14, 16.6]) blind(b, 'window', 'z', s * 9, s < 0 ? -1 : 1, z, 7.5, 1, 1.3, { col: blue })
    // The stairs outside, and what carries the balcony. Below its end one walks from the terrace to the side door and down into the street.
    h.steps(P, 4, 9, 10.6, 11.7, 18, MID, BALCONY, 'balcony'); h.floor(P, 9, 10.6, 9.6, 11.7, BALCONY - 0.35, BALCONY, 'balcony')
    h.pz(10.35, 10.6, 6.8, 11.7, BALCONY, 0.95)
    for (const a of [3.4, 8.7]) h.block('pier', P, a, a + 0.45, 6.75, 7.2, HIGH, BALCONY - 0.35)
    h.block('pier', P, 10.15, 10.6, 6.75, 7.2, 0, BALCONY - 0.35)
    h.floor(P, 9, 10.6, 7.2, 11.7, 0, HIGH, 'landing'); h.steps(P, 2, 10.6, 12.8, 8.2, 11.2, MID, HIGH, 'side')
    // Low walls on the terrace: something to kneel behind, and nobody looks from one street into the other over its floor.
    h.block('cap', P, 7.5, 7.95, 6.75, 8.1, HIGH, HIGH + 0.95)
    // Desks in the hall.
    h.block('desk', 'planks', 5.9, 7.3, 13.6, 14.5, HIGH, HIGH + 1.1); h.block('desk', 'planks', 1.6, 2.8, 14.6, 15.4, HIGH, HIGH + 1.05)
  }
  part(b, 'embassy'); square(b); garden(b); dye(b)
}

function square(b: Kit) {
  // The fountain: a basin one can wade through, a pillar in it, planters with a tree in the corners of the square.
  const n = 12, r = 2.3 * Math.cos(Math.PI / n)
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * Math.PI * 2; b.turned('sandstone', Math.cos(t) * (r - 0.17), 0, -0.6 + Math.sin(t) * (r - 0.17), 0.36, MID + 0.62, 2 * r * Math.tan(Math.PI / n) + 0.02, -t) }
  b.round('water', 0, 0, -0.6, r - 0.2, MID + 0.33); b.round('sandstone', 0, MID, -0.6, 0.85, 1.14); b.round('sandstone', 0, MID + 1.1, -0.6, 0.45, 0.75); b.round('sandstone', 0, MID + 1.82, -0.6, 0.92, 0.42); b.round('sandstone', 0, MID + 2.2, -0.6, 0.3, 0.9)
  for (const s of [-1, 1]) { const h = half(b, s); h.block('planter', P, 5.7, 7.5, -4.6, -3.2, 0, MID + 1.05); h.block('planter', P, 5.4, 7.2, 3, 4.6, 0, MID + 1) }
  part(b, 'square')
}

function garden(b: Kit) {
  const h = half(b, -1)
  // A pavilion on four posts with a low wall on the camp's side, beds of palms with walls to sit on around it, a screen before the camp's door.
  for (const a of [12.6, 18.2]) for (const z of [10.4, 16]) h.round('column', P, a, z, 0.22, 0, 5)
  b.block('rooftile', -19, 5.24, 9.6, -11.8, 5.5, 16.8); b.block('rooftile', -17.6, 5.5, 11, -13.2, 6.2, 15.4)
  h.block('cap', P, 17.9, 18.3, 11.4, 13.6, 0, MID + 0.95); h.block('cap', P, 13.8, 16.4, 15.8, 16.2, 0, MID + 0.95)
  h.block('screen', P, 14, 17.4, 4.1, 4.7, 0, MID + 2.3); h.block('screen', P, 14, 14.6, 4.7, 6.3, 0, MID + 2.3); h.block('planter', P, 17, 19.4, 7, 8.6, 0, MID + 0.95); h.block('planter', P, 20, 22, 14.4, 17.8, 0, MID + 0.95); h.block('planter', P, 12.6, 15.4, 18.2, 19.2, 0, MID + 0.8)
  h.block('screen', P, 22, 22.5, 7.4, 12.4, 0, MID + 2.7); part(b, 'garden')
}

function dye(b: Kit) {
  const h = half(b, 1)
  // The dyers' house: a room to run through, vats of colour behind it.
  h.wx(P, 7.4, 7.4 + T, 14, 21, 0, 5.4, [pane(16, 18, 2.25)], 'house'); h.wx(P, 14 - T, 14, 14, 21, 0, 5.4, [door(18, 19.8)], 'house')
  h.wz(P, 14, 14 + T, 7.4 + T, 14 - T, 0, 5.4, [door(11, 12.9)], 'house'); h.wz(P, 21 - T, 21, 7.4 + T, 14 - T, 0, 5.4, [door(8.6, 10.4)], 'house')
  h.floor('tiles', 14 + T, 21 - T, 7.4 + T, 14 - T, 0.9, MID, 'room'); h.floor(P, 14, 21, 7.4, 14, 5.1, 5.4, 'roof')
  const ochre = { col: 0xc08a34 }
  h.onz('window', 14, -1, 9.2, 2.3, 1, 1.4, ochre); h.onx('window', 14, 1, 15.9, 2.3, 1, 1.4, ochre); h.onz('window', 21, 1, 12.4, 2.3, 1, 1.4, ochre); h.onx('tile', 7.4, -1, 19.6, 2.5, 1.3, 1.1); h.onz('tile', 14, -1, 13.4, 2.5, 0.7, 1.1)
  h.block('screen', P, 12, 12.5, 4.1, 6, 0, MID + 2.3); h.block('cap', P, 17.2, 19.8, 4.1, 5.2, 0, MID + 1.05)
  ;([[13.4, 16.6], [15.9, 17.6], [18.4, 16.4], [20.8, 17.8]] as const).forEach(([a, z], hue) => h.round('vat', P, a, z, 1, 0, MID + 0.9, { hue }))
  h.block('screen', P, 22, 22.5, 7.4, 12.4, 0, MID + 2.7); part(b, 'dye')
}
