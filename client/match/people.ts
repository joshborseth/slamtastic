/** Everyone's bodies, put where they were at a given moment. Used for the match as it runs and for replays. */
import * as L from '../../shared/layout.ts'
import type { Look } from '../../shared/look.ts'
import { scoped } from '../../shared/kits.ts'
import type { Seen, Snapshot, Who } from '../../shared/net.ts'
import { surfaceOf } from '../audio.ts'
import type { Game } from '../game.ts'
import { glare, Glints } from '../gfx/glint.ts'
import { Soldier, type Cause } from '../gfx/soldier.ts'
import { onSettings, settings } from '../settings.ts'
import type { Cry } from '../sound/moves.ts'
import { Lasers } from './lasers.ts'
import { SHED, shed } from './magazines.ts'
import { clamp, DOWN, mix, turnTo, UP, V } from './util.ts'
import { around, leapt, Walk } from './walk.ts'

export type Other = {
  seat: number; man: Soldier; who: Who | null; seen: Seen | null
  /** Seconds since their last shot, when they last made noise and when they were last hit. */
  shot: number; loud: number; hitAt: number
  /** Seconds since they fell in front of us, and the step of the match in which they did, when that was shown ahead of the picture. */
  down: number; fell: number
  steps: number; last: V; walk: Walk
  /** Fell before we were looking, so there is no body to show. */
  gone: boolean
  /** Where they are in the picture, also when we look out of their eyes and their body is hidden. */
  at: V; yaw: number
  /** The edge they pull themselves onto, how high it is and for how many more seconds. */
  edge: number; climb: boolean
}
const on = new V(), way = new V(), go = new V(), foot = new V(), none = new V()
/** How many go through everything behind the loading screen, us among them if we are one of the first. */
export const STIRRED = 3
/** How far something is between two messages, or -1 when it is not done. */
const part = (a: number, b: number, k: number) => (a < 0 || b < a ? b : mix(a, b, k))

export class People {
  /** By seat. Ours is among them, but only seen from outside. */
  readonly all = new Map<number, Other>()
  /** Everyone but us. */
  rest: Other[] = []
  /** Behind the loading screen nobody stirs up dust or water. */
  hush = false
  private glints = new Glints(); readonly lasers: Lasers
  /** New colours for the sides are worn at once. */
  private quit = onSettings(() => { for (const o of this.all.values()) this.tint(o, o.who?.team ?? o.seen?.team ?? 1) })
  constructor(private g: Game) { g.group.add(this.glints.mesh); this.lasers = new Lasers(g) }

  setWho(who: Who[]) {
    for (const [seat, o] of this.all) {
      const w = who.find(x => x.seat === seat) ?? null
      if (!w) { this.parted.add(seat); this.drop(o); continue }
      if (o.who && JSON.stringify(w.look) !== JSON.stringify(o.who.look)) void o.man.wear(w.look)
      o.who = w; this.tint(o, w.team)
    }
    for (const w of who) this.parted.delete(w.seat)
    this.sort()
  }
  /** Seats somebody has left. The picture is a little behind the news and a film shows them once more, but they do not come back. */
  private parted = new Set<number>()
  private drop(o: Other) { o.man.dispose(); this.all.delete(o.seat); this.sort() }
  private sort() { this.rest = [...this.all.values()].filter(o => o.seat !== this.g.me); this.g.view.people = this.rest.map(o => o.man.root) }
  tint(o: Other, team: number) { o.man.join(team === this.g.team ? 0 : 1, this.g.teams[team]) }
  get(seat: number) { return this.all.get(seat) }
  /** Somebody new gets a body. */
  add(seat: number, x: number, y: number, z: number, team: number) {
    const who = this.g.who.find(w => w.seat === seat) ?? null, look: Look = who?.look ?? { ...settings.look, cloth: '#b5532a', vest: '#2a2d30', gear: '#1c1e20', camo: 0, head: 8, mask: 2, kit: 2, tag: '' }
    const o: Other = { seat, man: new Soldier(look), who, seen: null, shot: 9, down: 99, fell: 0, steps: 0, last: new V(x, y, z), loud: -9, hitAt: -9, walk: new Walk(), gone: false, at: new V(x, y, z), yaw: 0, edge: 0, climb: false }
    // Four ways to stand, all of them on each side, whether the sides sit in turns or four by four.
    o.man.rig.feet.floor = this.floorAt; o.man.rig.style = (seat + (seat >> 2)) % 4
    this.all.set(seat, o); this.g.group.add(o.man.root); this.tint(o, team); this.sort()
    return o
  }

