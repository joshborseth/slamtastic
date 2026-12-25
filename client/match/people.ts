/** Everyone's bodies, put where they were at a given moment. Used for the match as it runs and for replays. */
import * as THREE from 'three'
import type { Look } from '../../shared/look.ts'
import { scoped } from '../../shared/kits.ts'
import type { Seen, Snapshot, Who } from '../../shared/net.ts'
import { surfaceOf, type Sound } from '../audio.ts'
import type { Game } from '../game.ts'
import { glare, Glints } from '../gfx/glint.ts'
import { Soldier } from '../gfx/soldier.ts'
import { OURS, THEIRS } from '../gfx/things.ts'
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
  steps: number; flame: ReturnType<Sound['hum']>; rope: ReturnType<Sound['hum']>; last: V; walk: Walk
  /** Fell before we were looking, so there is no body to show. */
  gone: boolean
  /** Where they are in the picture, also when we look out of their eyes and their body is hidden. */
  at: V; yaw: number
  /** The edge they pull themselves onto, how high it is and for how many more seconds. */
  edge: number; climb: number
}
/** The Verdict, the only gun with a long scope. */
const on = new V(), way = new V(), go = new V(), side = new V(), foot = new V(), none = new V()
/** How far something is between two messages, or -1 when it is not done. */
const part = (a: number, b: number, k: number) => (a < 0 || b < a ? b : mix(a, b, k))
/** Nobody pulls up onto a ledge for longer than this, seconds. */
const CLIMB = 0.4

export class People {
  /** By seat. Ours is among them, but only seen from outside. */
  readonly all = new Map<number, Other>()
  /** Everyone but us. */
  rest: Other[] = []
  private glints = new Glints(); readonly lasers: Lasers
  /** New colours for the sides are worn at once. */
  private quit = onSettings(() => { for (const o of this.all.values()) this.tint(o, o.who?.team ?? o.seen?.team ?? 1) })
  constructor(private g: Game) { g.group.add(this.glints.mesh); this.lasers = new Lasers(g) }

  setWho(who: Who[]) {
    for (const [seat, o] of this.all) {
      const w = who.find(x => x.seat === seat) ?? null
      if (!w) { o.man.dispose(); o.flame.stop(); o.rope.stop(); this.all.delete(seat); continue }
      if (w && o.who && JSON.stringify(w.look) !== JSON.stringify(o.who.look)) void o.man.wear(w.look)
      o.who = w; if (w) this.tint(o, w.team)
    }
    this.sort()
  }
  private sort() { this.rest = [...this.all.values()].filter(o => o.seat !== this.g.me); this.g.view.people = this.rest.map(o => o.man.root) }
  tint(o: Other, team: number) { o.man.join(team === this.g.team ? 0 : 1) }
  get(seat: number) { return this.all.get(seat) }
  /** Somebody new gets a body. */
  add(seat: number, x: number, y: number, z: number, team: number) {
    const who = this.g.who.find(w => w.seat === seat) ?? null, look: Look = who?.look ?? { ...settings.look, cloth: '#b5532a', vest: '#2a2d30', gear: '#1c1e20', camo: 0, head: 8, mask: 2, kit: 2, tag: '' }
    const o: Other = { seat, man: new Soldier(look), who, seen: null, shot: 9, down: 99, fell: 0, steps: 0, flame: this.g.sound.hum('jet'), rope: this.g.sound.hum('zip'), last: new V(x, y, z), loud: -9, hitAt: -9, walk: new Walk(), gone: false, at: new V(x, y, z), yaw: 0, edge: 0, climb: 0 }
    o.man.rig.feet.floor = this.floorAt
    this.all.set(seat, o); this.g.group.add(o.man.root); this.tint(o, team); this.sort()
    return o
  }

