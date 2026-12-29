/** How each gun is held, how it kicks, and which moves belong to it. Lengths in metres, turns in radians, frames 30 a second. */
import { FOREGRIP, GRIP, partOf, QUICKDRAW, SIGHT } from '../../../shared/kits.ts'
import type { SetName, Spot } from './moves.ts'

export type N3 = readonly [number, number, number]
/** Where a hand belongs during a move, by frame. Between two places it goes over smoothly. */
type Path = readonly (readonly [number, Spot])[]
const away = (from: number, a: number, b: number, back: number, to: Spot, home: Spot = 'fore'): Path => [[from, home], [a, to], [b, to], [back, home]]
/** Hands that leave their places, by set and move. Everything else stays on the grip and the fore end. */
export const PATHS: Partial<Record<SetName, Record<string, { L?: Path; R?: Path }>>> = {
  carbine: { reload: { L: away(0, 8, 40, 54, 'well') }, empty: { L: [...away(0, 9, 38, 44, 'well').slice(0, 3), [45, 'bolt'], [57, 'bolt'], [65, 'fore']] }, raise: { L: away(3, 13, 26, 34, 'bolt') } },
  rifle: { reload: { L: away(0, 9, 43, 53, 'well') }, empty: { L: [[0, 'fore'], [9, 'well'], [43, 'well'], [57, 'bolt'], [74, 'bolt'], [88, 'fore']] }, raise: { R: away(4, 14, 26, 36, 'bolt', 'grip') } },
  smg: { reload: { L: away(0, 9, 40, 52, 'well') }, empty: { L: [[0, 'fore'], [9, 'well'], [40, 'well'], [51, 'bolt'], [63, 'bolt'], [70, 'fore']] }, raise: { L: away(6, 16, 31, 39, 'bolt') } },
  smg2: { reload: { L: away(0, 9, 36, 47, 'well') }, empty: { L: [[0, 'fore'], [9, 'well'], [36, 'well'], [47, 'bolt'], [59, 'bolt'], [70, 'fore']] }, raise: { L: away(0, 4, 20, 34, 'bolt') } },
  sniper: { reload: { L: away(0, 9, 36, 47, 'well') }, raise: { R: away(4, 14, 30, 40, 'bolt', 'grip') }, bolt: { R: [[1, 'grip'], [9, 'knob'], [10, 'knob'], [13, 'bolt'], [26, 'bolt'], [29, 'knob'], [30, 'knob'], [37, 'grip']] } },
  pistol: { reload: { L: away(0, 8, 38, 48, 'well') }, empty: { L: [[0, 'fore'], [9, 'well'], [40, 'well'], [51, 'bolt'], [62, 'bolt'], [70, 'fore']] } },
  shotgun: { shell: { L: away(2, 11, 25, 38, 'well') } },
  lmg: { reload: { L: away(34, 46, 140, 160, 'well'), R: [[2, 'grip'], [11, 'bolt'], [24, 'bolt'], [34, 'grip']] } },
}
/** The sniper's bolt is turned up before it is pulled: when, by frame, how much of its way that is, and how far below its place the hand starts. */
export const TURN = { move: 'bolt', up: [10, 13], down: [26, 29], part: 0.3, drop: [0.006, -0.0935, -0.004] as N3 }
/** A loose shell is in the hand between these frames, and at the port at the last one. */
export const SHELL = { move: 'shell', from: 14, to: 23 }
/** One step of an act: at this part of its time, this frame of this move. `smg2/empty` is a move of another set. */
export type Cut = readonly [number, string, number]
/** A shot from the hip, at its most: metres back, radians up, sideways and over. Which side it goes to is for the rules to say. It is home after `home` seconds, before the next one can go.
 *  `push` is what the shoulder gives, in metres: slower, and a burst holds it there. `calm` is how much of the climb is left on the sights. */
