/** Work for the graphics card that can wait: pictures on their way to it. Behind a loading screen it runs as fast as it goes. While somebody plays it takes one small step a picture, so nothing that arrives late is ever felt. */
import type { WebGLRenderer } from 'three'

/** A job hands back after every step that is worth a pause. */
type Job = Generator<void, void>
class Spread {
  /** Whether a match is on the screen. */
  gentle = false
  private jobs: { job: Job; done(): void; bad(e: unknown): void }[] = []; private running = false; private r!: WebGLRenderer
  start(r: WebGLRenderer) { this.r = r }
  /** Done when all of the job is. */
  run(job: Job) { return new Promise<void>((done, bad) => { this.jobs.push({ job, done, bad }); if (!this.running) { this.running = true; setTimeout(this.some, 0) } }) }
  /** The card has lost everything, and with it what the jobs were made of. */
  drop() { this.jobs = [] }
  private step() {
    const j = this.jobs[0]
    try { if (j.job.next().done) { this.jobs.shift(); j.done() } } catch (e) { this.jobs.shift(); j.bad(e) }
  }
  private some = () => {
    const { gentle } = this, end = performance.now() + 5
    if (this.jobs.length) { do this.step(); while (!gentle && this.jobs.length && performance.now() < end); this.r.resetState() }
    if (!this.jobs.length) this.running = false; else if (gentle) requestAnimationFrame(this.some); else setTimeout(this.some, 3)
  }
}
export const spread = new Spread()
