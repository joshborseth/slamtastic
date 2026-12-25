/** Work for the graphics card that can wait: pictures on their way to it. Behind a loading screen it runs as fast as it goes. While somebody plays it takes one small step a picture, so nothing that arrives late is ever felt. */
import type { WebGLRenderer } from 'three'

/** A job hands back after every step that is worth a pause. */
type Job = Generator<void, void>
class Spread {
  /** Whether a match is on the screen. */
  gentle = false
  /** Whether a loading screen is up, where nobody waits for a frame. */
  haste = false
  private jobs: { job: Job; done(): void; bad(e: unknown): void }[] = []; private running = false; private r!: WebGLRenderer; private under: WebGLSync[] = []
  /** Whether any GPU texture upload or compression work is still queued or running. */
  get busy() { return this.running || this.jobs.length > 0 }
  start(r: WebGLRenderer) { this.r = r }
  /** Done when all of the job is. */
  run(job: Job) { return new Promise<void>((done, bad) => { this.jobs.push({ job, done, bad }); if (!this.running) { this.running = true; setTimeout(this.some, 0) } }) }
  /** The card has lost everything, and with it what the jobs were made of. Nobody shall wait for them. */
  drop() { for (const j of this.jobs) j.done(); this.jobs = []; this.under = [] }
  private step() {
    const j = this.jobs[0]
    try { if (j.job.next().done) { this.jobs.shift(); j.done() } } catch (e) { this.jobs.shift(); j.bad(e) }
  }
  private some = () => {
    const { gentle, haste, under } = this, gl = this.r.getContext() as WebGL2RenderingContext, end = performance.now() + (haste ? 12 : 5)
    while (under.length && (gl.isContextLost() || gl.getSyncParameter(under[0], gl.SYNC_STATUS) !== gl.UNSIGNALED)) gl.deleteSync(under.shift()!)
    if (!this.jobs.length) { for (const u of under.splice(0)) gl.deleteSync(u); this.running = false; return }
    // The card never has more than two lots before it: given more, it would make the page wait instead.
    if (under.length > 1) return void setTimeout(this.some, 2)
    do this.step(); while (!gentle && this.jobs.length && performance.now() < end)
    this.r.resetState(); const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (mark) under.push(mark); gl.flush()
    if (gentle) requestAnimationFrame(this.some); else setTimeout(this.some, haste ? 0 : 3)
  }
}
export const spread = new Spread()
