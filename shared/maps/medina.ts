/** Medina: an old desert town by the sea that two armies want. Four ways across: the seafront, the market and the square, the embassy, and the alley behind it. */
import { fitted, snug, type GameMap } from '../map.ts'
import { lids } from './lids.ts'
import { camps } from './medina.camps.ts'
import { medinaCalls } from './medina.calls.ts'
import fits from './medina.fits.json'
import cuts from './medina.snug.json'
import { goods } from './medina.goods.ts'
import { EDGE } from './medina.kit.ts'
import pieces from './medina.pieces.json'
import { places } from './medina.places.ts'
import { plants } from './medina.plants.ts'
import { walls } from './medina.walls.ts'

const b = walls()
places(b)
// The houses built from the lines above, then all that was carried into them.
for (const p of pieces) b.thing(p.name, p.at[0], p.at[1], p.at[2], 0, { baked: true })
goods(b); camps(b); plants(b); medinaCalls(b)
// Nobody leaves, and nobody walks on top of the walls and roofs that lead nowhere.
for (const s of [-1, 1]) {
  const over = (a: number, z0: number, c: number, z1: number, y: number) => b.clip(Math.min(s * a, s * c), y, z0, Math.max(s * a, s * c), 24, z1)
  over(25, -15.2, 25.6, 21, 5.2); over(9, -6, 25, 4.1, 5.4); over(2.6, -14, 8.6, -6, 7.4); over(14, 7.4, 21, 14, 5.4); over(0, 9.3, 9, 18, 9.4); over(29, -12.6, 35, -7.4, 5.4); over(29, 3, 35, 7.2, 5.4)
}
b.clip(-2.6, 7.4, -14, 2.6, 24, -6)
// A railing on the sea wall shows where the way ends.
for (let i = 0; i < 32; i++) b.thing('railing', (i - 15.5) * (70 / 32), 1.05, -21.13, 0, { stretch: [1.042, 1, 1] })
b.clip(-EDGE, 1.05, -21.8, EDGE, 24, -21); b.clip(-36, 6.4, 21, 36, 24, 22); for (const s of [-1, 1]) b.clip(Math.min(s * EDGE, s * 36), 6.4, -22, Math.max(s * EDGE, s * 36), 24, 22)

lids(b, 'medina')
/** What stops bullets where shutters, pots and timber are drawn, from tools/fit.ts. It counts the solids that have moved since: then run that tool again. */
export const astray = fitted(b.solids, fits) + snug(b.solids, cuts)

export const medina: GameMap = {
  id: 'medina', name: 'Medina', place: 'Port Sahar', sky: 'gold',
  sun: [-0.62, 0.42, -0.66], sunColor: [7.2, 4.9, 2.7], skyPower: 1.9, haze: 0xd9b48c, hazeFar: 900, exposure: 0.6, grade: { contrast: 1.05, saturation: 1.06 },
  bounds: [-35, -21, 35, 21], water: -2.4, sea: { kind: 'lagoon' },
  zones: ['Fountain', 'East market', 'Embassy', 'West market', 'Checkpoint'], sites: ['Bakery', 'Embassy'], points: ['Fountain', 'Bakery'],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, calls: b.calls,
  ground: b.ground, cloths: b.cloths, decals: b.decals, plants: b.plants, life: b.life,
}
