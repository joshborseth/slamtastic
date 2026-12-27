/** How often somebody may mark a place for their side: three times in five seconds. A second press right after the first says that there is danger there, and does not count. */
export class Pings {
  private times: number[] = []; private at = -1e9; private danger = false; private raised = false
  /** `cast` looks for the place, if this one is let through at all. `now` in ms. */
  take<T extends { danger: boolean }>(now: number, danger: boolean, cast: () => T | null): T | null {
    this.times = this.times.filter(t => now - t < 5000)
    const again = danger && !this.danger && !this.raised && now - this.at <= 450
    if (!again && this.times.length >= 3) return null
    const hit = cast(); if (!hit) return null
    this.at = now; this.raised = again; this.danger = again || hit.danger; if (!again) this.times.push(now)
    return hit
  }
}
