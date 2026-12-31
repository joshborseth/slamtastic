/** Two ways to show a kill again: from the eyes of whoever did it while we wait, and as a small film when it was the last one. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import type { Scene } from './director.ts'
import { follow } from './follow.ts'
import { lamp } from './lamp.ts'
import { defuse, flight, orbit, ride, round, type Shot } from './shots.ts'
import type { Clip, Deed, Play } from './tape.ts'
import { clamp, ease, mix, V } from './util.ts'

const RATE = 60, head = new V(), beside = new V()
/** So many seconds before a deed its film begins at least and at most, and so long it goes on after it. Whoever has to wait longer anyway sees more. */
const LEAST = 2, MOST = 3.4, TAIL = 0.3
export class KillCam implements Scene {
  readonly ready: boolean
  /** True once the player asked to skip or the film finished, so the server may bring them back as soon as the mode minimum is up. */
  want = false
  private over = false; private waitOut = 0
  constructor(private g: Game, c: Clip, skipNow = false) {
    const o = g.people.get(c.deed.by), before = g.mode === L.M_FUSE ? 2.8 : clamp(g.rules.own.f[L.Player.spawn_t] - TAIL, LEAST, MOST)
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
    if (r.since > TAIL * RATE) {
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
  private part: 'eyes' | 'shot' = 'eyes'; private shot: Shot | null = null; private time = 0; private slow = false; private over = false; private short: boolean; private thrown: { name: number; ago: number } | null = null
  /** It is over after `room` seconds, or once it has told all, unless it has to `stay` until then. */
  constructor(private g: Game, private c: Clip, private room: number, short = false, private stay = false) {
    const o = g.people.get(c.deed.by); this.short = short || room < 7
    if (!o || !g.replay.start(c, c.deed.by, (this.short ? 1.3 : 2.2) * RATE)) { this.over = true; return }
    // What was thrown is seen from the hand on.
    this.thrown = g.replay.thrown(c.deed); if (this.thrown) g.replay.seek(this.thrown.ago + (this.short ? 24 : 50), c.deed.by)
    g.pov.enter(o, g.replay.guns(c.deed.by)); g.sound.play('final'); g.sound.music('last_kill', true); g.cine.open('final', c.deed)
    // After every round it would only be in the way of how that round ended.
    if (!this.short) g.sound.say('final_kill', 5)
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
      const near = this.thrown ? 0 : ease((r.since + 16) / 14); r.speed = mix(1, 0.2, near); look.slow = near
      if (near > 0.2 && !this.slow) { this.slow = true; g.sound.play('slow') }
      r.frame(dt); if (o.seen?.alive && !o.man.dead) g.pov.frame(dt * r.speed, o)
      if (r.since > (this.thrown ? 9 - this.thrown.ago : this.c.deed.kind !== 'kill' ? 6 : 5)) this.turn()
      // The cut and the first picture from there are one: a picture later the whole of the turn would be smeared across the screen.
      else return true
    }
    const more = this.shot!(dt), them = g.people.get(this.c.deed.to)
    if (them) { them.man.headTop(head); beside.copy(g.view.camera.position).sub(head).normalize().multiplyScalar(1.8).add(head); beside.y += them.man.dead ? 1.5 : 0.8; lamp(g, beside, them.man.dead ? 22 : 34, 7) }
    if (r.since > 14 + (this.c.deed.kind === 'kill' ? flight(this.c.deed.far) : 0)) g.cine.reveal(this.c.deed)
    return more || this.stay
  }
  /** The same moment from beside it. In a short film there is no time left to read who it was after that. */
  private turn() {
    const g = this.g, d = this.c.deed, gun = d.how < L.GUNS; if (this.short) g.cine.reveal(d)
    g.pov.leave(); g.view.cut = true; g.view.handsOn = false; this.part = 'shot'; g.things.bare = true; g.view.look.flash = 0.35
    this.shot = this.thrown ? follow(g, d, this.thrown.name, this.short) : d.kind === 'kill' && gun && d.far > 8 ? ride(g, d, flight(d.far), this.short) : d.kind === 'safe' ? defuse(g, d) : orbit(g, d, this.short)
  }
  skip() { this.over = true }
  /** Skipped or out of time while it flew: the bullet must not hang in the air of the next round. */
  end() { const k = this.g.view.look; k.slow = 0; k.focus = 0; this.g.view.beside = null; this.g.things.bare = false; round().visible = false; this.g.replay.stop(); this.g.cine.close(); this.g.view.look.dark = 1 }
}

/** Steps before a deed at which it is worth looking again, with what was thrown from the hand on, and how much waiting between two of them is left out. */
const LEAD = 100, DULL = 210, lead = (g: Game, d: Deed) => Math.max(LEAD, (g.replay.thrown(d)?.ago ?? 0) + 40)
/** The best play of the match, through the eyes of whoever made it. What lies between two deeds is cut short, and time thickens for a blink at each. */
export class BestPlay implements Scene {
  readonly ready: boolean
  private over = false; private n = 0
  constructor(private g: Game, private play: Play) {
    const d = play.deeds, o = g.people.get(d[0].by); this.ready = !!o && g.replay.start({ deed: d[0], raw: play.raw }, d[0].by, 130)
    if (!this.ready) return
    g.replay.seek(lead(g, d[0]) + 30, d[0].by); g.pov.enter(o!, g.replay.guns(d[0].by)); g.sound.play('final'); g.cine.open('play', d[d.length - 1], 2, play)
  }
  frame(dt: number) {
    const g = this.g, r = g.replay, { deeds } = this.play, o = g.people.get(r.eyes); if (!o || this.over) return false
    while (this.n < deeds.length - 1 && r.tick > deeds[this.n].tick + 45) { this.n++; r.deed = deeds[this.n]; if (r.since < -DULL) { r.seek(lead(g, r.deed), r.eyes); g.view.look.flash = 0.25 } }
    const near = Math.max(0, 1 - Math.abs(r.since - 1) / 9), last = this.n === deeds.length - 1; r.speed = 1 - (last ? 0.72 : 0.5) * ease(near); g.view.look.slow = near * 0.6
    r.frame(dt); if (o.seen?.alive && !o.man.dead) g.pov.frame(dt * r.speed, o)
    return !(last && (r.since > 62 || r.tick >= r.end))
  }
  skip() { this.over = true }
  end() { this.g.view.look.slow = 0; this.g.replay.stop(); this.g.cine.close(); this.g.view.look.dark = 1 }
}
