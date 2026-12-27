/** Halden in a snowstorm at dusk: everything blue but the lamps and the windows. */
import { type GameMap, type V3 } from '../map.ts'
import { halden } from './halden.ts'

/** Whatever has windows or a clock's face shines now, by its name. */
const LIT: Record<string, number> = { hd_station: 0xe0b878, hd_hotel: 0xe09a4a, hd_hut: 0xffc070, hd_stall: 0xffb050, hd_tower: 0xf0d8a8, hd_cable: 0xa8c8dc, hd_vault: 0x0c1420, hd_house_a: 0xf0a850, hd_house_b: 0xf0a850, hd_house_c: 0xf0a850 }

/** The blue of the dusk falls in through the windows on the platforms: against it one sees who stands in a room full of lamps. The hotel is the hall turned round. */
const DUSK = [[-6.2, 3.9, -8.7], [2.8, 3.9, -8.7], [9.5, 3.9, -8.7], [-4.1, 8.6, -8.3], [3.2, 8.6, -8.3]].flatMap(([x, y, z]) => [1, -1].map(s => ({ at: [s * x, y, s * z] as V3, color: [5, 8, 13] as V3, reach: 13, lamp: false })))

export const haldenStorm: GameMap = {
  ...halden, id: 'halden_storm', of: 'halden', place: 'Corvin Pass, snowstorm at dusk', sky: 'storm', weather: 'blizzard',
  sun: [-0.45, 0.5, 0.4], sunColor: [0.5, 0.72, 1.15], skyPower: 1.5, haze: 0x54759c, hazeFar: 150, exposure: 0.95,
  air: { mist: 0.005, ground: 9, floor: 0, shafts: 0.3, lamps: 0.3 }, grade: { contrast: 1.06, saturation: 1.05, shade: 0x1c3a6a, light: 0xfff0de },
  props: halden.props.map(p => p.name in LIT ? { ...p, tint: LIT[p.name] } : p),
  lights: [...halden.lights.map(l => ({ ...l, color: l.color.map(v => v * 1.1) as V3, reach: l.reach * 1.15, ...(l.halo && { halo: l.halo * 1.2 }) })), ...DUSK],
}
