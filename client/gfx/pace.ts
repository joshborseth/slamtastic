/** Draws the world with fewer pixels when frames come too slowly, and with more again when there is room. */
export class Pace {
  /** How much of the picture's width and height gets drawn. */
  part = 1; on = true
  /** As many frames a second as anyone needs here. */
  goal = 100
  private times: number[] = []; private sum = 0; private before = 0; private step = 0; private calm = 0; private hold = 0; private beat = 1 / 60; private vain = 0
  reset() { this.part = 1; this.times = []; this.sum = this.step = this.calm = this.hold = this.vain = 0; this.beat = 1 / 60 }
  frame(dt: number) {
    if (!this.on) { this.part = 1; return }
    // A long gap is a hidden tab or loading, not a slow picture.
    if (dt > 0.09) { this.times = []; this.sum = 0; return }
    this.times.push(dt); this.sum += dt
    if (this.sum < 1) return
    const n = this.times.length, mid = this.sum / n, quick = this.times.sort((a, b) => a - b)[Math.floor(n * 0.1)]
    this.times = []; this.sum = 0
    // What the screen can show, as far as the quickest frames tell.
    this.beat = Math.min(this.beat, quick)
    const slow = mid > Math.max(1 / this.goal, this.beat) * 1.12
    if (this.hold > 0) { this.hold--; return }
    if (this.step > 0 && slow) { this.part -= this.step; this.step = 0; this.hold = 40; return }
    // Twice fewer pixels and still no quicker: pixels are not what takes long, so give them back.
    if (this.step < 0) { this.vain = this.before / mid < 1.05 ? this.vain + 1 : 0; if (this.vain > 1) { this.part = Math.min(1, this.part + 0.4); this.vain = this.step = 0; this.hold = 40; return } }
    this.step = 0; this.calm = slow ? 0 : this.calm + 1
    const go = slow ? Math.max(-0.2, (mid > 1 / 57 ? 0.5 : 0.7) - this.part) : this.calm > 5 && this.part < 1 ? Math.min(0.08, 1 - this.part) : 0
    if (slow ? go > -0.01 : go < 0.01) return
    this.before = mid; this.step = go; this.part += go; this.calm = 0
  }
}
