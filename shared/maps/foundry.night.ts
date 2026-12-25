/** Foundry's night shift: the furnace is the sun now. Embers over the roofs, lit windows, the moon behind the towers. */
import { Builder, GHOST, type GameMap, type V3 } from '../map.ts'
import { MORNING } from './foundry.hall.ts'
import { foundry } from './foundry.ts'

const b = new Builder(), SODIUM = [18, 9.6, 3.6] as const, COLD: V3 = [11, 15, 16.5]
/** Somebody is still up there: panes a finger in front of the dark ones. */
const pane = (along: 'x' | 'z', p0: number, p1: number, a0: number, a1: number, y0: number, y1: number, tint = 0x9a5a20) => b.trim(along, p0, p1, a0, a1, y0, y1, 'lamp', { tint, flags: GHOST })
for (const s of [-1, 1]) {
  const x = s * 13.5, z = s * 8.5
  // The hall glows from inside, fire below and lamps above.
  for (const k of [-1, 1]) { pane('x', s > 0 ? z : z - 0.018, s > 0 ? z + 0.018 : z, k * 7 - 1.31, k * 7 + 1.31, 4.39, 6.76, 0xb8501a); pane('x', s > 0 ? z : z - 0.018, s > 0 ? z + 0.018 : z, k * 11.3 - 1.16, k * 11.3 + 1.16, 4.39, 6.76, 0x8a3a14) }
  for (const [a0, a1] of [[-5.01, -2.39], [3.49, 6.11]] as const) pane('z', s > 0 ? x : x - 0.018, s > 0 ? x + 0.018 : x, a0, a1, 4.39, 6.76, 0xb8501a)
  for (const w of [8.7, -14.5]) pane('z', s > 0 ? 32.982 : -33, s > 0 ? 33 : -32.982, w + 1.44, w + 4.36, 4.84, 7.36, w > 0 ? 0x8a6a34 : 0x35505a)
  for (const w of s < 0 ? [-23.2, -11.6] : [5.8, 23.2]) pane('x', 19.982, 20, w + 1.44, w + 4.36, 4.84, 7.36, 0x8a6a34)
  for (const k of [-7, 7]) b.light(k, 5.6, s * 9.4, [8, 3.8, 1.3], 10, false)
  for (const k of [-3.7, 4.8]) b.light(s * 14.6, 5.4, k, [7, 3, 0.9], 9, false)
  // Lamps: posts, gates, the alley, over the doors.
  b.light(s * 20.4, 4.4, 18.3, [...SODIUM], 17, false, 1.3); b.light(s * 20.6, 4.4, -10, [...SODIUM], 17, false, 1.3); b.light(s * 32, 5.9, 0, [14, 12.4, 9.6], 16, false, 1)
  b.light(s * 9.6, 5, -17, [8, 11.4, 12.6], 12); b.light(s * 23, 5, -17.6, [8, 11.4, 12.6], 12); b.light(s * 7, 3.1, s * 9.3, [8, 5.4, 2.6], 8, false, 0.7); b.light(s * 7, 3.1, s * -9.3, [8, 5.4, 2.6], 8, false, 0.7)
  b.light(s * 21.4, 1.9, 0, s < 0 ? [2, 6, 9] : [10, 6.4, 2.4], 7, false, 0.5)
}
// What the open top throws on the roofs.
b.light(0, 17, -0.3, [40, 17, 4.4], 34, false, 3)

export const foundryNight: GameMap = {
  ...foundry, id: 'foundry_night', of: 'foundry', place: 'Calder Valley, night shift', sky: 'night', stars: 1, weather: 'embers',
  sun: [-0.5, 0.62, -0.45], sunColor: [1, 1.3, 2.1], skyPower: 2.6, haze: 0x2b3a52, hazeFar: 420, exposure: 1,
  air: { mist: 0.004, ground: 8, floor: 0, shafts: 0.4, lamps: 0.28 }, grade: { contrast: 1.05, saturation: 1.08 },
  solids: [...foundry.solids.map(q => q.tint === MORNING ? { ...q, tint: 0x0b1a2c } : q), ...b.solids], props: [...foundry.props.map(p => p.name === 'quaylamp' ? { ...p, tint: 0x122a2a } : p), ...b.props], // A post is not as bright as the lamp it carries.
  // The hall's own lamps burn cold tonight, so the fire is the only thing that is orange.
  lights: [...foundry.lights.map(l => l.at[1] === 5.6 ? { ...l, color: COLD } : l), ...b.lights],
}
