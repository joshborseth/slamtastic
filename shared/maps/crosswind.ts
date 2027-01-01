/** Crosswind, an airfield in the valley of the Range: a long open runway for long guns, a plane to run through, a hangar for short ones. It is the largest map and the same on both sides. */
import { Builder, fitted, snug, type GameMap } from '../map.ts'
import { calls } from './crosswind.calls.ts'
import { dress } from './crosswind.dress.ts'
import { field, half } from './crosswind.field.ts'
import fits from './crosswind.fits.json'
import cuts from './crosswind.snug.json'
import { Side } from './crosswind.kit.ts'
import { lids } from './lids.ts'

const b = new Builder(), sides = [new Side(b, -1), new Side(b, 1)]
field(b); for (const h of sides) half(h)
dress(b); calls(b)

for (const s of [-1, 1]) {
  const team = s < 0 ? 0 : 1, yaw = s * Math.PI / 2
  // Everybody comes in with an arm's length of room and a clear look ahead: x, z, how far they turn from straight ahead.
  for (const [u, z, turn] of [[39.4, -19.5, -0.5], [39.8, -15, -0.6], [39.4, -11.4, 0], [39.8, -5, 0.6], [39.8, 1.4, -0.7], [39.4, 8, 0], [39.6, 14, -0.4], [39.4, 18.4, 0]] as const) b.spawn(team, s * u, z, yaw + s * turn)
  // Whoever has to plant begins a few steps further in.
  for (const [u, z, turn] of team ? [[39.4, -11, 0], [39.8, -6.4, 0.6], [39.8, 3, -0.6], [39.4, 7.6, 0]] as const : [[31.2, 0, 0], [31.2, 2.2, 0], [31.2, 4.4, 0], [31.2, 6.6, 0]] as const) b.spawn(team, s * u, z, yaw + s * turn, 0, 6)
  b.spawn(2, s * 30.6, -17.6, yaw); b.spawn(2, s * 30.6, 23.8, yaw)
  // Further in, seen by next to nothing of the far side: where a side that has pushed forward comes back in Team Deathmatch.
  for (const [u, z, turn] of [[30.8, -10.6, 0], [31, 2, 0.4], [30.9, 11.6, 0.4], [30.8, 18.6, 0], [26, 24.6, 0], [35.8, -25, 0], [25, 11.4, 0]] as const) b.spawn(team, s * u, z, yaw + s * turn, 0.02, 8)
  b.spot(4, team, [s * 23.8, 0, 3.6], [1.9, 2.4, 1.6])
}
// Every hill is a run from the last: hangar, runway, one yard, the other, the plane.
b.spot(2, 0, [0, 0, 16.4], [5.4, 3, 3.6]).spot(2, 0, [0, 0, -18], [6, 3, 3]).spot(2, 0, [-21.6, 0, 16.6], [3.6, 3, 3.6]).spot(2, 0, [21.6, 0, 16.6], [3.6, 3, 3.6]).spot(2, 0, [0, 0.4, -2.6], [4.6, 3, 4.4])
b.spot(3, 0, [4.2, 0, 16], [2.6, 2.6, 2.4]).spot(3, 1, [8.8, 0, -20.4], [2.7, 2.6, 2.6])
b.spot(9, 0, [2, 0, 16.4], [4.6, 3, 3.6]).spot(9, 1, [3, 0, -17.8], [5, 3, 3.2])
b.spot(5, 2, [0, 2, -2])

lids(b, 'crosswind')
/** What stops bullets where the plane, trucks and posts are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const crosswind: GameMap = {
  id: 'crosswind', name: 'Crosswind', place: 'Alder Airfield', sky: 'noon',
  sun: [-0.36, 0.52, -0.56], sunColor: [6.8, 5.6, 4.1], skyPower: 1.9, haze: 0xa6c3d4, hazeFar: 3000, exposure: 0.56,
  air: { mist: 0.0016, ground: 5, floor: 0, shafts: 0.8, lamps: 0.3 }, grade: { contrast: 1.1, saturation: 1.1 },
  bounds: [-43, -28, 43, 27.5],
  zones: ['Hangar', 'Runway', 'West yard', 'East yard', 'Plane'], sites: ['Hangar', 'Runway'], points: ['Hangar', 'Runway'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life, ground: b.ground,
}
