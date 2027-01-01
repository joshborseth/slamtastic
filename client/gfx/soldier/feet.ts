/** Feet. One that is down stays where it came down until the stride takes it up again, whatever the body does meanwhile: on floors and stairs, in every direction and at any speed. */
import * as THREE from 'three'
import { clamp, ease, mix } from '../../sums.ts'
import { REST, NAMES, type Bone } from './bones.ts'
import { clip, going, LOOPS, moves, read, track, type Track } from './moves.ts'

const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0)
type V = THREE.Vector3; type Q = THREE.Quaternion
const at = (b: Bone) => new V(...REST[NAMES.indexOf(b)])
/** The soles are a little lower than the feet they were made for. */
export const SOLE = 0.012
/** From the ankle to the ball of the foot, which is the part that stays on the ground. */
const BALL = { R: at('toeR').sub(at('footR')), L: at('toeL').sub(at('footL')) }
/** How high the ball is when the sole is flat on the ground. */
const FLAT = at('toeR').y + SOLE, AHEAD = -BALL.R.z, TIP = 0.085, HEEL = new V(0, -FLAT, AHEAD + 0.055)
/** The longest way a foot may stay down for while the body passes over it, slowly and fast, and how far a leg goes. Shots only count on legs that are where the rules have them (`pose` in core/fight.blood), so no step reaches out of that. */
const MOST = [0.44, 0.62], LEG = 0.792
const TABLE = 16
/** A foot farther ahead than this has nothing to push against. */
const FAR_AHEAD = 0.36
/** This far through the air there is no way left to join in. */
const LATE = 0.86

/** One foot in one captured loop: when it comes down and goes up, how much of its time down lies before the body has passed, and its way through the air: how far along and how high. */
type Beat = { on: number; off: number; ahead: number; along: Float32Array; high: Float32Array }
type Side = 'R' | 'L'
const beats: Record<string, Record<Side, Beat>> = {}
const J = { R: [14, 15, 16], L: [18, 19, 20] } as const, own = (t: Track, i: number, out: Q) => out.set(t.q[i * 4], t.q[i * 4 + 1], t.q[i * 4 + 2], t.q[i * 4 + 3]).normalize(), q1 = new Q(), q2 = new Q(), q3 = new Q(), a1 = new V(), a2 = new V(), a3 = new V()
/** How the captured foot is turned against the ground. */
function turned(t: Track, d: Side, out: Q) { own(t, 0, out); for (const j of J[d]) out.multiply(own(t, j, q1)); return out }
/** Works the beats out of the captured loops, once. */
export const ready = moves.then(() => {
  const t = track(), bone = (b: string) => at(b as Bone), q = new Q(), toe = (name: string, f: number, d: Side) => {
    read(name, f, true, t); own(t, 0, q); const p = new V(...t.hips); let from = 'hips'
    for (const [b, j] of [[`leg${d}`, J[d][0]], [`shin${d}`, J[d][1]], [`foot${d}`, J[d][2]], [`toe${d}`, -1]] as const) { p.add(bone(b).sub(bone(from)).applyQuaternion(q)); if (j >= 0) q.multiply(own(t, j, q1)); if (b[0] === 'f') a3.copy(p); from = b }
    return { z: p.z, y: p.y - at('toeR').y, low: Math.min(p.y - at('toeR').y, a3.y - at('footR').y) }
  }
  for (const name of LOOPS) {
    const c = clip(name), long = c.speed! * c.time!, of = (d: Side): Beat => {
      const low = Array.from({ length: 32 }, (_, f) => toe(name, f, d).low), CLOSE = 0.024, down = low.map(y => y < CLOSE), n = (i: number) => ((i % 32) + 32) % 32
      // The longest time it is close to the ground, to a part of a frame.
      let best = 0, first = 0; for (let i = 0; i < 32; i++) if (down[i] && !down[n(i - 1)]) { let k = 0; while (k < 32 && down[n(i + k)]) k++; if (k > best) { best = k; first = i } }
      const last = first + best - 1, part = (a: number, b: number) => (low[n(a)] - CLOSE) / (low[n(a)] - low[n(b)] || 1), on = (first - 1 + part(first - 1, first)) / 32, off = (last + part(last, last + 1)) / 32
      const z0 = toe(name, on * 32, d).z, z1 = toe(name, off * 32, d).z, air = 1 - (off - on), whole = long * air - (z0 - z1), along = new Float32Array(TABLE + 1), high = new Float32Array(TABLE + 1), h0 = toe(name, off * 32, d).y, h1 = toe(name, on * 32, d).y
      for (let i = 0; i <= TABLE; i++) { const u = i / TABLE, p = toe(name, (off + u * air) * 32, d); along[i] = clamp((long * air * u - (p.z - z1)) / whole); high[i] = Math.max(0, p.y - mix(h0, h1, u)) }
      return { on, off, ahead: clamp((-z0 - AHEAD) / (z1 - z0), 0.2, 0.6), along, high }
    }
    beats[name] = { R: of('R'), L: of('L') }
  }
})
const look = (a: Float32Array, b: Float32Array, k: number, u: number) => { const f = clamp(u) * TABLE, i = Math.min(TABLE - 1, Math.floor(f)), r = f - i; return mix(mix(a[i], a[i + 1], r), mix(b[i], b[i + 1], r), k) }

