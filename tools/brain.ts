/** Plays a match by itself, for tests and films: it finds its way, goes where the mode wants it and fights whoever is in sight. Never part of the game. */
import type { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { Spot } from '../shared/map.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Command, Seen, Snapshot } from '../shared/net.ts'
import { Nav, type Leg } from './nav.ts'

const P = L.Player, M = L.Match, TAU = 2 * Math.PI
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), round = (a: number) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI
type P3 = readonly [number, number, number]
/** How each gun likes to fight: the distance it wants, from where on it aims, and the steps between two pulls (0 holds the trigger). */
const STYLE = [[13, 7, 0], [8, 4, 0], [30, 5, 24], [22, 6, 15], [9, 8, 9], [4, 4, 10], [18, 7, 0]] as const

const PUMP = 5
/** The map as the test players know it. */
export class Ground extends Nav {
  constructor(core: Core, id: string) { super(core, wholeMap(id)) }
}

export class Brain {
  private seq = 0; private yaw = 0; private pitch = 0; private turnV = 0; private tiltV = 0
  private post: P3 = [0, 0, 0]; private till = 0; private strafe = 1; private flip = 0
  private hop = -1; private high = false; private slide = 0; private stuck = 0; private lost = 0; private was: P3 = [0, 0, 0]; private run = 0
  private ring: Spot | null = null; private way: ReturnType<Nav['launch']> = null; private lined = false
  private leg: Leg = { x: 0, y: 0, z: 0, how: 'there', rope: 0, jet: false, from: -1, to: -1, left: 0, eye: [0, 0, 0] }; private hard: Leg | null = null; private least = 1e9; private mark = 0; private aimed: P3 = [0, 0, 0]; private again = 0; private gaze = 0; private bored = 0; private wall = 0; private dull = -1; private reach = 0; private fancy = false
  private prey = -1; private since = 0; private last: { at: P3; tick: number } | null = null
  /** Where the other side was heard last, and when: a shot shows on the radar. */
  private noise: { at: P3; tick: number } | null = null
  /** A place out of sight to wait in with the shotgun, until when, and when it may be thought about again. */
  private nook: P3 | null = null; private cook = 0; private lurk = 0; private restless = 0
  private readonly nerve = Math.random(); private readonly phase = Math.random() * 100
  constructor(readonly name: string, readonly g: Nav) {}

