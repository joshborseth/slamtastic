/** Decides when the picture leaves our own eyes: the way in, killcams, the final kill, the winners and the last scoreboard. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { LIGHT } from '../gfx/sides.ts'
import { settings } from '../settings.ts'
import { Entrance } from './entrance.ts'
import { BestPlay, FinalKill, KillCam } from './killcam.ts'
import { Rows } from './rows.ts'
import { Stage } from './stage.ts'
import type { Clip, Deed } from './tape.ts'
import { floats } from './util.ts'

const M = L.Match, P = L.Player
/** Seconds one looks at how it happened before the film of it begins, where one comes back soon and where not, how long the word of the end stands alone, and how long after a round its last kill is shown again. */
const DOWN = 0.5, FUSE_DOWN = 0.8, WORD = 1.8, ROUND = 0.8
/** The film of a round goes on until the next one begins, and so much longer if word of that is late: nobody wants to see the old place once more for a blink. */
const LATE = 0.5
/** A filmed moment. `frame` moves the camera and answers false when it is over. `plain` is one to look at people and not to tell friend from foe. */
export interface Scene { frame(dt: number): boolean; end(): void; skip?(): void; readonly plain?: boolean }

export class Director {
  private scene: Scene | null = null; private round = -1; private waited = 0; private played = false; private after = 0; private ended = 0; private step = 0; private seen = false; private wasAlive = true; private skipEarly = false; /** The deed whose film is being read. */ private due: Deed | undefined
  /** The kill that won the match, once its film has run at the end of the last round. */
  private told: Deed | null = null
  /** Every filmed moment of the end has been shown, or skipped. */
  done = false
  constructor(private g: Game) {}
  get on() { return !!this.scene }
  /** The end is being told: nobody looks through their own eyes any more. */
  get away() { return this.step > 0 }
  /** Whether the film wants the server to hold respawn past the mode minimum. */
  get holding() {
    if (!settings.killcam) return false
    if (this.scene instanceof KillCam) return !this.scene.want
    const d = this.g.eyes.dead
    return !this.scene && !this.g.alive && this.g.mode !== L.M_FUSE && !!d && !this.seen && !!d.deed && !this.skipEarly
  }

  /** True while a scene has the picture. */
  frame(dt: number): boolean {
    this.choose(dt); this.g.replay.prepare(); LIGHT.value = this.scene?.plain ? 0 : Math.min(1, LIGHT.value + dt * 2)
    if (!this.scene) return false
    if (this.g.input.took()) this.skip()
    if (this.scene && !this.scene.frame(dt)) this.cut(null)
    return !!this.scene
  }
  skip() { if (this.scene?.skip) this.scene.skip() }
  /** A film that still runs has to be over before the next one is made: both use the same replay. */
  private cut(to: Scene | null) {
    if (this.scene instanceof KillCam && !to && this.g.mode === L.M_FUSE && this.g.eyes.dead) this.g.eyes.dead.readyWatch = true
    this.scene?.end(); this.scene = to; this.g.input.took()
  }