/** The height of the ground at a place and which way it faces, or nothing where there is none within reach. */
export type Floor = (x: number, y: number, z: number, normal: THREE.Vector3) => number | null
export type Foot = {
  side: 1 | -1; d: Side; down: boolean
  /** The ball of the foot in the world, and how the ground under it and the way it goes are turned. */
  at: V; turn: Q
  /** Where the step began and where it goes. `k` is how far it is, `first` where in the stride it began, or `long` its seconds if it goes by the clock. */
  from: V; fromTurn: Q; to: V; toTurn: Q; k: number; first: number; long: number; asked: number
  /** For the legs, seen from the soldier: the ball, how the foot is turned, how the toes are bent. */
  ball: V; go: V; rot: Q; toes: Q; pace: number; heel: number
  /** By how much the leg would be too short to reach it with a flat foot. */
  short: number
}
const foot = (d: Side): Foot => ({ side: d === 'R' ? 1 : -1, d, down: false, at: new V(), turn: new Q(), from: new V(), fromTurn: new Q(), to: new V(), toTurn: new Q(), k: 0, first: 0, long: 0, asked: 0, ball: new V(), go: new V(), rot: new Q(), toes: new Q(), pace: 0, heel: 0, short: 0 })

/** What the feet are told. Where a soldier stands and moves is in the world, the rest seen from them. */
export type Going = {
  home: V; yaw: number; speed: V; low: number; calm: number
  /** Where the hips are, how far they turn toward where it goes, and 1 for ahead or -1 for backwards. */
  hips: V; heading: number; way: number
  /** Which way the feet of someone who stands face, and which stance that is. */
  base: number; style: number
  /** How much they go sideways, 0 to 1: short, flat steps then, with no heel kicked up. */
  across: number
}
/** Standing: the right foot behind and turned out, knees apart. Each seat has its own way. Then at ease, and on one knee, the right one. */
type Pair = Record<Side, { x: number; z: number; yaw: number }>
const STAND: readonly Pair[] = [
  { R: { x: 0.165, z: 0.09, yaw: -0.5 }, L: { x: -0.14, z: -0.22, yaw: 0.06 } }, { R: { x: 0.17, z: 0.06, yaw: -0.4 }, L: { x: -0.18, z: -0.18, yaw: 0.16 } }, { R: { x: 0.135, z: 0.105, yaw: -0.68 }, L: { x: -0.11, z: -0.225, yaw: -0.04 } }, { R: { x: 0.15, z: 0.07, yaw: -0.36 }, L: { x: -0.165, z: -0.19, yaw: 0.22 } },
], EASY: readonly Pair[] = [
  { R: { x: 0.115, z: -0.1, yaw: -0.3 }, L: { x: -0.115, z: -0.17, yaw: 0.14 } }, { R: { x: 0.165, z: -0.12, yaw: -0.34 }, L: { x: -0.165, z: -0.13, yaw: 0.34 } }, { R: { x: 0.12, z: -0.02, yaw: -0.55 }, L: { x: -0.09, z: -0.2, yaw: 0.02 } }, { R: { x: 0.1, z: -0.16, yaw: -0.12 }, L: { x: -0.16, z: -0.07, yaw: 0.5 } },
], KNEEL: Pair = { R: { x: 0.12, z: 0.205, yaw: -0.06 }, L: { x: -0.12, z: -0.19, yaw: 0.06 } }

