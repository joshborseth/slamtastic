/** Places a hand goes to that are not on a gun: a rope's handle, a ledge, a grenade, the core, a device. Told in front of the eye, x to the right, y up, z behind. */
import * as THREE from 'three'
import { BODY, type Arms, type Side } from './arms.ts'
import { AT, row, type MoveSet, type SetName } from './moves.ts'
import { clamp, mix, ramp } from '../../sums.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
/** Fingers of a left hand, 16 turns. The right hand has the same ones in a mirror. */
type Fingers = Float32Array
const POSES = { open: ['carbine', 'reload', 42], fist: ['knife', 'idle', 0], handle: ['lmg', 'idle', 0], hold: ['carbine', 'reload', 20], flat: ['carbine', 'reload', 5] } as const satisfies Record<string, readonly [SetName, string, number]>
export type Pose = keyof typeof POSES | 'point' | 'claw' | 'ledge'
export type Poses = Record<Pose, Record<Side, Fingers>>
export function poses(sets: Record<SetName, MoveSet>): Poses {
  const out = {} as Poses, r = row(), mirror = (l: Fingers) => { const f = new Float32Array(l); for (let i = 0; i < 64; i += 4) { f[i + 1] *= -1; f[i + 2] *= -1 } return f }, add = (name: Pose, L: Fingers) => (out[name] = { L, R: mirror(L) })
  for (const [name, [set, move, f]] of Object.entries(POSES)) { sets[set].moves[move].read(f, r); add(name as Pose, r.slice(AT.digits + 64, AT.digits + 128)) }
  // Mixed from the others: which digits come from the second one, and how much of it.
  const blend = (a: Pose, b: Pose, k: (digit: number) => number) => { const f = new Float32Array(64), p = new Q(), q = new Q(); for (let i = 0; i < 16; i++) p.fromArray(out[a].L, i * 4).slerp(q.fromArray(out[b].L, i * 4), k(i)).toArray(f, i * 4); return f }
  add('point', blend('fist', 'open', i => (i >= 3 && i < 6 ? 0.92 : 0))); add('claw', blend('open', 'handle', () => 0.36)); add('ledge', blend('open', 'handle', i => (i < 3 ? 0.1 : 0.45)))
  return out
}

/** One hand's way to such a place: how much it is there, the wrist, where the fingers and the back of the hand point. */
export class Reach {
  /** `fore` is how the forearm comes in, from the elbow to the wrist. `from` is the shoulder it hangs on, `body` where its sleeve leaves the picture. */
  readonly fore = new V(0, 0, -1); readonly from = new V(); readonly body = new V()
  k = 0; readonly wrist = new V(); readonly f = new V(0, 0, -1); readonly u = new V(0, 1, 0); readonly turn = new Q(); pose: Pose = 'open'; then: Pose = 'open'; mixed = 0
  constructor(readonly side: Side) {}
  /** Nowhere. */
  rest() { this.k = 0; this.body.copy(BODY[this.side]); this.from.set(this.side === 'R' ? 0.24 : -0.24, -0.34, 0.06) }
  go(k: number, x: number, y: number, z: number, f: readonly number[], u: readonly number[], fore: readonly number[], pose: Pose, then: Pose = pose, mixed = 0) {
    this.k = k; this.fore.set(fore[0], fore[1], fore[2]).normalize(); this.wrist.set(x, y, z); this.f.set(f[0], f[1], f[2]).normalize(); this.u.set(u[0], u[1], u[2]).normalize(); this.pose = pose; this.then = then; this.mixed = mixed
  }
  /** Where something lies that the closed hand holds. */
  held(out: THREE.Vector3, along = 0.085, under = 0.036) { return out.copy(this.wrist).addScaledVector(this.f, along).addScaledVector(this.u, -under) }
  aim(arms: Arms) { return arms.aim(this.side, this.f, this.u, this.turn) }
}
const line = (a: readonly number[], b: readonly number[], k: number) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
/** A grenade tossed from below: when, the wrist, where the fingers and the back of the hand point, the forearm. The palm is up and turns to the eye as it follows through, so one sees it leave an open hand. */
const THROW = [
  [0, [-0.2, -0.24, -0.33], [0.12, 0.1, -1], [-0.25, -0.95, 0], [0.25, 0.5, -0.8]],
  [0.13, [-0.14, -0.1, -0.47], [0.1, 0.7, -0.7], [-0.1, -0.7, -0.7], [0.15, 0.65, -0.75]],
  [0.27, [-0.095, -0.015, -0.6], [0.2, 0.86, -0.45], [0.08, -0.45, -0.88], [0.12, 0.7, -0.7]],
  [0.42, [-0.1, -0.09, -0.54], [0.4, 0.6, -0.7], [0.25, -0.8, -0.55], [0.1, 0.72, -0.7]],
  [0.62, [-0.14, -0.36, -0.42], [0.4, 0.2, -0.9], [0.1, -1, -0.1], [0.3, 0.6, -0.7]],
] as const
/** Held with the pin out: in the fist beside the gun. */
const COOK = [[-0.2, -0.185, -0.45], [0.12, 0.72, -0.69], [-0.2, -0.68, -0.7], [0.2, 0.62, -0.75]] as const
/** `t` is how far through the throw, below 0 before it. `held` is how much it is only held yet, for `secs` seconds: the longer, the more the fist shakes. */
export function throwing(r: Reach, t: number, held: number, secs: number) {
  const i = Math.max(0, THROW.findLastIndex(k => k[0] <= t)), a = THROW[i], b = THROW[Math.min(i + 1, THROW.length - 1)], k = ramp(t, a[0], b[0] + 1e-4), way = (n: 1 | 2 | 3 | 4) => line(line(a[n], b[n], k), COOK[n - 1], held), at = way(1), burn = held * clamp(secs / 2.5) * 0.0016
  r.go(Math.max(held, t < 0 ? 0 : ramp(t, -0.12, 0.04) * (1 - ramp(t, 0.56, 0.86))), at[0] + Math.sin(secs * 71) * burn, at[1] + Math.sin(secs * 83) * burn, at[2], way(2), way(3), way(4), 'hold', 'open', t < 0 ? 0 : ramp(t, 0.1, 0.18))
  r.from.set(-0.2, -0.5, 0.02); r.body.set(-0.2, -0.5, 0.1)
}
/** Up onto a ledge: the hand slaps down on it, and it goes by as we rise. */
export function climbing(r: Reach, t: number) {
  const slap = ramp(t, 0, 0.16), up = ramp(t, 0.14, 0.95)
  r.go(ramp(t, 0, 0.1) * (1 - ramp(t, 0.82, 1)), -0.13 - up * 0.04, mix(mix(0.12, 0.02, slap), -0.32, up), mix(mix(-0.42, -0.48, slap), -0.3, up), [0.24, 0.1, -1], [0.05, 1, 0.1], [0.2, mix(0.9, -0.5, up), -0.8], 'ledge')
}