  private choose(dt: number) {
    const g = this.g, m = g.last!.match, phase = m[M.phase], left = floats(m)[M.phase_t]
    if (g.over) { this.finish(dt); return }
    if (phase === 0) {
      // The way in is shown once. A new round, and whoever comes in when it has nearly begun, goes straight to work.
      if (this.round !== m[M.round] && g.alive) { this.round = m[M.round]; this.waited = 0; this.played = false; g.replay.forget(); this.cut(this.round > 0 || left < 2.6 || g.mode === L.M_RANGE ? null : Rows.fits(g, left) ? new Rows(g) : new Entrance(g, true)) }
      return
    }
    // Whoever was in another tab while it began has not seen the way in, but it is a new round all the same: no film of the last one goes on in it.
    if (this.round !== m[M.round]) { this.round = m[M.round]; this.waited = 0; this.played = false; if (this.scene) this.cut(null) }
    if (phase === 2) {
      // The tape has nothing to show of a round that nobody's deed has ended, or in which nobody fell.
      if (this.waited === 0) this.ready(m[M.winner])
      this.waited += dt
      if (this.waited > ROUND && !this.played) { this.played = true; const c = g.tape.final(m[M.winner]); if (c && left > 2.8) { if (g.settled) this.told = c.deed; this.cut(null); this.cut(new FinalKill(g, c, left + LATE, false, true)) } }
      return
    }
    // Down: a look back first, then through the eyes of whoever did it.
    if (g.alive) { if (this.scene) this.cut(null); if (this.wasAlive === false) g.replay.forget(); this.seen = false; this.skipEarly = false; this.wasAlive = true; return }
    if (this.wasAlive) { this.wasAlive = false; this.due = undefined; g.input.took() }
    const d = g.eyes.dead
    if (d && !this.seen && d.deed && this.due !== d.deed && settings.killcam) { g.replay.ahead(g.tape.clip((this.due = d.deed))); this.dress(d.deed) }
    if (d && !this.seen && !this.scene && d.time > 0.25 && g.input.took()) this.skipEarly = true
    if (d && !this.seen && d.deed && d.time > (g.mode === L.M_FUSE ? FUSE_DOWN : DOWN)) {
      this.seen = true; if (!settings.killcam) { d.readyWatch = true; return }
      const left = g.mode === L.M_FUSE ? 9 : Math.max(0, g.rules.own.f[P.spawn_t])
      if (g.mode === L.M_FUSE || !this.skipEarly || left > 0.45) {
        if (this.scene) this.cut(null)
        const s = new KillCam(g, g.tape.clip(d.deed), this.skipEarly && g.mode !== L.M_FUSE)
        if (s.ready) this.cut(s)
      }
    }
  }
  /** After the last point: the word, the final kill, the best play, the winners, the numbers. */
  private finish(dt: number) {
    const g = this.g
    if (this.done || this.scene && this.step > 0) return
    const w = g.winner >= 0 ? g.winner : g.last!.match[M.winner], s = g.series, on = !!s && w < 2 && (s.wins[w] + 1) * 2 <= s.plan.length
    if (this.step === 0) { if (this.after === 0) { this.ended = performance.now(); this.cut(null); this.ready(w, !on) } this.after += dt; if (this.after < WORD) return }
    this.step++
    // With a best play to come the final kill is told in short, and not at all to those who saw it a moment ago. Between two maps of a series nobody wants to see more than that kill.
    const play = on ? null : g.tape.play(); if (this.step === 1) { const c: Clip | null = g.tape.final(w > 1 ? 0 : w); if (c && c.deed !== this.told) { this.cut(new FinalKill(g, c, 99, !!play || on)); if (play) g.replay.ahead({ deed: play.deeds[0], raw: play.raw }); return } this.step++ }
    // Where pictures come slowly the scenes take longer, and the numbers have to come before everybody is back in the lobby.
    const late = performance.now() - this.ended
    if (this.step === 2) { const s = play && late < 9000 ? new BestPlay(g, play) : null; if (s?.ready) { this.cut(s); return } this.step++ }
    if (this.step === 3 && !on) { const s = late < 15000 ? Stage.make(g, w) : null; if (s) { this.cut(s); return } this.step++ }
    this.done = true; g.cine.close(); g.finished()
  }
  /** Gets the film of how it ended, and the hands and the gun of whoever did it, before it starts. With `best` the best play is the first one, if that kill has been told already or there is none. */
  private ready(w: number, best = false) {
    const side = w > 1 ? 0 : w, { tape, replay } = this.g, d = tape.last(side), p = best && (!d || d === this.told) ? tape.playing() : null, c = p ? { deed: p.deeds[0], raw: p.raw } : tape.soon(side)
    if (c) replay.ahead(c); if (p) this.dress(...p.deeds); else if (d) this.dress(d)
  }
  /** Their hands, with the gun it was done with: what they hold by now may be another one. */
  private dress(...deeds: Deed[]) { const o = this.g.people.get(deeds[0].by); if (o) this.g.pov.dress(o, deeds.filter(d => d.how <= L.BENNY).map(d => [d.how, d.kit ?? 0])) }
  dispose() { this.cut(null); LIGHT.value = 1 }
}
