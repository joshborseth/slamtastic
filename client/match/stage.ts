/** The winners, side by side in the best spot of the map, each with their own move and their name below. */
import type { Game } from '../game.ts'
import { MoveSounds } from '../sound/moves.ts'
import type { Scene } from './director.ts'
import { clutter } from './filled.ts'
import { lamp } from './lamp.ts'
import type { Other } from './people.ts'
import { ease, mix, UP, V } from './util.ts'

const none = new V(), down = new V(0, -1, 0), t1 = new V(), t2 = new V(), aim = new V(), GAP = 1.35, LONG = 7
export type Place = { at: V; yaw: number }

/** The spots with the best view, picked by eye: where, and the way the winners face. */
const PICKED: Record<string, readonly [number, number, number, number]> = { drydock: [-10.9, 7.18, 16.4, 2.356], foundry: [0, 8.2, 4.57, 3.927], lowtown: [-3.4, 3.4, 11.2, -1.83] }
/** Finds level ground with room for four and a camera, sunlight on their faces and as much sky and distance behind them as there is. */
export function findStage(g: Game): Place {
  const map = g.map, [x0, z0, x1, z1] = map.bounds, sun = new V(...map.sun).normalize(), o = new V(), d = new V(); let best: Place = { at: new V((x0 + x1) / 2, 0, (z0 + z1) / 2), yaw: 0 }, top = -1e9
  const own = PICKED[map.of ?? map.id]; if (own) return { at: new V(own[0], own[1], own[2]), yaw: own[3] }
  // Pipes and small things stop no bullet, but they would stand in the picture.
  const things = clutter(map, true)
  const cluttered = (x: number, y: number, z: number, fx: number, fz: number) => things.some(([a, b]) => {
    if (b[1] < y + 0.25 || a[1] > y + 2.5 || a[0] > x + 8 || b[0] < x - 8 || a[2] > z + 8 || b[2] < z - 8) return false
    // The rough boxes of a whole building say nothing about its rooms.
    if (a[0] < x && b[0] > x && a[2] < z && b[2] > z && b[1] - a[1] > 2.5) return false
    // The nearest part of it to the middle of the picture.
    const dx = Math.min(b[0], Math.max(a[0], x + fx * 2.4)) - x, dz = Math.min(b[2], Math.max(a[2], z + fz * 2.4)) - z, f = dx * fx + dz * fz
    return f > -0.8 && f < 5.6 && Math.abs(dx * -fz + dz * fx) < 2.7
  })
  const floor = (x: number, z: number, y: number) => y - g.cast(o.set(x, y, z), down, 40, none)
  for (let i = 0; i < 420; i++) {
    const x = mix(x0 + 4, x1 - 4, (i * 0.7548776662) % 1), z = mix(z0 + 4, z1 - 4, (i * 0.5698402909) % 1), y = floor(x, z, 14)
    if (y < (map.water ?? -9) + 0.15 || y > 9) continue
    for (let a = 0; a < 8; a++) {
      // `yaw` is the way they face. The camera stands there and looks back.
      const yaw = (a / 8) * 2 * Math.PI, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx; let score = 0, ok = true
      for (const [s, f] of [[-2.2, 0], [2.2, 0], [-1, 0.6], [1, 0.6], [0, 3], [0, 5]]) { const h = floor(x + rx * s + fx * f, z + rz * s + fz * f, y + 2.4); if (Math.abs(h - y) > (f > 2 ? 0.35 : 0.06)) { ok = false; break } }
      if (!ok) continue
      // Nothing stands between them and the camera, not even a pole.
      for (const s of [-2.3, -1.5, -0.7, 0, 0.7, 1.5, 2.3]) { d.set(x + fx * 5.4 + rx * 0.3 - (x + rx * s), 0, z + fz * 5.4 + rz * 0.3 - (z + rz * s)); const l = d.length(); if (g.cast(o.set(x + rx * s, y + 1.1, z + rz * s), d.multiplyScalar(1 / l), l, none) < l) { ok = false; break } }
      if (!ok) continue
      if (cluttered(x, y, z, fx, fz)) continue
      const cx = x + fx * 5.2, cz = z + fz * 5.2
      for (const s of [-0.62, -0.3, 0, 0.3, 0.62]) for (const h of [0.02, 0.16]) { d.set(-fx + rx * s, h, -fz + rz * s).normalize(); score += Math.min(90, g.cast(o.set(cx, y + 1.3, cz), d, 200, none)) / 90 * (h > 0.1 ? 0.7 : 1) }
      if (g.cast(o.set(x, y + 1.6, z), sun, 80, none) > 79) score += 2.5
      // Lit from the side and front, not from behind.
      score += (sun.x * fx + sun.z * fz) * 1.6 + Math.min(y, 5) * 0.12
      if (score > top) { top = score; best = { at: new V(x, y, z), yaw } }
    }
  }
  return best
}

