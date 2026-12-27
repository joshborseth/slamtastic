/** The drills for the eye and the hand, all with the gun one holds: flicks, switching, tracking, heads over cover, the kick of a gun on a wall, and a hill to break. */
import * as L from '../layout.ts'
import type { Bench, Place } from './bench.ts'
import { Drill, type Card } from './drill.ts'
import { Folk, PEEKER, STRAFER } from './folk.ts'

const P = L.Player, G = L.Gun
/** Behind this line one stands for the drills on the lanes. */
export const LINE = 0.9
const STAND = { x: 1.2, z: 1.0, yaw: 0 }, STILL = [0, 1, 0] as const
type At = readonly [number, number]

/** A drill that counts shots. */
export abstract class Aim extends Drill {
  shots = 0; hit = 0; heads = 0; downs = 0
  /** Steps from a target's coming up to the first hit, and from there to its fall, added up over all that fell. */
  private seen = 0; private kill = 0
  private up = new Map<number, { at: number; first: number }>()
  /** The gun it is done with. */
  protected gun
  constructor(b: Bench, seed: number, at: Place) { super(b, seed); b.clear(); b.put(0, at); this.gun = b.gun(0) }
  /** A gun that throws pellets gets the near places only: further off people heal faster than it hurts. */
  protected within(places: readonly At[]) { return this.gun.can[G.pellets] > 1 ? places.filter(p => p[1] > -13) : places }
  protected rose(seat: number) { this.up.set(seat, { at: this.n, first: -1 }) }
  protected count() {
    this.shots += this.fired()
    for (const e of this.hits()) { this.hit++; if (e.nx === 2) this.heads++; const t = this.up.get(e.b); if (t && t.first < 0) t.first = this.n }
    for (const e of this.kills()) { const t = this.up.get(e.b); if (t) { this.downs++; this.seen += t.first - t.at; this.kill += this.n - t.first; this.up.delete(e.b) } this.fell(e.b) }
  }
  protected fell(_seat: number) {}
  protected get standing() { return this.up.size }
  /** Seconds to the first hit, and from there to the fall. */
  get first() { return this.downs ? this.seen / this.downs / 60 : 0 }
  get killing() { return this.downs ? this.kill / this.downs / 60 : 0 }
  get accuracy() { return this.shots ? Math.min(1, this.hit / this.shots) : 0 }
  /** Whoever leaves the line has given up. */
  protected line() { if (this.b.f(0, P.z) < LINE - 0.7) { this.over = true; this.why = 'Stay behind the line' } }
  why = ''
}

