/** How each gun is held, how it kicks, and which moves belong to it. Lengths in metres, turns in radians, frames 30 a second. */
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
export type Kick = { back: number; up: number; side: number; twist: number; stiff: number; soft: number }
/** A support hand moved and turned about the middle of its palm (as the eye sees it: metres, pitch yaw roll), three turns on the joints of its thumb, and how far its fingers close. */
export type Rest = { at: N3; turn: N3; thumb?: readonly N3[]; close?: number }
export type Hold = {
  set: SetName
  /** The gun at the hip: where its grip is seen from the eye, and its pitch, yaw and roll. */
  hip: N3; turn: N3
  /** From the eye to the sight when aiming. */
  eye: number
  /** How far the eye looks beside the sight's own middle, up or down. */
  dot?: number
  /** A shot: back, up, sideways and twist as speeds, and the springs that bring the gun back. */
  kick: Kick
  /** Corrections found by looking: right hand on the grip, left on the fore end, at the magazine, at the bolt. */
  fit?: Partial<Record<Spot, N3>>
  /** The set whose left hand suits the fore end better than the gun's own set does. */
  cup?: SetName
  /** The support hand laid otherwise than its moves have it. */
  rest?: Rest
  /** Turns on the joints of the right thumb, so that it lies along the frame and hides less. */
  thumb?: readonly N3[]
  /** Where the gun is carried up when a run starts, for guns whose fore end is so far out that the arm would fill the picture. */
  raised?: readonly [N3, N3]
  /** `check` is a pull at the bolt to look into the chamber. */
  acts: { reload: readonly Cut[]; empty: readonly Cut[]; raise: readonly Cut[]; cycle?: readonly Cut[]; check: readonly Cut[] }
  /** Where the gun is brought while it is loaded, away from the hip, so one can see what is done to it: place and turn. */
  show: readonly [N3, N3]
  /** The same while a bolt or pump is worked. */
  turned?: readonly [N3, N3]
  /** The same while it is made ready after it came up, where the hand would hide it otherwise. */
  racked?: readonly [N3, N3]
  /** A light gun is carried up beside the head when running. */
  light?: boolean
}
const LIFT: readonly [N3, N3] = [[-0.03, 0.065, -0.05], [0.1, 0.02, -0.2]]
/** The muzzle to the left, so that the front of the slide is seen beside the hand that pulls it. */
export const RACKED: readonly [N3, N3] = [[-0.045, 0.05, -0.02], [0.24, 0.6, 0.3]]
/** Low under the rail, the thumb along it and the fingers bent: nothing stands up beside the sight. */
const FLAT: Rest = { at: [-0.006, -0.026, 0], turn: [0, 0, -0.17], close: 2.1, thumb: [[-0.44, 0.255, -0.06], [0.01, 0, 0]] }
export const HOLDS: Hold[] = [
  { set: 'carbine', rest: FLAT, fit: { grip: [0, 0.018, -0.004] }, hip: [0.12, -0.155, -0.37], turn: [0.045, 0.11, -0.09], eye: 0.095, show: LIFT, kick: { back: 1.25, up: 1.8, side: 0.8, twist: 1.8, stiff: 300, soft: 22 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 56]], empty: [[0, 'empty', 0], [1, 'empty', 66]], raise: [[0, 'raise', 0], [1, 'raise', 34]], check: [[0, 'raise', 9], [1, 'raise', 34]] } },
  { set: 'smg', cup: 'carbine', rest: FLAT, fit: { grip: [0, 0.015, -0.003] }, hip: [0.115, -0.152, -0.36], turn: [0.045, 0.11, -0.09], eye: 0.095, show: LIFT, light: true, kick: { back: 0.9, up: 1.35, side: 0.9, twist: 1.9, stiff: 340, soft: 24 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 53]], empty: [[0, 'empty', 0], [1, 'empty', 71]], raise: [[0, 'raise', 0], [1, 'raise', 40]], check: [[0, 'raise', 13], [1, 'raise', 40]] } },
  { set: 'sniper', fit: { grip: [0, 0.026, -0.004] }, hip: [0.125, -0.165, -0.38], turn: [0.04, 0.1, -0.07], eye: 0.1, show: LIFT, turned: [[-0.035, 0.035, -0.05], [0.04, 0.14, 0.3]], kick: { back: 2.7, up: 4.2, side: 0.8, twist: 2, stiff: 130, soft: 14 },
  acts: { reload: [[0, 'reload', 0], [0.6, 'reload', 45], [0.6, 'bolt', 3], [1, 'bolt', 36]], empty: [[0, 'reload', 0], [0.6, 'reload', 45], [0.6, 'bolt', 3], [1, 'bolt', 36]], raise: [[0, 'raise', 0], [1, 'raise', 43]], cycle: [[0, 'bolt', 0], [1, 'bolt', 38]], check: [[0, 'bolt', 0], [1, 'bolt', 38]] } },
  { set: 'rifle', fit: { grip: [0, 0.014, -0.002] }, hip: [0.13, -0.19, -0.41], turn: [0.045, 0.11, -0.09], eye: 0.095, show: LIFT, kick: { back: 1.8, up: 2.8, side: 0.7, twist: 1.6, stiff: 210, soft: 18 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 54]], empty: [[0, 'smg2/empty', 0], [1, 'smg2/empty', 73]], raise: [[0, 'smg2/raise', 0], [1, 'smg2/raise', 41]], check: [[0, 'smg2/empty', 40], [1, 'smg2/empty', 73]] } },
  { set: 'pistol', fit: { grip: [0, 0.018, 0], fore: [0, 0.018, 0] }, rest: { at: [0, -0.03, 0.012], turn: [0, -0.05, 0.15], thumb: [[-0.418, -0.372, 0.08], [0.131, 0.372, 0.025]] }, thumb: [[-0.371, 1.052, -0.218], [0.14, -0.282, -0.02]], hip: [0.105, -0.108, -0.4], turn: [0.06, 0.2, -0.16], eye: 0.18, dot: -0.003, show: [[-0.02, 0.05, 0], [0.12, 0, -0.1]], racked: RACKED, light: true, kick: { back: 1, up: 4.8, side: 1, twist: 1.6, stiff: 260, soft: 20 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 51]], empty: [[0, 'empty', 3], [1, 'empty', 71]], raise: [[0, 'raise', 0], [1, 'raise', 36]], check: [[0, 'raise', 10], [1, 'raise', 36]] } },
  { set: 'shotgun', raised: [[0.3, -0.26, -0.42], [0.5, 0.55, 0.2]], fit: { grip: [0, 0.016, 0], well: [0.02, -0.045, 0.022] }, hip: [0.12, -0.158, -0.37], turn: [0.045, 0.11, -0.09], eye: 0.11, show: LIFT, turned: [[-0.01, 0.02, 0], [0.05, 0, -0.08]], kick: { back: 2.6, up: 4, side: 1, twist: 2.6, stiff: 150, soft: 15 },
  acts: { reload: [[0, 'shell', 8], [1, 'shell', 28]], empty: [[0, 'shell', 8], [1, 'shell', 28]], raise: [[0, 'raise', 0], [1, 'raise', 32]], cycle: [[0, 'pump', 0], [1, 'pump', 21]], check: [[0, 'pump', 0], [1, 'pump', 21]] } },
  { set: 'lmg', cup: 'carbine', fit: { grip: [0, 0.014, 0] }, hip: [0.13, -0.19, -0.4], turn: [0.04, 0.1, -0.08], eye: 0.105, show: LIFT, kick: { back: 1.05, up: 1.4, side: 0.9, twist: 1.5, stiff: 280, soft: 19 },
  acts: { reload: [[0, 'reload', 0], [1, 'reload', 172]], empty: [[0, 'reload', 0], [1, 'reload', 172]], raise: [[0, 'raise', 0], [1, 'raise', 28]], check: [[0, 'reload', 2], [0.6, 'reload', 24], [1, 'reload', 2]] } },
]
