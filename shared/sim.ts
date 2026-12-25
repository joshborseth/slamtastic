/** One match: the rules' memory, who sits where, and what each of them gets told. Runs on the server, and in the page for the range. */
import { Core, Room } from './core.ts'
import * as L from './layout.ts'
import type { GameMap } from './map.ts'
import { MAINS } from './modes.ts'
import { handOver, IDLE, packAll, packHappening, packNade, packSnapshot, type Command, type Happening } from './net.ts'

const EVENTS = 128, NADES = 12, P = L.Player, W = L.PlayerWords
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
const LASTS = new Set([L.E_KILL, L.E_ZONE, L.E_HOLD, L.E_PLANT, L.E_DEFUSE, L.E_BOOM, L.E_ROUND, L.E_LIVE, L.E_GRAB, L.E_DROP, L.E_SCORE, L.E_OVER, L.E_HOME])
type Mine = { u: Uint32Array; f: Float32Array }
const mine = (): Mine => { const u = new Uint32Array(W); return { u, f: new Float32Array(u.buffer) } }
/** `owed` are the steps the others have seen without a move of ours, `spare` those we may take beyond one for each step of the match.
 *  `far` is how many steps back they can have seen the match, as far as we know their line.
 *  `real` is our record without the owed steps, as our own page knows it, and `guess` the one with them, as they left it. */
type Seat = { cmds: Command[]; last: Command; owed: number; least: number; most: number; beats: number; spare: number; quiet: number; ahead: boolean; loose: boolean; far: number; stood: Float32Array; real: Mine; guess: Mine; pending: Uint8Array[] }

