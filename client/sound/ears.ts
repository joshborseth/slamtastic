/** Where a sound comes from, made plain. The two ears tell left from right by themselves. In front or behind, and on which floor, they only tell from the colour of a sound,
 *  and what a browser gives for that is weak: so it is laid on thicker here, always in the same way, for a player learns it without noticing. */
import { ramp } from '../sums.ts'
import type { At } from './space.ts'

/** Eyes are this far above the feet, and a storey begins with this much between two pairs of feet. A jump or a crouch is less. */
const EYES = 1.66, STOREY = [1.5, 2.7] as const
export type Bend = {
  /** How high to place it. */
  y: number
  /** How much of its chest and of its edge is added or taken away, in dB. */
  body: number; air: number
}
/** `look` is which way we look, `feet` whether it comes from the ground somebody stands on. */
export function bend(ear: At, look: At, at: At, feet: boolean): Bend {
  const x = at.x - ear.x, z = at.z - ear.z, flat = Math.hypot(x, z), far = Math.hypot(look.x, look.z) || 1, up = at.y - ear.y + (feet ? EYES : 0)
  const other = Math.sign(up) * ramp(Math.abs(up), ...STOREY), near = 1 - 0.4 * ramp(flat, 14, 36), k = other * near
  // Right above or below there is no front. A step or two away it begins.
  const ahead = (x * look.x + z * look.z) / (far * (flat || 1)), much = ramp(flat, 0.6, 2.5) * (1 - 0.5 * Math.abs(k)), front = ramp(ahead, 0.05, 0.8) * much, back = ramp(-ahead, 0.05, 0.8) * much
  return {
    // Feet on our own floor sound level with the ears. Those on another are put further up or down than they are.
    y: feet ? ear.y + other * (Math.abs(up) + 0.35 * flat) : at.y,
    // Overhead: a heel on boards, thin and sharp. Below: a thud through the floor, with nothing sharp left. Behind: the shadow of our own ears, which face the front.
    body: k > 0 ? -9 * k : -7 * k, air: (k > 0 ? 6 : 13) * k + 2.5 * front - 8.5 * back,
  }
}
