/** Two ways to show a kill again: from the eyes of whoever did it while we wait, and as a small film when it was the last one. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import type { Scene } from './director.ts'
import { lamp } from './lamp.ts'
import { flight, orbit, ride, type Shot } from './shots.ts'
import type { Clip } from './tape.ts'
import { ease, mix, V } from './util.ts'

const RATE = 60, head = new V(), beside = new V()
export class KillCam implements Scene {
  readonly ready: boolean
  /** True once the player asked to skip or the film finished, so the server may bring them back as soon as the mode minimum is up. */
  want = false
  private over = false; private waitOut = 0
  constructor(private g: Game, c: Clip, skipNow = false) {
    const o = g.people.get(c.deed.by), before = 3.5
    this.ready = !!o && g.replay.start(c, c.deed.by, before * RATE)
    if (!this.ready) return
    const hp = c.deed.hp ?? g.replay.hpAt(c.deed.tick, c.deed.by)
    const deed = hp !== undefined ? { ...c.deed, hp } : c.deed
    this.want = skipNow
    g.pov.enter(o!, g.replay.guns(c.deed.by)); g.sound.play('replay'); g.cine.open('killcam', deed)
  }
  frame(dt: number) {
    const g = this.g, r = g.replay, o = g.people.get(r.eyes)
    if (!o || this.over) return false
    const fuse = g.mode === L.M_FUSE, left = fuse ? 0 : Math.max(0, g.rules.own.f[L.Player.spawn_t])
    if (!fuse) g.cine.count(left)
    if (r.since > 0.45 * RATE) {
      if (fuse) return false
      this.want = true; this.waitOut += dt
      return this.waitOut < 1.8
    }
    // Always shown at its own speed, never squeezed to fit a short timer.
    r.speed = 1
    r.frame(dt); if (o.seen?.alive && !o.man.dead) g.pov.frame(dt, o)
    return true
  }
  skip() { this.want = true; if (this.g.mode === L.M_FUSE) this.over = true }
  end() { this.g.replay.stop(); this.g.cine.close() }
}

export class FinalKill implements Scene {
  private part: 'eyes' | 'shot' = 'eyes'; private shot: Shot | null = null; private time = 0; private slow = false; private over = false; private short: boolean
  constructor(private g: Game, private c: Clip, private room: number) {
    const o = g.people.get(c.deed.by); this.short = room < 7
    if (!o || !g.replay.start(c, c.deed.by, (this.short ? 1.4 : 2.9) * RATE)) { this.over = true; return }
    g.pov.enter(o, g.replay.guns(c.deed.by)); g.sound.play('final'); g.sound.music('last_kill', true); g.sound.say('final_kill', 6); g.cine.open('final', c.deed)
  }
  /** From beside it, it is a film. */
  get plain() { return this.part === 'shot' }
  frame(dt: number) {
    const g = this.g, r = g.replay, look = g.view.look
    this.time += dt
    if (this.over || this.time > this.room) return false
    if (this.part === 'eyes') {
      const o = g.people.get(r.eyes)
      if (!o) return false
      // Time thickens just before the shot that decides it.
      const near = ease((r.since + 16) / 14); r.speed = mix(1, 0.2, near); look.slow = near
      if (near > 0.2 && !this.slow) { this.slow = true; g.sound.play('slow') }
      r.frame(dt); if (o.seen?.alive && !o.man.dead) g.pov.frame(dt * r.speed, o)
      if (r.since > (this.c.deed.kind === 'score' ? 6 : 5)) this.turn()
      return true
    }
    const more = this.shot!(dt), them = g.people.get(this.c.deed.to)
    if (them) { them.man.headTop(head); beside.copy(g.view.camera.position).sub(head).normalize().multiplyScalar(1.8).add(head); beside.y += them.man.dead ? 1.5 : 0.8; lamp(g, beside, them.man.dead ? 22 : 34, 7) }
    if (r.since > 14 + (this.c.deed.kind === 'kill' ? flight(this.c.deed.far) : 0)) g.cine.reveal(this.c.deed)
    return more
  }
  /** The same moment from beside it. */
  private turn() {
    const g = this.g, d = this.c.deed, gun = d.how < L.GUNS
    g.pov.leave(); g.view.cut = true; g.view.handsOn = false; this.part = 'shot'; g.things.bare = true; g.view.look.flash = 0.35
    this.shot = d.kind === 'kill' && gun && d.far > 8 ? ride(g, d, flight(d.far), this.short) : orbit(g, d, this.short)
  }
  skip() { this.over = true }
  end() { const k = this.g.view.look; k.slow = 0; k.focus = 0; this.g.things.bare = false; this.g.replay.stop(); this.g.cine.close(); this.g.view.look.dark = 1 }
}