export class Sim {
  private m: Room; private ps: Room; private past: Room; private pr: Room; private cmd: Room; private keys: Room; private ev: Room; private log: Room; private w: Room & { count: number }; private spots: Room & { count: number }; private gunRoom: Room
  readonly seats: (Seat | null)[] = Array(8).fill(null)
  readonly reloads: number[] = []; readonly raises: number[] = []; readonly mags: number[] = []
  /** Everything that happened in the last step. */
  events: Happening[] = []
  /** The step in which the round began. */
  private live = 0
  constructor(readonly core: Core, readonly map: GameMap) {
    this.m = core.room(L.MatchWords); this.ps = core.room(W * 8); this.past = core.room(L.PoseWords * 8 * 64); this.pr = core.room(L.ProjWords * NADES); this.cmd = core.room(L.CmdWords); this.keys = core.room(8)
    this.ev = core.room(L.EventWords * EVENTS); this.log = core.room(1); this.w = core.world(map); this.spots = core.spots(map); this.gunRoom = core.room(L.GunWords)
    for (let i = 0; i < L.GUNS; i++) { core.call.slam_gun(i, this.gunRoom.at, 1); this.reloads.push(this.gunRoom.f[L.Gun.reload]); this.raises.push(this.gunRoom.f[L.Gun.raise]); this.mags.push(this.gunRoom.u[L.Gun.mag]) }
    this.face()
  }
  /** Nobody comes in with their nose at a crate: whoever would look at something near looks along the clearest way near by instead. */
  private face() {
    const hit = this.core.room(L.HitWords)
    this.map.spots.forEach((s, i) => {
      if (s.kind !== 1 && s.kind !== 6) return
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

  start(mode: number, limit: number, seconds: number, seed: number) {
    this.m.u.fill(0); this.pr.u.fill(0); this.past.u.fill(0)
    this.m.u[L.Match.mode] = mode; this.m.u[L.Match.limit] = limit; this.m.f[L.Match.clock] = seconds; this.m.u[L.Match.seed] = seed >>> 0 || 1; this.m.u[L.Match.attack] = seed & 1
    for (let i = 0; i < 8; i++) {
      const o = i * W, team = this.ps.u[o + P.team], main = this.later.get(i) ?? this.ps.u[o + P.main], seq = this.ps.u[o + P.seq], on = this.seats[i] ? 1 : 0
      this.ps.u.fill(0, o, o + W)
      this.ps.u[o + P.team] = team; this.ps.u[o + P.main] = main; this.ps.u[o + P.seq] = seq; this.ps.u[o + P.active] = on
    }
    for (const s of this.seats) if (s) { s.ahead = false; s.owed = 0 }
    this.later.clear()
    this.live = 0; this.log.u[0] = 0
    this.core.call.slam_start(this.m.at, 1, this.ps.at, 8, this.pr.at, NADES, this.spots.at, this.spots.count, this.w.at, this.w.count, this.ev.at, EVENTS, this.log.at, 1)
    this.spread()
  }
  sit(seat: number, team: number, gun: number, late: boolean) {
    this.seats[seat] = { cmds: [], last: { seq: 0, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }, owed: 0, least: 99, most: 99, beats: 0, spare: SPARE, quiet: 0, ahead: false, loose: false, far: 99, stood: new Float32Array(3), real: mine(), guess: mine(), pending: [] }
    const o = seat * W
    this.ps.u.fill(0, o, o + W)
    this.ps.u[o + P.team] = team; this.ps.u[o + P.main] = gun; this.ps.u[o + P.active] = 1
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
  /** Another gun: at once if nothing has started, otherwise the next time they come back or a round begins. */
  gun(seat: number, id: number) {
    const o = seat * W, s = this.seats[seat]
    if (!s || !MAINS.includes(id)) return
    if (!this.ps.u[o + P.alive] || this.m.u[L.Match.phase] === 0 || this.m.u[L.Match.mode] === L.M_RANGE) { this.ps.u[o + P.main] = id; this.ps.u[o + P.ammo_a] = this.mags[id]; this.ps.f[o + P.reload_t] = 0; this.ps.f[o + P.swap_t] = 0.3 } else this.later.set(seat, id)
  }
  /** The range: stands a target up or lays it down until it is asked for again, somewhere else if told so. */
  target(seat: number, up: boolean, to?: { at: readonly number[]; size: readonly number[] }) {
    const o = seat * W, n = this.map.spots.flatMap((s, i) => (s.kind === 7 ? [i] : []))[seat - 1]
    if (to && n !== undefined) this.spots.f.set([...to.at, 0, ...to.size], n * L.SpotWords + L.Spot.x)
    if (!up) { this.ps.u[o + P.alive] = 0; this.ps.f[o + P.hp] = 0; this.ps.f[o + P.spawn_t] = 9999 } else if (!this.ps.u[o + P.alive]) this.ps.f[o + P.spawn_t] = 0; else this.ps.f[o + P.hp] = 100
  }
  /** Keeps the first countdown at its beginning. */
  hold() { if (this.m.u[L.Match.phase] === 0 && this.m.u[L.Match.round] === 0) this.m.f[L.Match.phase_t] = 6 }
  private later = new Map<number, number>()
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
    const s = this.seats[seat]!; handOver(this.cmd, c, this.ps.f, seat * W); this.cmd.u[L.Cmd.guess] = guess ? 1 : 0
    this.cmd.f[L.Cmd.view] = Math.max(c.view, this.m.u[L.Match.tick] - s.far - s.owed)
    this.core.call.slam_drive(this.m.at, 1, this.ps.at, 8, this.past.at, 512, this.pr.at, NADES, this.w.at, this.w.count, this.cmd.at, 1, seat, this.ev.at, EVENTS, this.log.at, 1)
  }
  /** Takes the steps that have become due for one player. Moves come in lumps, or late: the body goes on as it went until they are here, so nobody sees it stop and leap,
   *  and then they take the place of what was guessed. So their own page is right about where they are, however bad the line is. */
  private move(i: number, s: Seat) {
    const at = i * W, { cmds } = s; let steps = 1
    s.owed = Math.min(s.owed + 1, LATE); s.quiet++; if (s.ahead) this.part(i, s)
    if (cmds.length) {
      if (s.ahead) { this.ps.u.set(s.real.u, at); s.ahead = false }
      // More than can be made up for: the oldest moves are let go, or this player would play on behind everybody else for good.
      const over = cmds.length - s.owed - WAIT; if (over > 0) s.last = cmds.splice(0, over).at(-1)!
      s.quiet = 0
      while (s.owed && cmds.length) {
        const c = (s.last = cmds.shift()!), early = this.m.u[L.Match.tick] + 2 - s.owed <= this.live && !(c.keys & IDLE); s.owed--
        // A late move belongs to the step it was made for. If the round had not begun by then, it cannot give anybody a head start, and their page knows that.
        if (early) { this.drive(i, { ...c, keys: c.keys & (L.CROUCH | L.ADS | L.SWAP), mx: 0, my: 0 }); this.ps.u[at + P.held] = c.keys } else this.drive(i, c)
      }
      // Whoever always has some left over, or always some too few, is out of step with us, and falls in again bit by bit.
      s.least = Math.min(s.least, s.owed); s.most = Math.min(s.most, cmds.length)
      if (++s.beats === BEATS) {
        if (s.least) { s.owed -= Math.ceil(s.least / 3); s.spare = Math.min(s.spare + 1, SPARE) } else if (s.most && s.spare) { this.drive(i, (s.last = cmds.shift()!)); s.spare--; s.loose = true }
        s.least = s.most = 99; s.beats = 0
      }
      steps = s.owed
    }
    const { ps } = this, { stood } = s
    if (!ps.u[at + P.alive]) { s.loose = false; return }
    if (s.owed || s.loose) {
      if (!s.ahead) s.real.u.set(ps.u.subarray(at, at + W))
      // Nobody there any more: the body stays under the same laws, only nobody steers it. After a second that is the truth for their own page as well.
      const said = this.log.u[0], guess = s.quiet < GONE, on = s.quiet > LATE ? { ...s.last, keys: 0, mx: 0, my: 0 } : { ...s.last, keys: s.last.keys & HELD }
      while (steps--) this.drive(i, on, guess)
      if (guess) this.log.u[0] = said
      // Where the guess was wrong the body does not leap to the right place, it goes there while it goes on.
      if (s.loose) {
        const off = [0, 1, 2].map(k => (stood[k] + ps.f[at + P.vx + k] / 60 - ps.f[at + k]) * EASE), far = Math.hypot(...off); s.loose = far > SMALL && far < 2
        if (s.loose) for (let k = 0; k < 3; k++) ps.f[at + k] += off[k]
      }
      s.guess.u.set(ps.u.subarray(at, at + W)); s.ahead = guess; if (!s.ahead) s.owed = 0
      if (s.owed) s.loose = true
    }
    for (let k = 0; k < 3; k++) stood[k] = ps.f[at + k]
  }
  /** What the others and the match have done to somebody who is ahead of their own moves is as true for the real one. */
  private part(i: number, s: Seat) {
    const at = i * W, { u, f } = this.ps, { real, guess } = s
    if (u[at + P.alive] !== guess.u[P.alive]) { s.ahead = false; return }
    for (let k = 0; k < W; k++) if (u[at + k] !== guess.u[k]) { if (k >= P.vx && k <= P.vz) real.f[k] += f[at + k] - guess.f[k]; else real.u[k] = u[at + k]; guess.u[k] = u[at + k] }
  }
  tick() {
    this.log.u[0] = 0; if (this.m.u[L.Match.tick] % 1200 === 0) for (const s of this.seats) if (s) s.spare = Math.min(s.spare + 1, SPARE)
    // Whoever goes first in a step has a tiny edge, so everyone takes turns at it, once forward and once back, so that it is even between any two.
    const turn = this.m.u[L.Match.tick]
    for (let k = 0; k < 8; k++) {
      const i = (turn + (turn & 8 ? 8 - k : k)) % 8, s = this.seats[i]
      if (!s) continue
      this.move(i, s)
      this.keys.u[i] = s.quiet > LATE ? 0 : s.last.keys
    }
    this.core.call.slam_tick(this.m.at, 1, this.ps.at, 8, this.past.at, 512, this.pr.at, NADES, this.keys.at, 8, this.spots.at, this.spots.count, this.w.at, this.w.count, this.ev.at, EVENTS, this.log.at, 1)
    for (let i = 0; i < 8; i++) if (this.seats[i]?.ahead) this.part(i, this.seats[i]!)
    // Whoever lives through a round never comes back, so the next one counts as well.
    for (const [seat, id] of this.later) if (!this.ps.u[seat * W + P.alive] || this.m.u[L.Match.phase] === 0) { this.later.delete(seat); this.gun(seat, id) }
    this.spread()
  }
  private spread() {
    const n = this.log.u[0], f = this.ev.f, u = this.ev.u, packed: Uint8Array[] = []
    this.events = []
    for (let i = 0; i < n; i++) {
      const o = i * L.EventWords
      this.events.push({ kind: u[o], a: u[o + 1], b: u[o + 2], v: u[o + 3], x: f[o + 4], y: f[o + 5], z: f[o + 6], nx: f[o + 7], ny: f[o + 8], nz: f[o + 9] })
      if (u[o] === L.E_LIVE) this.live = this.m.u[L.Match.tick]
      packed.push(packHappening(f, u, o))
    }
    if (n) for (const s of this.seats) if (s && s.pending.length < 400) s.pending.push(...packed)
  }
  /** What each seat hears after a step. Whoever cannot hear it now gets what still matters with the next one they do hear. */
  *news(hears: (seat: number) => boolean = () => true): Generator<[number, Uint8Array]> {
    const nades: Uint8Array[] = [], bytes = new Uint8Array(this.core.mem.buffer), all = packAll(bytes.subarray(this.m.at, this.m.at + L.MatchWords * 4), this.ps.f, this.ps.u, this.reloads, this.raises)
    for (let k = 0; k < NADES; k++) if (this.pr.u[k * L.ProjWords]) nades.push(packNade(this.pr.f, k * L.ProjWords, k))
    for (let i = 0; i < 8; i++) {
      const s = this.seats[i]
      if (!s) continue
      if (!hears(i)) { s.pending = s.pending.filter(e => LASTS.has(e[0])); continue }
      const own = this.ps.at + i * W * 4
      yield [i, packSnapshot(this.m.u[L.Match.tick], s.last.seq, s.cmds.length, s.owed, s.ahead ? new Uint8Array(s.real.u.buffer) : bytes.subarray(own, own + W * 4), all, s.pending.splice(0, 200), nades)]
    }
  }
}