  /** One step of play. */
  think(s: Snapshot, i: { mode: number; map: string; seat: number; warm: boolean }): Command {
    const { g } = this, u = s.own, f = new Float32Array(u.buffer), m = s.match, now = s.tick, me: P3 = [f[P.x], f[P.y], f[P.z]], eye: P3 = [me[0], me[1] + f[P.height] - 0.14, me[2]], carry = !!u[P.carry], ground = !!u[P.ground], zip = u[P.zip]
    if (this.seq < s.ack) this.seq = s.ack
    let keys = 0
    const { goal: aim, use, flight, rise, left, toss, hurry } = this.wants(s, i, me)
    if (use) keys |= L.USE
    if (toss && Math.abs(round(this.yaw - Math.atan2(me[0] - toss[0], me[2] - toss[2]))) < 0.03 && Math.abs(this.pitch - this.arc(toss, me)) < 0.03) keys |= L.FIRE

    // Who is in sight, and who just hit us.
    let prey: Seen | null = null, near = 1e9
    for (const o of s.seen) if (o.alive && o.team !== u[P.team] && o.seat !== i.seat && !o.safe) {
      const d = Math.hypot(o.x - me[0], o.z - me[2]) * (o.seat === this.prey ? 0.7 : 1), aside = Math.abs(round(Math.atan2(-(o.x - me[0]), -(o.z - me[2])) - this.yaw))
      if (d < near && d < 55 && (aside < 0.85 || d < 5 || o.seat === this.prey || (this.last && now - this.last.tick < 30)) && g.see(eye, [o.x, o.y + o.h - 0.4, o.z])) { near = d; prey = o }
    }
    if (prey) { near = Math.hypot(prey.x - me[0], prey.z - me[2]); if (prey.seat !== this.prey) { this.prey = prey.seat; this.since = now } this.last = { at: [prey.x, prey.y + 1.2, prey.z], tick: now } } else this.prey = -1
    for (const e of s.events) if (e.kind === L.E_KILL && e.a === i.seat) this.last = null
    for (const e of s.events) if (e.kind === L.E_HIT && e.b === i.seat && e.a !== i.seat && !prey) { const o = s.seen.find(x => x.seat === e.a); if (o) this.last = { at: [o.x, o.y + 1.2, o.z], tick: now } }
    const quiet = this.last ? now - this.last.tick : 1e9, slot = u[P.slot], id = slot ? L.SIDEARM : u[P.main], ammo = slot ? u[P.ammo_b] : u[P.ammo_a], [likes, aims, pulls] = STYLE[id], fight = prey && !carry && !use

    // With a shotgun nobody walks across a square at somebody: out of sight, behind the corner they have to come around, and then all at once.
    // From 16 metres on in it pays to run at them, from 10 on to stop running, aim and shoot.
    const pump = u[P.main] === PUMP
    if (this.lurk > now + 900) this.lurk = this.restless = 0
    if (pump && prey && near > 18 && !use && !flight && !carry && now > this.restless) { this.nook = this.hide([prey.x, prey.y + 1.62, prey.z], me); this.restless = now + (this.nook ? 330 : 40); this.lurk = now + 200 }
    if (this.nook && (now > this.lurk || use || flight || carry || (prey && near < 9))) this.nook = null
    const goal = this.nook ?? aim

    // Where to go.
    const leg = flight ? { ...this.leg, x: goal[0], y: goal[1], z: goal[2], how: 'walk' as const } : this.route(now, me, goal), away = Math.hypot(leg.x - me[0], leg.z - me[2]), there = !!toss || (leg.how === 'there' && away < 0.7), way = leg.how === 'climb' ? this.face(leg, me) : Math.atan2(-(leg.x - me[0]), -(leg.z - me[2]))

    // Where to look.
    // On the way the eyes are a few steps ahead of the feet.
    const [ex, ey, ez] = leg.how === 'walk' && !flight ? leg.eye : [leg.x, leg.y, leg.z], far = Math.hypot(ex - me[0], ez - me[2])
    let look = there ? this.watch(now, eye) : leg.how === 'climb' || flight ? way : far > 1 ? Math.atan2(-(ex - me[0]), -(ez - me[2])) : this.yaw, tilt = there || far < 1 ? 0 : clamp(Math.atan2(ey + 1.4 - eye[1], Math.max(3, far)), -0.45, 0.45)
    // Nobody runs along with a wall in their face if the way itself is clear.
    if (leg.how === 'walk' && !flight) { if (now - this.wall >= 0 || now - this.wall < -40) this.wall = this.free(eye, look) < 1.6 && this.free(eye, way) > 2.4 ? now + 40 : 0; if (this.wall) look = way }
    // Where somebody was seen last, until a wall right here is all there is to see that way.
    if (quiet > 20 && quiet < 70 && this.free(eye, Math.atan2(-(this.last!.at[0] - me[0]), -(this.last!.at[2] - me[2]))) < 2) this.dull = this.last!.tick
    const hunt = quiet < (this.nook ? 200 : 70) && this.dull !== this.last!.tick && !flight && leg.how !== 'climb' && leg.how !== 'rope' && Math.hypot(this.last!.at[0] - me[0], this.last!.at[2] - me[2]) > 2.5, seen = hunt ? Math.atan2(-(this.last!.at[0] - me[0]), -(this.last!.at[2] - me[2])) : 0
    if (fight) {
      // The aim starts out wide and settles while it stays on somebody.
      const t = now / 60 + this.phase, k = (0.5 + this.nerve * 0.6) * (1 + 3.2 * Math.exp(-(now - this.since) / 34))
      look = Math.atan2(-(prey!.x - me[0]), -(prey!.z - me[2])) + (Math.sin(t * 2.3) * 0.02 + Math.sin(t * 5.1) * 0.011) * k - f[P.kick_y] * 0.8
      tilt = Math.atan2(prey!.y + prey!.h * 0.7 - eye[1], near) + (Math.sin(t * 1.9) * 0.014 + Math.sin(t * 4.3) * 0.009) * k - f[P.kick_p] * 0.8
    } else if (hunt) { look = seen; tilt = Math.atan2(this.last!.at[1] - eye[1], Math.hypot(this.last!.at[0] - me[0], this.last!.at[2] - me[2])) }
    else if (zip) { look = Math.atan2(-f[P.vx], -f[P.vz]); tilt = -0.12 }
    else if (leg.how === 'rope') { const z = g.map.zips![leg.rope], s = Math.hypot(z.b[0] - leg.x, z.b[2] - leg.z) < Math.hypot(z.a[0] - leg.x, z.a[2] - leg.z) ? 1 : -1; look = Math.atan2(-(z.b[0] - z.a[0]) * s, -(z.b[2] - z.a[2]) * s) }
    if (toss) { look = Math.atan2(me[0] - toss[0], me[2] - toss[2]); tilt = this.arc(toss, me) }
    // The head follows like a head: it speeds up and slows down.
    const quick = fight ? 15 : there && quiet > 70 ? 4 : 8, most = fight ? (f[P.ads] > 0.5 ? 5 : 7.5) : quiet < 70 ? 6 : 5, dt = 1 / 60
    this.turnV = clamp(this.turnV + (round(look - this.yaw) * quick * quick - 2 * quick * this.turnV) * dt, -most, most); this.yaw += this.turnV * dt
    this.tiltV = clamp(this.tiltV + ((tilt - this.pitch) * quick * quick - 2 * quick * this.tiltV) * dt, -6, 6); this.pitch = clamp(this.pitch + this.tiltV * dt, -1.4, 1.4)
    const off = Math.abs(round(look - this.yaw)), facing = Math.abs(round(way - this.yaw)) < 0.9

    // What the hands do.
    if (carry && prey && near < 2.2) {
      const toFoe = Math.abs(round(Math.atan2(-(prey.x - me[0]), -(prey.z - me[2])) - this.yaw))
      if (toFoe < 0.6) keys |= L.MELEE
    }
    if (carry && f[P.hp] < 45 && !toss && f[P.swap_t] <= 0) {
      const ring = g.map.spots.find(x => x.kind === 4 && x.team !== u[P.team])
      const myFar = ring ? Math.hypot(ring.at[0] - me[0], ring.at[2] - me[2]) : 99
      const mate = s.seen.find(o => o.alive && o.team === u[P.team] && o.seat !== i.seat && Math.hypot(o.x - me[0], o.z - me[2]) > 3 && Math.hypot(o.x - me[0], o.z - me[2]) < 22 && (!ring || Math.hypot(ring.at[0] - o.x, ring.at[2] - o.z) < myFar + 3) && Math.abs(round(Math.atan2(-(o.x - me[0]), -(o.z - me[2])) - this.yaw)) < 0.45 && g.see(eye, [o.x, o.y + o.h * 0.6, o.z]))
      if (mate) keys |= L.ADS
    }
    if (fight) {
      const size = Math.atan2(0.3, near) + 0.012
      if (near > aims) keys |= L.ADS
      if (near < 1.9 && off < 0.4) keys |= L.MELEE
      else if (off < size && Math.abs(tilt - this.pitch) < size * 1.6 && now - this.since > 12 + this.nerve * 12 + near * 0.3 && ammo && (id !== 2 || f[P.ads] > 0.9 || near < 6) && (id !== 5 || near < 11)) {
        if (pulls ? this.seq % pulls < 2 : near < 24 || now % 42 < 26) keys |= L.FIRE
      }
      // Too far for the shotgun and nowhere to hide: the pistol. Close again: back to the pump.
      if (pump && f[P.swap_t] <= 0 && now % 12 === 0 && (slot ? near < 14 && u[P.ammo_a] : near > 17 && !this.nook)) keys |= L.SWAP
      if ((slot ? !u[P.ammo_b] : !u[P.ammo_a] && near < 15 && u[P.ammo_b]) && f[P.swap_t] <= 0) keys |= L.SWAP
    } else if (!carry && !use) {
      if (slot && quiet > 80 && f[P.swap_t] <= 0 && now % 30 === 0) keys |= L.SWAP
      if (!slot && quiet > 45 && ammo < g.mag(id, u[P.kit]) * 0.5 && f[P.reload_t] <= 0 && now % 20 === 0) keys |= L.RELOAD
      // A grenade is held for a while when the way is short, so that nobody has the time to walk away from it.
      if (this.cook > 0) { this.cook--; keys |= L.NADE }
      else if (quiet > 8 && quiet < 60 && off < 0.2 && u[P.nades] && Math.random() < 0.012 && this.free(eye, this.yaw) > 9) { keys |= L.NADE; this.cook = clamp(Math.round((L.FUSE - 0.4 - Math.hypot(this.last!.at[0] - me[0], this.last!.at[2] - me[2]) / 13 - Math.random()) * 60), 0, 40) }
    }

    // What the feet do.
    const busy = hurry || leg.how !== 'walk'
    let mx = 0, my = 0
    if (now > this.flip) { this.flip = now + 25 + Math.random() * 60; this.strafe *= -1 }
    if (!there && !use) { const a = way - this.yaw; mx = -Math.sin(a); my = Math.cos(a) }
    if (fight && !busy && near < 26) { const close = near > likes + 3 ? 0.8 : near < likes - 3 ? -0.7 : 0.1; mx = this.strafe; my = close + (there ? 0 : my * 0.35) }
    else if (fight && near < 16 && !there) mx += this.strafe * 0.5
    // The last metres with the shotgun go straight in, on a slide.
    const rush = fight && pump && !slot && !busy && near > 4.5 && near < 16 && ammo > 0
    if (rush) { const a = Math.atan2(-(prey!.x - me[0]), -(prey!.z - me[2])) - this.yaw; mx = -Math.sin(a) + this.strafe * 0.25; my = Math.cos(a); if (near > 10 && f[P.slide_t] <= 0) { keys = (keys & ~(L.ADS | L.FIRE)) | L.SPRINT; if (Math.hypot(f[P.vx], f[P.vz]) > 6.2 && this.slide <= 0) this.slide = 40 } }
    if (!fight && !there && !use && facing) { keys |= L.SPRINT; this.run++ } else this.run = 0
    const moved = Math.hypot(me[0] - this.was[0], me[1] - this.was[1], me[2] - this.was[2]); this.was = me
    this.stuck = moved < 0.02 && !there && !use && !zip ? this.stuck + 1 : Math.max(0, this.stuck - 2)

    // Jumps, jets, slides and ropes.
    const jump = (high: boolean) => { if (this.hop < 0) { this.hop = 0; this.high = high } }
    if (leg.how === 'climb' && ground && away < 1.5 && facing) jump(leg.jet)
    if (this.stuck > 16) jump(true)
    if (fight) this.mark = now
    if (this.stuck > 60) { this.stuck = 0; this.till = 0; this.lost = 40; this.strafe *= -1 }
    if (this.lost > 0) { this.lost--; mx = this.strafe; my = this.lost > 20 ? -1 : 0.4 }
    if (ground && !use && !flight) {
      if (fight && near < 18 && Math.random() < 0.006 + this.nerve * 0.012) jump(this.nerve > 0.4)
      if (!fight && this.run > 30 && away > 2 && Math.random() < 0.008) jump(Math.random() < 0.7)
      if (this.run > 40 && away > 3 && this.hop < 0 && Math.random() < 0.012) this.slide = 34
    }
    if (this.slide > 0) { this.slide--; keys |= L.CROUCH }
    if (flight === 2) {
      // Holds the jet only until it will do.
      const t = Math.max(0, left!) / Math.max(4, Math.hypot(f[P.vx], f[P.vz])), short = me[1] + f[P.vy] * t - 9.5 * t * t < rise! - 0.1
      if (ground || (short && (u[P.jet] || !(u[P.held] & L.JUMP)))) keys |= L.JUMP
    } else if (this.hop >= 0) { const h = this.hop++; if (h < 6 || (this.high && h > 11 && h < 46)) keys |= L.JUMP; if (h > (this.high ? 50 : 16)) this.hop = -1 }
    if (zip) { mx = my = 0; if (Math.hypot(goal[0] - me[0], goal[2] - me[2]) < 4 && Math.random() < 0.2) keys |= L.JUMP }
    else if (u[P.zip_near] && !use && ((leg.how === 'rope' && u[P.zip_near] === leg.rope + 1 && off < 1.2) || (!hurry && this.fancy)) && now % 2) keys |= L.USE
    // Now and then a rope is just too good to pass.
    if (u[P.zip_near] !== this.reach) { this.reach = u[P.zip_near]; this.fancy = !!this.reach && Math.random() < 0.12 }
    return { seq: ++this.seq, keys, mx, my, yaw: Math.fround(this.yaw), pitch: Math.fround(this.pitch), view: Math.max(0, s.tick - 3) }
  }

