/** Stormbreak at the blue hour: the storm the place is named for is here. Rain on the stones, every lantern lit, the lighthouse turning. */
import { Builder, type GameMap, type Light, type V3 } from '../map.ts'
import { DECK, YARD } from './stormbreak.land.ts'
import { stormbreak } from './stormbreak.ts'

const b = new Builder(), COLD: V3 = [7, 9, 11.5], FLAME: V3 = [4, 3, 1.8]
/** Flames that were lost in the sun count now: whiter where they are strong, gold at the edge of their pools. */
const lit = (l: Light): Light => ({ ...l, color: FLAME.map(v => (v / FLAME[0]) * Math.min(4.2, l.color[0] * 0.9)) as V3, reach: l.reach + 1.5, halo: (l.halo ?? 0.5) * 1.6 })
// The army's own light, white and cold: over each spawn, at the searchlights.
for (const s of [-1, 1]) b.light(s * 28.6, 7.2, 3.6, COLD, 17, false, 1.6)
b.light(-16.6, 7.3, -12.4, [14, 17, 20], 17, false, 2.2); b.light(16.3, 7.3, -11.4, [14, 17, 20], 17, false, 2.2)
b.light(4.6, 4.2, -17.4, FLAME, 11, false, 0.6); b.light(-14.4, 5, -20, FLAME, 11, false, 0.6); b.light(9.5, YARD + 3.6, 2, FLAME, 11, false, 0.6); b.light(-12, DECK + 3, 15, FLAME, 11, false, 0.6)
// The lighthouse turns over the bay, and the searchlights comb the rain over the wreck.
const LENS: V3 = [0.8, 24.4, 17.6]
b.light(...LENS, [16, 14, 10], 30, false, 5)
// The beams leave the middle of the glass (`lighthouse` in tools/props/stormbreak.py), not the roof above it.
for (const s of [-1, 1]) b.alive('beam', LENS[0], 22.3, LENS[2], { to: [s, -0.03, 0], h: 130, r: 13, every: 14, tint: 0xcdb996 })
b.alive('beam', -17.2, 7.1, -11.4, { to: [0.5, 0.17, -0.86], h: 85, r: 7, tint: 0xcfe4ff }).alive('beam', 16.7, 7.1, -10.4, { to: [-0.43, 0.2, -0.9], h: 85, r: 7, tint: 0xcfe4ff })

export const stormbreakNight: GameMap = {
  ...stormbreak, id: 'stormbreak_night', of: 'stormbreak', place: 'Corsair Reef, storm at dusk', sky: 'storm', storm: true, weather: 'rain',
  sunColor: [0.8, 1.05, 1.85], skyPower: 1.45, haze: 0x22394f, hazeFar: 230, exposure: 0.52, grade: { contrast: 1.05, saturation: 1.02, shade: 0x204450, light: 0xfff0e0 },
  air: { mist: 0.005, ground: 7, floor: 0, shafts: 0.6, lamps: 0.5 }, sea: { kind: 'lagoon', waves: 1.7 },
  lights: [...stormbreak.lights.map(lit), ...b.lights], life: [...stormbreak.life!.filter(l => l.kind !== 'gulls'), ...b.life],
}
