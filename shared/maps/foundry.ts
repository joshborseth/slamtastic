/** An old ironworks on a cold bright morning: a furnace that still runs in a hall that falls apart, an alley behind it with a railway, and a yard with a loading dock. */
import { Builder, fitted, snug, type GameMap } from '../map.ts'
import { calls } from './calls.ts'
import { dress } from './foundry.dress.ts'
import { hall } from './foundry.hall.ts'
import { valley } from './foundry.valley.ts'
import { works } from './foundry.works.ts'
import { lids } from './lids.ts'
import { returns } from './returns.ts'
import fits from './foundry.fits.json'
import cuts from './foundry.snug.json'

const b = new Builder()
hall(b); works(b); valley(b); dress(b)

// Nobody leaves.
b.clip(-34, 8.8, -21, 34, 20, -20); b.clip(-34, 8.8, 20, 34, 20, 21); b.clip(-34, 8.8, -21, -33, 20, 21); b.clip(33, 8.8, -21, 34, 20, 21); b.clip(-34, 16, -21, 34, 20, 21)

for (const s of [-1, 1]) {
  const team = s < 0 ? 0 : 1, yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2
  // Everybody comes in with an arm's length of room and a clear look ahead: x, z, how far they turn from straight ahead.
  for (const [x, z, turn] of [[31.2, -10, 0.8], [31, -6, 0], [29.6, 0.6, 0.8], [31, 8.4, 0], [30, 14.6, 0], [27, 14.6, 0], [27.4, -14.8, 0], [28.4, 5, 0]] as const) b.spawn(team, s * x, z, yaw + s * turn)
  b.spawn(2, s * 17.8, -17, yaw); b.spawn(2, s * 12.4, 15.2, yaw)
  for (const [x, z, turn] of [[31, -3, 0], [29.6, 0.6, 0.8], [29.2, 2.8, 0.4], [29, 6, 0]] as const) b.spawn(team, s * x, z, yaw + s * turn, 0, 6)
  // Clear of the lamp post on the quay, which stood in the goal.
  b.spot(4, team, [s * 20.6, 0, -8.8], [1.9, 2.4, 1.6])
}
b.spawn(2, 2.6, -10.4, -0.8); b.spawn(2, 0, 11.4, Math.PI)
returns(b, 'foundry'); calls(b, 'foundry')
// Every hill is a run from the last: south, north, west, east, middle. The two outside the hall's corners mirror each other.
b.spot(2, 0, [0, 1.3, 17.4], [4.6, 3, 2.2]).spot(2, 0, [-0.6, 0, -15], [5, 3, 1.9]).spot(2, 0, [-11.7, 0, 11.3], [2.6, 2.6, 2.7]).spot(2, 0, [11.45, 0, -11.1], [2.6, 2.6, 2.4]).spot(2, 0, [-0.2, 0, 4.6], [5, 3, 2.8])
// Furnace is a little nearer to the defenders, Dock as far for both: when both lay further east, attackers won 29 of 100 rounds.
b.spot(3, 0, [5, 0, 4.2], [2.6, 2.6, 1.9]).spot(3, 1, [0.4, 1.3, 17.6], [2.6, 2.4, 1.9])
b.spot(9, 0, [11.6, 0, -11], [2.6, 2.8, 2.4]).spot(9, 1, [4.6, 1.3, 17.4], [3, 2.8, 2.2])
b.spot(5, 2, [0, 1, 4.6])

lids(b, 'foundry')
/** What stops bullets where pipes, posts and trucks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const foundry: GameMap = {
  id: 'foundry', name: 'Foundry', place: 'Calder Valley', sky: 'noon',
  sun: [0.52, 0.6, 0.42], sunColor: [6.4, 5.5, 4.3], skyPower: 1.7, haze: 0x9fb8c4, hazeFar: 900, exposure: 0.84,
  air: { mist: 0.001, ground: 7, floor: 0, shafts: 0.6, lamps: 0.4 }, grade: { contrast: 1.08, saturation: 1.05 },
  bounds: [-34, -21, 34, 21],
  zones: ['Dock', 'Alley', 'West yard', 'East pipes', 'Furnace'], sites: ['Furnace', 'Dock'], points: ['East pipes', 'Dock'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life,
}
