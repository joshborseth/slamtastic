/** A small map with one of everything the rules know, for tests: hills and holes, steep banks, turned and round walls, ropes, water. */
import { Builder, type GameMap } from '../shared/map.ts'

const b = new Builder(), SIDE = 81, STEP = 0.5, X0 = -20, Z0 = -20
/** Hills in the middle, a bank too steep to climb in the west, a shore that falls into deep water in the south, a hole in the north-east. */
const high = (x: number, z: number) => {
  if (x > 8 && x < 12 && z < -8 && z > -12) return NaN
  const hills = 1.1 * Math.sin(x * 0.55) * Math.cos(z * 0.45) + 1.2, bank = Math.max(0, -13 - x) * 1.7, shore = Math.max(0, z - 10) * 0.55
  return hills + Math.min(bank, 5) - shore
}
const h = new Float32Array(SIDE * SIDE)
for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) h[j * SIDE + i] = high(X0 + i * STEP, Z0 + j * STEP)
b.box('concrete', 7, -3, -13, 13, -2, -7).ramp('concrete', 1, 7, -2, -9, 9, 0.5, -8)
b.box('concrete', -6, -1, -8, 0, 6, -7.4, { kind: 5, yaw: 0.6 }).box('concrete', 2, -1, 3, 7, 5, 3.6, { kind: 5, yaw: -1.1 }).box('planks', -4, 0, 4, -2, 2.6, 5.4, { kind: 5, yaw: 0.3 })
b.box('concrete', -10, -1, 0, -5, 7, 5, { kind: 6 }).box('concrete', 3, -1, -4, 4, 3, -3, { kind: 6 }).box('concrete', 12, -1, -3, 17, 4.2, 2)
b.box('concrete', -20.6, -8, -20.6, 20.6, 30, -20, { flags: 5 }).box('concrete', -20.6, -8, 20, 20.6, 30, 20.6, { flags: 5 }).box('concrete', -20.6, -8, -20, -20, 30, 20, { flags: 5 }).box('concrete', 20, -8, -20, 20.6, 30, 20, { flags: 5 })
for (let i = 0; i < 6; i++) b.spawn(i & 1, -8 + i * 3, -14 + (i % 3), i, high(-8 + i * 3, -14 + (i % 3)) + 0.3)
b.spot(2, 0, [0, 1, 0], [3, 3, 3])

export const proof: GameMap = {
  id: 'proof', name: 'Proof', place: 'Nowhere', sky: 'dawn', sun: [0.5, 0.5, 0.5], sunColor: [1, 1, 1], skyPower: 1, haze: 0, hazeFar: 300, exposure: 1,
  bounds: [-20, -20, 20, 20], zones: ['Proof'], sites: ['A', 'B'], solids: b.solids, props: [], lights: [], spots: b.spots, signs: [], water: -1.2,
  ground: { x0: X0, z0: Z0, step: STEP, nx: SIDE, nz: SIDE, h, mix: new Uint8Array(SIDE * SIDE * 4), layers: ['sand', 'grass', 'dirt', 'rock'] },
  zips: [{ a: [-7.5, 9.5, 2.5], b: [14.5, 7, -0.5] }, { a: [-12, 4.6, -12], b: [14, 5.4, 12] }],
}
