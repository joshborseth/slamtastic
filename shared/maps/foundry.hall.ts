/** Foundry's hall: the furnace, rivers of iron in the floor, the great ladle on its crane, and a roof with holes that lets the morning in. */
import { type Builder, GHOST } from '../map.ts'
import { SMOOTH } from '../layout.ts'
import { block, PAINT, paveAround, weeds } from './yards.ts'

const P = PAINT, STEEL = 0x2a7480, IRON = 0x454b4c, STONE = 0xc9c0ac, TILE = 0xe9f1f2, COOL = 0xdbebf2
export const FURNACE = 0x4b5b62
/** The morning behind the hall's windows, seen from inside. The night shift puts the dark there. */
export const MORNING = 0x5b9cc6
export function hall(b: Builder) {
  b.box('floor', -13, 0, -8, 13, 0.04, 8, { flags: SMOOTH, hidden: true })
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => b.box('redbrick', x0, y0, z0, x1, y1, z1)
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -13.5 : 13, x1 = x0 + 0.5, z0 = s < 0 ? -8.5 : 8, z1 = z0 + 0.5
    wall(x0, 0, -8.5, x1, 8, -5.6); wall(x0, 3, -5.6, x1, 8, -1.8); wall(x0, 0, -1.8, x1, 8, 3.2); wall(x0, 3, 3.2, x1, 8, 6.4); wall(x0, 0, 6.4, x1, 8, 8.5)
    wall(-13, 0, z0, -8.6, 8, z1); wall(-8.6, 3, z0, -5.4, 8, z1); wall(-5.4, 0, z0, -1.9, 8, z1); wall(-1.9, 0, z0, 1.9, 1.15, z1)
    wall(-1.9, 3.2, z0, 1.9, 8, z1); wall(1.9, 0, z0, 5.4, 8, z1); wall(5.4, 3, z0, 8.6, 8, z1); wall(8.6, 0, z0, 13, 8, z1)
  }

  // Rivers in the floor: from the front tap to both ends, from the back tap under the gallery's edge.
  const holes: [number, number, number, number][] = [[-0.34, 1.4, 0.34, 4.5], [-11, 4.86, 11, 5.54], [-0.34, -4, 0.34, -2], [-9, -4.94, 9, -4.26], [-0.72, 4.48, 0.72, 5.92], [-0.72, -5.32, 0.72, -3.88]]
  for (const s of [-1, 1]) {
    holes.push([s * 11.7 - 0.72, 4.48, s * 11.7 + 0.72, 5.92], [s * 9.7 - 0.72, -5.32, s * 9.7 + 0.72, -3.88])
    for (const [x, z] of [[11.7, 5.2], [9.7, -4.6]] as const) b.thing('pool', s * x, 0.04, z)
    const flow = s * Math.PI / 2
    b.thing('runner4', s * 2.86, 0.04, 5.2, flow); b.thing('grate4', s * 6.86, 0.04, 5.2, flow); b.thing('grate2', s * 9.85, 0.04, 5.2, flow)
    b.thing('runner4', s * 2.86, 0.04, -4.6, flow); b.thing('grate4', s * 6.85, 0.04, -4.6, flow)
  }
  b.thing('pool', 0, 0.04, 5.2); b.thing('pool', 0, 0.04, -4.6)
  b.thing('runner4', 0, 0.04, 3.0, 0, { stretch: [1, 1, 0.68] }); b.thing('grate2', 0, 0.04, -2.95, Math.PI, { stretch: [1, 1, 0.8] })
  paveAround(b, 'floor', -13, -8, 13, 8, holes, 0xd3d6d4, 0.04)

  // The furnace, up through the roof.
  b.box('plate', -1.7, 4.4, -1.6, 1.7, 6.6, 1, { flags: SMOOTH, hidden: true })
  b.post('plate', 0, 6.6, -0.3, 0.95, 13, { flags: SMOOTH, hidden: true }); b.post('plate', 0, 13, -0.3, 1.8, 16, { flags: SMOOTH, hidden: true })
  b.thing('furnace', 0, 0.04, 0, 0, { tint: FURNACE, baked: true, solid: true, flags: 0 }); b.thing('furnacetop', 0, 13, -0.3, 0, { tint: FURNACE, baked: true, stretch: [1.15, 1, 1] })
  for (const s of [-1, 1]) b.post('plate', s * 8.95, 8.2, 0.05, 0.62, 13, { flags: SMOOTH, hidden: true })

  // The ladle goes up and down the hall.
  for (const z of [1.25, 7.72]) b.thing('runway', 0, 7.18, z, 0, { stretch: [0.89, 1, 1], tint: STEEL })
  b.thing('ladle', -8, 7.2, 4.5, 0, { move: { kind: 'slide', far: 16, every: 58, along: [1, 0, 0] } })

  // Roof: sheets where they still hold, bars and splinters of glass where they do not.
  for (const [x0, x1] of [[-13.5, -8], [-4.6, 4.6], [8, 13.5]] as const) b.box('corrugated', x0, 8, -8.7, x1, 8.2, 8.7, { tint: 0x9fb0ae })
  for (const x of [-12.4, -8.15, -4.45, 4.45, 8.15, 12.4]) b.thing('roofbeam', x, 6.94, 0, 0, { tint: STEEL, stretch: [1, 1, 1.19] })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = -8 + i * 2
      if (i !== 3 && i !== 6) b.box('painted', s * 6.3 - 1.7, 8.0, z - 0.035, s * 6.3 + 1.7, 8.1, z + 0.035, { tint: IRON, flags: GHOST })
    }
    // What is left of the panes, at the edges, where nobody flies.
    for (const [x, z, w, d] of [[4.9, -7, 0.5, 1.9], [7.75, -5.1, 0.4, 1.8], [4.85, 1, 0.4, 1.9], [7.7, 5, 0.5, 1.9], [4.9, 7, 0.55, 1.9]] as const) b.box('glass', s * x - w / 2, 8.08, z - d / 2, s * x + w / 2, 8.095, z + d / 2, { flags: GHOST, tint: 0xa9d0d4 })
  }

  // The gallery along the north.
  b.box('tread', -13, 3.3, -8, 13, 3.46, -5.2, { hidden: true }); b.thing('walkway', 0, 3.46, -6.6, 0, { tint: STEEL, baked: true })
  // The railing stays open where the stairs arrive.
  b.rail(-10.5, 3.46, -5.2, -2.2, -5.2, P.gold); b.rail(2.2, 3.46, -5.2, 10.5, -5.2, P.gold)
  for (const s of [-1, 1]) {
    b.ramp('tread', 4, s * 11.6 - 1, 0.04, -5.2, s * 11.6 + 1, 3.46, 0.6, { hidden: true, flags: SMOOTH }); b.thing('stair', s * 11.6, 0.04, -5.2, 0, { tint: STEEL, baked: true })
    for (const x of [3.6, 9.2]) { b.box('painted', s * x - 0.08, 0.04, -5.36, s * x + 0.08, 3.3, -5.2, { tint: STEEL, flags: SMOOTH }); b.box('painted', s * x - 0.16, 0.04, -5.44, s * x + 0.16, 0.12, -5.12, { tint: IRON, flags: GHOST }) }
  }

  // Cover and stores.
  for (const s of [-1, 1]) {
    block(b, 'ingots', s * 7.4, 0.04, 3.05, 0, [2.6, 1.16, 0.9], 'metal'); block(b, 'mold', s * 6.2, 0.04, -2.7, 0, [1.8, 1.26, 1.8], 'metal', { tint: 0x50707e })
    b.prop('drum', s * 12.2, 0.04, 7.2, s, 1); b.prop('barrel', s * 11.5, 0.04, 7.3, s * 2, 1)
    b.thing('chains', s * 6.4, 8, -0.6, 0.4, { move: { kind: 'swing', far: 0.05, every: 5.5 } }); b.thing('chains', s * 10.4, 7.6, 1.9, 1.7, { move: { kind: 'swing', far: 0.07, every: 4.6 } })
    b.thing('siren', s * 2.2, 3.75, 7.99, Math.PI); b.thing('siren', s * 12.98, 3.7, 4.8, s < 0 ? Math.PI / 2 : -Math.PI / 2)
  }
  b.thing('toolchest', 3.2, 0.04, 7.72, Math.PI, { size: 1.4, solid: true }); b.thing('steps', -3.4, 0.04, 7.82, Math.PI + 0.1, { size: 1.15 }); b.thing('munitions', 4.4, 3.46, -7.5, 0.1); b.thing('storecart', -4.2, 3.46, -7.4, 0, { solid: true })

  // Tiles as high as a man on the inside, a green line on top, iron over every hole.
  const line = (along: 'x' | 'z', p: number, into: number, a0: number, a1: number) => {
    const at = (d: number) => [Math.min(p, p + into * d), Math.max(p, p + into * d)] as const
    b.trim(along, ...at(0.03), a0, a1, 0.04, 1.6, 'tiles', { tint: TILE }); b.trim(along, ...at(0.035), a0, a1, 1.6, 1.72, 'tiles', { tint: 0x2f86a0 }); b.trim(along, ...at(0.05), a0, a1, 0.04, 0.2, 'slabwall', { tint: 0x7a7a74 })
  }
  // Above them cool paint over smooth plaster, so whoever stands there shows, and the fire is what is warm. Only under the roof, where it is damp, the old lime wash comes through.
  const wash = (along: 'x' | 'z', p: number, into: number, a0: number, a1: number, y0: number) => {
    const at = (d: number) => [Math.min(p, p + into * d), Math.max(p, p + into * d)] as const
    b.trim(along, ...at(0.008), a0, a1, y0, 7.1, 'plaster', { tint: COOL }); b.trim(along, ...at(0.02), a0, a1, 7.1, 7.18, 'painted', { tint: STEEL }); b.trim(along, ...at(0.008), a0, a1, 7.18, 8, 'whitewash', { tint: 0xe4ecee })
  }
  for (const s of [-1, 1]) {
    for (const [a0, a1] of [[-8, -5.6], [-1.8, 3.2], [6.4, 8]] as const) wash('z', s * 13, -s, a0, a1, 1.72)
    for (const [a0, a1] of [[-5.6, -1.8], [3.2, 6.4]] as const) wash('z', s * 13, -s, a0, a1, 3.3)
    for (const [a0, a1] of [[-13, -8.6], [-5.4, -1.9], [1.9, 5.4], [8.6, 13]] as const) wash('x', s * 8, -s, a0, a1, 1.72)
    for (const [a0, a1, y] of [[-8.6, -5.4, 3.3], [5.4, 8.6, 3.3], [-1.9, 1.9, 3.5]] as const) wash('x', s * 8, -s, a0, a1, y)
  }
  const sky = (along: 'x' | 'z', p: number, into: number, a0: number, a1: number) => b.trim(along, Math.min(p, p + into * 0.018), Math.max(p, p + into * 0.018), a0 + 0.04, a1 - 0.04, 4.39, 6.76, 'lamp', { tint: MORNING })
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -13.5 : 13, x1 = x0 + 0.5, z0 = s < 0 ? -8.5 : 8, z1 = z0 + 0.5, out = (d: number) => s < 0 ? [z0 - d, z0] as const : [z1, z1 + d] as const, side = (d: number) => s < 0 ? [x0 - d, x0] as const : [x1, x1 + d] as const
    for (const [a0, a1] of [[-8, -5.6], [-1.8, 3.2], [6.4, 8]] as const) line('z', s * 13, -s, a0, a1)
    for (const [a0, a1] of [[-13, -8.6], [-5.4, -1.9], [1.9, 5.4], [8.6, 13]] as const) line('x', s * 8, -s, a0, a1)
    for (const [a0, a1] of [[-5.6, -1.8], [3.2, 6.4]] as const) b.opening('z', x0, x1, a0, a1, 0, 3, STEEL)
    for (const [a0, a1] of [[-8.6, -5.4], [5.4, 8.6]] as const) b.opening('x', z0, z1, a0, a1, 0, 3, STEEL)
    b.opening('x', z0, z1, -1.9, 1.9, 1.15, 3.2, STEEL, STONE)
    for (const [a0, a1] of [[-8.56, -5.65], [-1.75, 3.15], [6.45, 8.56]] as const) b.trim('z', ...side(0.05), a0, a1, 0, 0.5, 'concrete', { tint: STONE, soft: 0.03 })
    for (const [a0, a1] of [[-13.56, -8.65], [-5.35, 5.35], [8.65, 13.56]] as const) b.trim('x', ...out(0.05), a0, a1, 0, 0.5, 'concrete', { tint: STONE, soft: 0.03 })
    for (const x of [-13.5, -9.6, -5.12, 4.62, 9.1, 13]) b.trim('x', ...out(0.13), x, x + 0.5, 0.5, 7.4, 'redbrick')
    for (const z of [-8.5, -1.4, 2.3, 8]) b.trim('z', ...side(0.13), z, z + 0.5, 0.5, 7.4, 'redbrick')
    b.trim('x', ...out(0.17), -13.67, 13.67, 7.4, 7.62, 'redbrick'); b.trim('z', ...side(0.17), -8.5, 8.5, 7.4, 7.62, 'redbrick')
    b.trim('x', ...out(0.26), -13.76, 13.76, 7.62, 7.86, 'concrete', { tint: STONE, soft: 0.03 }); b.trim('z', ...side(0.26), -8.5, 8.5, 7.62, 7.86, 'concrete', { tint: STONE, soft: 0.03 })
    b.trim('x', ...out(0.03), -13.5, 13.5, 3.42, 3.66, 'concrete', { tint: STONE, soft: 0.02 }); b.trim('z', ...side(0.03), -8.5, 8.5, 3.42, 3.66, 'concrete', { tint: STONE, soft: 0.02 })
    for (const k of [-1, 1]) { for (const [m, w] of [[7, 1.35], [11.3, 1.2]] as const) { b.window('x', z0, z1, k * m - w, k * m + w, 4.35, 6.8, STEEL, 4, 4, STONE); sky('x', s * 8, -s, k * m - w, k * m + w) } }
    for (const a of [-5.05, 3.45]) { b.window('z', x0, x1, a, a + 2.7, 4.35, 6.8, STEEL, 4, 4, STONE); sky('z', s * 13, -s, a, a + 2.7) }
    for (const x of [-13.05, 12.8]) b.pipe('y', x, 0, s * 8.72, 7.4, 0.07, 0x8d9c9a)
    // Steel posts inside, up to the beams.
    for (const x of [-12.4, -8.15, -4.45, 4.45, 8.15, 12.4]) { const z = s * 7.86; b.box('painted', x - 0.14, 0.04, z - 0.1, x + 0.14, 7, z + 0.1, { tint: STEEL, soft: 0.01, flags: GHOST }); b.box('painted', x - 0.2, 0.04, z - 0.14, x + 0.2, 0.3, z + 0.14, { tint: IRON, soft: 0.01, flags: GHOST }) }
    b.pipe('y', s * 10.4, 8.2, -3.4, 1.7, 0.16, 0x9fb0ae, 'corrugated', 9); b.pipe('y', s * 11.2, 8.2, 4.4, 1.2, 0.13, P.gold, 'painted', 9)
    b.fusebox('x', 8, -1, s * 3.5, 1.9, 3.7, 0xc9d2c8); b.fusebox('z', s * 13, s < 0 ? 1 : -1, 1.2, 1.9, 6.9, 0xc9d2c8)
  }
  for (const [y, r, t] of [[3.98, 0.085, P.gold], [4.2, 0.06, 0xb8c4c4], [4.35, 0.04, 0x3f9080]] as const) b.pipe('x', -13, y, 7.88, 26, r, t)
  for (const x of [-10.3, -2.6, 2.6, 10.3]) { b.thing('highbay', x, 7, x < 0 ? 0.2 : -0.4, 0, { tint: STEEL }); b.light(x, 5.6, x < 0 ? 0.2 : -0.4, [12, 11.4, 10.2], 13) }
  // Little roofs and lamps over the doors, painted brick at the foot of the walls.
  for (const s of [-1, 1]) {
    for (const z of [-3.7, 4.8]) { b.thing('canopy', s * 13.5, 3.75, z, s * Math.PI / 2, { tint: STEEL, baked: true }); b.light(s * 14.3, 2.9, z, [5.5, 4, 2.4], 6) }
    for (const x of [-7, 7]) b.thing('canopy', x, 3.75, s * 8.5, s < 0 ? Math.PI : 0, { tint: STEEL, baked: true })
    for (const [a0, a1] of [[-8.5, -5.65], [-1.75, 3.15], [6.45, 8.5]] as const) b.trim('z', s < 0 ? -13.512 : 13.5, s < 0 ? -13.5 : 13.512, a0, a1, 0.5, 1.5, 'peeling', { tint: 0x5fc0bc })
    for (const [a0, a1] of [[-13.5, -8.65], [-5.35, 5.35], [8.65, 13.5]] as const) b.trim('x', s < 0 ? -8.512 : 8.5, s < 0 ? -8.5 : 8.512, a0, a1, 0.5, 1.12, 'peeling', { tint: 0x5fc0bc })
    b.sign(s < 0 ? 'WEST 3' : 'EAST 3', s * 13.52, 5.6, 0.7, s * Math.PI / 2, 3.1, 1.5, '#efe6cd')
  }
  b.sign('CALDER IRONWORKS', 0, 6.4, 8.54, 0, 9, 1.1, '#efe6cd'); b.sign('A', 0, 4.9, 7.96, Math.PI, 1.5, 1.5, '#ffc530')
  b.sign('HOT METAL', -10.9, 3.55, 8.66, 0, 2.2, 0.42, '#ffc530'); b.sign('KEEP CLEAR', 7, 3.55, 8.56, 0, 2.6, 0.42, '#ffc530')
  // Under the holes in the roof it rains, so things grow.
  for (const s of [-1, 1]) { weeds(b, s * 8.4, 7.7, s * 12.6, 7.7, 5, 0.8); weeds(b, s * 12.75, -7.6, s * 12.75, -6, 4, 0.8); weeds(b, s * 4.8, -7.7, s * 5.2, -5.6, 4, 0.8) }
}