export type Kick = { back: number; up: number; side: number; twist: number; home: number; push: number; calm: number }
/** A support hand moved and turned about the middle of its palm (as the eye sees it: metres, pitch yaw roll), and turns on the joints of its thumb. `curl` closes the first, second and third joint of its fingers, 0 is a flat hand and 1 a fist around something thick; `arm` is the way from the elbow to the wrist. */
export type Rest = { at: N3; turn: N3; arm?: N3; thumb?: readonly N3[]; curl?: N3 }
export type Hold = {
  set: SetName
  /** The gun at the hip: where its grip is seen from the eye, and its pitch, yaw and roll. */
  hip: N3; turn: N3
  /** From the eye to the sight when aiming. */
  eye: number
  /** How far the eye looks beside the sight's own middle, up or down. */
  dot?: number
  kick: Kick
  /** Corrections found by looking: right hand on the grip, left on the fore end, at the magazine, at the bolt. */
  fit?: Partial<Record<Spot, N3>>
  /** The set whose left hand suits the fore end better than the gun's own set does. */
  cup?: SetName
  /** The support hand laid otherwise than its moves have it. */
  rest?: Rest
  /** The way from the right elbow to the wrist, where its moves would lay the sleeve across the picture. */
  arm?: N3
  /** Turns on the joints of the right thumb, so that it lies along the frame and hides less. */
  thumb?: readonly N3[]
  /** `check` is a pull at the bolt to look into the chamber. */
  acts: { reload: readonly Cut[]; empty: readonly Cut[]; raise: readonly Cut[]; cycle?: readonly Cut[]; check: readonly Cut[] }
  /** How much lower it lies in a slide than others do, because its sights stand high. */
  slid?: number
  /** Where the gun is brought while it is loaded, away from the hip, so one can see what is done to it: place and turn. */
  show: readonly [N3, N3]
  /** The same while a bolt or pump is worked. */
  turned?: readonly [N3, N3]
  /** The same while it is made ready after it came up, where the hand would hide it otherwise. */
  racked?: readonly [N3, N3]
}
/** Up and to the right, so that the middle of the picture stays free: whoever loads has to see who comes. */
const LIFT: readonly [N3, N3] = [[0.04, 0.035, -0.05], [0.1, 0.02, -0.2]]
/** The muzzle to the left, so that the front of the slide is seen beside the hand that pulls it. */
export const RACKED: readonly [N3, N3] = [[-0.045, 0.05, -0.02], [0.24, 0.6, 0.3]]
export const HOLDS: Hold[] = [
  { set: 'carbine', rest: { at: [-0.01, 0, 0.004], turn: [0.2, 0.2, -0.3], arm: [0.35, 0.65, -0.7], thumb: [[-0.612, 0.243, -0.077], [0.115, -0.235, -0.014]], curl: [1.17, 1.44, 1.47] }, fit: { grip: [0, 0.018, -0.004] }, hip: [0.12, -0.155, -0.37], turn: [0.045, 0.11, -0.09], eye: 0.075, show: LIFT, kick: { back: 0.025, up: 0.042, side: 0.018, twist: 0.034, home: 0.083, push: 0.0035, calm: 0.06 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 56]], empty: [[0, 'empty', 0], [1, 'empty', 66]], raise: [[0, 'raise', 0], [1, 'raise', 34]], check: [[0, 'raise', 9], [1, 'raise', 34]] } },
  { set: 'smg', cup: 'carbine', rest: { at: [-0.012, -0.014, -0.012], turn: [0.1, 0.25, -0.42], arm: [0.15, 0.8, -0.75], thumb: [[-0.664, 0.191, -0.066], [0.079, -0.251, -0.01]], curl: [1.23, 1.68, 2.16] }, fit: { grip: [0, 0.015, -0.003] }, hip: [0.115, -0.152, -0.36], turn: [0.045, 0.11, -0.09], eye: 0.075, show: LIFT, kick: { back: 0.018, up: 0.03, side: 0.022, twist: 0.05, home: 0.067, push: 0.002, calm: 0.064 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 53]], empty: [[0, 'empty', 0], [1, 'empty', 71]], raise: [[0, 'raise', 0], [1, 'raise', 40]], check: [[0, 'raise', 13], [1, 'raise', 40]] } },
  { set: 'sniper', rest: { at: [0, 0, 0], turn: [0.1, 0.15, -0.25], arm: [0.3, 0.6, -0.75], thumb: [[-0.416, 0.257, -0.055], [0.227, -0.126, -0.014]], curl: [1.5, 0.6, 1.3] }, fit: { grip: [0, 0.026, -0.004] }, hip: [0.125, -0.165, -0.38], turn: [0.04, 0.1, -0.07], eye: 0.1, show: [[0.06, 0.055, -0.05], [0.1, 0.02, -0.2]], turned: [[0.065, 0.005, -0.05], [0.04, 0.14, 0.3]], kick: { back: 0.075, up: 0.16, side: 0.02, twist: 0.05, home: 0.42, push: 0.014, calm: 0.08 },
  acts: { reload: [[0, 'reload', 0], [0.6, 'reload', 45], [0.6, 'bolt', 3], [1, 'bolt', 36]], empty: [[0, 'reload', 0], [0.6, 'reload', 45], [0.6, 'bolt', 3], [1, 'bolt', 36]], raise: [[0, 'raise', 0], [1, 'raise', 43]], cycle: [[0, 'bolt', 0], [1, 'bolt', 38]], check: [[0, 'bolt', 0], [1, 'bolt', 38]] } },
  { set: 'rifle', rest: { at: [0, 0, 0], turn: [0.1, 0.15, -0.25], arm: [0.3, 0.6, -0.75], thumb: [[-0.502, 0.271, -0.07], [0.226, -0.239, -0.027]], curl: [0.7, 1.2, 1.4] }, fit: { grip: [0, 0.014, -0.002] }, hip: [0.13, -0.19, -0.41], turn: [0.045, 0.11, -0.09], eye: 0.08, slid: 0.03, show: [[0.06, 0.035, -0.05], [0.1, 0.02, -0.2]], kick: { back: 0.046, up: 0.08, side: 0.018, twist: 0.036, home: 0.2, push: 0.007, calm: 0.072 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 54]], empty: [[0, 'smg2/empty', 0], [1, 'smg2/empty', 73]], raise: [[0, 'smg2/raise', 0], [1, 'smg2/raise', 41]], check: [[0, 'smg2/empty', 40], [1, 'smg2/empty', 73]] } },
  { set: 'pistol', arm: [-0.15, 0.7, -0.65], fit: { grip: [0, 0.018, 0], fore: [0, 0.018, 0] }, rest: { at: [0, -0.03, 0.012], turn: [0, -0.05, 0.15], thumb: [[-0.418, -0.372, 0.08], [0.131, 0.372, 0.025]] }, thumb: [[-0.371, 1.052, -0.218], [0.14, -0.282, -0.02]], hip: [0.1, -0.115, -0.36], turn: [0.06, 0.2, -0.16], eye: 0.13, show: [[-0.02, 0.05, 0], [0.12, 0, -0.1]], racked: RACKED, kick: { back: 0.022, up: 0.13, side: 0.018, twist: 0.04, home: 0.14, push: 0.002, calm: 0.046 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 51]], empty: [[0, 'empty', 3], [1, 'empty', 71]], raise: [[0, 'raise', 0], [1, 'raise', 36]], check: [[0, 'raise', 10], [1, 'raise', 36]] } },
  { set: 'shotgun', rest: { at: [0, 0, 0.045], turn: [0.1, 0.15, -0.25], arm: [0.35, 0.7, -0.6], thumb: [[-0.524, 0.312, -0.084], [0.298, -0.267, -0.04]], curl: [1.5, 1.1, 1.45] }, fit: { grip: [0, 0.016, 0], well: [0.02, -0.045, 0.022] }, hip: [0.12, -0.158, -0.37], turn: [0.045, 0.11, -0.09], eye: 0.08, show: [[0.05, 0.055, -0.05], [0.1, 0.02, -0.2]], turned: [[0.05, 0, 0], [0.05, 0, -0.08]], kick: { back: 0.064, up: 0.15, side: 0.02, twist: 0.075, home: 0.34, push: 0.014, calm: 0.08 },
  acts: { reload: [[0, 'shell', 8], [1, 'shell', 28]], empty: [[0, 'shell', 8], [1, 'shell', 28]], raise: [[0, 'raise', 0], [1, 'raise', 32]], cycle: [[0, 'pump', 0], [1, 'pump', 21]], check: [[0, 'pump', 0], [1, 'pump', 21]] } },
  { set: 'lmg', cup: 'carbine', rest: { at: [0, 0, 0], turn: [0.1, 0.15, -0.25], arm: [0.3, 0.6, -0.75], thumb: [[-0.518, 0.281, -0.075], [0.095, -0.173, -0.008]], curl: [1, 1.6, 1.5] }, fit: { grip: [0, 0.014, 0] }, hip: [0.13, -0.19, -0.4], turn: [0.04, 0.1, -0.08], eye: 0.085, show: [[0.08, 0.025, -0.05], [0.1, 0.02, -0.2]], kick: { back: 0.031, up: 0.034, side: 0.016, twist: 0.028, home: 0.09, push: 0.005, calm: 0.064 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 172]], empty: [[0, 'reload', 0], [1, 'reload', 172]], raise: [[0, 'raise', 0], [1, 'raise', 28]], check: [[0, 'reload', 2], [0.6, 'reload', 24], [1, 'reload', 2]] } },
  // The Kestrel's magazine sits behind the right hand: the left goes a long way for it, and up to the handle above the fore end when it was shot dry.
  { set: 'rifle', cup: 'carbine', rest: { at: [-0.01, 0, 0.004], turn: [0.2, 0.2, -0.3], arm: [0.35, 0.65, -0.7], thumb: [[-0.612, 0.243, -0.077], [0.115, -0.235, -0.014]], curl: [1.17, 1.44, 1.47] }, fit: { grip: [0, 0.018, -0.004] }, hip: [0.118, -0.153, -0.36], turn: [0.045, 0.11, -0.09], eye: 0.075, show: [[0.015, 0.092, -0.1], [0.28, 0.06, -0.34]], kick: { back: 0.022, up: 0.037, side: 0.024, twist: 0.044, home: 0.074, push: 0.0028, calm: 0.062 },
  acts: { reload: [[0, 'reload', 0], [0.22, 'reload', 14], [0.67, 'reload', 41], [1, 'reload', 54]], empty: [[0, 'empty', 0], [0.17, 'empty', 14], [0.46, 'empty', 41], [0.63, 'empty', 61], [0.78, 'empty', 72], [1, 'empty', 88]], raise: [[0, 'empty', 52], [1, 'empty', 88]], check: [[0, 'empty', 48], [1, 'empty', 88]] } },
  { set: 'smg2', cup: 'carbine', rest: { at: [-0.012, -0.014, -0.012], turn: [0.1, 0.25, -0.42], arm: [0.15, 0.8, -0.75], thumb: [[-0.664, 0.191, -0.066], [0.079, -0.251, -0.01]], curl: [1.23, 1.68, 2.16] }, fit: { grip: [0, 0.015, -0.003] }, hip: [0.115, -0.152, -0.365], turn: [0.045, 0.11, -0.09], eye: 0.075, show: LIFT, kick: { back: 0.02, up: 0.032, side: 0.016, twist: 0.034, home: 0.072, push: 0.0024, calm: 0.062 },
  acts: { reload: [[0, 'reload', 0], [0.23, 'reload', 13], [0.68, 'reload', 32], [1, 'reload', 47]], empty: [[0, 'empty', 0], [0.17, 'empty', 13], [0.48, 'empty', 32], [0.68, 'empty', 49], [0.8, 'empty', 58], [1, 'empty', 73]], raise: [[0, 'empty', 38], [1, 'empty', 73]], check: [[0, 'raise', 0], [1, 'raise', 41]] } },
  // Benny lies on the arm, and hands/perch.ts says where the hands are. The moves of the pistol run underneath and are not seen.
  { set: 'pistol', hip: [0.175, -0.235, -0.32], turn: [0.04, 0.42, -0.03], eye: 0.52, show: [[-0.03, 0.03, -0.03], [0.02, 0.12, 0]], kick: { back: 0.05, up: 0.09, side: 0.02, twist: 0.05, home: 0.26, push: 0.008, calm: 0.3 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 0]], empty: [[0, 'reload', 0], [1, 'reload', 0]], raise: [[0, 'reload', 0], [1, 'reload', 0]], check: [[0, 'reload', 0], [1, 'reload', 0]] } },
]
/** The left hand on a grip under the fore end: a fist round an upright one, or laid against an angled one. The same on every gun, for the grip is. */
export const FISTS: Rest[] = [
  { at: [-0.0218, -0.0102, 0.0003], turn: [0.768, -0.664, -1.81], arm: [0.35, 0.65, -0.7], thumb: [[0.3, 0.1, -0.05], [0.2, 0, 0]], curl: [1.9, 1.8, 1.3] },
  { at: [0.0016, -0.0142, 0.0003], turn: [0.562, 0.107, -0.225], arm: [0.35, 0.65, -0.7], thumb: [[-0.5, 0.24, -0.07], [0.1, -0.2, 0]], curl: [1.5, 1.45, 1.3] },
]
/** How a gun is held with these parts on it. */
export function holdOf(id: number, kit: number): Hold {
  const grip = partOf(kit, GRIP), hold = grip === FOREGRIP || grip === QUICKDRAW ? { ...HOLDS[id], cup: 'carbine' as const, rest: FISTS[grip - 1] } : HOLDS[id]
  // These sights have wide windows as they are: from a little further back more of the world is seen beside them.
  return partOf(kit, SIGHT) ? { ...hold, eye: Math.max(hold.eye, 0.095) } : hold
}
