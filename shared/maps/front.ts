/** The gun room of a fort above the sea, at sunset: the place behind the menus. Nobody plays here, so it has no solids and the rules never see it. */
import { Builder, type GameMap } from '../map.ts'

const b = new Builder(), flame = (x: number, y: number, z: number, k = 1, reach = 12) => b.light(x, y, z, [7 * k, 4.7 * k, 2.8 * k], reach, false)
b.thing('front_room', 0, 0, 0, 0, { baked: true })

// Left: guns against the wall in its recess, sandbags by the arch.
b.thing('front_rack', -4.33, 0, -1.45)
b.thing('front_bags', -2.6, 0, -3.55, 0.12)
b.thing('front_crate', -3.0, 0, 1.75, 1.52).thing('front_crate', -3.06, 0.464, 1.62, 1.68)
b.thing('front_lantern', -2.98, 0.93, 1.36, 0.5); flame(-2.98, 1.12, 1.36, 0.55, 7)

// Right: the workbench and what goes with it.
b.thing('front_bench', 3.1, 0, 2.55)
b.thing('front_stand', 2.98, 0.904, 2.4)
b.thing('front_lamp', 3.25, 0.9, 1.66, 0.4); flame(3.3, 1.2, 1.62, 0.6, 7)
b.thing('front_tools', 3.22, 0.9, 3.42, -1.35)
b.thing('front_crate', 3.85, 0, -1.2, 1.5).thing('front_crate', 3.9, 0, -2.1, 1.62).thing('front_crate', 3.86, 0.464, -1.55, 1.57)
b.thing('front_radio', 3.72, 0.928, -1.75, -1.2)
b.thing('front_keg', 2.95, 0, -3.7).thing('front_lantern', 2.95, 0.872, -3.7, 0.9); flame(2.95, 1.06, -3.7, 0.25, 7)

// The night comes in from behind: blue against the lamps.
b.light(0.5, 3.2, 5.6, [5, 9, 14], 16, false)

// Above.
for (const x of [-2.72, 2.72]) b.thing('front_rod', x, 3.02, -4.48).cloth('banner', x, 3.02, -4.32, 0, 1.0, 2.3, 0x14508f, { second: 0xe9e3d2, emblem: 'vanguard' })
// In the right one's place hangs Redline's when both sides of a private match stand here: client/ui/stage.ts draws one of the two.
b.cloth('banner', 2.72, 3.02, -4.32, 0, 1.0, 2.3, 0xa8301c, { second: 0xe9e3d2, emblem: 'redline' })
flame(1.35, 2.75, -3.88, 0.5, 9)

// The terrace and what lies beyond it.
b.thing('front_cannon', 0.15, 0, -9.3, 0.08)
b.thing('front_keg', -3.1, 0, -9.3).thing('front_crate', 3.4, 0, -8.9, 0.2)
for (const [x, z, s] of [[-5.2, -8.9, 1.5], [4.9, -9.2, 1.7], [5.3, -6.7, 1.35]] as const) b.thing('front_pot', x, 0, z, x, { size: 2.4 }).thing('front_plant', x, 0.35, z, z, { size: s })
b.thing('front_light', 12, -9, -165, 0.35)

export const front: GameMap = {
  id: 'front', name: 'The gun room', place: 'Corsair Reef', sky: 'dusk',
  sun: [0.62, 0.25, -0.74], sunColor: [7.4, 4.5, 2.7], skyPower: 2.6, haze: 0x5f7fc0, hazeFar: 3000, exposure: 0.7,
  bounds: [-7, -11, 7, 7], water: -9, zones: [], sites: ['', ''],
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths,
  air: { shafts: 0.12 }, grade: { saturation: 1.19, contrast: 1.1, shade: 0x0d4a70, light: 0xffe2b8 },
}
