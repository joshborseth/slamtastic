/** How long it takes from a press until the picture that answers it is done: from the moment the browser has for the press to the one in which the card has finished that frame. What the mouse and the screen add themselves no page can know. */
export class Delay {
  private waits: { done: WebGLSync; from: number }[] = []; private kept: number[] = []; private bell = new MessageChannel()
  constructor(private gl: WebGL2RenderingContext) { this.bell.port1.onmessage = () => this.look() }
  /** Right after a frame was drawn that answers a press made at `from`. */
  drawn(from: number) {
    const done = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!done) return
    this.gl.flush(); this.waits.push({ done, from }); if (this.waits.length === 1) this.bell.port2.postMessage(0)
  }
  /** Looks again and again until the card is done, which takes a few milliseconds and only happens while the number is shown. */
  private look() {
    const { gl, waits } = this, now = performance.now()
    while (waits.length && (gl.isContextLost() || now - waits[0].from > 500 || gl.getSyncParameter(waits[0].done, gl.SYNC_STATUS) === gl.SIGNALED)) { const w = waits.shift()!; gl.deleteSync(w.done); const ms = now - w.from; if (ms < 500) { this.kept.push(ms); if (this.kept.length > 15) this.kept.shift() } }
    if (waits.length) this.bell.port2.postMessage(0)
  }
  /** The middle one of the last presses in ms, or 0 before the first. */
  get ms() { return [...this.kept].sort((a, b) => a - b)[this.kept.length >> 1] ?? 0 }
  get all(): readonly number[] { return this.kept }
}
