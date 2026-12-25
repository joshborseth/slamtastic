/** Decides when the picture leaves our own eyes: the way in, killcams, the final kill, the winners and the last scoreboard. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { LIGHT } from '../gfx/sides.ts'
import { Entrance } from './entrance.ts'
import { FinalKill, KillCam } from './killcam.ts'
import { Stage } from './stage.ts'
import type { Clip } from './tape.ts'
import { floats } from './util.ts'

const M = L.Match, P = L.Player
/** A filmed moment. `frame` moves the camera and answers false when it is over. `plain` is one to look at people and not to tell friend from foe. */
export interface Scene { frame(dt: number): boolean; end(): void; skip?(): void; readonly plain?: boolean }

export class Director {
  private scene: Scene | null = null; private round = -1; private waited = 0; private played = false; private after = 0; private step = 0; private seen = false; private wasAlive = true; private skipEarly = false
  /** Every filmed moment of the end has been shown, or skipped. */
  done = false
  constructor(private g: Game) {}
  get on() { return !!this.scene }
  /** The end is being told: nobody looks through their own eyes any more. */
  get away() { return this.step > 0 }
  /** Whether the film wants the server to hold respawn past the mode minimum. */
  get holding() {
    if (this.scene instanceof KillCam) return !this.scene.want
    const d = this.g.eyes.dead
    return !this.scene && !this.g.alive && this.g.mode !== L.M_FUSE && !!d && !this.seen && !!d.deed && !this.skipEarly
  }

  /** True while a scene has the picture. */
  frame(dt: number): boolean {
    this.choose(dt); LIGHT.value = this.scene?.plain ? 0 : Math.min(1, LIGHT.value + dt * 2)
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
      // A new round. Whoever comes in when it has nearly begun goes straight to work.
      if (this.round !== m[M.round] && g.alive) { this.round = m[M.round]; this.waited = 0; this.played = false; this.cut(left > 2.6 && g.mode !== L.M_RANGE ? new Entrance(g, this.round === 0) : null) }
      return
    }
    this.round = m[M.round]
    if (phase === 2) {
      if (this.waited === 0) this.ready(m[M.winner])
      this.waited += dt
      if (this.waited > 1.0 && !this.played) { this.played = true; const c = g.tape.final(m[M.winner]); if (c && left > 2.8) { this.cut(null); this.cut(new FinalKill(g, c, left - 0.25)) } }
      return
    }
    // Down: a look back first, then through the eyes of whoever did it.
    if (g.alive) { if (this.scene) this.cut(null); this.seen = false; this.skipEarly = false; this.wasAlive = true; return }
    if (this.wasAlive) { this.wasAlive = false; g.input.took() }
    const d = g.eyes.dead
    if (d && !this.seen && !this.scene && d.time > 0.25 && g.input.took()) this.skipEarly = true
    if (d && !this.seen && d.deed && d.time > (g.mode === L.M_FUSE ? 1.0 : 0.75)) {
      this.seen = true
      const left = g.mode === L.M_FUSE ? 9 : Math.max(0, g.rules.own.f[P.spawn_t])
      if (g.mode === L.M_FUSE || !this.skipEarly || left > 0.45) {
        if (this.scene) this.cut(null)
        const s = new KillCam(g, g.tape.clip(d.deed), this.skipEarly && g.mode !== L.M_FUSE)
        if (s.ready) this.cut(s)
      }
    }
  }
  /** After the last point: the word, the final kill, the winners, the numbers. */
  private finish(dt: number) {
    const g = this.g
    if (this.done || this.scene && this.step > 0) return
    if (this.step === 0) { if (this.after === 0) { this.cut(null); this.ready(g.winner >= 0 ? g.winner : g.last!.match[M.winner]) } this.after += dt; if (this.after < 2.6) return }
    const w = g.winner >= 0 ? g.winner : g.last!.match[M.winner]
    this.step++
    if (this.step === 1) { const c: Clip | null = g.tape.final(w > 1 ? 0 : w); if (c) { this.cut(new FinalKill(g, c, 99)); return } this.step++ }
    if (this.step === 2) { const s = Stage.make(g, w); if (s) { this.cut(s); return } this.step++ }
    this.done = true; g.cine.close(); g.finished()
  }
  /** Gets the hands and the gun of whoever ends it, before their film starts. */
  private ready(w: number) { const d = this.g.tape.last(w > 1 ? 0 : w), o = d && this.g.people.get(d.by); if (o) this.g.pov.dress(o, d.how < L.GUNS ? [[d.how, d.kit ?? 0]] : []) }
  dispose() { this.cut(null); LIGHT.value = 1 }
}
