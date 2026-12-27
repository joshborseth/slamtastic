/** The key for calls: a short press marks a place, two mark danger, and held it opens a wheel that the mouse or the stick turns to one of eight calls. */
import type { Press } from './legs.ts'

/** Steps until a hold opens the wheel, and until a second press comes too late to belong to the first. How far the mouse goes from the middle to the edge, and for how many ms a stick that was let go still counts. */
const OPENS = 13, DOUBLE = 21, REACH = 90, KEEPS = 140
export class Caller {
  /** Where the hand points, -1 to 1, up is +y, or null while it is closed. */
  wheel: { x: number; y: number } | null = null
  private held = 0; private since = 99; private said: 0 | 1 | 2 = 0; private picked: { x: number; y: number } | null = null; private at = 0
  still() { this.wheel = this.picked = null; this.held = this.said = 0; this.since = 99 }
  /** One step of the rules. */
  step({ hit, hold }: Press) {
    this.since++
    if (hit) { if (this.since < DOUBLE) { this.said = 2; this.since = 99; this.held = 0 } else this.held = 1 } else if (hold && this.held && ++this.held === OPENS) this.wheel = { x: 0, y: 0 }
    if (hold || !this.held) return
    if (this.wheel) this.picked = this.wheel; else { this.said = 1; this.since = 0 }
    this.wheel = null; this.held = 0
  }
  mouse(x: number, y: number) { const w = this.wheel; if (!w) return; const a = w.x + x / REACH, b = w.y - y / REACH, l = Math.max(1, Math.hypot(a, b)); w.x = a / l; w.y = b / l }
  stick(x: number, y: number, now: number) { const w = this.wheel; if (!w) return; if (Math.hypot(x, y) > 0.4) { w.x = x; w.y = -y; this.at = now } else if (now - this.at > KEEPS) w.x = w.y = 0 }
  /** 1 once after a short press, 2 after two. */
  pinged() { const m = this.said; this.said = 0; return m }
  /** Once after the wheel was let go: where it pointed. */
  called() { const p = this.picked; this.picked = null; return p }
}
