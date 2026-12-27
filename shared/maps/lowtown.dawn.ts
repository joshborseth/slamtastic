/** Lowtown a few hours later: the rain has moved on, the sun comes in low along the railway, the street is still wet and half of the neon still burns. */
import { Builder, type GameMap, type V3 } from '../map.ts'
import { lowtown } from './lowtown.ts'

const b = new Builder()
// The first birds, and the mist the sun draws out of the street: only behind both ends, it hides nobody in a lane.
b.alive('gulls', 6, 24, 4, { r: 26, many: 9 }); b.alive('gulls', -30, 30, -20, { r: 30, many: 6 })
for (const [x, z] of [[-31.6, 8.4], [31.6, 9], [30, -20.4]] as const) b.alive('steam', x, 0.02, z, { h: 0.7, r: 1.4 })
/** Lamps lose against the day: outdoors they are weaker, indoors nothing changes. */
const inside = ([x, y, z]: V3) => (z > -17.2 && z < -7.6 && (x > -23.3 && x < -12.7 || Math.abs(x) < 8.3 || x > 12.7 && x < 23.3)) || (y < 3.1 && z > 9 && z < 21 && Math.abs(x) < 12.8)

export const lowtownDawn: GameMap = {
  ...lowtown, id: 'lowtown_dawn', of: 'lowtown', place: 'Marrow Street, first train', sky: 'gold', weather: 'clear', stars: 0,
  sun: [0.76, 0.56, 0.42], sunColor: [9.4, 6.9, 4.4], skyPower: 3.2, haze: 0xbfa793, hazeFar: 1100, exposure: 0.76,
  air: { mist: 0.0012, ground: 7, floor: 0, shafts: 0.8, lamps: 0.3 }, grade: { contrast: 1.09, saturation: 1.08, shade: 0x22384a },
  lights: lowtown.lights.map(l => inside(l.at) ? l : { ...l, color: l.color.map(c => c * 0.6) as V3 }),
  props: lowtown.props.map(p => p.name === 'lt_city' || p.name === 'lt_skyline' ? { ...p, name: `${p.name}_day` } : p),
  life: [...lowtown.life!.filter(l => l.kind !== 'moths'), ...b.life],
}
