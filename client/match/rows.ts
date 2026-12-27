/** Before the first round the sides stand in a row, each at ease in its own way: in ranked first theirs, then ours. Below everybody who they are, their division and what they carry. Then it goes on around our own soldier and into their eyes. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import type { Scene } from './director.ts'
import { Entrance } from './entrance.ts'
import { lamp } from './lamp.ts'
import type { Other } from './people.ts'
import { STILL } from './stage.ts'
import { clamp, ease, floats, mix, UP, V } from './util.ts'

const GAP = 1.2, none = new V(), aim = new V(), at = new V(), away = new V()
/** For how long each row is shown, in seconds: theirs, and ours, which is the last. */
const THEIRS = 1.5, OURS = 1.75
/** What has to be left of the time before the start for the way into our own eyes. */
export const REST = 2.6

export class Rows implements Scene {
  readonly plain = true
  private time = 0; private shown = -1; private sides: number[]; private men: Other[] = []; private way: Entrance | null = null; private over = false; private right: V; private face: V
  constructor(private g: Game) {
    const { yaw } = g.place; this.face = new V(-Math.sin(yaw), 0, -Math.cos(yaw)); this.right = new V(-this.face.z, 0, this.face.x)
    this.sides = g.kind === 'ranked' ? [1 - g.team, g.team] : [g.team]
    // Whoever's machine took longer to get here sees less of it, theirs first.
    if (floats(g.last!.match)[L.Match.phase_t] < REST + THEIRS + OURS - 0.6) this.sides = [g.team]
  }
  /** Whether there is somebody to show, and time for it. */
  static fits(g: Game, left: number) { return left > REST + OURS - 0.6 && !g.warm && g.who.filter(w => w.team === g.team && !w.away).length > 1 }

  private line(side: number) {
    const g = this.g, { at: spot, yaw } = g.place, best = (seat: number) => (seat === g.me ? 1e9 : g.who.find(w => w.seat === seat)?.sr ?? 0)
    for (const o of g.people.all.values()) o.man.root.visible = false
    this.men = [...g.people.all.values()].filter(o => o.who?.team === side).sort((a, b) => best(b.seat) - best(a.seat)).slice(0, 4)
    const n = this.men.length; this.men.forEach((o, i) => {
      // From the middle outward, those outside half a step back and turned in.
      const s = n % 2 ? [0, 1, -1][i] : [-0.5, 0.5, -1.5, 1.5][i], r = o.man.root
      r.position.copy(spot).addScaledVector(this.right, s * GAP).addScaledVector(this.face, -Math.abs(s) * 0.22); r.rotation.set(0, yaw - s * 0.13, 0); o.man.rig.reset()
      Object.assign(o.man.doing, STILL, { win: -1, calm: 1 })
    })
    g.view.cut = true; g.view.look.dark = 1; g.cine.open('rows', undefined, side); g.cine.squad(this.men.map(o => o.seat))
  }

  frame(dt: number) {
    const g = this.g, cam = g.view.camera
    if (this.way) return this.way.frame(dt)
    this.time += dt; const first = this.sides.length > 1 ? THEIRS : 0, i = this.sides.length > 1 && this.time > THEIRS ? 1 : 0, t = i ? this.time - first : this.time, long = i || !first ? OURS : THEIRS
    if (this.over || i === this.sides.length - 1 && t > long) {
      for (const o of this.men) { o.man.doing.calm = 0; o.man.rig.reset() }
      if (!g.alive) return false
      g.cine.close(); this.way = new Entrance(g, false, true); return this.way.frame(dt)
    }
    if (this.shown !== i) { this.shown = i; this.line(this.sides[i]) }
    for (const o of this.men) { o.man.root.visible = true; o.man.update(dt, cam.position) }
    // A slow step along the row, theirs one way and ours the other, and out of the way of what stands there.
    const k = clamp(t / long), side = (i ? 1 : -1) * mix(0.55, -0.35, ease(k)), wide = this.men.length > 2 ? mix(4.4, 4.15, k) : 3.4
    aim.copy(g.place.at).addScaledVector(UP as V, 1.16).addScaledVector(this.right, side * 0.25)
    cam.position.copy(aim).addScaledVector(this.face, wide).addScaledVector(this.right, side).setY(g.place.at.y + 0.95)
    const free = g.cast(aim, away.copy(cam.position).sub(aim).normalize(), wide + 1.3, none); if (free < wide) cam.position.copy(aim).addScaledVector(away, Math.max(1.5, free - 0.25))
    cam.lookAt(aim); g.view.setFov(60); g.view.look.focus = cam.position.distanceTo(g.place.at)
    lamp(g, at.copy(g.place.at).addScaledVector(this.face, 3).addScaledVector(this.right, -1.6).setY(g.place.at.y + 2.7), 70, 13); lamp(g, at.copy(g.place.at).addScaledVector(this.face, -1.9).addScaledVector(this.right, 1.8).setY(g.place.at.y + 2.8), 60, 9, true)
    g.cine.pin(this.men.map(o => at.copy(o.man.root.position).project(cam).toArray() as [number, number, number]))
    return true
  }
  skip() { if (this.way) this.way.skip(); else if (this.time > 0.4) this.over = true }
  end() { this.g.view.look.focus = 0; for (const o of this.men) o.man.doing.calm = 0; if (this.way) this.way.end(); else this.g.cine.close() }
}
