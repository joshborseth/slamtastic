/** Plays a match by itself: the bots of private matches, and the test players of the tools. The squad (squad.ts) says what there is to do, and this is how one player does it: finds the way, runs and slides like somebody who has practised,
 *  takes corners wide, throws what he has where it helps, and fights whoever comes in sight with the hands of a human (aim.ts). */
import * as L from '../../shared/layout.ts'
import type { V3 } from '../../shared/map.ts'
import { inRounds } from '../../shared/modes.ts'
import type { Command, Seen, Snapshot } from '../../shared/net.ts'
import { Aim, clamp, mix, turn } from './aim.ts'
import { Ground } from './ground.ts'
import { lob } from './lob.ts'
import type { Leg } from './nav.ts'
import { Sights } from './sights.ts'
import { Squad, type Order } from './squad.ts'
export { Ground } from './ground.ts'

const P = L.Player, PUMP = 5, BOLT = 2
type P3 = readonly [number, number, number]
/** How each gun likes to fight: the distance it wants, from where on it aims, and the steps between two pulls (0 holds the trigger). By gun id. */
const STYLE = [[16, 6, 0], [7, 4.5, 0], [30, 5, 24], [22, 6, 15], [9, 6, 9], [4, 4, 10], [20, 7, 0], [13, 6, 0], [10, 5, 0]] as const
const IDLE_ORDER: Order = { goal: [0, 0, 0], how: 'run', use: false, hurry: false, watch: [], smoke: null, clear: null, fear: [] }
const flat = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[2] - b[2])

export class Brain {
  private seq = 0; private lived = false; private readonly aim: Aim
  // On the way: the next leg, what it has cost so far, and whether one is stuck.
  private leg: Leg = { x: 0, y: 0, z: 0, how: 'there', from: -1, to: -1, left: 0, eye: [0, 0, 0] }; private hard: Leg | null = null; private least = 1e9; private mark = 0; private aimed: P3 = [0, 0, 0]; private again = 0; private wall = 0
  private hop = -1; private slide = 0; /** Steps until the jump that finishes a slide cancel, 0 for none. */ private snap = 0; private stuck = 0; private lost = 0; private was: P3 = [0, 0, 0]; private run = 0; private strafe = 1; private flip = 0
  // In a fight: whom, since when each of them is in sight, and where to get out of it.
  private prey = -1; private since = 0; private readonly met = new Int32Array(8).fill(-9999); private readonly last = new Int32Array(8).fill(-9999); private pause = 12; private refuge: { stand: number; till: number; from: number } | null = null; private weigh = 0
  // With nobody in sight: where to look, and until when.
  private dread = -1; private gaze = 0; private bored = 0; private expect: { at: V3; till: number; hot: boolean } | null = null; private think2 = 0
  // Grenades: what is about to be thrown and how, and those lying about.
  private throwing: { yaw: number; pitch: number; key: number; cook: number; till: number; held: number } | null = null; private poked = -999; private readonly owner = new Int32Array(32).fill(-1)
  constructor(readonly name: string, readonly g: Ground, readonly skill = 0.6, readonly squad = new Squad(g, new Sights(g), skill)) { this.aim = new Aim(skill) }