export class Feet {
  readonly R = foot('R'); readonly L = foot('L')
  /** Goes from 0 to 1 for a right and a left step. */
  phase = Math.random()
  /** Goes up by one each time a foot comes down. */
  steps = 0
  /** Where in the phase the right foot comes down. */
  comes = 0
  /** The captured body at this speed, and the loops it lies between. */
  readonly now = track(); readonly loop = { a: 'stroll', b: 'stride', k: 0 }
  floor: Floor | null = null
  private mode: 'none' | 'still' | 'walk' | 'free' = 'none'; private way = 1; private like = 1; private stride = 1; private walked = 0; private across = 0
  private dir = new V(0, 0, -1); private side = new V(); private frame = new Q(); private none = new V()
  /** How fast the ground goes up under them, metres a second, and where it was. */
  private rate = 0; private was = 0
  /** Forgets where the feet were. */
  reset() { this.mode = 'none' }
  /** How much of the captured stride shows, 0 to 1. */
  get walks() { return this.walked }

  /** One frame on the ground. */
  walk(dt: number, g: Going) {
    const speed = g.speed.length(), going = speed > (this.mode === 'walk' ? 0.45 : 0.7), was = this.mode, now = going ? 'walk' : 'still'
    this.rate = was === 'none' || was === 'free' || dt <= 0 ? 0 : this.rate + (clamp((g.home.y - this.was) / dt, -7, 7) - this.rate) * (1 - Math.exp(-dt * 12)); this.was = g.home.y
    this.walked += ((going ? 1 : 0) - this.walked) * (was === 'none' ? 1 : 1 - Math.exp(-dt * 13))
    this.across += (g.across - this.across) * (was === 'none' ? 1 : 1 - Math.exp(-dt * 9)); this.pace(speed, g.low, was === 'none' ? 1 : 1 - Math.exp(-dt * 7))
    if (going) this.lay(g, speed)
    if (was === 'none' || dt > 0.12) { this.mode = now; this.seat(g, speed); return }
    // Out of the air or a slide the feet come along with the body to the very ground.
    if (was === 'free') for (const f of [this.R, this.L]) { f.at.copy(f.ball).applyAxisAngle(Y, g.yaw).add(g.home); f.at.y = Math.max(f.at.y, g.home.y + FLAT) }
    if (now === 'walk') {
      if (was !== 'walk') this.start(g, was === 'free')
      else if (g.way !== this.way) { this.way = g.way; for (const f of [this.R, this.L]) if (!f.down && !f.long) this.join(f, this.beat(f).u) }
      this.phase = (this.phase + (dt * speed * g.way) / this.stride + 1) % 1
    } else if (was !== 'still') for (const f of [this.R, this.L]) if (!f.down) this.lift(f, was === 'free' ? 0.1 : 0.17)
    this.mode = now
    for (const f of [this.R, this.L]) { if (now === 'walk') this.tread(f, dt, g, speed); else this.stand(f, dt, g) }
    for (const f of [this.R, this.L]) this.seen(f, dt, g)
  }
  /** One frame off the ground: the ankles go to a place and a turn, seen from the soldier, at their own pace. */
  hang(f: Foot, dt: number, g: Going, ankle: V, turn: Q, quick: number) {
    const first = this.mode === 'none', ball = a3.copy(BALL[f.d]).applyQuaternion(turn).add(ankle); if (f.side < 0) this.mode = 'free'; f.down = false; f.long = 0
    if (f.side > 0) this.walked *= Math.exp(-dt * 12)
    if (first) { f.ball.copy(ball); f.go.set(0, 0, 0); f.rot.copy(turn) } else {
      // A spring that never swings past, from whatever the foot was doing.
      const o = 2 * quick, x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
      a1.subVectors(f.ball, ball); a2.copy(f.go).addScaledVector(a1, o).multiplyScalar(dt); f.go.addScaledVector(a2, -o).multiplyScalar(e); f.ball.copy(a1.add(a2).multiplyScalar(e)).add(ball)
      f.rot.slerp(turn, 1 - Math.exp(-dt * quick))
    }
    f.toes.slerp(q1.identity(), 1 - Math.exp(-dt * 12)); f.pace = f.heel = 0
    f.at.copy(f.ball).applyAxisAngle(Y, g.yaw).add(g.home); f.turn.setFromAxisAngle(Y, g.yaw).multiply(f.rot); f.asked = 0
  }

