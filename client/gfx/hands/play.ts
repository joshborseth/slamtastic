/** Plays the hands' moves: reads the frame that is due and hides every change from one move to another. */
import * as THREE from 'three'
import { PATHS, type Cut, type N3, type Rest } from './holds.ts'
import { AT, mixRow, row, type MoveSet, type Row, type SetName, type Spot } from './moves.ts'
import { clamp, ease, mix } from '../../sums.ts'

const V = THREE.Vector3
/** A set of moves laid onto one gun: how far each place on the gun is from where these moves expect it. */
export type Laid = { set: MoveSet; paths: (typeof PATHS)[SetName]; by: Record<Spot, THREE.Vector3>; cup: Cup | null; thumb: THREE.Quaternion[] }
/** Another way for the left hand to hold the fore end, for guns shaped differently from the one a set was made for. */
export type Cup = { wrist: THREE.Vector3; turn: THREE.Quaternion; fingers: Float32Array }
/** The three joints of each finger from the first to the last, among the 16 turns of a hand. */
const JOINTS = [3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v = new V(), L = AT.left, F = AT.digits + 64
/** The left hand of the idle pose of a set. */
export function cupOf(from: MoveSet, on: MoveSet): Cup {
  const a = row(), b = row(); from.moves.idle.read(0, a); on.moves.idle.read(0, b)
  const turn = new THREE.Quaternion().fromArray(b, L + 3).invert().premultiply(qa.fromArray(a, L + 3)), wrist = new V().fromArray(a, L).sub(from.at.fore).sub(v.fromArray(b, L).sub(on.at.fore))
  return { wrist, turn, fingers: a.slice(F, F + 64) }
}
export const turns = (list?: readonly N3[]) => (list ?? []).map(t => new THREE.Quaternion().setFromEuler(new THREE.Euler(...t, 'YXZ')))
/** Lays that hand anew: moved, turned about its palm, its thumb along the gun, the joints of its fingers as far between `open` and `fist` as it takes to touch the gun. */
export function laidOut(c: Cup, on: MoveSet, rest: Rest, open: Float32Array, fist: Float32Array): Cup {
  const r = row(), e = new THREE.Euler(0, 0, 0, 'YXZ'), by = new THREE.Quaternion().setFromEuler(e.set(...rest.turn)); on.moves.idle.read(0, r)
  // From the palm to the wrist, as this gun has it.
  const arm = new V().fromArray(r, L).add(c.wrist).sub(on.at.fore), fingers = c.fingers.slice()
  // The forefinger stays a little straighter than the others.
  if (rest.curl) JOINTS.forEach((d, n) => { const i = d * 4; qa.fromArray(open, i).slerp(qb.fromArray(fist, i), rest.curl![n % 3] * (n < 3 ? 0.8 : 1)).toArray(fingers, i) })
  turns(rest.thumb).forEach((q, i) => qa.fromArray(fingers, i * 4).multiply(q).toArray(fingers, i * 4))
  return { wrist: arm.clone().applyQuaternion(by).sub(arm).add(c.wrist).add(v.set(...rest.at)), turn: by.multiply(c.turn), fingers }
}
export class Play {
  /** What the hands do now, and how far each has to be moved to meet the gun we really hold. */
  readonly now: Row = row(); readonly right = new V(); readonly left = new V()
  private last: Row = row(); private lastRight = new V(); private lastLeft = new V(); private lastHome = 0; private key = ''; private k = 0; private time = 0.12
  /** How much the left hand is at the fore end. */
  home = 0
  /** The move that plays and where in it we are. */
  move = ''; frame = 0
  /** Starts anew without a blend, for hands that were out of sight. */
  cut() { this.key = '' }
  /** `key` names what is played: when it changes, the hands glide over in `over` seconds. */
  show(dt: number, laid: Laid, key: string, move: string, frame: number, over = 0.12) {
    if (key !== this.key) {
      if (this.key) { this.last.set(this.now); this.lastRight.copy(this.right); this.lastLeft.copy(this.left); this.lastHome = this.home; this.k = 1; this.time = over } else this.k = 0
      this.key = key
    }
    this.move = move; this.frame = frame
    const r = this.now, p = laid.paths?.[move], c = laid.cup
    laid.set.moves[move].read(frame, r)
    along(p?.R, frame, laid.by, 'grip', this.right); const home = (this.home = along(p?.L, frame, laid.by, 'fore', this.left))
    if (c && home > 0) {
      this.left.addScaledVector(c.wrist, home); qa.fromArray(r, L + 3); qb.copy(c.turn).multiply(qa); qa.slerp(qb, home).toArray(r, L + 3)
      for (let i = 0; i < 64; i += 4) qa.fromArray(r, F + i).slerp(qb.fromArray(c.fingers, i), home).toArray(r, F + i)
    }
    for (let i = 0; i < laid.thumb.length; i++) qa.fromArray(r, AT.digits + i * 4).multiply(laid.thumb[i]).toArray(r, AT.digits + i * 4)
    if (this.k > 0) {
      this.k = Math.max(0, this.k - dt / this.time); const b = ease(this.k)
      mixRow(r, r, this.last, b); this.right.lerp(this.lastRight, b); this.left.lerp(this.lastLeft, b); this.home = mix(home, this.lastHome, b)
    }
  }
}
/** Answers how much the hand is at `home`. */
function along(path: readonly (readonly [number, Spot])[] | undefined, f: number, fit: Laid['by'], home: Spot, out: THREE.Vector3) {
  const at = (s: Spot) => (out.copy(fit[s]), s === home ? 1 : 0)
  if (!path) return at(home)
  let i = 0; while (i < path.length && path[i][0] <= f) i++
  if (!i) return at(path[0][1])
  if (i === path.length) return at(path[i - 1][1])
  const [a, from] = path[i - 1], [b, to] = path[i]
  const k = ease((f - a) / (b - a)); out.copy(fit[from]).lerp(fit[to], k)
  return (from === home ? 1 - k : 0) + (to === home ? k : 0)
}
/** The move and frame that are due at part `t` of an act. A move may come from another set: `smg2/empty`. */
export function due(cuts: readonly Cut[], t: number): [string, number] {
  t = clamp(t)
  let i = 1; while (i < cuts.length - 1 && (t > cuts[i][0] || cuts[i][0] === cuts[i - 1][0])) i++
  const [a, m, f] = cuts[i - 1], [b, n, g] = cuts[i]
  return m === n ? [m, f + (g - f) * clamp((t - a) / (b - a || 1))] : [n, g]
}
