/** Drydock's warehouse: ground floor, gallery, a crane under a roof that lets the sun in, and the long wall behind it all. */
import { type Builder, GHOST } from '../map.ts'
import { block, PAINT, paving } from './yards.ts'

const P = PAINT, IRON = 0x1f6f72, STONE = 0xe8dcc4, BRICK = 0xffffff
export function house(b: Builder) {
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => b.box('redbrick', x0, y0, z0, x1, y1, z1, { tint: BRICK })
  paving(b, 'floor', -15, 9.4, 15, 23.6, 0xe6e2d2)
  wall(-15, 0, 9.4, -9.4, 7, 9.8); wall(-6.2, 0, 9.4, -2, 1.1, 9.8); wall(-6.2, 3, 9.4, -2, 7, 9.8)
  wall(-9.4, 2.7, 9.4, -6.2, 7, 9.8); wall(-2, 0, 9.4, 2.4, 7, 9.8); wall(2.4, 0, 9.4, 6.2, 1.1, 9.8)
  wall(2.4, 3, 9.4, 6.2, 7, 9.8); wall(6.2, 2.7, 9.4, 9.4, 7, 9.8); wall(9.4, 0, 9.4, 15, 7, 9.8)
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -15 : 14.6, x1 = s < 0 ? -14.6 : 15
    wall(x0, 0, 9.8, x1, 7, 13); wall(x0, 3.1, 13, x1, 7, 16.6); wall(x0, 0, 16.6, x1, 7, 23)
  }
  wall(-36, 0, 23, 36, 7, 23.6)
  const ROOF = { tint: 0xb9c4c2 }
  for (const x of [-15, 11.8]) b.box('corrugated', x, 7, 9.4, x + 3.2, 7.18, 23.6, ROOF)
  for (const [z0, z1] of [[9.4, 12], [14.6, 18.2], [20.6, 23.6]] as const) b.box('corrugated', -11.8, 7, z0, 11.8, 7.18, z1, ROOF)
  for (const z of [13.3, 19.4]) b.thing('lantern', 0, 7.16, z, 0, { tint: P.white })
  for (const x of [-11.8, -7.9, -3.95, 0, 3.95, 7.9, 11.8]) b.thing('roofbeam', x, 5.93, 16.4, 0, { tint: 0x2a7c80 })
  for (const x of [-7.9, 7.9]) for (const z of [13.2, 18.6]) { b.box('painted', x - 0.3, 0, z - 0.3, x + 0.3, 6.7, z + 0.3, { hidden: true }); b.thing('column', x, 0, z, 0, { tint: 0x2a7c80 }) }
  // The one over the gallery ends where the gallery begins: it would hang before one's face there.
  b.thing('runway', 0, 5.36, 10.05, 0, { tint: 0x2a7c80 }); b.thing('runway', 2.25, 5.36, 18.12, 0, { tint: 0x2a7c80, stretch: [0.845, 1, 1] })
  b.thing('gantry', -5.5, 5.36, 14.1, 0, { stretch: [1, 1, 0.92], move: { kind: 'slide', far: 11, every: 46, along: [1, 0, 0] } })

  // Upstairs.
  b.box('planks', -14.6, 3.2, 19.4, 14.6, 3.4, 23, { tint: 0xf2d6ae }); b.box('planks', -14.6, 3.2, 16.8, -10.4, 3.4, 19.4, { tint: 0xf2d6ae })
  b.box('painted', -10.4, 3.1, 19.3, 14.6, 3.42, 19.42, { tint: IRON, flags: GHOST, soft: 0.01 }); b.box('painted', -14.6, 3.1, 16.7, -10.4, 3.42, 16.82, { tint: IRON, flags: GHOST, soft: 0.01 }); b.box('painted', -10.5, 3.1, 16.7, -10.38, 3.42, 19.4, { tint: IRON, flags: GHOST, soft: 0.01 })
  b.rail(-10.4, 3.4, 19.4, -1.6, 19.4, P.gold); b.rail(1.6, 3.4, 19.4, 9.4, 19.4, P.gold); b.rail(-10.4, 3.4, 16.8, -10.4, 19.4, P.gold)
  b.stairs('planks', 3, 10.4, 0, 14.2, 13.2, 3.4, 19.4, { tint: 0xf2d6ae })
  for (const x of [10.33, 13.2]) b.box('painted', x, 0, 14.2, x + 0.07, 0.2, 14.4, { tint: IRON, flags: GHOST })

  // Stores.
  block(b, 'crate34', -0.2, 0, 16, 0, [3.4, 1.2, 1.2], 'planks'); block(b, 'crate34', -0.1, 1.2, 16, Math.PI, [3.4, 1.2, 1.2], 'planks'); block(b, 'crate12', -5.8, 0, 14.8, 0.0, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate12', -5.75, 1.2, 14.8, Math.PI / 2, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate12', 2.8, 0, 13.5, 0.0, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate09', 2.85, 1.2, 13.5, 0, [0.9, 0.9, 0.8], 'planks'); block(b, 'crate12', -10.4, 0, 12.2, Math.PI / 2, [1.2, 1.2, 1.2], 'planks')
  // Besides the stairs two crates lead up to the gallery: one in the middle, one by the west door.
  block(b, 'crate12', 0.5, 0, 18.75, 0, [1.2, 1.2, 1.2], 'planks'); block(b, 'crate12', -12.2, 0, 16.15, Math.PI / 2, [1.2, 1.2, 1.2], 'planks')
  b.prop('case', -3.4, 0, 14.6, 0.2, 1.5); b.prop('case', -3.4, 0.5, 14.6, 0.5, 1.4)
  b.thing('propeller', -12.9, 0, 21.4, 0.5, { solid: true })
  b.prop('generator', 5.4, 0, 21.8, 0, 1.6); b.thing('toolchest', 14.1, 0, 11.4, -Math.PI / 2, { size: 1.3, solid: true }); b.thing('compressor', 13.4, 0, 21.9, Math.PI / 2, { solid: true })
  for (const [x, z, r] of [[-7.4, 22.5, 0], [-5.8, 22.5, 0]] as const) b.thing('shelves', x, 0, z, r)
  b.thing('palletjack', -8.4, 0, 21.3, 1.8, { solid: true }); b.thing('storecart', -13.7, 0, 11.4, Math.PI / 2, { solid: true }); b.prop('carton', -6.6, 0, 21.4, 0.3, 1.5); b.prop('carton', 9.6, 3.4, 22.4, -0.2, 1.6)
  b.thing('cabledrum', -3.2, 3.4, 22.1, 0.1, { size: 0.7, tint: P.orange, solid: true }); b.thing('munitions', 2.6, 3.4, 22.5, 0); b.thing('crate12', -12.6, 3.4, 22.2, 0.1, { solid: true }); b.thing('crate09', -11.2, 3.4, 22.4, -0.2, { solid: true }); b.thing('gasrack', 6.2, 3.4, 22.5, 0, { solid: true }); b.thing('ropecoil', -7.4, 3.4, 22, 1, { tint: P.blue }); b.thing('sacks', 11.4, 3.4, 22.5, 0.4); b.thing('sacks', 11.9, 3.4, 22.3, 1.2); b.thing('welder', 11.2, 0, 10.6, 2.4, { solid: true })

  // The face toward the yard: painted below, brick above, iron over every hole.
  for (const [a0, a1] of [[-9.4, -6.2], [6.2, 9.4]] as const) b.opening('x', 9.4, 9.8, a0, a1, 0, 2.7, IRON, STONE)
  for (const [a0, a1] of [[-6.2, -2], [2.4, 6.2]] as const) b.opening('x', 9.4, 9.8, a0, a1, 1.1, 3, IRON, STONE)
  for (const x of [-6.2, 6.2]) b.box('painted', x - 0.05, 1.1, 9.4, x + 0.05, 2.71, 9.8, { tint: IRON })
  for (const [a0, a1] of [[-15.06, -9.45], [-6.15, 6.15], [9.45, 15.06]] as const) { b.trim('x', 9.34, 9.86, a0, a1, 0, 0.4, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('x', 9.385, 9.4, a0, a1, 0.4, 1.02, 'peeling', { tint: 0x5fc0bc }) }
  for (const x of [-13.6, -7.6, 4.6, 10.6]) b.window('x', 9.4, 9.8, x, x + 3, 4.3, 6.2, IRON, 5, 3, STONE)
  for (const x of [-15, -10, 9.6, 14.5]) b.trim('x', 9.27, 9.4, x, x + 0.5, 0.4, 6.5, 'redbrick')
  b.trim('x', 9.24, 9.4, -15.16, 15.16, 6.5, 6.72, 'redbrick'); b.trim('x', 9.16, 9.4, -15.24, 15.24, 6.72, 7.2, 'concrete', { tint: STONE, soft: 0.03 })
  b.thing('bigsign', 0, 7.16, 9.9, Math.PI); b.thing('slidedoor', -11.2, 0, 9.4, Math.PI, { tint: P.gold }); b.thing('slidedoor', 11.3, 0, 9.4, Math.PI, { tint: P.gold })
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -15 : 14.6, x1 = x0 + 0.4, out = (d: number) => s < 0 ? [x0 - d, x0] as const : [x1, x1 + d] as const
    b.opening('z', x0, x1, 13, 16.6, 0, 3.1, IRON, STONE)
    for (const [a0, a1] of [[9.4, 12.95], [16.65, 23]] as const) { b.trim('z', x0 - 0.05, x1 + 0.05, a0, a1, 0, 0.4, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('z', ...out(0.015), a0, a1, 0.4, 1.02, 'peeling', { tint: 0x5fc0bc }) }
    for (const z of [9.4, 12.2, 16.95, 22.5]) b.trim('z', ...out(0.13), z, z + 0.5, 0.4, 6.5, 'redbrick')
    b.trim('z', ...out(0.16), 9.4, 23, 6.5, 6.72, 'redbrick'); b.trim('z', ...out(0.24), 9.4, 23, 6.72, 7.2, 'concrete', { tint: STONE, soft: 0.03 })
    b.window('z', x0, x1, 13.3, 16.3, 4.3, 6.2, IRON, 5, 3, STONE); b.window('z', x0, x1, 18.2, 21.2, 4.3, 6.2, IRON, 5, 3, STONE)
    b.pipe('y', s * 15.12, 0, 10.1, 6.8, 0.07, 0x9aa4a8); b.fusebox('z', s < 0 ? -15 : 15, s < 0 ? -1 : 1, 11.4, 1.3, 6.4); b.fusebox('x', 9.8, 1, s * 12.4, 1.3, 6.6)
    // The long wall behind it all.
    for (let x = 18; x <= 31; x += 4.4) { b.trim('x', 22.76, 23, s * x - 0.4, s * x + 0.4, 0, 6.5, 'redbrick'); if (x < 28) b.window('x', 23, 23.2, s * (x + 2.2) - 1.3, s * (x + 2.2) + 1.3, 4, 6, IRON, 4, 3, STONE) }
    const a0 = s < 0 ? -36 : 15, a1 = s < 0 ? -15 : 36
    b.trim('x', 22.93, 23, a0, a1, 0, 0.5, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('x', 22.985, 23, a0, a1, 0.5, 1.5, 'peeling', { tint: 0x5fc0bc }); b.trim('x', 22.8, 23, a0, a1, 6.5, 6.74, 'redbrick'); b.trim('x', 22.7, 23.7, a0, a1, 6.98, 7.16, 'concrete', { tint: STONE, soft: 0.03 })
    b.pipe('y', s * 18.62, 0, 22.88, 6.5, 0.075, 0x9aa4a8); b.fusebox('x', 23, -1, s * 25.4, 1.2, 3.8, 0xc9d2c8)
  }
  for (const [y, r, t] of [[2.95, 0.07, P.red], [2.76, 0.045, 0xc9d2d4]] as const) b.pipe('x', -14.6, y, 22.88, 29.2, r, t)
  for (const [x, z] of [[-11.2, 15.8], [0, 14.4], [11, 11.6], [0, 21.4]] as const) { b.thing('highbay', x, z > 20 ? 7 : 6.6, z, 0, { tint: 0x2a7c80 }); b.light(x, z > 20 ? 5.8 : 5.35, z, [15, 11.5, 7.5], 15, false) }
  // Under the gallery, where the drinks are.
  for (const x of [-11, -4.4, 2.2, 8.8]) b.light(x, 2.6, 21.3, [8, 5.4, 3], 9)
  b.light(0, 2.3, -5.6, [9, 6.4, 4], 9)
}