  /** Shows everyone as they were at `tick`. `hide` is the one whose eyes we look through. `live` is the match itself, where news can be late. */
  show(snaps: readonly Snapshot[], tick: number, dt: number, hide: number, live: boolean) {
    this.glints.clear(); this.lasers.clear(); if (!snaps.length) return
    const [a, b, k, late] = around(snaps, tick), g = this.g, eye = g.view.camera.position
    if (live) for (const seat of this.parted) { const o = this.all.get(seat); if (o) this.drop(o) }
    // In the Range targets of steel sit on the seats of people who come and go: whoever is gone is seen, named and heard no more.
    for (const o of this.all.values()) if (!b.seen.some(s => s.seat === o.seat && !s.dummy)) { o.man.root.visible = false; if (g.trainer) o.seen = null }
    g.trainer?.targets.only(b.seen)
    for (const s of b.seen) {
      if (s.dummy) { g.trainer?.targets.show(s, a.seen.find(x => x.seat === s.seat) ?? s, k, dt); continue }
      if (live && this.parted.has(s.seat)) continue
      const o = this.all.get(s.seat) ?? this.add(s.seat, s.x, s.y, s.z, s.team), p = a.seen.find(x => x.seat === s.seat) ?? s, man = o.man
      o.seen = s; o.shot += dt
      const q = leapt(p, s) ? s : p, yaw = (o.yaw = turnTo(q.yaw, s.yaw, k)); on.copy(o.at.copy(o.walk.go(p, s, k, live ? late : 0, dt, g.cast)))
      if (s.alive && !(man.dead && b.tick < o.fell)) { o.gone = false; if (man.dead) man.rise() }
      else if (!man.dead && !o.gone && s.seat !== hide) { o.down = 0; man.die(UP, way.set(s.vx, s.vy, s.vz), g.cast) }
      if (o.gone) { man.root.visible = false; continue }
      if (!man.dead) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw), d = man.doing
        if (d.reload >= 0 && d.reload < SHED && s.reload >= SHED && s.seat !== hide && man.gun?.id === s.gun) shed(g.fx, man.gun, s)
        if (s.work && (!d.work || Math.random() < dt * 4)) g.sound.play('key', { at: on, foe: s.team !== g.team })
        if (d.slide && !s.slide) g.sound.slid(s.seat)
        const climbed = d.ledge >= 0; d.forward = -s.vx * sin - s.vz * cos; d.side = s.vx * cos - s.vz * sin; d.up = s.vy; d.h = mix(q.h, s.h, k); d.pitch = mix(q.pitch, s.pitch, k); d.ground = s.ground; d.slide = s.slide
        d.ads = mix(q.ads, s.ads, k); d.sprint = mix(q.sprint, s.sprint, k); d.reload = part(q.reload, s.reload, k); d.melee = part(q.melee, s.melee, k); d.nade = part(q.nade, s.nade, k); d.swap = part(q.swap, s.swap, k); d.carry = s.carry; d.work = s.work; d.cut = b.match[L.Match.attack] !== s.team; d.flat = s.flat; d.stun = s.stunned; d.cook = s.cook; d.tac = s.tac; d.stim = s.stim; d.gun = s.gun; d.shot = o.shot
        d.ledge = this.ledge(o, s, on); if (d.ledge >= 0 && !climbed && s.seat !== hide) g.sound.mantle({ at: on, foe: s.team !== g.team, hush: s.hush })
        if (s.seat === hide) { man.root.visible = false; man.rig.reset(); man.root.position.copy(on); man.root.rotation.y = yaw; o.last.copy(on); continue }
        o.last.copy(man.root.position); if (o.last.distanceToSquared(on) > 9) o.last.copy(on)
        if (!this.hush) g.news.wade(on.x, o.last.y, on.y, on.z, -s.vy); man.root.position.copy(on); man.root.rotation.y = yaw
        if (man.gun?.id !== s.gun || man.kit !== s.kit) void man.arm(s.gun, o.who?.look, s.kit)
        const steps = man.rig.steps; if (steps !== o.steps) { o.steps = steps; const v = Math.hypot(s.vx, s.vz); if (s.ground && s.h > 1.5 && !s.slide) this.step(man.root.position, v, { foe: s.team !== g.team, flat: s.flat, hush: s.hush }) }
        this.stir(s, on, dt)
      } else o.down += dt
      man.paint.own.uFlash.value = clamp(1 - (g.time - o.hitAt) * 9) * 0.6
      // Two who walk through each other would see the inside of a jacket.
      const inside = !man.dead && Math.hypot(eye.x - on.x, eye.z - on.z) < 0.4 && eye.y > on.y && eye.y < on.y + s.h + 0.2
      man.root.visible = !inside && (!s.safe || man.dead || Math.sin(g.time * 40) > -0.4)
      man.update(dt, eye)
      // Whoever aims at us through a scope gives themselves away.
      if (scoped(s.gun, s.kit) && s.team !== g.team && !man.dead && man.root.visible && man.doing.ads > 0.5) this.glints.add(man.glass(on), glare(on, yaw, man.doing.pitch, eye) * clamp(man.doing.ads * 2 - 1))
    }
    for (const o of this.all.values()) if (o.seat !== hide) this.lasers.of(o, hide)
  }
  /** How high the ground is where a foot comes down, and which way it faces. Nothing inside walls and crates. */
  private floorAt = (x: number, y: number, z: number, n: V) => { const t = this.g.cast(foot.set(x, y + 0.5, z), DOWN as V, 1, n); return t < 1 && t > 0.02 ? y + 0.5 - t : null }
  /** How high above their feet the edge is that somebody is pulling up onto, or -1. */
  private ledge(o: Other, s: Seen, at: V) {
    if (s.climb && !o.climb) {
      const v = Math.hypot(s.vx, s.vz), x = v > 0.8 ? s.vx / v : -Math.sin(s.yaw), z = v > 0.8 ? s.vz / v : -Math.cos(s.yaw), t = this.g.cast(foot.set(at.x + x * 0.45, at.y + 1.9, at.z + z * 0.45), DOWN as V, 1.8, none)
      o.edge = at.y + (t > 0.05 && t < 1.8 ? 1.9 - t : 1)
    }
    o.climb = s.climb
    return s.climb && o.edge > at.y - 0.05 ? o.edge - at.y : -1
  }
  /** What a body stirs up as it slides. */
  stir(s: { vx: number; vy: number; vz: number; slide: boolean; h: number }, at: V, dt: number) {
    const { fx, rules } = this.g; if (!s.slide) return
    go.set(s.vx, s.vy, s.vz)
    const mat = rules.under(at), w = this.g.map.water; if (mat) fx.slide(at, go, mat, dt, w === undefined ? 0 : w - at.y)
  }
  /** Somebody drops into a slide, moving like this. */
  slid(at: V, x: number, z: number) { const w = this.g.map.water; this.g.fx.slid(at, go.set(x, 0, z), this.g.rules.under(at), w === undefined ? 0 : w - at.y) }
  /** A foot comes down: what it sounds like depends on the floor and on how they move. Without `foe` it is our own. */
  step(at: V, speed: number, how: { foe?: boolean; flat: boolean; hush: boolean }) {
    if (speed < 2 || this.hush) return
    const g = this.g, mat = g.rules.under(at), w = g.map.water
    g.fx.step(at, mat, speed, w === undefined ? 0 : w - at.y)
    g.sound.step(this.floor(at, mat), how.foe === undefined ? { speed, ...how } : { at, speed, ...how })
  }
  /** Somebody cries out. Whoever's eyes we look through is heard from inside. */
  cry(seat: number, what: Cry, eyes = -1, gain = 1) {
    const o = this.all.get(seat), look = seat === this.g.me ? settings.look : o?.who?.look; if (!o && seat !== eyes) return
    this.g.sound.cry(what, { face: look?.face ?? 8, seat }, seat === eyes ? { gain: gain * 0.6 } : { at: { x: o!.at.x, y: o!.at.y + 1.6, z: o!.at.z }, gain })
  }
  /** What the ground at a place sounds like. */
  floor(at: { x: number; y: number; z: number }, mat = this.g.rules.under(foot.set(at.x, at.y, at.z))) { const w = this.g.map.water; return w !== undefined && at.y < w - 0.06 ? 'water' : surfaceOf(mat) }
  /** Our own body, taken over from its shadow at the moment it falls. */
  fall(seat: number, push: V, speed: V, wet: number, cause?: Cause) {
    const o = this.all.get(seat)
    if (!o || o.man.dead) return
    o.down = 0; o.man.die(push, speed, this.g.cast, cause); o.man.root.visible = true
    o.man.paint.own.uWet.value = Math.max(o.man.paint.own.uWet.value, wet)
    const man = o.man; this.g.fx.kit.later(1.1, () => { if (man.dead && man.root.parent) this.g.fx.pool(man.root.position) })
    this.g.fx.kit.later(0.52, () => { if (man.dead && man.root.parent) this.g.sound.fall(this.floor(man.root.position), man.root.position) })
  }
  /** One of them falls where nobody sees it. The browser works everything out slowly the first time, and that should not be the first kill of the match. */
  rehearse() {
    const man = this.rest[0]?.man; if (!man || man.dead) return
    const at = man.root.position.clone(); man.die(UP, new V(), this.g.cast); for (let i = 0; i < 60; i++) man.update(1 / 60, at); man.rise(); man.root.position.copy(at)
  }
  /** A few of them do everything there is to do, by news as it comes in a match, and are back where they were afterwards. `each` is told after every picture of it. */
  stirred(news: readonly Snapshot[], each?: (o: Other) => void) {
    const { g } = this, two = news[0].seen.slice(0, STIRRED).map(s => this.all.get(s.seat)).filter(o => !!o && o.seat !== g.me) as Other[]; if (!g.last || !two.length) return
    this.hush = true
    for (let i = 1; i < news.length; i++) for (const k of [0.7, 1.9]) { this.show([news[i - 1], news[i]], news[i - 1].tick + k, 1 / 60, g.me, true); each?.(two[0]) }
    this.hush = false; this.cut(g.last)
    for (const o of this.all.values()) o.climb = false
    for (const o of two) { o.man.hit(o.man.chest(new V()), way.set(0.6, 0, 0.8), 0.7); o.man.update(1 / 60, g.view.camera.position); o.man.rise() }
  }
  /** How everybody is now. What it returns puts them back, whatever was done with them meanwhile. */
  keep() {
    const was = [...this.all.values()].map(o => { const { seen, shot, loud, hitAt, down, fell, gone, yaw, edge, climb, man } = o; return { o, plain: { seen, shot, loud, hitAt, down, fell, yaw, edge, climb }, gone, dead: man.dead, at: o.at.clone(), last: o.last.clone(), place: man.root.position.clone(), turn: man.root.rotation.y, shown: man.root.visible, wet: man.paint.own.uWet.value } })
    return () => {
      // Whoever had to be made for it goes again.
      for (const [seat, o] of this.all) if (!was.some(w => w.o === o)) { o.man.dispose(); this.all.delete(seat) }
      for (const { o, plain, gone, dead, at, last, place, turn, shown, wet } of was) {
        const { man } = o; man.rise(); Object.assign(o, plain); o.at.copy(at); o.last.copy(last); o.walk.still(); o.steps = man.rig.steps
        // Whoever lay there has fallen before we looked.
        o.gone = gone || dead; man.root.position.copy(place); man.root.rotation.y = turn; man.root.visible = shown && !o.gone; man.paint.own.uWet.value = wet
      }
      this.sort()
    }
  }
  /** After a jump in time: whoever is down now went down unseen, everyone else stands. */
  cut(s: Snapshot) { for (const o of this.all.values()) { const x = s.seen.find(p => p.seat === o.seat); if (!x && this.parted.has(o.seat)) { this.drop(o); continue } if (o.man.dead) o.man.rise(); o.gone = !x?.alive; o.shot = 9; o.down = 99; o.fell = 0; o.walk.still(); if (x) { o.last.set(x.x, x.y, x.z); o.man.root.position.copy(o.last) } } }
  mates() { return this.rest.filter(o => o.seen?.alive && o.seen.team === this.g.team) }
  dispose() { this.quit(); for (const o of this.all.values()) o.man.dispose(); this.all.clear(); this.rest = []; this.g.view.people = []; this.glints.dispose(); this.lasers.dispose() }
}
