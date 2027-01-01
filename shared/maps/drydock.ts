/** A naval yard at the end of the day. The north lane crosses open water: over the bridge, or along the ship. */
import { Builder, fitted, snug, type GameMap } from '../map.ts'
import { calls } from './calls.ts'
import { bay } from './drydock.bay.ts'
import { dress } from './drydock.dress.ts'
import { house } from './drydock.house.ts'
import { quay } from './drydock.quay.ts'
import { yards } from './drydock.yards.ts'
import { lids } from './lids.ts'
import { returns } from './returns.ts'
import fits from './drydock.fits.json'
import cuts from './drydock.snug.json'

const b = new Builder()
quay(b); yards(b); house(b); bay(b); dress(b)

// Nobody leaves.
b.clip(-36, 7.2, 23, 36, 24, 24); b.clip(-36, 13, -31, 36, 24, 24); b.clip(-36, 6.1, -31, 36, 24, -24.4)
b.clip(-36, -4, -31, -19, 24, -24.4); b.clip(19, -4, -31, 36, 24, -24.4)
b.clip(-37, -4, -31, -34.5, 24, 24); b.clip(34.5, -4, -31, 37, 24, 24)

b.sign('A', -14.55, 4.5, 11.2, Math.PI / 2, 1.6, 1.6, '#ffc530'); b.sign('A', 6.2, 4.6, 22.96, Math.PI, 1.6, 1.6, '#ffc530')
b.sign('KEEP CLEAR', -7.8, 3.36, 9.36, Math.PI, 2.6, 0.4, '#ffc530')

for (const s of [-1, 1]) {
  const team = s < 0 ? 0 : 1, yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2
  // Everybody comes in with an arm's length of room and a clear look ahead: x, z, how far they turn from straight ahead.
  for (const [x, z, turn] of [[29.8, -13.8, 0.4], [30.2, -10.4, 0], [29.8, 10.4, 0], [30, 14.4, 0], [27.2, -8.4, 0], [26.6, 18.6, 0], [29.8, -19.2, 0.4], [22.4, 19.4, 0]] as const) b.spawn(team, s * x, z, yaw + s * turn)
  b.spawn(2, s * 20.2, -21, s * 2.8); b.spawn(2, s * 20.6, 18, yaw)
}
// In Search and Destroy the attackers come from the north-west: as far from the warehouse as from the quay. The defenders wait between the two.
for (const [x, z, turn] of [[-29.8, -13.8, -0.4], [-30.2, -10.4, 0], [-27.2, -8.4, 0], [-29.8, -19.2, -0.4]] as const) b.spawn(0, x, z, turn - Math.PI / 2, 0, 6)
for (const [x, z] of [[29.9, 11.4], [28.4, 13.4], [29.2, 15.4], [27, 16.8]] as const) b.spawn(1, x, z, Math.PI / 2, 0, 6)
b.spawn(2, -5.2, 21.4, 0)
returns(b, 'drydock'); calls(b, 'drydock')
// Every hill is a run from the last: south, north, west, east, middle. The two in the yards mirror each other.
b.spot(2, 0, [-0.8, 0, 14.2], [5, 3, 3]).spot(2, 0, [0, 0, -14.6], [5.4, 3, 2]).spot(2, 0, [-13.1, 0, -2.4], [2.3, 2.6, 3.2]).spot(2, 0, [13.1, 0, -2.4], [2.3, 2.6, 3.2]).spot(2, 0, [0, 0, -1.2], [4.2, 2.6, 2.7])
b.spot(3, 0, [6.2, 0, 14.4], [2.6, 2.4, 2]).spot(3, 1, [21.6, 0, -18.4], [3.4, 2.4, 2.2])
b.spot(9, 0, [-1, 0, 14.6], [4.2, 3, 3.4]).spot(9, 1, [13.1, 0, -2.4], [2.3, 2.6, 3.4])
b.spot(5, 2, [0, 1, 0])

lids(b, 'drydock')
/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const drydock: GameMap = {
  id: 'drydock', name: 'Drydock', place: 'Harrow Bay', sky: 'dusk',
  sun: [-0.62, 0.45, 0.55], sunColor: [6.6, 4.4, 2.6], skyPower: 2.5, haze: 0xc9a78c, hazeFar: 850, exposure: 0.87,
  air: { mist: 0.0004, ground: 6, floor: -2, shafts: 0.5, lamps: 0.35 }, grade: { gain: [0.98, 1.05, 0.95] },
  bounds: [-34, -24, 34, 24], water: -1.7, sea: { kind: 'harbour' },
  zones: ['Warehouse', 'Bridge', 'West yard', 'East yard', 'Middle'], sites: ['Warehouse', 'East quay'], points: ['Warehouse', 'East yard'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life,
}
