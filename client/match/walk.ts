/** Where somebody stands in the picture, between two pieces of news or beyond the last. */
import { TICK, type Seen } from '../../shared/net.ts'
import type { Cast } from '../gfx/soldier.ts'
import { clamp, mix, V } from './util.ts'

/** News that does not come is guessed for so many steps: everyone goes on as they went. Longer than that says nothing any more. */
const FAR = 15
/** Higher than this is no step, in metres: they fell or came back into play. */
const STEP = 0.6
const way = new V(), chest = new V(), to = new V(), none = new V()
/** Too far for one step: they came back into play somewhere else. */
export const leapt = (p: Seen, s: Seen) => Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 3
/** The two pieces of news around a moment, how far it is from the first to the second, and how many steps it lies past the last. */
export function around<T extends { tick: number }>(snaps: readonly T[], tick: number): [T, T, number, number] {
  let a = snaps[0], b = a
  for (const s of snaps) { if (s.tick <= tick) a = b = s; else { b = s; break } }
  return [a, b, b.tick > a.tick ? clamp((tick - a.tick) / (b.tick - a.tick)) : 0, Math.max(0, tick - b.tick)]
}
/** Where they stand at such a moment, as far as anybody can know. `cast` keeps a guess on this side of the walls. */
export function place(out: V, p: Seen, s: Seen, k: number, over: number, cast?: Cast) {
  const q = leapt(p, s) ? s : p; out.set(mix(q.x, s.x, k), mix(q.y, s.y, k), mix(q.z, s.z, k)); if (!over || !s.alive) return out
  const time = Math.min(over, FAR) * TICK, flat = Math.hypot(s.vx, s.vz); let far = flat * time
  if (cast && far > 0.2) far = Math.min(far, Math.max(0, cast(chest.copy(out).setY(out.y + s.h * 0.6), to.set(s.vx / flat, 0, s.vz / flat), far + 0.35, none) - 0.35))
  if (flat) { out.x += (s.vx / flat) * far; out.z += (s.vz / flat) * far }
  // Up and down changes too fast to be guessed for long.
  if (!s.ground) out.y += s.vy * Math.min(time, 0.08)
  return out
}
export class Walk {
  readonly at = new V(); private was = new V(); private slip = new V(); private guess: Seen | null = null; private floor = NaN
  /** One frame on. Where a guess was wrong they do not leap to the right place, but get there while they go on. */
  go(p: Seen, s: Seen, k: number, over: number, dt: number, cast?: Cast) {
    const { at, slip, was } = this
    was.copy(at); place(at, p, s, k, over, cast)
    // The rules put a body onto a step, or down from one, all at once. No leg can follow that, so the picture takes a tenth of a second over it. What a slope lifts goes by how far they went, and is no step.
    const up = s.ground ? at.y - this.floor : NaN, step = Math.sign(up) * Math.max(0, Math.abs(up) - Math.hypot(s.vx, s.vz) * dt * 1.2); this.floor = s.ground ? at.y : NaN
    if (this.guess && this.guess !== s) { slip.copy(was).addScaledVector(way.set(s.vx, s.ground ? 0 : s.vy, s.vz), dt).sub(at); if (slip.length() > 1.5) slip.set(0, 0, 0) } else if (Math.abs(step) < STEP) slip.y -= step
    this.guess = over ? s : null; slip.multiplyScalar(Math.exp(-dt * 14)); return at.add(slip)
  }
  still() { this.slip.set(0, 0, 0); this.guess = null; this.floor = NaN }
}
