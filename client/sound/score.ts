/** The music. The menu has its theme. A match has one piece in four layers, which come in one after another as it gets hot, and short pieces for how it ends. */
import { Player } from './long.ts'
import { level, times } from './mix.ts'
import type { Bank } from './pack.ts'
import { settings } from '../settings.ts'

/** The layers of the match piece, and between which heats each of them comes in. */
const WAR = [['war_low', 0.02, 0.2], ['war_run', 0.2, 0.42], ['war_hit', 0.42, 0.7], ['war_call', 0.72, 1]] as const
/** How loud the four are together, how long one bar of them is, and how hot it is behind the loading screen. */
const TOGETHER = -14.5, BAR = 2, WAITING = 0.42
/** The menu themes, and the pack each lies in: Late Watch, slow and hazy, and Anthem, strings, horns and drums. Only the one that was chosen is fetched. */
const THEMES: Record<string, string> = { late_watch: 'night', theme: 'theme' }
export const THEME_NAMES = ['Late Watch', 'Anthem'] as const
const packOf = (name: string) => THEMES[name] ?? 'score'
/** 'theme' means whichever menu theme somebody chose. */
const chosen = (name: string) => (name === 'theme' ? (settings.menuMusic === 1 ? 'theme' : 'late_watch') : name)
/** What plays once, and when it is over. */
type Single = { player: Player; ends: number }

export class Score {
  private ctx: AudioContext | null = null; private bus!: GainNode
  /** What goes on all the time, `theme`, `load` or nothing, and what plays over it to its end. */
  private wanted = ''; private theme: Player | null = null; private themeName = ''; private once: Single | null = null; private hot = 0; private turn = 0
  /** The match piece: when it began, and its layers with how much of each is wanted. One that is silent is not played at all. */
  private war: { from: number; layers: { player: Player | null; now: number }[] } | null = null
  constructor(readonly bank: Bank) {}
  start(ctx: AudioContext, bus: GainNode) { this.ctx = ctx; this.bus = bus; this.settle() }

  /** 0 is silence, 1 the last seconds of a close match. */
  heat(k: number) { if (Math.abs(k - this.hot) < 0.01 && (k > 0) === (this.hot > 0)) return; this.hot = k; this.settle() }
  play(name: string, once = false) {
    if (once) { this.single(name); return }
    name = chosen(name)
    if (name !== this.wanted) { this.wanted = name; if (name) void this.bank.load(packOf(name)).then(() => this.settle()) }
    this.settle()
  }
  private single(name: string) {
    const c = this.ctx, what = c && this.bank.piecewise(name); if (!c || !what) return
    // A moment to unpack its beginning.
    this.once?.player.stop(0.75); const from = c.currentTime + 0.04; this.once = { player: new Player(c, what, this.bus, false, from, times(level(name).loud - what.loud)), ends: from + what.secs }; this.settle()
  }
  /** Starts and stops what goes on all the time, so that it fits what is wanted and how hot it is. */
  private settle() {
    const c = this.ctx; if (!c) return
    const now = c.currentTime, alone = !this.once || this.once.ends < now + 2, heat = Math.max(this.hot, this.wanted === 'load' ? WAITING : 0)
    if (this.theme && (this.themeName !== this.wanted || !alone)) { this.theme.stop(2); this.theme = null }
    if (!this.theme && this.wanted in THEMES) {
      const what = alone ? this.bank.piecewise(this.wanted) : null
      if (what) { this.theme = new Player(c, what, this.bus, true, now); this.themeName = this.wanted; this.theme.gain.gain.setTargetAtTime(times(level(this.wanted).loud - what.loud), now, 0.8) }
      else if (!alone) { clearTimeout(this.turn); this.turn = window.setTimeout(() => this.settle(), (this.once!.ends - now - 1.9) * 1000) }
    }
    if (heat <= 0) { for (const l of this.war?.layers ?? []) l.player?.stop(1.8); this.war = null; return }
    if (!this.war) {
      if (!this.bank.piecewise('war_low')) { void this.bank.load('score').then(() => { if (this.bank.has('war_low')) this.settle() }); return }
      this.war = { from: now + 0.05, layers: WAR.map(() => ({ player: null, now: 0 })) }
    }
    // A layer comes in with the next bar, and leaves when it likes.
    const war = this.war, full = times(level('war').loud - TOGETHER), next = war.from + Math.ceil(Math.max(0, now - war.from) / BAR) * BAR
    WAR.forEach(([name, a, b], i) => {
      const l = war.layers[i], k = Math.max(0, Math.min(1, (heat - a) / (b - a))) ** 0.6, up = k > l.now; if (Math.abs(k - l.now) < 0.01) return
      l.now = k; if (k === 0) { l.player?.stop(1.5); l.player = null; return }
      const g = (l.player ??= new Player(c, this.bank.piecewise(name)!, this.bus, true, war.from)).gain.gain; g.cancelScheduledValues(now); g.setTargetAtTime(k * full, up ? next : now, up ? 0.06 : 0.5)
    })
  }
}
