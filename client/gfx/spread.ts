/** Work for the graphics card that can wait: pictures on their way to it. Behind a loading screen it runs as fast as it goes. While somebody plays it takes one small step a picture, so nothing that arrives late is ever felt. */
import type { WebGLRenderer } from 'three'
import { breath, turn } from './breath.ts'

/** A job hands back after every step that is worth a pause. */
type Job = Generator<void, void>
/** Steps in one lot. More than this at once, and the card would not be through with them when the next picture is due. */
const LOT = 24
class Spread {
  /** Whether a match is on the screen. */
  gentle = false
  /** Whether a loading screen is up, where nobody waits for a frame. */
  haste = false
  private jobs: { job: Job; done(): void; bad(e: unknown): void }[] = []; private running = false; private r!: WebGLRenderer; private mark: WebGLSync | null = null; private stale = false
  /** Whether any picture is still on its way through here. */
  get busy() { return this.running || this.jobs.length > 0 }
  start(r: WebGLRenderer) { this.r = r }
  /** The card was given programs to build. Pictures wait until it is through with them. */
  hold() { this.stale = true }
  /** Done when all of the job is. */
  run(job: Job) { return new Promise<void>((done, bad) => { this.jobs.push({ job, done, bad }); if (!this.running) { this.running = true; setTimeout(this.some, 0) } }) }
  /** The same for work the card has no part in, all at once if nobody plays. Should the card lose everything halfway, the rest is done nevertheless: half a gun would stay half a gun. */
  async whole(job: Job) { if (this.gentle) await this.run(job); for (const _ of job); }
  /** For work the card has no part in and that has something to show in the end: a step with every picture while somebody plays, all of it at once if nobody does. */
  async made<T>(job: Generator<void, T>) { for (;;) { const n = job.next(); if (n.done) return n.value; if (this.gentle) await turn() } }
  /** The card has lost everything, and with it what the jobs were made of. Nobody shall wait for them. */
  drop() { for (const j of this.jobs) j.done(); this.jobs = []; this.mark = null }
  private step() {
    const j = this.jobs[0]
    try { if (j.job.next().done) { this.jobs.shift(); j.done() } } catch (e) { this.jobs.shift(); j.bad(e) }
  }
  /** In a tab in the background a browser lets a timer ring once a second. A match that begins there has to be ready when somebody comes back to it, and there is no picture to hold up. */
  private later(ms: number) { if (document.hidden) void breath().then(this.some); else setTimeout(this.some, ms) }
  private some = () => {
    if (!this.jobs.length) { this.running = false; return }
    const { haste } = this, gentle = this.gentle && !document.hidden, gl = this.r.getContext() as WebGL2RenderingContext, end = performance.now() + (haste ? 12 : 5); let n = 0
    // Not before the card is through with everything it was given: while it builds programs, a picture handed to it would hold the page until it is done with them.
    if (!gentle) {
      if (this.stale && this.mark) { gl.deleteSync(this.mark); this.mark = null }
      if (!this.mark) { this.stale = false; this.mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush() }
      if (this.mark && !gl.isContextLost() && gl.getSyncParameter(this.mark, gl.SYNC_STATUS) === gl.UNSIGNALED) return this.later(2)
      if (this.mark) gl.deleteSync(this.mark); this.mark = null
    }
    do this.step(); while (!gentle && this.jobs.length && ++n < LOT && performance.now() < end)
    this.r.resetState()
    if (gentle) void turn().then(this.some); else this.later(haste ? 0 : 3)
  }
}
export const spread = new Spread()
