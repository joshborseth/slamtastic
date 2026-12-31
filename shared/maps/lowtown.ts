/** A night market under an elevated railway, in the rain: an arcade, a laundrette and a noodle bar in the north, a parking deck in the south. */
import { Builder, fitted, snug, type GameMap } from '../map.ts'
import { calls } from './calls.ts'
import { lids } from './lids.ts'
import { deck } from './lowtown.deck.ts'
import { city, life, lights, streets } from './lowtown.dress.ts'
import { ends, places } from './lowtown.ends.ts'
import fits from './lowtown.fits.json'
import cuts from './lowtown.snug.json'
import { market } from './lowtown.market.ts'
import { north } from './lowtown.north.ts'
import { wear } from './lowtown.wear.ts'

const b = new Builder()
b.box('asphalt', -36, -1, -23, 36, 0, 22, { hidden: true })
streets(b); north(b); market(b); deck(b); ends(b); places(b); lights(b); city(b); life(b); wear(b); calls(b, 'lowtown')
// Nobody leaves.
b.clip(-36, 9, -23, 36, 20, -22); b.clip(-36, 6.2, 21, 36, 20, 22); b.clip(-36, 7.6, -23, -35, 20, 22); b.clip(35, 7.6, -23, 36, 20, 22); b.clip(-36, 13, -23, 36, 20, 22)

lids(b, 'lowtown')
/** What stops bullets where stalls, cars and machines are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const lowtown: GameMap = {
  id: 'lowtown', name: 'Lowtown', place: 'Marrow Street', sky: 'night', weather: 'rain',
  sun: [-0.4, 0.7, 0.5], sunColor: [0.5, 0.6, 0.95], skyPower: 2, haze: 0x2a2f4e, hazeFar: 420, exposure: 0.88,
  air: { mist: 0.004, ground: 9, floor: 0, shafts: 0.2, lamps: 0.4 }, grade: { contrast: 1.04, saturation: 1.08 },
  bounds: [-35, -22, 35, 21],
  zones: ['Market', 'Loading yard', 'Top deck', 'Laundrette', 'Arcade'], sites: ['Arcade', 'Top deck'], points: ['Noodles', 'Top deck'], calls: b.calls,
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life,
}