/** Places on the lanes that nothing hides, first the near ones, then further and far. */
const OPEN: readonly At[] = [[-4, -6], [-1, -8.4], [2.6, -6.8], [6, -8], [9.6, -6.4], [11, -9], [-4, -14.6], [0.4, -16.6], [5.6, -17], [10.6, -16.4], [-1.6, -24], [3.4, -25.4], [10.6, -22.8], [0.6, -33], [7, -34.4], [-3.4, -36], [11, -34]]
/** One after the other, each some way off from the last. */
class Flicks extends Aim {
  private last = -1
  constructor(b: Bench, seed: number) { super(b, seed, STAND); this.many = 24 }
  protected judge() {
    this.count(); this.line(); if (this.over) return
    if (this.done === this.many) return this.end(this.seconds)
    if (!this.standing) {
      const open = this.within(OPEN), from = open[this.last], turn = (a: At) => Math.atan2(a[0] - STAND.x, STAND.z - a[1])
      let i = 0; for (let tries = 0; tries < 40; tries++) { i = Math.floor(this.dice() * open.length); if (i !== this.last && (!from || Math.abs(turn(open[i]) - turn(from)) > 0.26)) break }
      this.last = i; const [x, z] = open[i], seat = 1 + (this.done % 3); this.b.steel(seat, true, { at: [x, 0, z], size: STILL }); this.rose(seat)
    }
  }
  protected fell(seat: number) { this.b.steel(seat, false); this.done++ }
}
/** Three at once, eight times. */
class Switching extends Aim {
  constructor(b: Bench, seed: number) { super(b, seed, STAND); this.many = 24 }
  protected judge() {
    this.count(); this.line(); if (this.over) return
    if (this.done === this.many) return this.end(this.seconds)
    if (!this.standing) {
      // One on the left, one in the middle, one on the right, each at its own distance.
      const open = this.within(OPEN), part = [[0, 1, 6, 10, 15], [2, 7, 8, 11, 13], [3, 4, 5, 9, 12]].map(l => l.filter(i => i < open.length)), wave = (this.done / 3) % 2
      part.forEach((list, k) => { const [x, z] = open[list[Math.floor(this.dice() * list.length)]], seat = 1 + k + wave * 3; this.b.steel(seat, true, { at: [x, 0, z], size: STILL }); this.rose(seat) })
    }
  }
  protected fell(seat: number) { this.b.steel(seat, false); this.done++ }
}
/** One person at a time, who strafes, jumps, crouches and slides. They do not fall and the gun does not run dry: what counts is how much of what the gun could have done in the time has hit. */
class Tracking extends Aim {
  private it: Folk; private far = 0; private most: number
  static readonly LONG = 30
  constructor(b: Bench, seed: number) {
    super(b, seed, STAND); this.many = 3; this.it = new Folk(b, 1, { x: 2.4, z: -7.6, yaw: 0 }, STRAFER, () => this.dice())
    this.most = Tracking.LONG / this.gun.can[G.gap]
  }
  protected move() { const { b } = this; if (this.n >= 0) this.it.step(); if (this.it.alive) b.heal(1); b.refill(0) }
  protected judge() {
    this.count(); this.line(); if (this.over) return
    const part = Math.floor(this.seconds / 10); if (part > this.far && part < 3) { this.far = part; this.it.appear({ x: [2.4, 4, 2.4][part], z: [-7.6, -9.2, -6][part], yaw: 0 }) }
    this.done = Math.min(3, this.seconds / 10)
    if (!this.it.alive) this.it.appear({ x: 2.4, z: -7.6, yaw: 0 })
    if (this.seconds >= Tracking.LONG) this.end(Math.min(100, (100 * this.hit) / this.most))
  }
  get share() { return this.seconds > 0 ? Math.min(1, this.hit / (this.most * Math.min(1, this.seconds / Tracking.LONG))) : 0 }
}
/** Where covers as high as a chin stand on the lanes. */
export const CHINS: readonly At[] = [[-2.6, -12], [3.2, -15.4], [9, -12.6], [0.2, -21.6], [6.4, -23.6], [-2.8, -29.4], [3.8, -32.8], [10, -28.6]]
/** Heads over cover, two at a time, that never stand still. */
class Heads extends Aim {
  private folk: Folk[] = []; private wait = 0; private last = -1; private out = 0
  constructor(b: Bench, seed: number) { super(b, seed, STAND); this.many = 16; if (this.gun.can[G.pellets] > 1) { this.over = true; this.why = 'Use a gun with more range' } }
  protected move() { if (this.n >= 0) for (const f of this.folk) f.step() }
  protected judge() {
    this.count(); this.line(); if (this.over) return
    if (this.done === this.many) return this.end(this.seconds)
    if (this.wait > 0) this.wait--
    if (!this.wait && this.standing < 2 && this.out < this.many) {
      const taken = this.folk.filter(f => f.alive).map(f => f.up); let i = 0; do i = Math.floor(this.dice() * CHINS.length); while (i === this.last || taken.includes(i))
      const seat = [1, 2, 3].find(s => !this.folk.some(f => f.seat === s && f.alive))!, [x, z] = CHINS[i]; this.last = i; this.out++; this.wait = 24
      const f = new Folk(this.b, seat, { x, z, yaw: 0 }, PEEKER, () => this.dice()); f.up = i; this.folk = [...this.folk.filter(o => o.seat !== seat), f]; this.rose(seat)
    }
  }
  protected fell() { this.done++ }
}

