/** The music. The menu has its theme. A match has one piece in four layers, which come in one after another as it gets hot, and short pieces for how it ends. */
import { level, times } from './mix.ts'
import type { Bank } from './pack.ts'

/** The layers of the match piece, and between which heats each of them comes in. */
const WAR = [['war_low', 0.02, 0.2], ['war_run', 0.2, 0.42], ['war_hit', 0.42, 0.7], ['war_call', 0.72, 1]] as const
/** How loud the four are together, how long one bar of them is, and how hot it is behind the loading screen. */
const TOGETHER = -14.5, BAR = 2, WAITING = 0.42
const packOf = (name: string) => (name === 'theme' ? 'theme' : 'score')
type Voice = { src: AudioBufferSourceNode; gain: GainNode; now: number }
type Song = { voices: Voice[]; from: number; ends: number }

export class Score {
  private ctx: AudioContext | null = null; private bus!: GainNode
  /** What goes on all the time, `theme`, `load` or nothing, and what plays over it to its end. */
  private wanted = ''; private theme: Song | null = null; private war: Song | null = null; private once: Song | null = null; private hot = 0; private turn = 0
  constructor(readonly bank: Bank) {}
  start(ctx: AudioContext, bus: GainNode) { this.ctx = ctx; this.bus = bus; this.settle() }

  /** 0 is silence, 1 the last seconds of a close match. */
  heat(k: number) { if (Math.abs(k - this.hot) < 0.01 && (k > 0) === (this.hot > 0)) return; this.hot = k; this.settle() }
  play(name: string, once = false) {
    if (once) { this.single(name); return }
    if (name !== this.wanted) { this.wanted = name; if (name) void this.bank.load(packOf(name)).then(() => this.settle()) }
    this.settle()
  }
  private single(name: string) {
    const c = this.ctx, take = c && this.bank.next(name); if (!c || !take) return
    if (this.once) this.fade(this.once, 0.25)
    this.once = { voices: [this.voice(take.buffer, times(level(name).loud - take.loud), false, 0.004)], from: c.currentTime, ends: c.currentTime + take.secs }; this.settle()
  }
  /** Starts and stops what goes on all the time, so that it fits what is wanted and how hot it is. */
  private settle() {
    const c = this.ctx; if (!c) return
    const now = c.currentTime, alone = !this.once || this.once.ends < now + 2, heat = Math.max(this.hot, this.wanted === 'load' ? WAITING : 0)
    if (this.theme && (this.wanted !== 'theme' || !alone)) { this.fade(this.theme, 0.7); this.theme = null }
    if (!this.theme && this.wanted === 'theme') {
      const take = alone ? this.bank.next('theme') : null
      if (take) this.theme = { voices: [this.voice(take.buffer, times(level('theme').loud - take.loud), true, 0.8, take.lead, take.secs)], from: now, ends: Infinity }
      else if (!alone) { clearTimeout(this.turn); this.turn = window.setTimeout(() => this.settle(), (this.once!.ends - now - 1.9) * 1000) }
    }
    if (heat <= 0) { if (this.war) { this.fade(this.war, 0.6); this.war = null } return }
    if (!this.war) {
      const takes = WAR.map(([n]) => this.bank.next(n)); if (takes.some(t => !t)) { void this.bank.load('score').then(() => { if (this.bank.has('war_low')) this.settle() }); return }
      const at = now + 0.05; this.war = { voices: takes.map(t => this.voice(t!.buffer, 0, true, 0, t!.lead, t!.secs, at)), from: at, ends: Infinity }
    }
    // A layer comes in with the next bar, and leaves when it likes.
    const war = this.war, full = times(level('war').loud - TOGETHER), next = war.from + Math.ceil(Math.max(0, now - war.from) / BAR) * BAR
    WAR.forEach(([, a, b], i) => { const v = war.voices[i], k = Math.max(0, Math.min(1, (heat - a) / (b - a))) ** 0.6, up = k > v.now; if (Math.abs(k - v.now) < 0.01) return; v.now = k; v.gain.gain.cancelScheduledValues(now); v.gain.gain.setTargetAtTime(k * full, up ? next : now, up ? 0.06 : 0.5) })
  }
  private voice(buffer: AudioBuffer, loud: number, loop: boolean, rise: number, lead = 0, secs = 0, at = 0): Voice {
    const c = this.ctx!, src = c.createBufferSource(), gain = c.createGain(), t = Math.max(at, c.currentTime); src.buffer = buffer; gain.gain.value = 0
    if (loop) { src.loop = true; src.loopStart = lead; src.loopEnd = lead + secs }
    if (loud) gain.gain.setTargetAtTime(loud, t, rise); src.connect(gain); gain.connect(this.bus); src.start(t, lead); return { src, gain, now: 0 }
  }
  private fade(s: Song, time: number) { const t = this.ctx!.currentTime; for (const v of s.voices) { v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, time); v.src.stop(t + time * 6) } }
}
