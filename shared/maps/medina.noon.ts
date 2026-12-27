/** Medina at high noon: blazing desert sun straight over the town, pale turquoise sea, deep cool shade under the market reeds and colonnade. */
import type { GameMap, Light, V3 } from '../map.ts'
import { medina } from './medina.ts'

/** In the sun of noon the lamps outside are dim. Those under the reeds of the market and in the houses stay on: who fights in there has to see. */
const dim = (l: Light): Light => {
  const oven = l.at[0] > 17 && l.at[0] < 19 && l.at[2] < -11
  const indoor = (Math.abs(l.at[0]) > 12 && Math.abs(l.at[0]) < 21 && l.at[2] > -14 && l.at[2] < -6) || (Math.abs(l.at[0]) < 9 && l.at[2] > 9.3 && l.at[2] < 18) || (Math.abs(l.at[0]) < 8.6 && l.at[2] > -14 && l.at[2] < -6) || (l.at[0] > 14 && l.at[0] < 21 && l.at[2] > 7.4 && l.at[2] < 14)
  const market = Math.abs(l.at[0]) > 7 && Math.abs(l.at[0]) < 22 && Math.abs(l.at[2]) < 6.5, k = oven ? 0.8 : market ? 0.8 : indoor ? 1.1 : 0.15
  return { ...l, color: l.color.map(v => v * k) as V3, halo: (l.halo ?? 0.4) * (indoor ? 0.4 : 0.15) }
}

export const medinaNoon: GameMap = {
  ...medina, id: 'medina_noon', of: 'medina', place: 'Port Sahar, high sun', sky: 'noon',
  sun: [0.32, 0.89, -0.32], sunColor: [7.9, 7.1, 5.7], skyPower: 3, haze: 0xbcd4df, hazeFar: 1300, exposure: 0.52,
  grade: { contrast: 1.07, saturation: 1.06 },
  lights: medina.lights.map(dim),
  life: medina.life!.filter(l => l.kind !== 'moths'),
}
