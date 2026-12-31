/** One match: the rules' memory, who sits where, and what each of them gets told. Runs on the server, and in the page for the range. */
import { Arsenal } from './arsenal.ts'
import { Core, Room } from './core.ts'
import type { Load } from './classes.ts'
import * as L from './layout.ts'
import type { GameMap } from './map.ts'
import { inRounds } from './modes.ts'
import { handOver, IDLE, NADES, packAll, packHappening, packNade, packSnapshot, packWatched, type Command, type Happening } from './net.ts'

const EVENTS = 128, P = L.Player, W = L.PlayerWords
/** For how many steps somebody whose moves do not come keeps going the way they went, and may make up for it afterwards: a quarter of a second, what one lost packet costs on a long line. */
const LATE = 15
/** Moves that may wait beyond that, how many times in a row somebody is out of step before we do something about it, the most steps they may take beyond one for each of ours,
 *  the keys one still holds down when nothing is heard, and after how many steps of that the guess is the truth. */
const WAIT = 6, BEATS = 12, SPARE = 10, GONE = 60, HELD = L.JUMP | L.CROUCH | L.SPRINT | L.ADS | L.USE
/** What is left after each step of the way between where the others saw somebody and where they are, and how many metres of it nobody sees. */
const EASE = 0.8, SMALL = 0.02
/** Nobody aims at a match older than their line can show: what it takes there and back, half as much again because it wavers, these steps for the picture behind it, and what the move itself came late. */
const LOOSE = 5
/** What is worth telling a second or more after it happened. */
const LASTS = new Set([L.E_KILL, L.E_ZONE, L.E_HOLD, L.E_PLANT, L.E_DEFUSE, L.E_BOOM, L.E_ROUND, L.E_LIVE, L.E_GRAB, L.E_DROP, L.E_SCORE, L.E_OVER, L.E_HOME, L.E_CAP])
/** The words of a player that say what they took along. They outlast a match. */
const HELD_ITEMS = [P.main, P.kit, P.second, P.kit_b, P.perks, P.lethal, P.nades_of, P.tac, P.tacs_of]
export type Recorded = { match: Uint32Array; players: Uint32Array; nades: Uint32Array }
type Mine = { u: Uint32Array; f: Float32Array }
const mine = (): Mine => { const u = new Uint32Array(W); return { u, f: new Float32Array(u.buffer) } }
/** A push, a stun or how far they are at the bomb out of a step whose moves are not all here yet: it belongs behind so many of those still to come. */
type Blow = { after: number; v: readonly number[]; stun: number; work: number }
/** `owed` are the steps the others have seen without a move of ours, `spare` those we may take beyond one for each step of the match.
 *  `far` is how many steps back they can have seen the match, as far as we know their line.
 *  `real` is our record without the owed steps, as our own page knows it, and `guess` the one with them, as they left it. */
type Seat = { cmds: Command[]; last: Command; owed: number; least: number; most: number; beats: number; spare: number; quiet: number; ahead: boolean; loose: boolean; far: number; stood: Float32Array; real: Mine; guess: Mine; blows: Blow[]; pending: Uint8Array[] }

const fresh = (): Seat => ({ cmds: [], last: { seq: 0, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }, owed: 0, least: 99, most: 99, beats: 0, spare: SPARE, quiet: 0, ahead: false, loose: false, far: 99, stood: new Float32Array(3), real: mine(), guess: mine(), blows: [], pending: [] })

