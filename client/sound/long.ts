/** Plays something long, such as music or the sea, a piece at a time: only what is heard now and what comes next is unpacked. */
import { RATE, type Long } from './pack.ts'

/** Pieces overlap by this much, and one fades into the other. They are the same recording there, so nobody hears it. */
const SEAM = 0.01

export class Player {
  readonly gain: GainNode
  private off = false; private gone = false; private pending = 0; private on = new Set<AudioBufferSourceNode>(); private from: number
  /** `from` is when its first moment is due. That may be long ago: then it comes in where it would be by now. */
  constructor(private c: AudioContext, private what: Long, to: AudioNode, private loop: boolean, from: number, loud = 0) {
    this.gain = c.createGain(); this.gain.gain.value = loud; this.gain.connect(to); this.from = Math.round(from * RATE) / RATE
    const now = c.currentTime; let i = 0; while (this.due(i + 1) < now) i++
    void this.play(i); void this.play(i + 1)
  }
  /** Disconnects once every started piece has ended and no more are pending. */
  private finish() {
    if (this.gone || this.on.size || (!this.off && this.pending)) return
    this.gone = true; this.gain.disconnect()
  }
  /** When a piece begins. For a loop they count on for ever. */
  private due(i: number) { const { many, secs, at } = this.what; return this.from + Math.floor(i / many) * secs + at(i % many) }
  private async play(i: number): Promise<void> {
    const { c, what } = this, start = this.due(i), end = this.due(i + 1), last = !this.loop && i === what.many - 1
    if (this.off || (!this.loop && i >= what.many)) { this.finish(); return }
    if (c.currentTime < end) {
      this.pending++
      let buffer: AudioBuffer | null = null
      // A piece that cannot be unpacked is a silence as long as it, or this would ask for one after the other without a pause.
      try { buffer = await what.piece(i % what.many).catch(() => null); if (!buffer) await new Promise(r => setTimeout(r, Math.max(0, end - c.currentTime) * 1000)) } finally { this.pending-- }
      const now = c.currentTime + 0.005
      if (this.off) { this.finish(); return }
      if (buffer && now < end) {
        const src = c.createBufferSource(), g = c.createGain(), first = i === 0 && now <= start, t = first ? start : Math.max(start - SEAM, now); src.buffer = buffer; src.connect(g); g.connect(this.gain)
        if (!first) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + SEAM) }
        if (!last) { g.gain.setValueAtTime(1, Math.max(t + SEAM, end - SEAM)); g.gain.linearRampToValueAtTime(0, Math.max(t + SEAM, end)) }
        src.start(t, what.lead + t - start, end - t); this.on.add(src)
        src.onended = () => { this.on.delete(src); src.disconnect?.(); g.disconnect(); if (this.off) this.finish(); else void this.play(i + 2) }
        return
      }
    }
    // Too late for this one, as after a long pause.
    return this.play(i + 2)
  }
  /** Fades out over about `time` seconds, and is gone. */
  stop(time: number) {
    const t = this.c.currentTime; this.off = true; this.gain.gain.cancelScheduledValues(t); this.gain.gain.setTargetAtTime(0, t, time / 3)
    for (const s of this.on) s.stop(t + time * 2)
    this.finish()
  }
}
