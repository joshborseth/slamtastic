/** Keeps the card from falling behind. Never more than two frames wait for it when the next one begins, so what the mouse does is seen soon and the page never has to stop in the middle of a frame.
 *  And the world is drawn with fewer pixels when the card needs too long for them, with more again when there is room. A frame that is late because the page or the browser was busy says nothing about pixels: only the card's own clock counts, or, where it has none, how often it is behind. */

import { GpuTimer } from './auto.ts'

/** How much of a frame's time on the card does not depend on how many pixels there are. */
const FIXED = 0.3
/** So much of a frame's time the card may take: the rest is for the browser and for bad moments. */
const FULL = 0.9
const share = (part: number) => FIXED + (1 - FIXED) * part * part
/** The part of the picture's size at which something that takes `cost` at full size takes `time`. */
const fitting = (time: number, cost: number) => Math.sqrt(Math.max(0, (time / cost - FIXED) / (1 - FIXED)))

export class Pace {
  /** How much of the picture's width and height gets drawn. */
  part = 1; on = true
  /** As many frames a second as anyone needs here. */
  goal = 100
  private gl: WebGL2RenderingContext | null = null; private clock: GpuTimer | null = null
  private way: { done: WebGLSync; at: number }[] = []; private count = 0; private from = 0
  /** What the last frames would have taken the card at full size, and how long they were apart, in milliseconds. */
  private costs = new Float32Array(48); private known = 0; private gaps = new Float32Array(48); private had = 0; private sorted = new Float32Array(48)
  private bell = new MessageChannel()
  private beat = 16.7; private held = false; private behind = 0; private ticks = 0; private look = 0; private calm = 0; private patience = 2.5

  start(gl: WebGL2RenderingContext) {
    this.gl = gl; this.way = []; this.clock = new GpuTimer(gl); this.reset()
    // The clock runs on while the card waits for a slow page to say more. A frame that took it no longer than the page needed to describe it says that the card kept up, and no more than that.
    this.clock.heard = (ms, part, page) => { this.costs[this.known++ % this.costs.length] = ms > page * 1.2 + 1 ? ms / share(part) : 0 }
  }
  reset() { this.part = 1; this.known = this.had = this.behind = this.ticks = this.look = this.calm = 0; this.beat = 16.7; this.patience = 2.5 }

  /** Whether the card can take another frame. */
  ready(now: number) {
    const { gl, way } = this; if (!gl) return true
    while (way.length && (gl.getSyncParameter(way[0].done, gl.SYNC_STATUS) === gl.SIGNALED || now - way[0].at > 250)) gl.deleteSync(way.shift()!.done)
    // One would do for a card that is quick enough. On a fast screen one that is nearly so would then miss every second picture.
    if (way.length < 3) return true
    this.held = true; return false
  }
  /** Calls back as soon as it can. A timer alone would soon be held to four milliseconds, so every other step is a message. */
  then(go: () => void) {
    this.bell.port1.onmessage = () => setTimeout(() => { if (this.ready(performance.now())) go(); else this.bell.port2.postMessage(0) }, 1)
    this.bell.port2.postMessage(0)
  }
  begin(now: number) {
    this.from = now
    if (this.held) { this.behind++; this.held = false }
    // Every other frame is enough.
    if (this.count++ % 2) this.clock?.begin()
  }
  end(now: number) {
    const { gl } = this; if (!gl) return
    this.clock?.end(this.part, now - this.from)
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (done) this.way.push({ done, at: now })
    // Whoever draws without asking first does not care.
    if (this.way.length > 4) gl.deleteSync(this.way.shift()!.done)
    gl.flush(); this.clock?.poll()
  }

  /** The number that so much of the list is below. */
  private of(list: Float32Array, many: number, k: number) { const n = Math.min(many, list.length), s = this.sorted.subarray(0, n); s.set(list.subarray(0, n)); s.sort(); return s[Math.min(n - 1, Math.floor(n * k))] }

  /** What a frame takes the card as a rule, in milliseconds, since the last `forget`. Null while nobody knows. */
  medianMs() { return this.clock?.medianMs() ?? null }
  forget() { this.clock?.reset() }

  /** Once a frame, with the seconds since the last one. */
  frame(dt: number) {
    if (!this.on) { this.part = 1; return }
    // A long gap is a hidden tab or loading, not a slow picture.
    if (dt > 0.09) return
    this.gaps[this.had++ % this.gaps.length] = dt * 1000; this.look += dt; this.ticks++
    if (this.look < 0.3 || this.had < 24) return
    const late = this.behind / this.ticks, past = this.look; this.behind = this.ticks = this.look = 0
    // What the screen can show, as far as the quickest frames tell.
    const quick = this.of(this.gaps, this.had, 0.1); this.beat = quick < this.beat ? quick : this.beat + (quick - this.beat) * 0.05
    const time = Math.max(1000 / this.goal, this.beat) * FULL
    let cost: number
    if (this.known > 12) cost = this.of(this.costs, this.known, 0.8)
    else if (this.clock?.available && this.known) return
    // Without a clock: a card that is always behind takes as long as the frames are apart. One that is not has some room, nobody knows how much.
    else cost = (late > 0.5 ? this.of(this.gaps, this.had, 0.5) : time * 0.88) / share(this.part)
    let fits = fitting(time, cost)
    // Less than two thirds is only for whoever would not even get sixty frames.
    if (fits < 0.7) fits = Math.max(0.5, Math.min(0.7, fitting(Math.max(time, 16.7 * FULL), cost)))
    fits = Math.min(1, fits)
    if (fits < this.part - 0.02) { this.part = fits; this.calm = 0; if (!this.known) this.patience = Math.min(60, this.patience * 2); return }
    // Up again only after a while, and in steps too small to see.
    this.calm = fits > this.part + (fits < 1 ? 0.04 : 0) ? this.calm + past : 0
    if (this.calm > this.patience) this.part = Math.min(fits, this.part + 0.03)
  }
}