export class Sim {
  protected m: Room; protected ps: Room; private past: Room; protected pr: Room; private cmd: Room; private keys: Room; private ev: Room; private log: Room; private w: Room & { count: number }; private spots: Room & { count: number }; readonly arsenal: Arsenal
  readonly seats: (Seat | null)[] = Array(8).fill(null)
  /** Those who watch, by chair, and what each of them still has to hear. */
  private chairs: ({ told: Uint8Array[]; team: number } | null)[] = []
  /** What happened in the last step, as it is sent. */
  private told: Uint8Array[] = []
  /** Everything that happened in the last step. */
  events: Happening[] = []
  /** The step in which the round began. */
  private live = 0
  constructor(readonly core: Core, readonly map: GameMap) {
    this.m = core.room(L.MatchWords); this.ps = core.room(W * 8); this.past = core.room(L.PoseWords * 8 * 64); this.pr = core.room(L.ProjWords * NADES); this.cmd = core.room(L.CmdWords); this.keys = core.room(8)
    this.ev = core.room(L.EventWords * EVENTS); this.log = core.room(1); this.w = core.world(map); this.spots = core.spots(map); this.arsenal = new Arsenal(core)
    this.face()
  }
  /** Nobody comes in with their nose at a crate: whoever would look at something near looks along the clearest way near by instead. */
  private face() {
    const hit = this.core.room(L.HitWords)
    this.map.spots.forEach((s, i) => {
      if (s.kind !== 1 && s.kind !== 6 && s.kind !== 8) return
      const free = (yaw: number) => { this.core.call.slam_cast(this.w.at, this.w.count, s.at[0], s.at[1] + 1.62, s.at[2], -Math.sin(yaw), 0, -Math.cos(yaw), 25, L.CLIP, hit.at, 1); return hit.u[L.Hit.hit] ? hit.f[L.Hit.t] : 25 }
      const wide = (yaw: number) => Math.min(...[-0.3, -0.15, 0, 0.15, 0.3].map(a => free(yaw + a)))
      let best = wide(s.yaw), turn = 0
      if (best > 4.5) return
      for (let a = -2.4; a <= 2.4; a += 0.15) { const v = wide(s.yaw + a) - Math.abs(a) * 4; if (v > best + 0.5) { best = v; turn = a } }
      this.spots.f[i * L.SpotWords + L.Spot.yaw] = s.yaw + turn
    })
    hit.free()
  }
  get(k: keyof typeof L.Match) { return L.MatchFloats.includes(L.Match[k]) ? this.m.f[L.Match[k]] : this.m.u[L.Match[k]] }
  player(seat: number, k: keyof typeof L.Player) { const o = seat * W + P[k]; return L.PlayerFloats.includes(P[k]) ? this.ps.f[o] : this.ps.u[o] }

