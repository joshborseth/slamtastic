/** What the left hand does with each piece of equipment. The rules let go of a thing long before the arm comes to rest, so what tells them apart is where the hand comes from and how it follows through.
 *  Told in front of the eye, x to the right, y up, z behind. None of it crosses the middle of the picture. */
import * as L from '../../../shared/layout.ts'
import { clamp, mix, ramp } from '../../sums.ts'
import type { Pose, Reach } from './places.ts'

export type Item = 'frag' | 'semtex' | 'stun' | 'smoke' | 'stim'
/** By what the rules call them. */
export const LETHALS: Record<number, Item> = { [L.FRAG]: 'frag', [L.SEMTEX]: 'semtex' }, TACTICALS: Record<number, Item> = { [L.STUN]: 'stun', [L.SMOKE]: 'smoke', [L.STIM]: 'stim' }
type N3 = readonly [number, number, number]
/** When, the wrist, where the fingers and the back of the hand point, and how the forearm comes in. */
type Key = readonly [when: number, wrist: N3, fingers: N3, back: N3, fore: N3]
/** How long a throw and a needle take, when the thing leaves the hand, and when the needle is in, as parts of the move. */
export const LEAVES = 1 - L.OPEN / L.THROW, PRICK = 1 - L.IN / L.NEEDLE
/** How it lies in the closed hand: along the fingers, out of the palm, to the thumb, and turned around the way the fingers go. `shut` is the hand around it. */
type Lies = { at: N3; turn: N3; shut: Pose }
type Way = { lies: Lies; /** Where it waits while it is held, and what the hand does to get there. */ hold?: Key; pull?: readonly Key[]; way: readonly Key[] }
export const ITEMS: Record<Item, Way> = {
  // The ring is hooked on the gun hand's thumb and stays there. Then up in an arc and off the fingertips.
  frag: {
    lies: { at: [0.078, 0.036, 0.004], turn: [0, 0, -Math.PI / 2], shut: 'handle' },
    pull: [[0, [0.0, -0.235, -0.4], [0.75, 0.25, -0.6], [-0.35, -0.5, -0.8], [0.55, 0.5, -0.7]], [0.07, [0.005, -0.205, -0.42], [0.75, 0.3, -0.6], [-0.35, -0.5, -0.8], [0.55, 0.5, -0.7]], [0.24, [-0.2, -0.165, -0.45], [0.12, 0.8, -0.6], [-0.3, -0.55, -0.78], [0.2, 0.62, -0.75]]],
    hold: [0, [-0.2, -0.165, -0.45], [0.12, 0.8, -0.6], [-0.3, -0.55, -0.78], [0.2, 0.62, -0.75]],
    way: [[0, [-0.235, -0.15, -0.36], [0.05, 0.98, 0.1], [-0.2, 0.05, 1], [0.12, 0.8, -0.6]], [0.15, [-0.175, -0.02, -0.52], [0.12, 0.86, -0.5], [-0.12, 0.5, 0.86], [0.12, 0.7, -0.7]], [0.3, [-0.135, 0.0, -0.64], [0.16, 0.3, -0.94], [-0.1, 0.94, 0.3], [0.1, 0.5, -0.86]], [0.48, [-0.14, -0.15, -0.6], [0.2, -0.45, -0.87], [0, 0.87, -0.45], [0.14, 0.4, -0.9]], [0.68, [-0.17, -0.38, -0.42], [0.2, -0.5, -0.86], [0, 0.86, -0.5], [0.2, 0.5, -0.8]]],
  },
  // From beside the head, hard and flat.
  semtex: {
    lies: { at: [0.092, 0.05, 0.004], turn: [0, 0, 0], shut: 'hold' },
    hold: [0, [-0.255, -0.085, -0.37], [0.08, 0.97, 0.25], [-0.3, -0.2, 0.92], [0.05, 0.85, -0.5]],
    way: [[0, [-0.27, -0.06, -0.31], [0.05, 0.85, 0.5], [-0.3, -0.45, 0.85], [0.0, 0.85, -0.5]], [0.13, [-0.185, -0.03, -0.52], [0.2, 0.55, -0.8], [-0.2, 0.8, 0.55], [0.14, 0.5, -0.86]], [0.24, [-0.115, -0.13, -0.63], [0.34, -0.35, -0.87], [-0.1, 0.92, -0.35], [0.24, 0.12, -0.95]], [0.42, [-0.1, -0.29, -0.52], [0.45, -0.65, -0.6], [0.1, 0.7, -0.7], [0.4, 0.05, -0.9]], [0.62, [-0.12, -0.42, -0.4], [0.45, -0.65, -0.6], [0.1, 0.7, -0.7], [0.4, 0.3, -0.85]]],
  },
  // From the side, out of the wrist, low along the ground.
  stun: {
    lies: { at: [0.078, 0.04, 0], turn: [0, 0, -Math.PI / 2], shut: 'handle' },
    way: [[0, [-0.33, -0.2, -0.36], [-0.3, 0.25, -0.92], [-0.95, 0.1, 0.3], [0.05, 0.35, -0.93]], [0.14, [-0.205, -0.125, -0.52], [0.5, 0.15, -0.85], [-0.85, 0.2, -0.5], [0.2, 0.4, -0.9]], [0.26, [-0.115, -0.13, -0.56], [0.97, 0.05, -0.22], [-0.2, 0.3, -0.93], [0.4, 0.38, -0.84]], [0.42, [-0.09, -0.19, -0.5], [0.95, -0.2, 0.1], [0.05, 0.55, -0.83], [0.5, 0.4, -0.8]], [0.62, [-0.13, -0.38, -0.4], [0.8, -0.3, -0.4], [0, 0.8, -0.6], [0.4, 0.55, -0.75]]],
  },
  // Tossed from below, palm up: it is to land where one points, and no further.
  smoke: {
    lies: { at: [0.08, 0.038, 0], turn: [0, 0, -Math.PI / 2], shut: 'handle' },
    way: [[0, [-0.2, -0.24, -0.33], [0.12, 0.1, -1], [-0.25, -0.95, 0], [0.25, 0.5, -0.8]], [0.13, [-0.155, -0.12, -0.47], [0.1, 0.7, -0.7], [-0.1, -0.7, -0.7], [0.15, 0.65, -0.75]], [0.27, [-0.125, -0.04, -0.6], [0.2, 0.86, -0.45], [0.08, -0.45, -0.88], [0.12, 0.7, -0.7]], [0.42, [-0.13, -0.1, -0.54], [0.4, 0.6, -0.7], [0.25, -0.8, -0.55], [0.1, 0.72, -0.7]], [0.62, [-0.15, -0.36, -0.42], [0.4, 0.2, -0.9], [0.1, -1, -0.1], [0.3, 0.6, -0.7]]],
  },
  // A fist around it, thumb on the button: down into the other forearm, held while it empties, and off. In the middle the wrist is told from where the needle goes in.
  stim: {
    lies: { at: [0.075, 0.036, 0], turn: [0, 0, Math.PI / 2], shut: 'handle' },
    way: [[0, [-0.2, -0.26, -0.34], [0.2, 0.4, -0.9], [-0.7, -0.4, -0.6], [0.3, 0.6, -0.7]], [0.2, [-0.2, 0.05, 0.03], [0.24, 0.6, -0.76], [-0.6, -0.55, -0.6], [0.45, 0.6, -0.66]], [0.4, [-0.185, 0.07, 0.04], [0.26, 0.6, -0.75], [-0.58, -0.58, -0.6], [0.48, 0.6, -0.65]], [PRICK, [-0.088, -0.02, 0.043], [0.3, 0.5, -0.77], [-0.5, -0.62, -0.6], [0.55, 0.5, -0.65]], [0.74, [-0.088, -0.02, 0.043], [0.3, 0.5, -0.77], [-0.5, -0.62, -0.6], [0.55, 0.5, -0.65]], [0.84, [-0.17, 0.03, 0.04], [0.26, 0.5, -0.8], [-0.6, -0.5, -0.6], [0.45, 0.6, -0.65]], [1, [-0.25, -0.36, -0.36], [0.4, 0.3, -0.85], [-0.6, -0.4, -0.6], [0.3, 0.6, -0.7]]],
  },
}
const line = (a: N3, b: N3, k: number): N3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
/** The moment `t` of a list of keys, smooth from one to the next. */
function key(list: readonly Key[], t: number): Key {
  const i = Math.max(0, list.findLastIndex(k => k[0] <= t)), a = list[i], b = list[Math.min(i + 1, list.length - 1)], k = a === b ? 0 : ramp(t, a[0], b[0])
  return [t, line(a[1], b[1], k), line(a[2], b[2], k), line(a[3], b[3], k), line(a[4], b[4], k)]
}
const between = (a: Key, b: Key, k: number): Key => [0, line(a[1], b[1], k), line(a[2], b[2], k), line(a[3], b[3], k), line(a[4], b[4], k)]
/** `t` is how far through the move, below 0 before it. `held` is how much it is only held yet, for `secs` seconds: the longer a frag burns, the more the fist shakes. Says whether the thing is still in the hand.  `vein` is where a needle goes in. */
export function using(r: Reach, item: Item, t: number, held: number, secs: number, vein: { x: number; y: number; z: number }) {
  const w = ITEMS[item], wait = w.hold && held > 0 ? (w.pull && secs < 0.24 ? key(w.pull, secs) : w.hold) : null, now = key(w.way, Math.max(0, t)), [, at, f, u, fore] = wait ? between(now, wait, t < 0 ? 1 : held) : now, stim = item === 'stim'
  const burn = item === 'frag' ? held * clamp(secs / 2.5) * 0.0016 : 0, push = stim ? ramp(t, PRICK, PRICK + 0.08) * (1 - ramp(t, 0.72, 0.8)) * 0.0016 : 0, open = stim ? 0 : ramp(t, LEAVES - 0.05, LEAVES + 0.03)
  const near = stim ? ramp(t, 0, 0.2) * (1 - ramp(t, 0.84, 1)) : 0
  r.go(Math.max(held, t < 0 ? 0 : ramp(t, -0.12, 0.04) * (1 - (stim ? ramp(t, 0.84, 1) : ramp(t, 0.56, 0.86)))), at[0] + vein.x * near + Math.sin(secs * 71) * burn, at[1] + vein.y * near + Math.sin(secs * 83) * burn + Math.sin(t * 260) * push, at[2] + vein.z * near, f, u, fore, w.lies.shut, 'open', open)
  r.from.set(-0.2, -0.5, 0.02); r.body.set(-0.2, -0.5, 0.1)
  return t < 0 ? held > 0.05 : stim ? t < 0.93 : t < LEAVES
}