  /** The nearest place where eyes at `from` do not see one standing, without going toward them. */
  private hide(from: P3, me: P3): P3 | null {
    let best: P3 | null = null, least = 11
    for (let k = 0; k < 24; k++) {
      const p = this.g.any(me, 8), d = Math.hypot(p[0] - me[0], p[2] - me[2]) + Math.abs(p[1] - me[1]) * 1.5, toward = Math.hypot(from[0] - me[0], from[2] - me[2]) - Math.hypot(from[0] - p[0], from[2] - p[2])
      if (d + Math.max(0, toward) * 0.5 < least && !this.g.see(from, [p[0], p[1] + 1.55, p[2]]) && !this.g.see(from, [p[0], p[1] + 0.7, p[2]])) { least = d + Math.max(0, toward) * 0.5; best = p }
    }
    return best
  }
  /** Of a few places the one with the shortest ways to look: whoever comes in is near at once. */
  private corner(at?: P3, r = 0): P3 {
    let best = this.g.any(at, r), least = 1e9
    for (let k = 0; k < 7; k++) { const p = k ? this.g.any(at, r) : best; let far = 0; for (let a = 0; a < 10; a++) far += Math.min(24, this.free([p[0], p[1] + 1.5, p[2]], a * 0.6283)); if (far < least) { least = far; best = p } }
    return best
  }
  /** The next leg, thought over again a few times a second. */
  private route(now: number, me: P3, goal: P3) {
    if (now >= this.again || now < this.again - 60 || Math.hypot(goal[0] - this.aimed[0], goal[2] - this.aimed[2]) > 1 || Math.hypot(this.leg.x - me[0], this.leg.z - me[2]) < 0.6) {
      if (Math.hypot(goal[0] - this.aimed[0], goal[1] - this.aimed[1], goal[2] - this.aimed[2]) > 1) { this.least = 1e9; this.hard = null }
      this.leg = this.g.next(me, goal); this.aimed = goal; this.again = now + 5
      if (this.leg.how === 'climb') this.hard = this.leg
      if (this.leg.left < this.least - 1 || this.leg.how === 'there') { this.least = this.leg.left; this.mark = now }
    }
    // A way that leads nowhere is left alone from now on: its climb, or else its first step.
    if (now - this.mark > 260) { this.g.avoid(this.hard ?? this.leg); this.mark = now; this.hard = null; this.least = 1e9 }
    return this.leg
  }
  /** Who holds a place looks down the long ways, one after the other. */
  private watch(now: number, eye: P3) {
    if (now > this.bored || now < this.bored - 400 || (now % 20 === 0 && this.free(eye, this.gaze) < 2)) {
      this.bored = now + 70 + Math.random() * 110
      let best = 0
      for (let k = 0; k < 12; k++) { const a = Math.random() * TAU, far = this.free(eye, a) * (0.6 + Math.random() * 0.4); if (far > best) { best = far; this.gaze = a } }
    }
    return this.gaze
  }
  /** How far one can look that way, up to 40 metres. */
  private free(eye: P3, yaw: number) { return Math.min(40, this.g.cast(eye[0], eye[1], eye[2], -Math.sin(yaw), 0, -Math.cos(yaw), 40)) }
  /** A climb goes straight at the ledge, or it would turn into a run along the wall. */
  private face(leg: Leg, me: P3) {
    const s = this.g.spots, x = s[leg.from * 3], z = s[leg.from * 3 + 2], dx = leg.x - x, dz = leg.z - z, l = Math.hypot(dx, dz), aside = clamp((((me[0] - x) * dz - (me[2] - z) * dx) / l) * 1.2, -0.6, 0.6)
    return Math.atan2(-(dx / l - (dz / l) * aside), -(dz / l + (dx / l) * aside))
  }
  /** How far up to look to throw the core through a point. */
  private arc(at: P3, me: P3) {
    const l = Math.hypot(at[0] - me[0], at[2] - me[2])
    for (let p = -0.4; p < 1.2; p += 0.02) { const t = l / (Math.cos(p + 0.1) * 17.5); if (me[1] + 1.35 + (Math.sin(p + 0.1) * 17.5 + 1) * t - 8 * t * t > at[1]) return p }
    return 0.7
  }
  /** What the mode asks for: a place, whether to hold the use key there, `flight` for a straight run (2: take off)
   *  that ends `rise` high in `left` metres, `toss` for a throw, and whether fights can wait. */
  private wants(s: Snapshot, i: { mode: number; map: string; seat: number; warm: boolean }, me: P3): { goal: P3; use?: boolean; flight?: number; rise?: number; left?: number; toss?: P3; hurry?: boolean } {
    const { g } = this, u = s.own, f = new Float32Array(u.buffer), m = s.match, mf = new Float32Array(m.buffer), spots = g.map.spots, now = s.tick, team = u[P.team], thing: P3 = [mf[M.thing_x], mf[M.thing_y], mf[M.thing_z]], off = (a: P3) => Math.hypot(a[0] - me[0], a[2] - me[2])
    const fresh = now > this.till || now < this.till - 1200 || off(this.post) < 0.8 && Math.random() < 0.01
    const settle = (at?: P3, r = 0) => { if (fresh) { this.till = now + 150 + Math.random() * 260; this.post = u[P.main] === PUMP ? this.corner(at, r) : g.any(at, r) } return this.post }
    if (i.mode === L.M_ZONE || (i.warm && i.mode === L.M_FUSE)) {
      const z = spots.filter(x => x.kind === 2)[m[M.zone]], r = Math.min(z.size[0], z.size[2])
      if (off(this.post) > 1 && Math.hypot(this.post[0] - z.at[0], this.post[2] - z.at[2]) > 14) this.till = 0
      return { goal: settle(z.at, this.nerve > 0.3 ? r : r + 9) }
    }
    if (i.mode === L.M_DUNK) {
      const ring = spots.find(x => x.kind === 4 && x.team !== team)!
      if (!u[P.carry]) return m[M.thing] === 1 && this.nerve < 0.4 ? { goal: settle(ring.at, 18) } : { goal: m[M.thing] === 1 ? [thing[0], thing[1] - 1, thing[2]] : thing, hurry: m[M.thing] !== 1 }
      if (this.ring !== ring) { this.ring = ring; this.way = g.launch(ring.at); this.lined = false }
      const { way } = this, close = Math.hypot(ring.at[0] - me[0], ring.at[1] - me[1], ring.at[2] - me[2])
      if (!way || this.nerve < 0.25) return close < 11 && Math.abs(ring.at[0] - me[0]) > close * 0.7 && g.see([me[0], me[1] + 1.6, me[2]], ring.at) ? { goal: ring.at, toss: ring.at } : { goal: settle(ring.at, 9), hurry: true }
      // Lines up a few steps back, runs at the ring, takes off and flies through.
      const dx = ring.at[0] - way.off[0], dz = ring.at[2] - way.off[2], l = Math.hypot(dx, dz), along = ((me[0] - way.off[0]) * dx + (me[2] - way.off[2]) * dz) / l, beside = Math.abs((me[0] - way.off[0]) * dz - (me[2] - way.off[2]) * dx) / l
      if (off(way.run) < 0.9 && f[P.boost] > 0.9) this.lined = true; else if (u[P.ground] && (along < -4.5 || along > 1.4)) this.lined = false
      const past = along > -0.3 && (beside < 0.45 || !u[P.ground])
      return this.lined ? { goal: [ring.at[0] + dx * 0.6, ring.at[1], ring.at[2] + dz * 0.6], flight: past ? 2 : 1, rise: ring.at[1] - 1.05, left: l - along, hurry: true } : { goal: way.run, hurry: true }
    }
    if (i.mode === L.M_FUSE) {
      const sites = spots.filter(x => x.kind === 3), site = sites[Math.floor(m[M.round] * 1.7) % 2], at = (x: (typeof sites)[0]) => Math.abs(x.at[0] - me[0]) < x.size[0] - 0.4 && Math.abs(x.at[2] - me[2]) < x.size[2] - 0.4 && Math.abs(x.at[1] - me[1]) < 1.5
      if (m[M.attack] === team) {
        // First everyone takes a place on the way in, then they go together.
        const clock = mf[M.clock], push = clock < 80 - (m[M.round] % 3) * 4 || m[M.thing] === 3
        if (!push && m[M.thing] !== 2) { if (Math.hypot(this.post[0] - site.at[0], this.post[2] - site.at[2]) > 26) this.till = 0; return { goal: settle([site.at[0] + (me[0] - site.at[0]) * 0.5, site.at[1], site.at[2] + (me[2] - site.at[2]) * 0.5], 9) } }
        if (m[M.thing] === 1 && m[M.thing_by] === i.seat) return { goal: site.at, use: at(site) && !!u[P.ground], hurry: true }
        if (m[M.thing] === 2) return { goal: thing, hurry: true }
        return { goal: settle(m[M.thing] === 3 ? thing : site.at, 7) }
      }
      if (m[M.thing] === 3) return { goal: thing, use: off(thing) < 1.2 && Math.abs(thing[1] - me[1]) < 1.2, hurry: true }
      // Two for each site, whether the sides sit by turns or in a row.
      return { goal: settle(sites[(i.seat >> 1) % 2].at, 8) }
    }
    if (i.mode === L.M_TEAM) {
      // Toward the shots, or on from where the others of the side are, and sooner or later into the other side's half.
      if (this.noise && (now < this.noise.tick || now - this.noise.tick > 60 * 9)) this.noise = null
      let heard = 45
      for (const e of s.events) if (e.kind === L.E_SHOT && e.a !== i.seat) { const o = s.seen.find(x => x.seat === e.a); if (o && o.team !== team && off([o.x, o.y, o.z]) < heard) { heard = off([o.x, o.y, o.z]); this.noise = { at: [o.x, o.y, o.z], tick: now }; if (Math.hypot(this.post[0] - o.x, this.post[2] - o.z) > 14) this.till = Math.min(this.till, now + 30) } }
      if (this.noise) return { goal: settle(this.noise.at, this.nerve > 0.35 ? 4 : 11) }
      const mates = s.seen.filter(x => x.alive && x.team === team && x.seat !== i.seat), foes = spots.filter(x => x.kind === 1 && x.team !== team && x.team < 2), far = foes[this.name.length % foes.length].at
      const from: P3 = mates.length ? [mates.reduce((n, x) => n + x.x, 0) / mates.length, me[1], mates.reduce((n, x) => n + x.z, 0) / mates.length] : me, k = 0.25 + this.nerve * 0.6
      return { goal: settle([from[0] + (far[0] - from[0]) * k, me[1], from[2] + (far[2] - from[2]) * k], 12) }
    }
    return { goal: settle() }
  }
}