  /** With `ff` bullets do not ask whose they are. */
  start(mode: number, limit: number, seconds: number, seed: number, ff = false) {
    this.m.u.fill(0); this.pr.u.fill(0); this.past.u.fill(0)
    this.m.u[L.Match.mode] = mode; this.m.u[L.Match.limit] = limit; this.m.f[L.Match.clock] = seconds; this.m.u[L.Match.seed] = seed >>> 0 || 1; this.m.u[L.Match.attack] = seed & 1; this.m.u[L.Match.ff] = ff ? 1 : 0
    for (let i = 0; i < 8; i++) {
      const o = i * W, team = this.ps.u[o + P.team], held = HELD_ITEMS.map(k => this.ps.u[o + k]), load = this.later.get(i), seq = this.ps.u[o + P.seq], on = this.seats[i] ? 1 : 0
      this.ps.u.fill(0, o, o + W)
      HELD_ITEMS.forEach((k, n) => { this.ps.u[o + k] = held[n] }); if (load) this.equip(i, load)
      this.ps.u[o + P.team] = team; this.ps.u[o + P.seq] = seq; this.ps.u[o + P.active] = on
    }
    for (const s of this.seats) if (s) { s.ahead = false; s.owed = 0; s.blows = [] }
    this.later.clear()
    this.live = 0; this.log.u[0] = 0
    this.core.call.slam_start(this.m.at, 1, this.ps.at, 8, this.pr.at, NADES, this.spots.at, this.spots.count, this.w.at, this.w.count, this.ev.at, EVENTS, this.log.at, 1)
    this.spread()
  }
  /** Writes down what somebody takes along. Whoever left their first gun at home has the second one in its place. */
  private equip(seat: number, l: Load) {
    const u = this.ps.u, o = seat * W, one = l.gun === L.NO_GUN
    u[o + P.main] = one ? l.second : l.gun; u[o + P.kit] = one ? l.kit2 : l.kit; u[o + P.second] = one ? L.NO_GUN : l.second; u[o + P.kit_b] = one ? 0 : l.kit2
    u[o + P.perks] = l.perks; u[o + P.lethal] = l.lethal; u[o + P.nades_of] = l.lethals; u[o + P.tac] = l.tac; u[o + P.tacs_of] = l.tacs
  }
  sit(seat: number, team: number, load: Load, late: boolean) {
    this.seats[seat] = fresh()
    const o = seat * W
    this.ps.u.fill(0, o, o + W)
    this.ps.u[o + P.team] = team; this.equip(seat, load); this.ps.u[o + P.active] = 1
    if (!late) return
    this.log.u[0] = 0
    this.core.call.slam_join(this.m.at, 1, this.ps.at, 8, this.spots.at, this.spots.count, this.w.at, this.w.count, seat, this.ev.at, EVENTS, this.log.at, 1)
    this.spread()
  }
  stand(seat: number) {
    this.seats[seat] = null; this.later.delete(seat)
    const o = seat * W, held = this.m.u[L.Match.thing] === 1 && this.m.u[L.Match.thing_by] === seat
    if (held) {
      // The ball or the bomb stays where its carrier left.
      this.m.u[L.Match.thing] = 2; this.m.u[L.Match.thing_by] = 99; this.m.u[L.Match.worker] = 99; this.m.f[L.Match.thing_t] = 0
      for (let i = 0; i < 3; i++) this.m.f[L.Match.thing_vx + i] = 0
    }
    this.ps.u.fill(0, o, o + W)
  }
  /** Begins where another match broke off: at this score, and with `clock` seconds left if it is not 0. */
  carry(a: number, b: number, clock: number) { this.m.u[L.Match.score_a] = a; this.m.u[L.Match.score_b] = b; if (inRounds(this.get('mode'))) this.m.u[L.Match.round] = a + b; if (clock) this.m.f[L.Match.clock] = clock }
  /** Nobody and nothing moves while this is true, only the steps are counted on. Whoever ran stands, or everybody would see them run on the spot. What was asked for meanwhile is not made up for. */
  still = false
  private rest() {
    this.m.u[L.Match.tick]++; this.log.u[0] = 0
    this.seats.forEach((s, i) => {
      if (!s) return
      const at = i * W; this.truth(i, s)
      s.last = { ...(s.cmds.at(-1) ?? s.last), keys: 0, mx: 0, my: 0 }; s.cmds = []; s.owed = 0; s.loose = false; this.ps.f[at + P.vx] = this.ps.f[at + P.vz] = 0; this.ps.u[at + P.seq] = s.last.seq; this.ps.u[at + P.held] = 0
      this.past.f.set(this.ps.f.subarray(at + P.x, at + P.z + 1), ((this.m.u[L.Match.tick] % L.PAST) * 8 + i) * L.PoseWords); this.past.f[((this.m.u[L.Match.tick] % L.PAST) * 8 + i) * L.PoseWords + L.Pose.h] = this.ps.f[at + P.height]
    })
    this.spread()
  }
  /** The whole match, to go on with after the server was started again. */
  save() {
    this.seats.forEach((s, i) => { if (s) this.truth(i, s) })
    return { words: [this.m, this.ps, this.past, this.pr].map(r => Buffer.from(r.u.slice().buffer).toString('base64')), live: this.live, later: [...this.later], seats: this.seats.flatMap((s, i) => (s ? [i] : [])) }
  }
  load(x: ReturnType<Sim['save']>) {
    [this.m, this.ps, this.past, this.pr].forEach((r, i) => { const b = Buffer.from(x.words[i], 'base64'); r.u.set(new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))) })
    this.live = x.live; this.later = new Map(x.later)
    for (const i of x.seats) { this.seats[i] = fresh(); this.seats[i].last.seq = this.ps.u[i * W + P.seq]; this.seats[i].last.yaw = this.ps.f[i * W + P.yaw] }
  }
  /** Somebody sits down to watch, or gets up, and nobody who plays can tell. They hear everything of everybody, or as the coach of `team` what one of its players hears, with the records of all of them. */
  watch(chair: number, on = true, team = -1) { this.chairs[chair] = on ? { told: [], team } : null }
  /** Another class: at once if nothing has started, otherwise the next time they come back or a round begins. */
  arm(seat: number, load: Load) {
    if (!this.seats[seat]) return
    this.later.set(seat, load); this.rearm()
  }
  /** Hands out what was asked for to everybody who may have theirs now. */
  private rearm() {
    const u = this.ps.u, free = this.m.u[L.Match.phase] === 0 || this.m.u[L.Match.mode] === L.M_RANGE
    for (const [seat, load] of this.later) {
      const o = seat * W; if (u[o + P.alive] && !free) continue
      this.later.delete(seat)
      const was = HELD_ITEMS.map(k => u[o + k]); this.equip(seat, load); if (HELD_ITEMS.every((k, n) => u[o + k] === was[n])) continue
      const mag = (gun: number, kit: number) => (gun === L.NO_GUN ? 0 : this.arsenal.of(gun, kit)[L.Gun.mag])
      u[o + P.slot] = 0; u[o + P.ammo_a] = mag(u[o + P.main], u[o + P.kit]); u[o + P.ammo_b] = mag(u[o + P.second], u[o + P.kit_b]); u[o + P.nades] = u[o + P.nades_of]; u[o + P.tacs] = u[o + P.tacs_of]
      for (const k of [P.fire_cd, P.bolt_t, P.reload_t, P.cook, P.nade_t, P.tac_t]) this.ps.f[o + k] = 0; this.ps.f[o + P.swap_t] = 0.3
    }
  }
  /** The range: stands a target up or lays it down until it is asked for again, somewhere else if told so. */
  target(seat: number, up: boolean, to?: { at: readonly number[]; size: readonly number[] }) {
    const o = seat * W, n = this.map.spots.flatMap((s, i) => (s.kind === 7 ? [i] : []))[seat - 1]
    if (to && n !== undefined) this.spots.f.set([...to.at, 0, ...to.size], n * L.SpotWords + L.Spot.x)
    if (!up) { this.ps.u[o + P.alive] = 0; this.ps.f[o + P.hp] = 0; this.ps.f[o + P.spawn_t] = 9999 } else if (!this.ps.u[o + P.alive]) this.ps.f[o + P.spawn_t] = 0; else this.ps.f[o + P.hp] = 100
  }
  /** Keeps the first countdown at its beginning. */
  hold() { if (this.m.u[L.Match.phase] === 0 && !this.live) this.m.f[L.Match.phase_t] = 6 }
  /** Casts a ray from `seat`'s live eyes to mark a surface or a visible enemy. Null when dead, after match end, or aimed at open sky. */
  castMark(seat: number, yaw: number, pitch: number, danger: boolean): { x: number; y: number; z: number; danger: boolean } | null {
    if (seat < 0 || seat > 7 || !this.seats[seat]) return null
    const o = seat * W, u = this.ps.u, f = this.ps.f
    if (!u[o + P.active] || !u[o + P.alive] || this.m.u[L.Match.phase] === 3) return null
    const y0 = Number.isFinite(yaw) && Math.abs(yaw) < 1e5 ? yaw : f[o + P.yaw]
    const p0 = Number.isFinite(pitch) ? Math.max(-1.55, Math.min(1.55, pitch)) : f[o + P.pitch]
    const ox = f[o + P.x], oy = f[o + P.y] + f[o + P.height] - L.EYE, oz = f[o + P.z]
    const cp = Math.cos(p0), dx = -Math.sin(y0) * cp, dy = Math.sin(p0), dz = -Math.cos(y0) * cp, MAX = 140
    const hit = this.core.room(L.HitWords), pose = this.core.room(L.PoseWords)
    try {
      this.core.call.slam_cast(this.w.at, this.w.count, ox, oy, oz, dx, dy, dz, MAX, L.THIN | L.CLIP, hit.at, 1)
      const wallHit = hit.u[L.Hit.hit] === 1, wallT = wallHit ? hit.f[L.Hit.t] : MAX, team = u[o + P.team]
      let foe: { x: number; y: number; z: number; t: number } | null = null
      for (let j = 0; j < 8; j++) {
        if (j === seat) continue
        const jo = j * W
        if (!u[jo + P.active] || !u[jo + P.alive] || u[jo + P.team] === team) continue
        const ex = f[jo + P.x], ey = f[jo + P.y], ez = f[jo + P.z], eh = f[jo + P.height]
        const along = (ex - ox) * dx + (ey + eh * 0.58 - oy) * dy + (ez - oz) * dz
        if (along < 0.2 || along > 100 || along >= wallT) continue
        const px = ox + dx * along, py = oy + dy * along, pz = oz + dz * along, rad = Math.min(1.15, 0.45 + along * 0.022)
        if (Math.hypot(px - ex, pz - ez) > rad || py < ey - 0.25 || py > ey + eh + 0.35) continue
        pose.f[0] = ex; pose.f[1] = ey; pose.f[2] = ez; pose.f[3] = eh
        if (!this.core.call.slam_shows(this.w.at, this.w.count, ox, oy, oz, pose.at, 1) || this.veiled([ox, oy, oz], [ex, ey + eh * 0.7, ez])) continue
        if (!foe || along < foe.t) foe = { x: ex, y: ey + eh * 0.85, z: ez, t: along }
      }
      if (foe) return { x: foe.x, y: foe.y, z: foe.z, danger: true }
      if (!wallHit) return null
      const nx = hit.f[L.Hit.nx], ny = hit.f[L.Hit.ny], nz = hit.f[L.Hit.nz], lift = ny > 0.7 ? 0.35 : 0.14
      return { x: ox + dx * wallT + nx * lift, y: oy + dy * wallT + ny * lift, z: oz + dz * wallT + nz * lift, danger }
    } finally { hit.free(); pose.free() }
  }
  /** Whether standing smoke lies between two places. It is as good as a ball around its middle, and does not count behind a wall that it cannot go around either. */
  veiled(a: readonly number[], b: readonly number[]) {
    const { f, u } = this.pr, d = b.map((n, i) => n - a[i]), long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, hit = this.core.room(L.HitWords)
    try {
      for (let k = 0; k < NADES; k++) {
        const o = k * L.ProjWords, left = f[o + L.Proj.t]; if (!u[o] || u[o + L.Proj.kind] !== L.T_CLOUD || left > L.SMOKE_TIME - 0.5 || left < 1) continue
        const mid = [f[o + L.Proj.x], f[o + L.Proj.y] + 1.2, f[o + L.Proj.z]], t = Math.max(0, Math.min(1, d.reduce((n, x, i) => n + x * (mid[i] - a[i]), 0) / long))
        const way = a.map((n, i) => n + d[i] * t - mid[i]), far = Math.hypot(...way); if (far > L.SMOKE_WIDE * 0.85) continue
        if (far < 0.05) return true
        this.core.call.slam_cast(this.w.at, this.w.count, mid[0], mid[1], mid[2], way[0] / far, way[1] / far, way[2] / far, far, L.THIN | L.CLIP, hit.at, 1); if (hit.u[L.Hit.hit] !== 1) return true
      }
      return false
    } finally { hit.free() }
  }
  private later = new Map<number, Load>()
  /** How long the line of a player takes there and back, in ms. */
  line(seat: number, ms: number) { const s = this.seats[seat]; if (s) s.far = Math.ceil((ms / 1000 / L.DT) * 1.5) + LOOSE }
  team(seat: number, team: number) { this.ps.u[seat * W + P.team] = team }
  input(seat: number, list: readonly Command[]) {
    const s = this.seats[seat]
    if (!s) return
    for (const c of list) if (c.seq > (s.cmds.at(-1) ?? s.last).seq && s.cmds.length < 120) s.cmds.push(c)
  }
  /** A guess moves only this body. What it would do to others waits for the real move. */
  private drive(seat: number, c: Command, guess = false) {
    const s = this.seats[seat]!; handOver(this.cmd, c, this.ps.f, seat * W); this.cmd.u[L.Cmd.guess] = guess ? 1 : 0; this.cmd.u[L.Cmd.late] = guess ? 0 : s.owed
    this.cmd.f[L.Cmd.view] = Math.max(c.view, this.m.u[L.Match.tick] - s.far - s.owed)
    this.core.call.slam_drive(this.m.at, 1, this.ps.at, 8, this.past.at, 512, this.pr.at, NADES, this.w.at, this.w.count, this.cmd.at, 1, seat, this.ev.at, EVENTS, this.log.at, 1)
  }
  /** Gives up the guess for what is known, with all that has been done to them meanwhile. */
  private truth(i: number, s: Seat) { if (s.ahead) { this.ps.u.set(s.real.u, i * W); s.ahead = false } this.blow(i * W, s.blows.splice(0)) }
  /** Somebody feels these now. */
  private blow(at: number, l: readonly Blow[], f = this.ps.f) { for (const b of l) { b.v.forEach((v, k) => { f[at + P.vx + k] += v }); f[at + P.stun_t] = Math.max(f[at + P.stun_t], b.stun); if (b.work >= 0) f[at + P.work] = b.work } }
  /** One of the missing moves has been made, or is let go: what came next to it is felt by the true body. */
  private near(i: number, s: Seat, gone = 1) { if (!s.blows.length) return; for (const b of s.blows) b.after -= gone; this.blow(i * W, s.blows.filter(b => b.after <= 0)); s.blows = s.blows.filter(b => b.after > 0) }
  /** Takes the steps that have become due for one player. Moves come in lumps, or late: the body goes on as it went until they are here, so nobody sees it stop and leap,
   *  and then they take the place of what was guessed. So their own page is right about where they are, however bad the line is. */
  private move(i: number, s: Seat) {
    const at = i * W, { cmds } = s, anew = cmds.length > 0; let steps = 1
    s.owed = Math.min(s.owed + 1, LATE); s.quiet++; if (s.ahead) this.part(i, s)
    if (cmds.length) {
      if (s.ahead) { this.ps.u.set(s.real.u, at); s.ahead = false }
      // More than can be made up for: some moves are let go, or this player would play on behind everybody else for good. They are the last ones: the first ones go on from where the line broke,
      // and their page stood still soon after (client/match/self.ts). Whoever was given up on begins anew with the last ones. A shot this old is for nobody.
      const all = cmds.length, over = all - s.owed - WAIT; if (over > 0 && s.quiet > GONE) s.last = cmds.splice(0, over).at(-1)!
      else if (over > 0) { const { seq } = cmds.at(-1)!; cmds.length -= over; cmds.forEach((c, n) => { if (all - n > LATE + WAIT) c.keys &= ~(L.FIRE | L.MELEE) }); cmds.at(-1)!.seq = seq }
      s.quiet = 0
      while (s.owed && cmds.length) {
        const c = (s.last = cmds.shift()!), early = this.m.u[L.Match.tick] + 2 - s.owed <= this.live && !(c.keys & IDLE); s.owed--
        // A late move belongs to the step it was made for. If the round had not begun by then, it cannot give anybody a head start, and their page knows that.
        if (early) { this.drive(i, { ...c, keys: c.keys & (L.CROUCH | L.ADS | L.SWAP), mx: 0, my: 0 }); this.ps.u[at + P.held] = c.keys } else this.drive(i, c)
        this.near(i, s)
      }
      // Whoever always has some left over, or always some too few, is out of step with us, and falls in again bit by bit.
      s.least = Math.min(s.least, s.owed); s.most = Math.min(s.most, cmds.length)
      if (++s.beats === BEATS) {
        if (s.least) { const n = Math.ceil(s.least / 3); s.owed -= n; this.near(i, s, n); s.spare = Math.min(s.spare + 1, SPARE) } else if (s.most && s.spare) { this.drive(i, (s.last = cmds.shift()!)); s.spare--; s.loose = true }
        s.least = s.most = 99; s.beats = 0
      }
      steps = s.owed
    }
    const { ps } = this, { stood } = s
    if (!ps.u[at + P.alive]) { s.loose = false; s.blows = []; return }
    if (s.owed || s.loose) {
      if (!s.ahead) s.real.u.set(ps.u.subarray(at, at + W))
      // Nobody there any more: the body stays under the same laws, only nobody steers it. After a second that is the truth for their own page as well.
      const said = this.log.u[0], guess = s.quiet < GONE, on = s.quiet > LATE ? { ...s.last, keys: 0, mx: 0, my: 0 } : { ...s.last, keys: s.last.keys & HELD }
      for (let k = 1; k <= steps; k++) { this.drive(i, on, guess); if (anew && s.blows.length) this.blow(at, s.blows.filter(b => b.after === k)) }
      if (guess) this.log.u[0] = said
      // Where the guess was wrong the body does not leap to the right place, it goes there while it goes on.
      if (s.loose) {
        const off = [0, 1, 2].map(k => (stood[k] + ps.f[at + P.vx + k] / 60 - ps.f[at + k]) * EASE), far = Math.hypot(...off); s.loose = far > SMALL && far < 2
        if (s.loose) for (let k = 0; k < 3; k++) ps.f[at + k] += off[k]
      }
      s.guess.u.set(ps.u.subarray(at, at + W)); s.ahead = guess; if (!s.ahead) { s.owed = 0; s.blows = [] }
      if (s.owed) s.loose = true
    }
    for (let k = 0; k < 3; k++) stood[k] = ps.f[at + k]
  }
  /** What the others and the match have done to somebody who is ahead of their own moves is as true for the real one: at once, but for what moves their feet. That comes after the moves
   *  it came after for them, so their own page, which has made those, can know what a blast of theirs does to them, and nobody is thrown farther for a bad line. */
  private part(i: number, s: Seat) {
    const at = i * W, { u, f } = this.ps, { real, guess } = s
    if (u[at + P.alive] !== guess.u[P.alive]) { s.ahead = false; s.blows = []; return }
    // Only a new round puts somebody somewhere else. That is all they are then.
    const put = [P.x, P.y, P.z].some(k => u[at + k] !== guess.u[k]), v = [P.vx, P.vy, P.vz].map(k => f[at + k] - guess.f[k]), stun = f[at + P.stun_t] - guess.f[P.stun_t] ? f[at + P.stun_t] : 0, work = f[at + P.work] - guess.f[P.work] ? f[at + P.work] : -1
    if (put) s.blows = []; else if (stun || work >= 0 || v.some(x => x)) { const b = { after: s.owed, v, stun, work }; if (s.owed) s.blows.push(b); else this.blow(0, [b], real.f) }
    for (let k = 0; k < W; k++) if (u[at + k] !== guess.u[k]) { if (put || ((k < P.vx || k > P.vz) && k !== P.stun_t && k !== P.work)) real.u[k] = u[at + k]; guess.u[k] = u[at + k] }
  }
  tick() {
    if (this.still) return this.rest()
    this.log.u[0] = 0; if (this.m.u[L.Match.tick] % 1200 === 0) for (const s of this.seats) if (s) s.spare = Math.min(s.spare + 1, SPARE)
    // Whoever goes first in a step has a tiny edge, so everyone takes turns at it, once forward and once back, so that it is even between any two.
    const turn = this.m.u[L.Match.tick]
    for (let k = 0; k < 8; k++) {
      const i = (turn + (turn & 8 ? 8 - k : k)) % 8, s = this.seats[i]
      if (!s) continue
      this.move(i, s)
      // A plant or a defusal goes on over a gap in the line. Whoever is at it stands still anyway, so nobody gains by it.
      this.keys.u[i] = s.quiet > GONE ? 0 : s.quiet > LATE ? s.last.keys & L.USE : s.last.keys
    }
    this.core.call.slam_tick(this.m.at, 1, this.ps.at, 8, this.past.at, 512, this.pr.at, NADES, this.keys.at, 8, this.spots.at, this.spots.count, this.w.at, this.w.count, this.ev.at, EVENTS, this.log.at, 1)
    if (this.later.size) this.rearm()
    for (let i = 0; i < 8; i++) if (this.seats[i]?.ahead) this.part(i, this.seats[i]!)
    this.spread()
  }
  private spread() {
    this.packed = null
    const n = this.log.u[0], f = this.ev.f, u = this.ev.u, packed: Uint8Array[] = []
    this.events = []
    for (let i = 0; i < n; i++) {
      const o = i * L.EventWords
      this.events.push({ kind: u[o], a: u[o + 1], b: u[o + 2], v: u[o + 3], x: f[o + 4], y: f[o + 5], z: f[o + 6], nx: f[o + 7], ny: f[o + 8], nz: f[o + 9] })
      if (u[o] === L.E_LIVE) this.live = this.m.u[L.Match.tick]
      packed.push(packHappening(f, u, o))
    }
    this.told = packed
    if (n) for (const p of [...this.seats.map(s => s?.pending), ...this.chairs.map(c => c?.told)]) if (p && p.length < 400) p.push(...packed)
  }
  /** What is alike for everybody in this step: the match, all who are in it, and what flies. A film and those who hear of it share it. */
  private scene() { return (this.packed ??= this.look()) }
  private packed: ReturnType<Sim['look']> | null = null
  private look() {
    const nades: Uint8Array[] = [], all = packAll(this.bytes.subarray(this.m.at, this.m.at + L.MatchWords * 4), this.ps.f, this.ps.u, this.arsenal)
    for (let k = 0; k < NADES; k++) if (this.pr.u[k * L.ProjWords]) nades.push(packNade(this.pr.f, this.pr.u, k * L.ProjWords, k))
    const watched = (events: Uint8Array[], team = -1) => packWatched(this.m.u[L.Match.tick], this.bytes.subarray(this.ps.at, this.ps.at + W * 32), all, events, nades, team < 0 ? 255 : this.seats.reduce((n, s, i) => (s && this.ps.u[i * W + P.team] === team ? n | (1 << i) : n), 0))
    return { nades, all, watched }
  }
  /** All of the rules' memory, as it lies there now. */
  private get bytes() { return new Uint8Array(this.core.mem.buffer) }
  /** The match, everybody in it and what flies, word for word as the rules have it after this step: for whoever plays on this side of the line. */
  record(): Recorded { return { match: this.m.u.slice(), players: this.ps.u.slice(), nades: this.pr.u.slice() } }
  /** The step just made, as somebody who watches would get it. A film is made of these. */
  view() { return this.scene().watched(this.told) }
  /** What each seat hears after a step, and from 8 on each chair. Whoever cannot hear it now gets what still matters with the next one they do hear. */
  *news(hears: (seat: number) => boolean = () => true): Generator<[number, Uint8Array]> {
    const { nades, all, watched } = this.scene(), { bytes } = this
    for (let i = 0; i < 8; i++) {
      const s = this.seats[i]
      if (!s) continue
      if (!hears(i)) { s.pending = s.pending.filter(e => LASTS.has(e[0])); continue }
      const own = this.ps.at + i * W * 4
      yield [i, packSnapshot(this.m.u[L.Match.tick], s.last.seq, s.cmds.length, s.owed, s.ahead ? new Uint8Array(s.real.u.buffer) : bytes.subarray(own, own + W * 4), all, s.pending.splice(0, 200), nades)]
    }
    for (const [k, c] of this.chairs.entries()) {
      if (!c) continue
      if (hears(8 + k)) yield [8 + k, watched(c.told.splice(0, 200), c.team)]
      else c.told = c.told.filter(e => LASTS.has(e[0]))
    }
  }
}
