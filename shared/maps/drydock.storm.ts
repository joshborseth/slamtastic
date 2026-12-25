/** Drydock an hour later: the front has come in from the sea, every lamp is on and the rain stands in their light. */
import { Builder, type GameMap } from '../map.ts'
import { drydock } from './drydock.ts'

const b = new Builder(), SODIUM = [19, 10.5, 4] as const, WHITE = [17, 19, 21] as const
b.thing('shiplights', 0, 0, 0)
// It does not rain into the warehouse: somebody has glazed the two skylights.
for (const z of [13.3, 19.4]) b.thing('panes', 0, 7.16, z)
for (const s of [-1, 1]) {
  // Every lamp stands where its model shines: posts on the quay, the towers' eight beams, two under each crane, windows, doors.
  const side = s < 0 ? 2.4 : -2.4
  b.light(s * 10.6 + Math.sin(side) * 0.98, 4.4, -11.7 + Math.cos(side) * 0.98, [...SODIUM], 17, false, 1.3); b.light(s * 28.4, 4.4, -20.2, [...SODIUM], 17, false, 1.3)
  b.light(s * 31 - s * 0.9, 13.9, 21, [70, 74, 80], 60, false, 3)
  for (const x of [-3, 3]) b.light(s * 22.2 + x, 7.2, -13.5, [...WHITE], 17, false, 1.1)
  for (const z of [-12, 13.6]) b.light(s * 30.4, 1.9, z, [8, 5.6, 2.8], 8, false, 0.6)
  b.light(s * 7.8, 3.2, 8.8, [10, 6.6, 3.2], 10, false, 0.8); b.light(s * 15.9, 3.4, 14.8, [9, 6, 3], 10, false, 0.8); b.light(s * 31, 1.4, 16.2, [1.4, 5.4, 6.4], 5, false, 0.4)
  // Each side's tunnel in its colour.
  b.light(s * 24.2, 2.1, 1.8, s < 0 ? [1.5, 3.6, 6.4] : [6.6, 3.4, 1.7], 8, false, 0.6)
}
for (const x of [-17, -7, 3, 13]) b.light(x, 5.7, -23.2, [9, 10.5, 12], 13, false, 0.5)
b.light(0, 3.6, -15.3, [5, 9, 9.5], 9, false, 0.4); b.light(11.4, 13, -22, [20, 20, 20], 26, false)

export const drydockStorm: GameMap = {
  ...drydock, id: 'drydock_storm', of: 'drydock', place: 'Harrow Bay, storm front', sky: 'storm', storm: true, weather: 'rain',
  sunColor: [2.1, 1.35, 1], skyPower: 2.7, haze: 0x35515a, hazeFar: 260, exposure: 0.88,
  air: { mist: 0.004, ground: 8, floor: -2, shafts: 0.6, lamps: 0.4 }, grade: { gain: [1.08, 1, 0.86], saturation: 0.92, shade: 0x1c3a48 }, sea: { kind: 'harbour', waves: 1.6 },
  props: [...drydock.props, ...b.props], lights: [...drydock.lights, ...b.lights], life: drydock.life!.filter(l => l.kind !== 'gulls'),
}