  /** One step of play. */
  think(s: Snapshot, i: { mode: number; map: string; seat: number; warm: boolean }): Command {
    const { g, aim, skill, squad } = this, u = s.own, f = new Float32Array(u.buffer), now = s.tick, me = s.seen.find(o => o.seat === i.seat), at: V3 = [f[P.x], f[P.y], f[P.z]], eye: V3 = [at[0], at[1] + f[P.height] - L.EYE, at[2]]
    if (this.seq < s.ack) this.seq = s.ack
    if (me) squad.hear(s, u[P.team], i.mode, i.warm)
    if (!me || !u[P.alive]) { this.lived = false; return this.say(s, 0, 0, 0) }
    if (!this.lived || now < this.weigh - 600) this.born(now, f[P.yaw])
    for (const e of s.events) if (e.kind === L.E_THROW) this.owner[e.b & 31] = e.a
    const order = squad.orders[i.seat] ?? IDLE_ORDER, here = squad.sights.on[i.seat], carry = !!u[P.carry], ground = !!u[P.ground], slot = u[P.slot], gun = slot ? u[P.second] : u[P.main], ammo = slot ? u[P.ammo_b] : u[P.ammo_a], [likes, aims, pulls] = STYLE[gun] ?? STYLE[0], speed = Math.hypot(f[P.vx], f[P.vz]), use = order.use
    let keys = use ? L.USE : 0

    // Whom one sees, and whether it has sunk in yet.
    const prey = this.spot(s, me, now, use), near = prey ? Math.hypot(prey.x - at[0], prey.z - at[2]) : 99, fight = !!prey && !use
    if (prey) this.expect = null
    if (now >= this.weigh) { this.weigh = now + 7; this.decide(s, me, prey, near, order, u, f, here, gun, ammo, carry, i.mode) }

    // Where to go: the job, unless there is a grenade at one's feet or one has to get out of a fight.
    const danger = this.dodge(s, at, u[P.team]), hiding = this.refuge && now < this.refuge.till ? this.refuge : null, goal: P3 = danger ?? (hiding ? g.at(hiding.stand) : order.goal)
    const leg = this.route(now, at, goal), away = Math.hypot(leg.x - at[0], leg.z - at[2]), there = leg.how === 'there' && away < 0.7, way = leg.how === 'climb' ? this.face(leg, at) : Math.atan2(-(leg.x - at[0]), -(leg.z - at[2]))

    // Where to look. A throw comes first, then whoever is in sight, then where somebody will come from, and else a few steps ahead.
    const hands = f[P.swap_t] <= 0 && f[P.melee_t] <= 0; let wary = false
    if (this.throwing && (now > this.throwing.till || (prey && near < 9 && !this.throwing.held))) this.throwing = null
    if (this.throwing) aim.to(this.throwing.yaw, this.throwing.pitch, 13, 9)
    else if (fight) aim.on(prey, eye, f, now - this.since)
    else {
      if (now >= this.think2 || now < this.think2 - 60) { this.think2 = now + 10; this.expect = this.foresee(now, here, at, order, there) }
      const x = this.expect, d = x ? flat(x.at, at) : 99
      // Somebody may sit there whom nobody has seen yet: a look first, gun up, and then on.
      if (now % 5 === 0) this.dread = order.fear.length && !order.hurry ? this.afraid(here, at, leg, order.fear) : -1
      const f = this.dread >= 0 && !x?.hot ? g.at(this.dread) : null
      wary = !!f || !!x?.hot && (order.how !== 'run' || d < 11) && !order.hurry && leg.how !== 'climb'
      if (f) aim.to(Math.atan2(-(f[0] - at[0]), -(f[2] - at[2])), Math.atan2(f[1] + 1.4 - eye[1], flat(f, at)), 11, 7)
      else if (x && leg.how !== 'climb' && (there || order.how === 'hold' && away < 4 || wary || use) && d > 1) aim.to(Math.atan2(-(x.at[0] - at[0]), -(x.at[2] - at[2])), Math.atan2(x.at[1] + 1.35 - eye[1], d), x.hot ? 10 : 6, x.hot ? 7 : 5)
      else if (there || use) aim.to(this.watch(now, eye), 0, 4)
      else {
        const [ex, ey, ez] = leg.how === 'walk' ? leg.eye : [leg.x, leg.y, leg.z], far = Math.hypot(ex - at[0], ez - at[2]); let look = leg.how === 'climb' ? way : far > 1 ? Math.atan2(-(ex - at[0]), -(ez - at[2])) : aim.yaw
        // Nobody runs along with a wall in their face if the way itself is clear.
        if (leg.how === 'walk') { if (now % 5 === 0 || now < this.wall - 60) if (now >= this.wall) this.wall = this.free(eye, look) < 1.6 && this.free(eye, way) > 2.4 ? now + 40 : 0; if (now < this.wall) look = way }
        aim.to(look, far < 1 ? 0 : clamp(Math.atan2(ey + 1.4 - eye[1], Math.max(3, far)), -0.45, 0.45), 8, 6)
      }
    }
    const facing = Math.abs(turn(way - aim.yaw)) < 0.9

    // What the hands do.
    if (carry) keys |= this.pass(s, me, prey, near, f, eye)
    else if (this.throwing) keys |= this.toss()
    else if (fight && prey) {
      const size = Math.atan2(0.32, near) + 0.01, on = aim.off < size * (pulls ? 1.1 : 1.7) && aim.high < size * 2.4
      if (near > aims && hands) keys |= L.ADS
      if (near < 1.9 && aim.off < 0.5) keys |= L.MELEE
      else if (on && ammo && (gun !== BOLT || f[P.ads] > 0.92 || near < 5) && (gun !== PUMP || near < 11)) {
        // Long shots go in short bursts, or the gun climbs away.
        if (pulls ? this.seq % pulls < 2 : near < 26 || now % 40 < mix(30, 22, skill)) keys |= L.FIRE
      }
      if (gun === PUMP && hands && now % 12 === 0 && near > 17 && u[P.ammo_b]) keys |= L.SWAP
      if ((slot ? !ammo && u[P.main] !== L.NO_GUN : !ammo && near < 16 && u[P.ammo_b] && u[P.second] !== L.NO_GUN) && hands) keys |= L.SWAP
    } else if (!use) {
      const calm = now - Math.max(...this.last)
      if (slot && u[P.main] !== L.NO_GUN && calm > 60 && hands && now % 30 === 0) keys |= L.SWAP
      // The magazine goes in when nobody is about, or when there is nothing left to wait with.
      else if (ammo < g.mag(gun, slot ? u[P.kit_b] : u[P.kit]) * (calm > 100 ? 0.7 : hiding ? 0.6 : 0.3) && calm > mix(20, 45, skill) && f[P.reload_t] <= 0 && hands && now % 15 === 0) keys |= L.RELOAD
      if (wary && this.dread >= 0 && !this.expect?.hot && g.sees(here, this.dread) && g.gap(here, this.dread) > aims) keys |= L.ADS
      if (this.expect?.hot && f[P.reload_t] <= 0 && (there || wary && order.how !== 'run') && flat(this.expect.at, at) > aims) keys |= L.ADS
      else if (there && order.how === 'hold' && this.expect && !this.expect.hot && gun === BOLT) keys |= L.ADS
    }

    // What the feet do.
    let mx = 0, my = 0; const toWay = way - aim.yaw
    if (now > this.flip || now < this.flip - 200) { this.flip = now + mix(34, 13, skill) + Math.random() * mix(70, 26, skill); this.strafe *= -1 }
    if (!there && !use) { mx = -Math.sin(toWay); my = Math.cos(toWay) }
    if (fight && !order.hurry && !danger && leg.how === 'walk' && near < 34) {
      // From side to side, nearer or farther as the gun likes it, and on with the job by and by.
      const close = near > likes + 4 ? (order.how === 'hold' ? 0.1 : 0.75) : near < likes - 3 ? -0.6 : 0, on = hiding ? 1 : order.how === 'push' ? 0.45 : order.how === 'hold' && away > 1.6 ? 0.6 : 0.2
      mx = this.strafe * (hiding ? 0.3 : 1) + mx * on; my = close + my * on
    } else if (fight && !there) mx += this.strafe * (carry ? 0.25 : 0.5)
    else if (there && order.how === 'hold' && this.expect?.hot && skill > 0.35) mx = this.strafe * 0.55
    const rush = fight && gun === PUMP && !order.hurry && near > 4.5 && near < 16 && ammo > 0
    if (rush && prey) { const a = Math.atan2(-(prey.x - at[0]), -(prey.z - at[2])) - aim.yaw; mx = -Math.sin(a) + this.strafe * 0.25; my = Math.cos(a) }
    const sprint = !use && !there && facing && !this.throwing && (!fight || danger !== null || (hiding !== null && near > 6)) && !(wary && !this.corner(here, at, leg)) && !(keys & (L.ADS | L.FIRE))
    if (sprint) { keys |= L.SPRINT; this.run++ } else this.run = 0
    const moved = Math.hypot(at[0] - this.was[0], at[1] - this.was[1], at[2] - this.was[2]); this.was = at
    this.stuck = moved < 0.02 && !there && !use && Math.hypot(mx, my) > 0.4 ? this.stuck + 1 : Math.max(0, this.stuck - 2)

    // Jumps and slides.
    const jump = () => { if (this.hop < 0) this.hop = 0 }
    if (leg.how === 'climb' && ground && away < 1.5 && facing) jump()
    if (this.stuck > 16) jump()
    if (fight || there) this.mark = now
    if (this.stuck > 60) { this.stuck = 0; this.lost = 40; this.strafe *= -1 }
    if (this.lost > 0) { this.lost--; mx = this.strafe; my = this.lost > 20 ? -1 : 0.4 }
    if (ground && !use && this.slide <= 0 && this.hop < 0) {
      const ready = f[P.slide_cd] <= 0 && f[P.stun_t] <= 0 && speed > L.RUN + 0.3
      // On a long way: slide, cancel, jump, on the beat. The better they are, the more often and the cleaner.
      if (ready && this.run > 24 && leg.how === 'walk' && away > 1.6 && Math.random() < 0.02 + skill * skill * 0.35) { this.slide = Math.random() < 0.92 ? 7 + Math.round((1 - skill) * 5) : 30; if (this.slide < 30 && Math.random() < 0.3 + skill * 0.65) this.snap = this.slide + 1 + Math.round((1 - skill) * 6) }
      // Around the corner on a slide, gun up as it ends, or over the top of a crate.
      else if (ready && wary && this.corner(here, at, leg) && Math.random() < 0.05 + skill * 0.12) this.slide = 8
      else if (ready && fight && near > 6 && near < 20 && f[P.sprint] > 0.5 && Math.random() < 0.05 + skill * 0.12) this.slide = 8
      else if (rush && near > 9 && ready) this.slide = 9
      else if (fight && near < 15 && near > 3 && f[P.tired] < 0.2 && Math.random() < 0.002 + skill * 0.006) jump()
    }
    if (this.slide > 0) { this.slide--; keys |= L.CROUCH; keys &= ~L.ADS }
    if (this.snap > 0 && --this.snap === 0) keys |= L.JUMP
    if (this.hop >= 0) { const h = this.hop++; if (h < 6) keys |= L.JUMP; if (h > 16) this.hop = -1 }
    return this.say(s, keys, mx, my)
  }
  private say(s: Snapshot, keys: number, mx: number, my: number): Command { return { seq: ++this.seq, keys, mx, my, yaw: Math.fround(this.aim.yaw), pitch: Math.fround(this.aim.pitch), view: Math.max(0, s.tick - 3) } }
  private born(now: number, yaw: number) { this.lived = true; this.aim.face(yaw); this.prey = -1; this.refuge = this.expect = this.throwing = null; this.met.fill(-9999); this.last.fill(-9999); this.weigh = now; this.least = 1e9; this.mark = now; this.hard = null; this.again = 0; this.hop = -1; this.slide = this.snap = this.stuck = this.lost = this.run = 0 }