export class Stage implements Scene {
  readonly plain = true
  private time = 0; private over = false; private right: V; private face: V
  static make(g: Game, winner: number) {
    const rows = g.table().filter(r => winner > 1 || r.team === winner).slice(0, 4), men = rows.map(r => g.people.get(r.seat)).filter(o => !!o) as Other[]
    return men.length ? new Stage(g, men, winner) : null
  }
  private heard: MoveSounds[]
  private constructor(private g: Game, private men: Other[], winner: number) {
    this.heard = men.map(o => new MoveSounds(what => g.people.cry(o.seat, what), () => g.sound.play('clap', { at: { x: o.at.x, y: o.at.y + 1.2, z: o.at.z } })))
    const { at, yaw } = g.place; this.face = new V(-Math.sin(yaw), 0, -Math.cos(yaw)); this.right = new V(-this.face.z, 0, this.face.x)
    for (const o of g.people.all.values()) { o.man.root.visible = false; }
    // The best in the middle, the others to both sides.
    men.forEach((o, i) => {
      const s = men.length === 4 ? [-0.5, 0.5, -1.5, 1.5][i] : [0, 1, -1][i], b = i > 1 ? 0.35 : 0
      if (o.man.dead) o.man.rise()
      o.man.root.position.copy(at).addScaledVector(this.right, s * GAP).addScaledVector(this.face, -b); o.man.root.position.y = at.y; o.man.root.rotation.set(0, yaw - s * 0.1, 0); o.at.copy(o.man.root.position)
      Object.assign(o.man.doing, STILL, { win: -1 }); o.man.paint.own.uWet.value = 0
    })
    g.things.hide(); g.view.handsOn = false; g.view.cut = true; g.view.look.dark = 1
    g.sound.play('stage'); g.sound.music(winner === g.team ? 'heroes' : 'fallen', true); g.cine.open('stage', undefined, winner)
    g.cine.winners(men.map(o => o.seat))
  }
  frame(dt: number) {
    const g = this.g, t = (this.time += dt), cam = g.view.camera, at = g.place.at
    if (this.over || t > LONG) return false
    this.men.forEach((o, i) => { const d = o.man.doing; if (t > 0.35 + i * 0.18) d.win = o.who?.look.win ?? 0; this.heard[i].frame(d.win, o.man.rig.pos); o.man.root.visible = true; o.man.update(dt, cam.position) })
    // Close on the best one, then back until all of them are in, with room above for a gun held high.
    const k = ease(t / 2.6), wide = mix(2.1, 4.4, k) + Math.max(0, t - 2.6) * 0.03, first = this.men[0].man.root.position
    aim.copy(at).lerp(first, 1 - k).addScaledVector(UP as V, mix(1.42, 1.36, k))
    cam.position.copy(aim).addScaledVector(this.face, wide).addScaledVector(this.right, mix(-0.9, 0.5, ease(t / LONG))).setY(at.y + mix(1.5, 0.95, k))
    const free = g.cast(aim, t1.copy(cam.position).sub(aim).normalize(), wide + 1.3, none); if (free < wide) cam.position.copy(aim).addScaledVector(t1, Math.max(1.5, free - 0.25))
    cam.lookAt(aim); g.view.setFov(mix(56, 66, k)); g.view.look.focus = cam.position.distanceTo(first)
    // At night a lamp shines on their faces, and a cold one draws their edges from behind.
    lamp(g, t1.copy(at).addScaledVector(this.face, 3).addScaledVector(this.right, -1.6).setY(at.y + 2.7), 70, 13); lamp(g, t1.copy(at).addScaledVector(this.face, -1.9).addScaledVector(this.right, 1.8).setY(at.y + 2.8), 60, 9, true)
    g.cine.pin(this.men.map(o => t2.copy(o.man.root.position).project(cam).toArray() as [number, number, number]))
    return true
  }
  skip() { if (this.time > 1) this.over = true }
  end() { this.g.view.look.focus = 0; this.g.view.look.dark = 1; this.g.cine.close(); for (const o of this.men) o.man.doing.win = -1 }
}
/** Somebody who does nothing at all. */
export const STILL = { forward: 0, side: 0, up: 0, h: 1.8, pitch: 0, ground: true, slide: false, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, carry: false, work: false, flat: false, stun: false, cook: false, shot: 9 }
