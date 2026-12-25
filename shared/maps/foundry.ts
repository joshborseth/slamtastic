/** An old ironworks on a cold bright morning: a furnace that still runs in a hall that falls apart, an alley with walls to run on, and a yard. */
import { Builder, fitted, type GameMap } from '../map.ts'
import { dress } from './foundry.dress.ts'
import { hall } from './foundry.hall.ts'
import { valley } from './foundry.valley.ts'
import { works } from './foundry.works.ts'
import { returns } from './returns.ts'
import fits from './foundry.fits.json'

const b = new Builder()
hall(b); works(b); valley(b); dress(b)

// Nobody leaves.
b.clip(-34, 8.8, -21, 34, 20, -20); b.clip(-34, 8.8, 20, 34, 20, 21); b.clip(-34, 8.8, -21, -33, 20, 21); b.clip(33, 8.8, -21, 34, 20, 21); b.clip(-34, 16, -21, 34, 20, 21)

for (const s of [-1, 1]) {
  const team = s < 0 ? 0 : 1, yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2
  for (const [x, z] of [[31, -11], [31, -6], [31, 0], [31, 8.4], [30, 14.6], [27, 14.6], [28, -12.6], [28.4, 5]] as const) b.spawn(team, s * x, z, yaw)
  b.spawn(2, s * 18.4, -15.6, yaw); b.spawn(2, s * 11.4, 17.8, yaw)
  for (const [x, z] of [[31, -3], [31, 0], [31, 3], [29, 6]] as const) b.spawn(team, s * x, z, yaw, 0, 6)
  b.spot(4, team, [s * 18.6, 5.5, 0], [1.35, 0, 0])
}
b.spawn(2, 0, -10.6, 0); b.spawn(2, 0, 11.4, Math.PI); returns(b, 'foundry')
b.spot(2, 0, [0, 0, 4.6], [5, 3, 2.8]).spot(2, 0, [0, 0, -15], [5.4, 3, 1.9]).spot(2, 0, [-19, 0, 10], [2.2, 2.6, 3.6])
b.spot(2, 0, [0, 1.3, 17.4], [4.6, 3, 2.2]).spot(2, 0, [19, 0, -10], [3.6, 2.6, 2.4])
b.spot(3, 0, [8.6, 0, 0.4], [2.6, 2.6, 1.9]).spot(3, 1, [3, 1.3, 17.6], [2.6, 2.4, 1.9])
b.spot(5, 2, [0, 1, 4.6])

/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits)

export const foundry: GameMap = {
  id: 'foundry', name: 'Foundry', place: 'Calder Valley', sky: 'noon',
  sun: [0.52, 0.6, 0.42], sunColor: [6.4, 5.5, 4.3], skyPower: 1.7, haze: 0x9fb8c4, hazeFar: 900, exposure: 0.84,
  air: { mist: 0.001, ground: 7, floor: 0, shafts: 0.6, lamps: 0.4 }, grade: { contrast: 1.08, saturation: 1.05 },
  bounds: [-34, -21, 34, 21],
  zones: ['Furnace', 'Alley', 'West yard', 'Loading dock', 'East gate'], sites: ['Furnace hall', 'Loading dock'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life, zips: b.zips,
}