  /** Shows everyone as they were at `tick`. `hide` is the one whose eyes we look through. `live` is the match itself, where news can be late. */
  show(snaps: readonly Snapshot[], tick: number, dt: number, hide: number, live: boolean) {
    this.glints.clear(); this.lasers.clear(); if (!snaps.length) return
    const [a, b, k, late] = around(snaps, tick), g = this.g, eye = g.view.camera.position
    for (const o of this.all.values()) if (!b.seen.some(s => s.seat === o.seat)) { o.man.root.visible = false; this.quiet(o) }
    for (const s of b.seen) {
      if (s.dummy) { g.trainer?.targets.show(s, a.seen.find(x => x.seat === s.seat) ?? s, k, dt); continue }
      const o = this.all.get(s.seat) ?? this.add(s.seat, s.x, s.y, s.z, s.team), p = a.seen.find(x => x.seat === s.seat) ?? s, man = o.man
      o.seen = s; o.shot += dt
      const q = leapt(p, s) ? s : p, yaw = (o.yaw = turnTo(q.yaw, s.yaw, k)); on.copy(o.at.copy(o.walk.go(p, s, k, live ? late : 0, dt, g.cast)))
      if (s.alive && !(man.dead && b.tick < o.fell)) { o.gone = false; if (man.dead) man.rise() }
      else if (!man.dead && !o.gone && s.seat !== hide) { o.down = 0; man.die(UP, way.set(s.vx, s.vy, s.vz), g.cast) }
      if (o.gone) { man.root.visible = false; this.quiet(o); continue }
      if (!man.dead) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw), d = man.doing
        if (d.reload >= 0 && d.reload < SHED && s.reload >= SHED && s.seat !== hide && man.gun?.id === s.gun) shed(g.fx, man.gun, s)
        if (s.wall && !d.wall) g.sound.play('wallrun', { at: on, foe: s.team !== g.team }); if (s.work && (!d.work || Math.random() < dt * 4)) g.sound.play('key', { at: on, foe: s.team !== g.team })
        d.forward = -s.vx * sin - s.vz * cos; d.side = s.vx * cos - s.vz * sin; d.up = s.vy; d.h = mix(q.h, s.h, k); d.pitch = mix(q.pitch, s.pitch, k); d.ground = s.ground; d.wall = s.wall; d.slide = s.slide; d.zip = s.zip ? 1 : 0
        d.ads = mix(q.ads, s.ads, k); d.sprint = mix(q.sprint, s.sprint, k); d.reload = part(q.reload, s.reload, k); d.melee = part(q.melee, s.melee, k); d.nade = part(q.nade, s.nade, k); d.swap = part(q.swap, s.swap, k); d.jet = s.jet; d.carry = s.carry; d.work = s.work; d.gun = s.gun; d.shot = o.shot
        d.gap = s.wall ? this.reach(on, s.wall === 1 ? -cos : cos, s.wall === 1 ? sin : -sin) : 0.42; d.ledge = this.ledge(o, s, on, dt)
        if (s.seat === hide) { man.root.visible = false; man.rig.reset(); man.root.position.copy(on); man.root.rotation.y = yaw; o.last.copy(on); this.quiet(o); continue }
        o.last.copy(man.root.position); if (o.last.distanceToSquared(on) > 9) o.last.copy(on)
        g.news.wade(on.x, o.last.y, on.y, on.z, -s.vy); man.root.position.copy(on); man.root.rotation.y = yaw
        if (man.gun?.id !== s.gun || man.kit !== s.kit) void man.arm(s.gun, o.who?.look, s.kit)
        const steps = man.rig.steps; if (steps !== o.steps) { o.steps = steps; const v = Math.hypot(s.vx, s.vz); if ((s.ground || s.wall) && s.h > 1.5 && v > 0.7) this.step(man.root.position, v, s.team !== g.team) }
        o.flame.set(s.jet ? 1 : 0, { x: on.x, y: on.y + 1, z: on.z }, 1, s.team !== g.team); o.rope.set(s.zip ? 1 : 0, { x: on.x, y: on.y + s.h, z: on.z }, 0.8 + Math.hypot(s.vx, s.vz) / 45, s.team !== g.team)
        if (s.jet) for (const i of [0, 1]) g.fx.thrust(man.nozzle(i, foot), way.set(sin * 0.25, -1, cos * 0.25).normalize(), s.team === g.team ? OURS : THEIRS, dt)
        this.stir(s, on, sin, cos, dt)
      } else { o.flame.set(0); o.down += dt; if (o.down < 1.8) { man.nozzle(0, foot); g.fx.failing(foot, way.copy(foot).sub(man.headTop(on)).normalize(), o.down, dt) } }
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
  /** How far it is to a wall beside somebody. */
  private reach(at: V, x: number, z: number) { const t = this.g.cast(foot.set(at.x, at.y + 0.5, at.z), side.set(x, 0, z), 1, none); return t < 1 ? t : 0.42 }
  /** How high above their feet the edge is that somebody is pulling up onto, or -1. The rules do not tell, but they do it whenever there is one in reach. */
  private ledge(o: Other, s: Seen, at: V, dt: number) {
    o.climb = Math.max(0, o.climb - dt); if (s.ground || s.wall || s.zip) o.climb = 0
    else if (!o.climb && s.vy > 0.5 && s.vy < 7) {
      const v = Math.hypot(s.vx, s.vz), x = v > 0.8 ? s.vx / v : -Math.sin(s.yaw), z = v > 0.8 ? s.vz / v : -Math.cos(s.yaw), t = this.g.cast(foot.set(at.x + x * 0.45, at.y + 1.6, at.z + z * 0.45), DOWN as V, 1.3, none)
      if (t > 0.05 && t < 1.3 && none.y > 0.7) { o.climb = CLIMB; o.edge = at.y + 1.6 - t }
    }
    return o.climb && o.edge > at.y - 0.05 ? o.edge - at.y : -1
  }
  /** What a body stirs up as it slides, runs along a wall or hangs on a rope. */
  stir(s: { vx: number; vy: number; vz: number; slide: boolean; wall: number; zip: number; h: number }, at: V, sin: number, cos: number, dt: number) {
    const { fx, rules, cast } = this.g; if (!s.slide && !s.wall && !s.zip) return
    go.set(s.vx, s.vy, s.vz)
    if (s.slide) { const mat = rules.under(at); if (mat) fx.slide(at, go, mat, dt) }
    if (s.zip) fx.zip(foot.set(at.x, at.y + s.h + 0.35, at.z), go, dt)
    if (s.wall) for (const i of [-1, 1]) { const t = cast(foot.set(at.x, at.y + 0.25, at.z), side.set(cos * i, 0, -sin * i), 1, none); if (t < 1) { const mat = rules.met; fx.scrape(foot.addScaledVector(side, t - 0.03), side.negate(), go, mat, dt); break } }
  }
  /** A foot comes down: what it sounds like depends on the floor. `foe` says whose side it is on, or nothing for our own feet. */
  step(at: V, speed: number, foe?: boolean) {
    if (speed < 3) return
    const g = this.g, mat = g.rules.under(at), w = g.map.water
    g.fx.step(at, mat, speed, w === undefined ? 0 : w - at.y)
    g.sound.step(this.floor(at, mat), foe === undefined ? { hard: speed / 7 } : { at, foe, hard: speed / 7 })
  }
  /** Somebody cries out. Whoever's eyes we look through is heard from inside. */
  cry(seat: number, what: Cry, eyes = -1, gain = 1) {
    const o = this.all.get(seat), look = seat === this.g.me ? settings.look : o?.who?.look; if (!o && seat !== eyes) return
    this.g.sound.cry(what, { face: look?.face ?? 8, seat }, seat === eyes ? { gain: gain * 0.6 } : { at: { x: o!.at.x, y: o!.at.y + 1.6, z: o!.at.z }, gain })
  }
  /** What the ground at a place sounds like. */
  floor(at: { x: number; y: number; z: number }, mat = this.g.rules.under(foot.set(at.x, at.y, at.z))) { const w = this.g.map.water; return w !== undefined && at.y < w - 0.06 ? 'water' : surfaceOf(mat) }
  /** Our own body, taken over from its shadow at the moment it falls. */
  fall(seat: number, push: V, speed: V, wet: number) {
    const o = this.all.get(seat)
    if (!o || o.man.dead) return
    o.down = 0; o.man.die(push, speed, this.g.cast); o.man.root.visible = true
    o.man.paint.own.uWet.value = Math.max(o.man.paint.own.uWet.value, wet)
    const man = o.man; this.g.fx.kit.later(1.1, () => { if (man.dead && man.root.parent) this.g.fx.pool(man.root.position) })
    this.g.fx.kit.later(0.52, () => { if (man.dead && man.root.parent) this.g.sound.fall(this.floor(man.root.position), man.root.position) })
  }
  /** One of them falls where nobody sees it. The browser works everything out slowly the first time, and that should not be the first kill of the match. */
  rehearse() {
    const man = this.rest[0]?.man; if (!man || man.dead) return
    const at = man.root.position.clone(); man.die(UP, new V(), this.g.cast); for (let i = 0; i < 60; i++) man.update(1 / 60, at); man.rise(); man.root.position.copy(at)
  }
  /** After a jump in time: whoever is down now went down unseen, everyone else stands. */
  cut(s: Snapshot) { for (const o of this.all.values()) { const x = s.seen.find(p => p.seat === o.seat); if (o.man.dead) o.man.rise(); o.gone = !x?.alive; o.shot = 9; o.down = 99; o.fell = 0; o.walk.still(); if (x) { o.last.set(x.x, x.y, x.z); o.man.root.position.copy(o.last) } } }
  private quiet(o: Other) { o.flame.set(0); o.rope.set(0) }
  mates() { return this.rest.filter(o => o.seen?.alive && o.seen.team === this.g.team) }
  dispose() { this.quit(); for (const o of this.all.values()) { o.man.dispose(); o.flame.stop(); o.rope.stop() } this.all.clear(); this.rest = []; this.g.view.people = []; this.glints.dispose(); this.lasers.dispose() }
}
