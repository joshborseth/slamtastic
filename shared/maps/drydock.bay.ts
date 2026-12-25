/** What lies around Drydock and cannot be walked to: more port, a town on its hill, the sea with its boats and gulls. */
import { type Builder, GHOST } from '../map.ts'
import { farBox, PAINT, pick } from './yards.ts'

const P = PAINT
export function bay(b: Builder) {
  for (const [x0, z0, x1, z1] of [[-90, -22, -36, 90], [36, -22, 92, 90], [-36, 23.6, 36, 90]] as const) b.box('asphalt', x0, -4, z0, x1, -0.02, z1, { tint: 0xa8a19b, flags: GHOST })
  // Stacks as far as one can see.
  const paint = [P.white, P.blue, P.gold, P.teal, P.white, P.slate, P.sky, P.navy, P.green, P.red]
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const n = row * 6 + i + (s < 0 ? 0 : 40), high = 2 + Math.floor(pick(n) * 3)
    for (let k = 0; k < high; k++) farBox(b, n + k, s * (42 + row * 9 + (row > 1 ? 4 : 0)), k * 2.6 - 0.02, -15 + i * 7.4 + (pick(n + k * 9) - 0.5) * 0.2, 0, paint[Math.floor(pick(n * 3 + k) * 10)])
  }
  for (const [x, z, t] of [[-52, -26, P.orange], [-84, -26, P.white], [58, -26, P.sky]] as const) b.thing('shore', x, 0, z + 3, 0, { tint: t })
  b.thing('loader', -47, 0, -19, 0.4)
  b.thing('town', 104, 0, 10, 0); b.thing('works', -118, 0, 34, 1.2); b.thing('hills', -40, -2, -430, 0, { size: 1.15 }); b.thing('hills', 330, -2, -250, -0.9)
  b.thing('lighthouse', 66, -1.7, -118, 0.12); b.thing('freighter', -120, -39, -230, 0.35); b.thing('trawler', 44, -2.9, -44, 2.6, { move: { kind: 'bob', far: 0.12, every: 5 } })
  b.thing('boat', -27, -2.2, -26.4, 0.12, { size: 0.8, move: { kind: 'bob', far: 0.08, every: 4 } }); b.thing('buoy', 34, -2.1, -60, 0, { move: { kind: 'bob', far: 0.25, every: 3.6 } }); b.thing('buoy', -8, -2.1, -74, 1, { move: { kind: 'bob', far: 0.25, every: 4.1 } })
  b.alive('gulls', 2, 17, -16, { r: 15, many: 7 }); b.alive('gulls', -22, 24, -30, { r: 22, many: 9 }); b.alive('gulls', 30, 20, -40, { r: 26, many: 9 })
  b.alive('smoke', -146, 46, 26, { h: 90, r: 7, tint: 0xb8a8a4 }); b.alive('smoke', 17.3, 19, -27.6, { h: 16, r: 1.3, tint: 0x6b6460 })
  // Trees behind the long wall, over which the town begins.
  for (const [x, z, h] of [[-33.5, 28.5, 1.9], [-25, 30, 2.3], [-18.6, 27.6, 1.7], [18.8, 29, 2], [26.4, 28, 2.3], [33, 30, 1.8]] as const) b.thing('tree', x, -0.1, z, x, { size: h })
}
