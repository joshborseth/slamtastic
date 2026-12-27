/** Drydock's north side: the quay, the basin, the bridge, the ship and the cranes that work on her. */
import { type Builder, GHOST } from '../map.ts'
import { block, container, PAINT, paving } from './yards.ts'

export function quay(b: Builder) {
  // For the rules: three slabs with the sea to the north and a basin cut into the middle.
  for (const [x0, z0, x1, z1] of [[-36, -13, 36, 24], [-36, -22, -9, -13], [9, -22, 36, -13]] as const) b.box('slab', x0, -4, z0, x1, 0, z1, { hidden: true })
  // For the eye: a pale apron along the water, dark tar behind it, old cobbles by the wall.
  const APRON = 0xd9ccb4, TAR = 0xd0c8be
  paving(b, 'concrete', -36, -22, -9, -10.8, APRON, 4); paving(b, 'concrete', 9, -22, 36, -10.8, APRON, 4); paving(b, 'concrete', -9, -13, 9, -10.8, APRON, 4)
  paving(b, 'asphalt', -36, -10.8, 36, 9.4, TAR)
  paving(b, 'cobble', -36, 9.4, -15, 24, 0xe2d6c6); paving(b, 'cobble', 15, 9.4, 36, 24, 0xe2d6c6)
  for (const z of [-10.86, 9.34]) b.box('concrete', -36, 0, z, 36, 0.006, z + 0.12, { tint: 0xf0e8d8, flags: GHOST })

  // The edge, a hand high.
  const lip = (x0: number, z0: number, x1: number, z1: number) => b.box('painted', x0, 0, z0, x1, 0.14, z1, { hidden: true })
  lip(-36, -22, -9, -21.65); lip(9, -22, 36, -21.65); lip(-9, -13, 9, -12.65); lip(-9.35, -22, -9, -13); lip(9, -22, 9.35, -13)
  const kerb = (x: number, z: number, yaw: number) => b.thing('kerb', x, -0.02, z, yaw, { stretch: [1, 0.84, 1.1] })
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) kerb(s * (10.5 + i * 3), -21.84, s < 0 ? 0 : Math.PI)
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) kerb(s * 9.16, -20.5 + i * 3, Math.PI / 2)
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) kerb(x, -12.84, 0)
  for (const [z, s] of [[-19.7, -1], [-17.6, -1], [-19.2, 1], [-12.9, 1]] as const) b.thing('fender', s * 9 - s * 0, 0.02, z, s < 0 ? Math.PI / 2 : -Math.PI / 2)
  for (const x of [-6.6, -2.2, 2.2, 6.6]) b.thing('fender', x, 0.02, -13, Math.PI)
  b.thing('rungs', -9, 0.04, -21, Math.PI / 2); b.thing('rungs', 9, 0.04, -20.8, -Math.PI / 2); b.thing('rungs', 4.4, 0.04, -13, Math.PI)
  for (const x of [12, 18, 24, 30]) for (const s of [-1, 1]) b.thing('bollard', s * x, 0, -21.3, x % 4 ? 0 : Math.PI, { solid: true })
  // Rails of the cranes, sunk into the apron.
  for (const z of [-20.4, -13.9]) for (const s of [-1, 1]) {
    b.box('plate', s < 0 ? -36 : 9.4, 0, z - 0.04, s < 0 ? -9.4 : 36, 0.012, z + 0.04, { tint: 0xd8d0c4, flags: GHOST })
    for (const d of [-0.13, 0.09]) b.box('plate', s < 0 ? -36 : 9.4, 0, z + d, s < 0 ? -9.4 : 36, 0.005, z + d + 0.04, { tint: 0x4a4540, flags: GHOST })
  }

  // The bridge.
  b.box('tread', -9.5, -0.16, -16.4, 9.5, 0.02, -14.2, { hidden: true }); b.box('tread', -1.6, 0.02, -16.4, 1.6, 1.12, -16.1, { hidden: true })
  b.box('none', -9.04, 0.02, -16.39, 9.04, 1.07, -16.31, { flags: 2, hidden: true })
  b.thing('bridge', 0, 0, -15.3, 0, { tint: 0x2a8a8c, baked: true })

  // The ship. Her side is the longest wall to run on.
  b.box('painted', -24, -4, -30, 22.5, 5.2, -23.6, { hidden: true }); b.box('painted', -24, 5.2, -30, 22.5, 6.1, -23.6, { hidden: true })
  // Bow and stern draw back from the quay.
  for (const [x, z, w, yaw] of [[24.83, -25.51, 5.3, 0.146], [-29.78, -26.08, 12.2, -0.149]] as const) { b.askew('painted', x, -4, z, w, 5.2, 3, yaw, { hidden: true }); b.askew('painted', x, 5.2, z, w, 6.1, 3, yaw, { hidden: true }) }
  for (const part of ['shipside', 'shipbow', 'shipstern', 'shiphouse', 'shipdeck']) b.thing(part, 0, 0, 0, 0, { baked: true })
  b.thing('moorings', 0, 0, 0)
  // Past her bow floats close the water: nobody swims further.
  for (let x = 27.2; x < 34.4; x += 1.2) b.box('painted', x, -1.84, -24.5, x + 1.05, -1.58, -24.36, { flags: GHOST, tint: 0xc86a34, soft: 0.05 })
  b.thing('scanner', 11.4, 21.55, -27.6, 0, { move: { kind: 'spin', far: 0, every: 3.4 } })
  b.thing('lifeboat', 3.4, 6.1, -24.9, 0); b.thing('stage', 13.3, 2.62, -23.6)

  // Two cranes: teal over Vanguard's side, orange over Redline's.
  for (const s of [-1, 1]) {
    const x = s * 22.2, z = -17.15, tint = s < 0 ? PAINT.teal : PAINT.orange, yaw = s * 0.62, tip = 17.95
    b.thing('portal', x, 0, z, 0, { tint, baked: true }); b.thing('portaltop', x, 8.76, z, yaw, { tint })
    b.thing('hook', x - Math.sin(yaw) * tip, 23.7, z - Math.cos(yaw) * tip, yaw, { move: { kind: 'swing', far: 0.05, every: 6 + s } })
    for (const dx of [-4, 4]) for (const dz of [-3.25, 3.25]) {
      b.box('painted', x + dx - 1.06, 0, z + dz - 0.27, x + dx + 1.06, 0.87, z + dz + 0.27, { hidden: true }); b.box('painted', x + dx - 0.31, 0.87, z + dz - 0.31, x + dx + 0.31, 2.3, z + dz + 0.31, { hidden: true })
      b.box('painted', x + dx - 0.4, 2.3, z + dz - 0.4, x + dx + 0.4, 7.6, z + dz + 0.4, { hidden: true })
    }
    b.box('painted', x - 4.9, 7.6, z - 4.1, x + 4.9, 8.76, z + 4.1, { hidden: true })
  }

  // Cover along the water: timber, steel, sandbags.
  // A container across the quay: nobody looks along the whole water from one end to the other.
  for (const s of [-1, 1] as const) { container(b, s < 0 ? 2 : 1, s * 15, 0, -18.2, 'z', s < 0 ? PAINT.sky : PAINT.gold, s); block(b, 'timber', s * 19.8, 0, -13.2, 0, [3, 2.1, 1.4], 'planks', { stretch: [1, 1.75, 1.75] }) }
  // On the bridge: something to lie behind, and two loads higher than a head, one on each side, so nobody looks along it from quay to quay.
  block(b, 'pipes', 0, 0, -14.6, 0, [2.2, 1.15, 0.64], 'painted', { stretch: [1, 1.1, 0.8] })
  // One load by each side of the bridge, one north and one south, narrow enough to run past.
  for (const y of [0, 1.2]) { block(b, 'crate34', -3.9, y, -15.93, y ? Math.PI : 0, [3.4, 1.2, 0.86], 'planks', { stretch: [1, 1, 0.72] }); block(b, 'crate34', 3.9, y, -14.67, y ? 0 : Math.PI, [3.4, 1.2, 0.86], 'planks', { stretch: [1, 1, 0.72] }) }
  block(b, 'coils', -21.6, 0, -15.8, 0, [3.2, 1.2, 0.8], 'painted'); block(b, 'coils', 21.6, 0, -15.8, Math.PI, [3.2, 1.2, 0.8], 'painted')
  for (const s of [-1, 1]) block(b, 'jersey', s * 26, 0, -19.4, s < 0 ? 0 : Math.PI, [2.8, 1.32, 0.8], 'concrete')
  container(b, 0, -9.7, 6.3, -27.2, 'x', PAINT.sky); container(b, 1, -3.4, 6.3, -27.2, 'x', PAINT.red, -1); container(b, 2, -9.7, 8.9, -27.2, 'x', PAINT.gold, -1); container(b, 3, -16.2, 6.3, -27.2, 'x', PAINT.white)
}