  /** Whoever is in sight, in front of the eyes, for long enough to have been noticed. The nearest and weakest of them, and not another one every moment. */
  private spot(s: Snapshot, me: Seen, now: number, busy: boolean): Seen | null {
    const { squad, skill } = this; let best: Seen | null = null, least = 1e9
    for (const o of s.seen) if (o.alive && o.team !== me.team && !o.safe && !o.dummy || o.dummy && o.alive && o.seat !== me.seat) {
      const d = Math.hypot(o.x - me.x, o.z - me.z), aside = Math.abs(turn(Math.atan2(-(o.x - me.x), -(o.z - me.z)) - this.aim.yaw)), told = squad.foes.get(o.seat), warned = !!told && now >= told.told
      if (d > 72 || (aside > (warned ? 1.25 : 0.95) && d > 2.5 && o.seat !== this.prey) || !squad.sights.sees(me, o)) continue
      if (now - this.last[o.seat] > 24) { this.met[o.seat] = now; this.pause = mix(23, 11, skill) + Math.random() * mix(10, 4, skill) }
      this.last[o.seat] = now
      // Who looks there already is quicker, and so is who has just been told.
      const wait = this.pause * (aside < 0.12 ? 0.7 : aside > 0.6 ? 1.3 : 1) * (warned ? 0.85 : 1); if (now - this.met[o.seat] < wait) continue
      const v = d * (o.seat === this.prey ? 0.7 : 1) + aside * 6 + o.hp / 25 + (busy ? 5 : 0); if (v < least) { least = v; best = o }
    }
    if (!best) { this.prey = -1; return null }
    if (best.seat !== this.prey) { this.prey = best.seat; this.since = now; this.aim.fresh() }
    return best
  }
  /** A few times a second: whether to stay in a fight, and whether something should be thrown. */
  private decide(s: Snapshot, me: Seen, prey: Seen | null, near: number, order: Order, u: Uint32Array, f: Float32Array, here: number, gun: number, ammo: number, carry: boolean, mode: number) {
    const { g, squad, skill } = this, now = s.tick, at: V3 = [me.x, me.y, me.z]
    if (this.refuge && (f[P.hp] > 88 && f[P.reload_t] <= 0 && ammo > 3 || now > this.refuge.till)) this.refuge = null
    // Hurt worse than the other one, or with an empty gun: behind something, if there is something right here.
    const dear = inRounds(mode), losing = prey !== null && near > 4 && (dear ? f[P.hp] < 78 && prey.hp > f[P.hp] - 5 : f[P.hp] < 66 && prey.hp > f[P.hp] + 5), dry = !ammo && near > 6 && prey !== null, outgunned = gun === PUMP && near > 18 && prey !== null
    if (prey && !this.refuge && !order.use && !order.hurry && !carry && (losing || dry || outgunned) && Math.random() < 0.15 + skill * 0.75) {
      const foe = squad.sights.on[prey.seat]; let best = -1, least = losing ? 5.2 : 6.5
      if (foe >= 0) for (const k of g.around(at, 6.5)) if (!g.sees(foe, k)) { const d = g.gap(here, k); if (d < least) { least = d; best = k } }
      if (best >= 0) this.refuge = { stand: best, till: now + (outgunned ? 200 : 290), from: foe }
    }
    if (this.throwing || carry || order.use || f[P.swap_t] > 0 || f[P.nade_t] > 0 || f[P.tac_t] > 0 || now - this.poked < 80) return
    const eye: V3 = [at[0], at[1] + f[P.height] - 0.2, at[2]], tac = u[P.tacs] ? u[P.tac] : 0
    if (tac === L.STIM) { if (f[P.hp] < 60 && !prey) this.ready(aimAt(this.aim), L.TAC, 0, now); return }
    if (prey && near < 14) return
    const to = order.clear, d = to ? flat(to, at) : 99, foe = to && squad.known(260).find(x => flat(x.at, to) < 5), soon = order.how !== 'run'
    if (tac === L.SMOKE && order.smoke && soon) { const d = flat(order.smoke, at); if (d > 7 && d < 27 && Math.random() < 0.12 + skill * 0.2) { const a = lob(g, eye, order.smoke, f[P.vx], f[P.vz]); if (a) { this.ready(a, L.TAC, 0, now); return } } }
    if (!to || !soon || d > 27) return
    // Stunned first, then hit. What is thrown at somebody who is not there any more is thrown away, so it goes to where they were just now.
    if (tac === L.STUN && foe && d > 6 && Math.random() < 0.1 + skill * 0.25) { const a = lob(g, eye, foe.at, f[P.vx], f[P.vz]); if (a) { this.ready(a, L.TAC, 0, now); return } }
    // Whoever kneels at the bomb cannot get away from it.
    const kneels = s.seen.some(o => o.alive && o.work && o.team !== me.team && flat([o.x, o.y, o.z], to) < 3)
    if (u[P.nades] && d > 7.5 && (foe || kneels || order.how === 'wait' || order.how === 'push' && d > 11) && Math.random() < (kneels ? 0.25 + skill * 0.6 : 0.07 + skill * 0.13)) {
      const frag = u[P.lethal] === L.FRAG, mark = foe ? foe.at : to, a = lob(g, eye, frag ? [mark[0] + (at[0] - mark[0]) / d, mark[1], mark[2] + (at[2] - mark[2]) / d] : mark, f[P.vx], f[P.vz])
      // It is held until it goes off as it gets there.
      if (a) this.ready(a, L.NADE, frag ? clamp(Math.round((L.FUSE - a.secs - mix(0.75, 0.3, skill)) * 60), 0, 80) : 0, now)
    }
  }
  private ready(a: { yaw: number; pitch: number }, key: number, cook: number, now: number) { this.throwing = { yaw: a.yaw, pitch: a.pitch, key, cook, till: now + cook + 45, held: 0 }; this.poked = now }
  private toss() {
    const t = this.throwing!; if (!t.held && (this.aim.off > 0.05 || this.aim.high > 0.07)) return 0
    if (t.held++ > t.cook + 2) this.throwing = null
    return t.key
  }
  /** Away from what is about to go off, if it was not one of ours who threw it. */
  private dodge(s: Snapshot, at: V3, team: number): V3 | null {
    for (const n of s.nades) if ((n.kind === L.T_FRAG || n.kind === L.T_SEMTEX) && Math.hypot(n.x - at[0], n.z - at[2]) < 5.5 && Math.abs(n.y - at[1]) < 3) {
      const by = s.seen.find(o => o.seat === this.owner[n.k]); if ((by && by.team === team) || (n.k * 7 + s.tick / 90) % 1 > 0.3 + this.skill * 0.7) continue
      const d = Math.max(0.3, Math.hypot(at[0] - n.x, at[2] - n.z)); return this.g.at(this.g.stand(at[0] + ((at[0] - n.x) / d) * 6, at[1], at[2] + ((at[2] - n.z) / d) * 6))
    }
    return null
  }
  /** Where somebody will show up next: on the way from where one of them was last known to here, or on one of the ways the job is to watch. */
  private foresee(now: number, here: number, at: V3, order: Order, there: boolean) {
    const { g, squad } = this
    for (const f of squad.known(there ? 330 : 170)) if (f.stand >= 0 && flat(f.at, at) < 34 && g.toll(f.stand, here) < 46) { const k = g.sees(here, f.stand) ? f.stand : g.peek(here, f.stand); return { at: g.at(k), till: now + 20, hot: true } }
    if (order.how === 'run' && !there) return null
    if (this.expect && !this.expect.hot && now < this.expect.till) return this.expect
    const l = order.watch.filter(k => g.sees(here, k) && g.gap(here, k) > 4); if (!l.length) return null
    return { at: g.at(l[Math.floor(Math.random() * l.length)]), till: now + 60 + Math.random() * 110, hot: false }
  }
  /** The place to look at first of those where somebody may sit, if one of them comes in sight within the next steps. */
  private afraid(here: number, at: V3, leg: Leg, fear: readonly number[]) {
    if (here < 0 || leg.how === 'climb') return -1
    const { g } = this, d = Math.max(0.1, Math.hypot(leg.x - at[0], leg.z - at[2])), k = Math.min(1, 2.4 / d), next = g.stand(at[0] + (leg.x - at[0]) * k, at[1], at[2] + (leg.z - at[2]) * k); let best = -1, least = 1e9
    for (const o of this.squad.unsure(fear)) {
      const far = g.gap(here, o); if (far < 2.5 || far > 36 || !g.sees(here, o) && !g.sees(next, o)) continue
      const p = g.at(o), v = far * 0.12 + Math.abs(turn(Math.atan2(-(p[0] - at[0]), -(p[2] - at[2])) - this.aim.yaw)) * 3; if (v < least) { least = v; best = o }
    }
    return best
  }
  /** Whether the next steps lead into the sight of somebody who does not see us yet. */
  private corner(here: number, at: V3, leg: Leg) { const x = this.expect; if (!x?.hot || leg.how !== 'walk') return false; const foe = this.squad.known(170)[0]; if (!foe || foe.stand < 0 || this.g.sees(foe.stand, here)) return false; const d = Math.max(0.1, Math.hypot(leg.x - at[0], leg.z - at[2])), k = Math.min(1, 2.6 / d), n = this.g.stand(at[0] + (leg.x - at[0]) * k, at[1], at[2] + (leg.z - at[2]) * k); return this.g.sees(foe.stand, n) }
  /** Who has the core has no gun: a blow for whoever is right there, and a pass to somebody better placed when it gets too hot. */
  private pass(s: Snapshot, me: Seen, prey: Seen | null, near: number, f: Float32Array, eye: V3) {
    if (prey && near < 2.2 && Math.abs(turn(Math.atan2(-(prey.x - me.x), -(prey.z - me.z)) - this.aim.yaw)) < 0.6) return L.MELEE
    if (f[P.hp] > 48 || f[P.swap_t] > 0) return 0
    const goal = this.g.map.spots.find(x => x.kind === 4 && x.team !== me.team), mine = goal ? flat(goal.at, eye) : 99
    const mate = s.seen.find(o => { const d = Math.hypot(o.x - me.x, o.z - me.z); return o.alive && o.team === me.team && o.seat !== me.seat && d > 3 && d < 22 && (!goal || Math.hypot(goal.at[0] - o.x, goal.at[2] - o.z) < mine + 3) && Math.abs(turn(Math.atan2(-(o.x - me.x), -(o.z - me.z)) - this.aim.yaw)) < 0.45 && this.g.see(eye, [o.x, o.y + o.h * 0.6, o.z]) })
    return mate ? L.ADS : 0
  }

