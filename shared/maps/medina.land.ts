/** The lie of the land: a town on a slope between the sea and the desert. */
import type { Ground } from '../map.ts'
import { Builder } from '../map.ts'
import { rise } from './medina.kit.ts'

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Height of the ground at a place. */
export function height(x: number, z: number) {
  const out = Math.max(Math.abs(x) - 36, z - 22, 0)
  // Behind the sea wall lie rocks and then deep water.
  if (z < -21.3) return -1.6 - ease(-21.3, -30, z) * 4
  return rise(z) + ease(2, 40, out) * 9
}
export const land = (): Ground => new Builder().land(-80, -60, 80, 80, 1, ['flags', 'flags', 'flags', 'dunes'], height, (x, z) => Math.abs(x) > 36 || z > 22 ? [0, 0, 0, 1] : [1, 0, 0, 0]).ground!