  /** Which loops fit this speed, and how long a stride is. */
  private pair: [Record<Side, Beat>, Record<Side, Beat>, number] = [null!, null!, 0]
  private pace(speed: number, low: number, k: number) {
    // The shape of the stride changes more slowly than the speed. Low down a foot stays on the ground for less of the way: the box is short there.
    this.most = mix(MOST[0], MOST[1], clamp((this.like - 3) / 3)) * (1 - 0.24 * low)
    this.like += (Math.max(speed, 1) * (1 + low * 0.2) - this.like) * k
    const like = this.like, g = going(like, this.phase, this.now), wide = Math.pow(Math.max(1, speed / 5.9), 0.45)
    this.stride = g.long * wide * (1 - 0.24 * low) * (1 - 0.2 * this.across); this.pair[0] = beats[g.a]; this.pair[1] = beats[g.b]; this.pair[2] = g.k; this.loop.a = g.a; this.loop.b = g.b; this.loop.k = g.k
  }
  private most = MOST[0]; private b = { u: 0, on: 0, span: 0, ahead: 0, rel: 0 }
  /** Where in its beat a foot is: `u` from 0 to 1 through the air, or -1 while it is down. */
  private beat(f: Foot) {
    const [x, y, k] = this.pair, a = x[f.d], c = y[f.d], b = this.b, on = mix(a.on, c.on, k), off = mix(a.off, c.off, k), ahead = mix(a.ahead, c.ahead, k), span = Math.min(off - on, this.most / this.stride), first = on + (off - on - span) * ahead
    b.on = first; b.span = span; b.ahead = ahead; b.rel = (((this.phase - first) % 1) + 1) % 1; b.u = b.rel < span ? -1 : (b.rel - span) / (1 - span)
    if (b.u >= 0 && this.way < 0) b.u = 1 - b.u
    return b
  }
  /** Which way it goes. */
  private lay(g: Going, speed: number) {
    const { dir, side, frame } = this
    if (speed > 0.05) dir.copy(g.speed).multiplyScalar(1 / speed); else dir.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw))
    frame.setFromAxisAngle(Y, g.yaw + g.heading); side.set(1, 0, 0).applyQuaternion(frame)
  }
  /** Where the ball of a foot belongs when the body has moved on for `later` seconds, if by then it has been down for `gone` of a stride. */
  private place(f: Foot, g: Going, later: number, gone: number, out: V) {
    const b = this.b, y = f.asked ? f.to.y : g.home.y + clamp(this.rate * later, -0.5, 0.5) + FLAT, ahead = (this.way > 0 ? b.ahead : 1 - b.ahead) * b.span
    // The body is ahead of its feet, all the more when it goes backwards.
    const back = (this.way > 0 ? 0.07 * clamp((this.like - 2.7) * 2) * (1 - clamp((this.like - 6) / 1.5)) : 0.13) - (this.way > 0 ? 0.06 : 0.05) * g.low
    out.set(g.hips.x, 0, g.hips.z * (1 - 0.85 * g.low) * (this.way > 0 ? 1 : 0.3)).applyAxisAngle(Y, g.yaw).add(g.home).addScaledVector(g.speed, later).addScaledVector(this.dir, (ahead - gone) * this.stride - back).addScaledVector(a3.set(0, 0, -1).applyQuaternion(this.frame), AHEAD)
    // Closer together the more it goes sideways, where they would stick out before and behind. Low and straight on the knees need the room.
    const across = Math.abs(this.dir.dot(this.side))
    return out.addScaledVector(this.side, f.side * mix(0.075 - 0.025 * across, 0.12 - 0.05 * across, g.low)).setY(y)
  }
  /** Asks what the ground is like where a foot will come down. */
  private ask(f: Foot, g: Going, later = 0) { const n = this.none, by = g.home.y + clamp(this.rate * later, -0.5, 0.5), y = this.floor?.(f.to.x, by, f.to.z, n) ?? null; f.to.y = (y ?? by) + FLAT; return y !== null && n.y < 0.995 && n.y > 0.6 }
  private lift(f: Foot, long: number, first = 0) { f.down = false; f.from.copy(f.at); f.fromTurn.copy(f.turn); f.k = 0; f.first = first; f.long = long; f.asked = 0 }
  /** Goes along with the stride from where that is now. If there is hardly any way left in it, the clock takes over. */
  private join(f: Foot, u: number) { if (u < 0 || u > LATE) this.lift(f, u < 0 ? 0.12 : 0.08); else this.lift(f, 0, u) }
  private land(f: Foot) { f.at.copy(f.to); f.turn.copy(f.toTurn); f.down = true; f.long = 0; this.steps++ }

  private tread(f: Foot, dt: number, g: Going, speed: number): void {
    const b = this.beat(f), air = (1 - b.span) * this.stride / Math.max(speed, 0.5); if (f.side > 0) this.comes = b.on + (this.way > 0 ? 0 : b.span)
    if (f.down) {
      if (b.u >= 0) this.join(f, b.u)
      else {
        // The body went somewhere else than the stride thought: a quick step puts that right.
        const gone = this.way > 0 ? b.rel : b.span - b.rel, y = f.at.y; this.place(f, g, 0, gone, a1); a1.y = y
        if (a1.distanceToSquared(f.at) > 0.16 || Math.abs(y - g.home.y - FLAT) > 0.55) this.lift(f, 0.11)
        return
      }
    }
    // A step by the clock that takes until the stride has this foot in the air anyway goes along with it from there.
    if (f.long && b.u >= 0 && b.u < LATE) this.join(f, b.u)
    let k: number, s: number, high: number, left: number, gone = 0
    if (!f.long) {
      k = b.u < 0 ? 1 : clamp((b.u - f.first) / (1 - f.first))
      // The stride has changed under a foot on its way.
      if (k - f.k > 0.4 || k < f.k - 0.02) { this.join(f, b.u); k = 0 }
    } else k = 0
    if (f.long) {
      k = f.k = Math.min(1, f.k + dt / f.long); s = ease(k); high = Math.sin(k * Math.PI) * 0.09; left = (1 - k) * f.long
      const rel = b.rel + (this.way * left * speed) / this.stride, down = b.u < 0 ? clamp(rel, 0, b.span) : Math.max(0, rel - (this.way > 0 ? 1 : 0)); gone = this.way > 0 ? down : b.u < 0 ? b.span - down : 0
    } else {
      f.k = k
      const [x, y, m] = this.pair, u = b.u < 0 ? 1 : b.u, wy = this.way > 0, along = (u: number) => wy ? look(x[f.d].along, y[f.d].along, m, u) : 1 - look(x[f.d].along, y[f.d].along, m, 1 - u), up = (u: number) => look(x[f.d].high, y[f.d].high, m, wy ? u : 1 - u) * (1 - 0.45 * g.low) * (1 - 0.55 * this.across) * (wy ? 1 : 0.7), s0 = along(f.first)
      s = clamp((along(u) - s0) / (1 - s0 || 1)); high = Math.max(Math.sin(k * Math.PI) * 0.05, up(u) - up(f.first) * (1 - s)); left = (1 - k) * (1 - f.first) * air
    }
    this.place(f, g, left, gone, f.to); f.toTurn.copy(this.frame)
    if (!f.asked || (f.asked < 2 && k > 0.35) || (f.asked < 3 && k > 0.7)) { f.asked++; if (this.ask(f, g, left)) f.toTurn.premultiply(q1.setFromUnitVectors(Y, this.none)) } 
    f.turn.slerpQuaternions(f.fromTurn, f.toTurn, s)
    if (this.swing(f, this.over(f, s).addScaledVector(Y, high), dt, g.speed, speed) && k >= 1) this.land(f)
  }
  /** How far a step has come. Going up it rises first and then goes ahead, going down it is the other way round, or toes would go through the edges of stairs. */
  private over(f: Foot, s: number) { const d = f.to.y - f.from.y, k = Math.min(1, Math.abs(d) / 0.15); a1.lerpVectors(f.from, f.to, s).y = f.from.y + d * mix(s, d > 0 ? 1 - (1 - s) ** 2.4 : s ** 2.4, k); return a1 }
  /** Takes a foot through the air to a place, no faster than a leg can swing and no higher than it bends: when the way it goes turns round, it follows instead of leaping. False if it is not there yet. */
  private swing(f: Foot, to: V, dt: number, by: V, speed: number) {
    const far = (5 + 1.15 * speed) * dt, on = a2.subVectors(to, f.at).addScaledVector(by, -dt), l = on.length(), there = l <= far || dt === 0
    if (there) f.at.copy(to); else f.at.addScaledVector(on, far / l).addScaledVector(by, dt)
    if (this.mode !== 'free' && f.at.y > this.was + 0.62) f.at.y = this.was + 0.62
    return there
  }
  private spot(f: Foot, g: Going, out: V) {
    const a = STAND[g.style % 4][f.d], b = EASY[g.style % 4][f.d], c = KNEEL[f.d], x = mix(mix(a.x, b.x, g.calm), c.x, g.low), z = mix(mix(a.z, b.z, g.calm), c.z, g.low) + g.hips.z * 0.2 * (1 - g.low)
    out.set(x, 0, z).applyAxisAngle(Y, g.base).add(g.home); out.y = f.asked ? f.to.y : g.home.y + FLAT
    return mix(mix(a.yaw, b.yaw, g.calm), c.yaw, g.low) + g.base
  }
  private stand(f: Foot, dt: number, g: Going) {
    const yaw = this.spot(f, g, a1), other = f.side > 0 ? this.L : this.R
    if (f.down) {
      const off = Math.hypot(a1.x - f.at.x, a1.z - f.at.z), turn = f.turn.angleTo(q2.setFromAxisAngle(Y, yaw))
      if ((other.down || off > 0.45) && (off > 0.13 || turn > 0.6)) this.lift(f, off > 0.4 || turn > 1.2 ? 0.16 : 0.23); else return
    }
    f.k = Math.min(1, f.k + dt / (f.long || 0.2)); const s = ease(f.k), far = Math.hypot(a1.x - f.from.x, a1.z - f.from.z)
    f.to.set(a1.x, f.asked ? f.to.y : a1.y, a1.z); f.toTurn.setFromAxisAngle(Y, yaw)
    if (!f.asked) { f.asked = 2; this.ask(f, g) }
    this.over(f, s).y += Math.sin(f.k * Math.PI) * (0.03 + 0.09 * clamp(far / 0.4)); f.turn.slerpQuaternions(f.fromTurn, f.toTurn, s)
    if (this.swing(f, a1, dt, g.speed, g.speed.length()) && f.k >= 1) this.land(f)
  }
  /** Which foot goes first: the one that is behind. After a fall the one ahead plants under the body to drive off. Out of a slide it is too far ahead for that and is pulled in at once. */
  private start(g: Going, landed: boolean) {
    this.way = g.way
    const ahead = (f: Foot) => a1.copy(f.at).sub(g.home).dot(this.dir), lead = ahead(this.R) > ahead(this.L) ? this.R : this.L, b = this.beat(lead)
    this.phase = (((this.way > 0 ? b.on + (landed ? b.span * 0.25 : 0.01) : b.on + b.span - 0.01) % 1) + 1) % 1
    for (const f of [this.R, this.L]) if (!f.down) { if (landed && f === lead && ahead(f) > FAR_AHEAD) this.lift(f, 0.08); else if (landed && f === lead) { f.down = true; f.long = 0; f.to.copy(f.at); f.toTurn.copy(this.frame); f.turn.copy(this.frame) } else this.join(f, this.beat(f).u) }
  }
  /** Puts both feet where they would be if it had always gone like this. */
  private seat(g: Going, speed: number) {
    this.way = g.way; this.walked = this.mode === 'walk' ? 1 : 0
    for (const f of [this.R, this.L]) {
      f.asked = 0; f.long = 0
      if (this.mode === 'still') { const yaw = this.spot(f, g, f.to); f.toTurn.setFromAxisAngle(Y, yaw); this.ask(f, g); f.at.copy(f.to); f.turn.copy(f.toTurn); f.down = true }
      else {
        const b = this.beat(f); f.down = b.u < 0; f.toTurn.copy(this.frame); f.turn.copy(this.frame); f.fromTurn.copy(this.frame)
        if (f.down) { this.place(f, g, 0, this.way > 0 ? b.rel : b.span - b.rel, f.at); f.to.copy(f.at) }
        else { const cycle = this.stride / Math.max(speed, 0.5); this.place(f, g, -b.u * (1 - b.span) * cycle, b.span, f.from); f.first = 0; f.at.copy(f.from); this.tread(f, 0, g, speed) }
      }
      f.pace = this.walked; this.seen(f, 0, g)
    }
  }
  /** What the legs need: seen from the soldier, with the captured roll from heel to toe. */
  private seen(f: Foot, dt: number, g: Going) {
    const { ball, rot, toes, go } = f, back = q3.setFromAxisAngle(Y, -g.yaw), before = a3.copy(ball)
    ball.copy(f.at).sub(g.home).applyQuaternion(back); if (dt > 0) go.subVectors(ball, before).multiplyScalar(1 / dt).clampLength(0, 12)
    f.pace += ((this.mode === 'walk' ? 1 : 0) - f.pace) * (dt > 0 ? 1 - Math.exp(-dt * 16) : 1)
    // Kneeling, the right foot stands on its toes.
    f.heel += ((f.side > 0 ? g.low * (1 - f.pace) : 0) - f.heel) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1); const heel = f.heel
    rot.setFromAxisAngle(X, -1.15 * heel); if (f.pace > 0.01) rot.slerp(turned(this.now, f.d, q2), f.pace * (1 - 0.6 * this.across))
    rot.premultiply(f.turn).premultiply(back)
    toes.setFromAxisAngle(X, 1.05 * heel); if (f.pace > 0.01) toes.slerp(own(this.now, J[f.d][2] + 1, q1), f.pace * (1 - 0.6 * this.across))
    // Toes that point down bend up before they are in the ground, and a foot that comes down with the heel first stands on the heel.
    const high = Math.max(0, f.at.y - (f.asked ? f.to.y : g.home.y + FLAT)), least = -high / TIP, tip = a1.set(0, 0, -1).applyQuaternion(toes).applyQuaternion(rot).y
    if (least > -1 && tip < least) toes.multiply(q1.setFromAxisAngle(X, Math.min(1.2, Math.asin(least) - Math.asin(Math.max(-1, tip)))))
    ball.y += Math.max(0, -FLAT - high - a1.copy(HEEL).applyQuaternion(rot).y)
  }
  /** Where the ankle is above the ball, given the joint of the hip: a leg that would have to be longer than it is raises the heel, and then lets go. */
  ankle(f: Foot, hip: V, out: V) {
    const l = BALL[f.d], long = l.length(); out.copy(l).applyQuaternion(f.rot).negate().add(f.ball); f.short = out.distanceTo(hip) - LEG
    for (let i = 0; i < 3 && a1.subVectors(out, hip).lengthSq() > LEG * LEG; i++) {
      a1.setLength(LEG).add(hip); a2.subVectors(f.ball, a1).setLength(long)
      q1.setFromUnitVectors(a3.copy(l).applyQuaternion(f.rot).normalize(), a1.copy(a2).normalize()); f.rot.premultiply(q1); out.subVectors(f.ball, a2)
    }
    return out
  }
}
const X = new V(1, 0, 0)