/** The wall that shows the kick: where one stands, and where the mark is. */
export const KICK = { x: 17.3, z: 0, wall: -16.2, high: 1.7 } as const
/** Whole magazines on one mark. How far the shots lie from it on average, in centimetres. */
class Kick extends Aim {
  /** Where they went, in metres from the mark. */
  readonly marks: [number, number][] = []
  private off = 0; private quiet = 0; private gap: number
  constructor(b: Bench, seed: number) {
    super(b, seed, { x: KICK.x, z: KICK.z, yaw: 0 }); const g = this.gun.can; this.gap = g[G.gap]; this.many = Math.min(30, g[G.mag])
    if (!g[G.auto] || g[G.pellets] > 1) { this.over = true; this.why = 'This drill needs an automatic gun' }
  }
  protected judge() {
    for (const e of this.b.events) if (e.kind === L.E_SHOT && e.a === 0 && this.done < this.many) {
      const on = Math.abs(e.z - KICK.wall) < 0.05, x = e.x - KICK.x, y = e.y - KICK.high; this.shots++; this.done++; this.quiet = 0
      this.marks.push([x, y]); this.off += on ? Math.min(150, Math.hypot(x, y) * 100) : 150; if (on && Math.hypot(x, y) < 0.25) this.hit++
    }
    if (this.done === this.many) return this.end(this.off / this.many)
    if (this.done && ++this.quiet > this.gap * 60 * 2 + 6) { this.over = true; this.why = 'Keep firing until the magazine is empty' }
    if (Math.hypot(this.b.f(0, P.x) - KICK.x, this.b.f(0, P.z) - KICK.z) > 1.6) { this.over = true; this.why = 'Stand still' }
  }
}
/** The hill, and where one comes from to break it. */
export const HILL = { x: -13.5, z: -25.4, hx: 3.6, hz: 3.4 } as const
const COME = [{ x: -9, z: -3, yaw: 0 }, { x: -19.6, z: -3.4, yaw: 0 }], POSTS: readonly At[][] = [[[-13, -24], [-8.4, -25], [-14.6, -34.4]], [[-15.6, -27], [-10.6, -31], [-18.4, -30]], [[-12, -27.6], [-8.6, -38], [-16.4, -22]]]
/** Three times three on the hill, then stand on it. */
class Break extends Aim {
  private folk: Folk[] = []; private on = 0; private set = -1
  constructor(b: Bench, seed: number) { super(b, seed, COME[seed % COME.length]); this.many = 9 }
  protected move() { if (this.n >= 0) for (const f of this.folk) f.step() }
  protected judge() {
    this.count(); const { b } = this
    if (!this.standing && this.done < this.many) { this.set++; this.folk = POSTS[(this.set + this.seed) % POSTS.length].map(([x, z], i) => { const f = new Folk(b, 1 + i + (this.set % 2) * 3, { x, z, yaw: 0 }, { ...STRAFER, reach: 1.8 }, () => this.dice()); this.rose(f.seat); return f }) }
    const inside = Math.abs(b.f(0, P.x) - HILL.x) < HILL.hx && Math.abs(b.f(0, P.z) - HILL.z) < HILL.hz
    this.on = inside && this.done === this.many ? this.on + 1 : 0
    if (this.on >= 60) this.end(this.seconds)
    if (this.n > 60 * 90) this.over = true
  }
  protected fell() { this.done++ }
  /** All down: now stand on it. */
  get clear() { return this.done === this.many }
}

export const AIMS: Card[] = [
  { id: 'flicks', name: 'Flicks', unit: 's', line: '24 targets, one after the other, near and far.', marks: [48, 36, 30, 25.5], guns: true, make: (b, seed) => new Flicks(b, seed) },
  { id: 'switch', name: 'Target switching', unit: 's', line: 'Three targets at once, eight times.', marks: [52, 37, 29.5, 25], guns: true, make: (b, seed) => new Switching(b, seed) },
  { id: 'track', name: 'Tracking', unit: '%', line: 'One target that strafes, jumps and slides. Stay on it for 30 seconds.', marks: [25, 40, 55, 70], guns: true, make: (b, seed) => new Tracking(b, seed) },
  { id: 'heads', name: 'Headshots', unit: 's', line: '16 heads over cover. Keep your crosshair at head height.', marks: [32, 22, 17, 14.3], guns: true, make: (b, seed) => new Heads(b, seed) },
  { id: 'kick', name: 'Recoil', unit: 'cm', line: 'One magazine at one target. Pull against the recoil.', marks: [36, 22, 14, 9], guns: true, make: (b, seed) => new Kick(b, seed) },
  { id: 'hill', name: 'Break the hill', unit: 's', line: 'Three waves of three on the hill. Clear it, then stand on it.', marks: [44, 34, 27, 22], guns: true, make: (b, seed) => new Break(b, seed) },
]
