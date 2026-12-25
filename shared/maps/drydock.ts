/** A naval yard at the end of the day. The north lane crosses open water: over the bridge, or along the ship. */
import { Builder, fitted, type GameMap } from '../map.ts'
import { bay } from './drydock.bay.ts'
import { dress } from './drydock.dress.ts'
import { house } from './drydock.house.ts'
import { quay } from './drydock.quay.ts'
import { yards } from './drydock.yards.ts'
import { returns } from './returns.ts'
import fits from './drydock.fits.json'

const b = new Builder()
quay(b); yards(b); house(b); bay(b); dress(b)

// Nobody leaves.
b.clip(-36, 7.2, 23, 36, 24, 24); b.clip(-36, 13, -31, 36, 24, 24); b.clip(-36, 6.1, -31, 36, 24, -24.4)
b.clip(-36, -4, -31, -19, 24, -24.4); b.clip(19, -4, -31, 36, 24, -24.4)
b.clip(-37, -4, -31, -34.5, 24, 24); b.clip(34.5, -4, -31, 37, 24, 24)

b.sign('A', -14.55, 4.5, 11.2, Math.PI / 2, 1.6, 1.6, '#ffc530'); b.sign('A', 5, 4.6, 22.96, Math.PI, 1.6, 1.6, '#ffc530')
b.sign('KEEP CLEAR', -7.8, 3.36, 9.36, Math.PI, 2.6, 0.4, '#ffc530')

for (const s of [-1, 1]) {
  const team = s < 0 ? 0 : 1, yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2
  for (const [x, z] of [[30.4, -14], [30.4, -10.4], [30.8, 10.2], [30.2, 14.4], [27.2, -8.4], [26.6, 18.6], [30.4, -19], [22.4, 19.4]] as const) b.spawn(team, s * x, z, yaw)
  b.spawn(2, s * 12.4, -20.4, s < 0 ? -2.4 : 2.4); b.spawn(2, s * 19.4, 15, yaw)
  for (const [x, z] of [[30.9, 11.2], [28.6, 13.4], [30.2, 15.6], [27.4, 16.6]] as const) b.spawn(team, s * x, z, yaw, 0, 6)
}
b.spawn(2, 0, 7.6, 0); b.spawn(2, -5.2, 21.4, 0); returns(b, 'drydock')
b.spot(2, 0, [0, 0, 0], [4.2, 2.6, 2.6]).spot(2, 0, [0, 0, 14.6], [6.2, 3, 3.4]).spot(2, 0, [20.6, 0, -4.4], [3, 2.6, 3.6])
b.spot(2, 0, [0, 0, -15.3], [6, 3, 1.4]).spot(2, 0, [-20.6, 0, -4.4], [3, 2.6, 3.6])
b.spot(3, 0, [6.4, 0, 21.2], [3.4, 2.4, 1.8]).spot(3, 1, [21.6, 0, -18.4], [3.4, 2.4, 2.2])
b.spot(5, 2, [0, 1, 0])

/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits)

export const drydock: GameMap = {
  id: 'drydock', name: 'Drydock', place: 'Harrow Bay', sky: 'dusk',
  sun: [-0.62, 0.45, 0.55], sunColor: [6.6, 4.4, 2.6], skyPower: 2.5, haze: 0xc9a78c, hazeFar: 850, exposure: 0.87,
  air: { mist: 0.0004, ground: 6, floor: -2, shafts: 0.5, lamps: 0.35 }, grade: { gain: [0.98, 1.05, 0.95] },
  bounds: [-34, -24, 34, 24], water: -1.7, sea: { kind: 'harbour' },
  zones: ['Center', 'Warehouse', 'East yard', 'Bridge', 'West yard'], sites: ['Warehouse', 'East quay'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life, zips: b.zips,
}
