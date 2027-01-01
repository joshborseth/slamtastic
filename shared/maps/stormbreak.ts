/** Stormbreak: an old sea fort on a tropical island that an army has moved into. Three lanes: the shore, the yard, the ramparts. */
import { fitted, snug, type GameMap } from '../map.ts'
import { calls } from './calls.ts'
import { lids } from './lids.ts'
import { Kit } from './stormbreak.kit.ts'
import { cover, places } from './stormbreak.cover.ts'
import { dress } from './stormbreak.dress.ts'
import { ends } from './stormbreak.ends.ts'
import { fort } from './stormbreak.fort.ts'
import { goods } from './stormbreak.goods.ts'
import { land } from './stormbreak.land.ts'
import { shore } from './stormbreak.shore.ts'
import fits from './stormbreak.fits.json'
import cuts from './stormbreak.snug.json'
import pieces from './stormbreak.pieces.json'

const b = new Kit()
b.ground = land()
fort(b); shore(b); ends(b); cover(b); places(b)
// The stonework and timber built from the lines above.
for (const p of pieces) b.thing(p.name, p.at[0], p.at[1], p.at[2], 0, { baked: true })
goods(b); dress(b); calls(b, 'stormbreak')
b.alive('gulls', -10, 24, -34, { r: 26, many: 9 }).alive('gulls', 2, 27, 18, { r: 14, many: 6 })
lids(b, 'stormbreak')
/** What stops bullets where rock, timber and posts are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)
/** What tools/props/stormbreak.py builds. */
export const art = b.art

export const stormbreak: GameMap = {
  id: 'stormbreak', name: 'Stormbreak', place: 'Corsair Reef', sky: 'noon',
  sun: [-0.46, 0.5, -0.69], sunColor: [6.8, 5.2, 3.3], skyPower: 1.9, haze: 0x9fc4d8, hazeFar: 1400, exposure: 0.55, grade: { contrast: 1.06, saturation: 1.06 },
  bounds: [-33, -23.4, 33, 23], water: 0, sea: { kind: 'lagoon' },
  zones: ['Chapel', 'Wreck', 'Arches', 'Market', 'Lighthouse'], sites: ['Lighthouse', 'Wreck'], points: ['Battery', 'Market'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls,
  ground: b.ground, cloths: b.cloths, decals: b.decals, plants: b.plants, life: b.life,
}
