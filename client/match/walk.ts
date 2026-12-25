/** Where somebody stands in the picture, between two pieces of news or a little beyond the last. */
import { TICK, type Seen } from '../../shared/net.ts'
import { clamp, mix, V } from './util.ts'

const way = new V()
/** Too far for one step: they came back into play somewhere else. */
export const leapt = (p: Seen, s: Seen) => Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 3
export class Walk {
  readonly at = new V(); private was = new V(); private slip = new V(); private late = false
  /** `p` and `s` are the news around the moment, `k` how far it is from one to the other, and `over` how many steps it lies past the last. */
  go(p: Seen, s: Seen, k: number, over: number, dt: number) {
    const q = leapt(p, s) ? s : p, { at, slip } = this, late = clamp(over, 0, 5) * TICK
    this.was.copy(at); at.set(mix(q.x, s.x, k), mix(q.y, s.y, k), mix(q.z, s.z, k)); way.set(s.vx, s.ground ? 0 : s.vy, s.vz)
    if (late) at.addScaledVector(way, late)
    if (!late && this.late) { slip.copy(this.was).addScaledVector(way, dt).sub(at); if (slip.length() > 1.5) slip.set(0, 0, 0) }
    this.late = late > 0; slip.multiplyScalar(Math.exp(-dt * 16)); return at.add(slip)
  }
  still() { this.slip.set(0, 0, 0) }
}
/** The two pieces of news around a moment, and how far it is from the first to the second. */
export function around<T extends { tick: number }>(snaps: readonly T[], tick: number): [T, T, number] {
  let a = snaps[0], b = a
  for (const s of snaps) { if (s.tick <= tick) a = b = s; else { b = s; break } }
  return [a, b, b.tick > a.tick ? clamp((tick - a.tick) / (b.tick - a.tick)) : 0]
}