  /** The next leg, thought over again a few times a second. */
  private route(now: number, at: P3, goal: P3) {
    if (now >= this.again || now < this.again - 60 || Math.hypot(goal[0] - this.aimed[0], goal[2] - this.aimed[2]) > 1 || Math.hypot(this.leg.x - at[0], this.leg.z - at[2]) < 0.6) {
      if (Math.hypot(goal[0] - this.aimed[0], goal[1] - this.aimed[1], goal[2] - this.aimed[2]) > 1) { this.least = 1e9; this.hard = null }
      this.leg = this.g.next(at, goal); this.aimed = goal; this.again = now + 5
      if (this.leg.how === 'climb') this.hard = this.leg
      if (this.leg.left < this.least - 1 || this.leg.how === 'there') { this.least = this.leg.left; this.mark = now }
    }
    // A way that leads nowhere is left alone from now on: its climb, or else its first step.
    if (now - this.mark > 260) { this.g.avoid(this.hard ?? this.leg); this.mark = now; this.hard = null; this.least = 1e9 }
    return this.leg
  }
  /** Who stands around looks down the long ways, one after the other. */
  private watch(now: number, eye: P3) {
    if (now > this.bored || now < this.bored - 400) {
      this.bored = now + 70 + Math.random() * 110
      let best = 0
      for (let k = 0; k < 8; k++) { const a = Math.random() * 2 * Math.PI, far = this.free(eye, a) * (0.6 + Math.random() * 0.4); if (far > best) { best = far; this.gaze = a } }
    }
    return this.gaze
  }
  /** How far one can look that way, up to 40 metres. */
  private free(eye: P3, yaw: number) { return Math.min(40, this.g.cast(eye[0], eye[1], eye[2], -Math.sin(yaw), 0, -Math.cos(yaw), 40)) }
  /** A climb goes straight at the ledge. */
  private face(leg: Leg, at: P3) {
    const s = this.g.spots, x = s[leg.from * 3], z = s[leg.from * 3 + 2], dx = leg.x - x, dz = leg.z - z, l = Math.hypot(dx, dz), aside = clamp((((at[0] - x) * dz - (at[2] - z) * dx) / l) * 1.2, -0.6, 0.6)
    return Math.atan2(-(dx / l - (dz / l) * aside), -(dz / l + (dx / l) * aside))
  }
}
const aimAt = (a: Aim) => ({ yaw: a.yaw, pitch: a.pitch })
