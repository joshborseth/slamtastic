/** Halden, a railway station high in the mountains, on a cold clear morning. A train is stuck in the snow between its two platforms. */
import { Builder, fitted, snug, type GameMap } from '../map.ts'
import { names } from './halden.calls.ts'
import { dress, valley } from './halden.dress.ts'
import { ends } from './halden.ends.ts'
import fits from './halden.fits.json'
import cuts from './halden.snug.json'
import { Half, P } from './halden.half.ts'
import { house } from './halden.house.ts'
import { land } from './halden.land.ts'
import { rails } from './halden.rails.ts'
import { shed } from './halden.sheds.ts'
import { lids } from './lids.ts'

const b = new Builder(), station = new Half(b, 1), hotel = new Half(b, -1)
land(b)
for (const h of [station, hotel]) { rails(h); house(h); shed(h); ends(h); dress(h) }
names(b); valley(b)

for (const s of [1, -1]) {
  const team = s > 0 ? 0 : 1, yaw = s > 0 ? -Math.PI / 2 : Math.PI / 2
  // Everybody comes in with an arm's length of room and a clear look ahead: x, z, how far they turn from straight ahead.
  for (const [x, z, turn] of [[-33, -18.6, 0.4], [-33.2, -14.6, 0], [-32.6, -10.6, -0.2], [-30.4, -12.6, 0], [-33, 18.4, 0], [-33.2, 14.4, 0], [-32.4, 10.4, 0.2], [-30, 16.4, 0]] as const) b.spawn(team, s * x, s * z, yaw + turn, 0.1)
  b.spawn(2, s * -19.8, s * 14.4, yaw, 0.1); b.spawn(2, s * -19.6, s * -19.4, yaw, P)
  b.spot(4, team, [s * -30, 0, 0], [1.9, 2.4, 1.9])
}
// In Search and Destroy both sides come from the middle of their yard, with both ways open and nobody of the others in sight. With the defenders next to the cafe the attackers won only 40 to 42 rounds of 100, so 45.
for (const [x, z] of [[-26.8, -3.2], [-26.4, 1.4], [-26.8, 3.2], [-26.8, 5]] as const) b.spawn(0, x, z, -Math.PI / 2, 0.1, 6)
for (const [x, z] of [[33.2, -3.4], [33.2, -1.4], [33.2, 1.4], [33.2, 3.4]] as const) b.spawn(1, x, z, Math.PI / 2, 0.1, 6)
// From side to side and never next door: whoever loses a hill has the shorter way to the next one but one. The second hill is played more often than the last: with the hall second, which the east end likes, and the hotel last,
// that end won 83 matches of 118. The other way round, with the coach's a metre and the platforms' a foot to the west, both win the same. The platforms' weigh much: a metre there is worth 13 matches in 100.
b.spot(2, 0, [-1, 0.7, 0], [7, 3, 3.6]).spot(2, 0, [-2.5, P, 14.8], [5, 3, 4.6]).spot(2, 0, [-0.7, P, -5.6], [4.4, 3, 3.8]).spot(2, 0, [0.1, P, 5.6], [4.4, 3, 3.8]).spot(2, 0, [2.5, P, -14.8], [5, 3, 4.6])
b.spot(3, 0, [10.9, P, -16.4], [2.2, 2.6, 2]).spot(3, 1, [14.6, P, 13.2], [2.2, 2.6, 2.2])
// In Control the zones are the two big rooms, a few steps to the defenders' side. In the cafe and the cable house, next to where they come back, the attackers won only 38 rounds of 100.
b.spot(9, 0, [4.6, P, -14.8], [3.2, 3, 4.6]).spot(9, 1, [4.6, P, 14.8], [3.2, 3, 4.6])
b.spot(5, 2, [0, P + 1, 0])

lids(b, 'halden')
/** What stops bullets where trains, roofs and rocks are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const halden: GameMap = {
  id: 'halden', name: 'Halden', place: 'Corvin Pass', sky: 'dawn',
  sun: [0.62, 0.42, 0.5], sunColor: [6.6, 5.2, 3.7], skyPower: 2, haze: 0xb9cbe0, hazeFar: 900, exposure: 0.8,
  weather: 'frost', air: { mist: 0.004, ground: 7, floor: 0, shafts: 1.1, lamps: 0.35 }, grade: { contrast: 1.08, saturation: 1.08, shade: 0x2a4a7a, light: 0xffead0 },
  bounds: [-35, -21, 35, 21], deck: P,
  zones: ['Coach', 'Hotel', 'Platform 1', 'Platform 2', 'Hall'], sites: ['Cafe', 'Cable house'], points: ['Hall', 'Hotel'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life, ground: b.ground,
}
