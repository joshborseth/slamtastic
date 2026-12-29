/** What the match is about: places on the ground, the core, the bomb, and what flies through the air. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { free, retire } from '../gfx/free.ts'
import { lit } from '../gfx/fx/gear.ts'
import { SOFT } from '../gfx/fx/kit.ts'
import { isGrass } from '../gfx/plants.ts'
import { alone, Bomb, core as coreModel, equipment, FOUGHT, FLYING, Ground, near, NOBODY, OURS, THEIRS, type Equipment } from '../gfx/things.ts'
import { Own } from './own.ts'
import { clamp, floats, mix, part, V } from './util.ts'
import { around } from './walk.ts'

const M = L.Match, at = new V(), was = new V(), any = (n: number) => (Math.random() - 0.5) * 2 * n, GOLD = new THREE.Color(1, 0.5, 0.08)
/** Seconds before the hill moves in which the next one shows. */
const SOON = 10
/** For so many seconds a can hisses. */
const HISS = 5
type Nade = { o: Equipment; kind: number; age: number; lit: boolean }
/** A semtex on somebody: who it is, and where on them. */
type Stuck = { seat: number; x: number; y: number; z: number }
export class Things {
  readonly ball = coreModel(); readonly bomb = new Bomb()
  private hills: Ground[] = []; private nexts: Ground[] = []; private posts: Ground[] = []; private bays: Ground[] = []; private sites: Ground[] = []; private all: Ground[]
  private nades = new Map<number, Nade>(); private spare: Nade[] = []; private stuck = new Map<number, Stuck>(); private nextBeep = 0; private gap = 1
  /** The cans that still hiss, by the number of their cloud. */
  private cans = new Map<number, ReturnType<Game['sound']['hum']>>()
  readonly own: Own
  constructor(private g: Game) {
    this.own = new Own(g); const { mode } = g, fuse = mode === L.M_FUSE
    for (const s of g.map.spots) {
      const lawn = !!g.map.plants?.some(p => isGrass(p.name) && Math.hypot(p.at[0] - s.at[0], p.at[2] - s.at[2]) < p.r), mark = (kind: Ground['kind'], letter = '') => new Ground(s.at, s.size, g.cast, kind, letter, lawn)
      if (s.kind === 2 && mode === L.M_ZONE) { this.hills.push(mark('hill')); this.nexts.push(mark('next')) }
      if (s.kind === 3 && fuse) this.sites.push(mark('site', 'AB'[this.sites.length]))
      if (s.kind === 4 && mode === L.M_DUNK) this.bays.push(mark('bay'))
      if (s.kind === 9 && mode === L.M_CTRL) this.posts.push(mark('zone'))
    }
    this.all = [...this.hills, ...this.nexts, ...this.posts, ...this.bays, ...this.sites]; for (const x of this.all) { x.mesh.visible = false; g.group.add(x.mesh) }
    this.ball.visible = this.bomb.visible = false; g.group.add(this.ball, this.bomb)
  }
  /** `s` is the match, or a moment of it being shown again, and `tick` where the picture is among `snaps`. `eyes` is the seat we look out of. */
  show(s: Snapshot, dt: number, eyes: number, snaps: readonly Snapshot[], tick: number, now = false) {
    const g = this.g, m = s.match, f = floats(m), mode = g.mode
    for (const x of this.all) x.mesh.visible = false
    alone(); for (const p of s.seen) if (p.alive && p.seat !== eyes) near(g.people.get(p.seat)?.man.root.position ?? at.set(p.x, p.y, p.z))
    if (!this.bare) this.places(m, f, eyes, dt)
    if (mode === L.M_DUNK) this.core(m, f, eyes, dt, now)
    if (mode === L.M_FUSE) this.fuse(m, f)
    for (const p of s.seen) if (p.stunned && p.alive) { if (p.seat === eyes) { g.fx.reels(dt); continue } const o = g.people.get(p.seat); if (o && !o.gone) g.fx.dazed(o.man.root.position, p.h, dt) }
    this.flying(s, dt, eyes, snaps, tick, now)
  }
  private places(m: Uint32Array, f: Float32Array, eyes: number, dt: number) {
    const g = this.g, eye = g.view.camera.position, side = (t: number) => (t === g.team ? OURS : THEIRS), show = (x?: Ground) => { if (x) { x.mesh.visible = true; x.face(eye, dt) } return x }
    if (this.hills.length) {
      const i = m[M.zone], t = m[M.zone_team], n = this.hills.length; show(this.hills[i])?.tint(t === 3 ? NOBODY : t === 2 ? FOUGHT : side(t), dt)
      if (g.mode === L.M_ZONE && !g.warm && n > 1 && f[M.zone_t] <= SOON) show(this.nexts[(i + 1) % n])
    }
    const takes = m[M.attack]; this.posts.forEach((x, k) => show(x)!.taken(f[k ? M.cap_b : M.cap_a], side(1 - takes), side(takes), m[k ? M.at_b : M.at_a] === 2, dt))
    // Each goal has the colour of the side it belongs to, and wakes up when the core comes near that has to go there.
    const by = m[M.thing] === 1 ? m[M.thing_by] : -1
    this.bays.forEach((x, i) => { const goal = g.map.spots.filter(s => s.kind === 4)[i].team, far = x.at.distanceTo(by === eyes ? eye : this.ball.position); show(x)!.tint(side(goal), dt); x.hope(by >= 0 && g.side(by) !== goal ? clamp((16 - far) / 12, by === eyes ? 0.5 : 0) : 0, dt) })
    // Once the bomb stands, only its own place counts.
    const set = m[M.thing] === 3; this.sites.forEach((x, i) => { if (!set || m[M.site] === i) show(x)!.tint(set || (m[M.worker] < 8 && this.near(x, f)) ? FOUGHT : NOBODY, dt) })
  }
  private near(x: Ground, f: Float32Array) { return Math.hypot(f[M.thing_x] - x.at.x, f[M.thing_z] - x.at.z) < 5 }
  private core(m: Uint32Array, f: Float32Array, eyes: number, dt: number, now: boolean) {
    const g = this.g, { fx } = g, b = this.ball, own = m[M.thing_by] === eyes; let held = m[M.thing] === 1; at.set(f[M.thing_x], f[M.thing_y], f[M.thing_z])
    // The core that we have just thrown flies already, whatever the server has heard of it.
    const out = now && this.own.core(at), rests = !out && m[M.thing] === 0; if (out) held = false
    b.visible = !(own && held); b.userData.ghost!.visible = !held && !this.bare
    const man = held && !own ? g.people.get(m[M.thing_by])?.man : undefined; if (man) man.hand(at); else if (rests) at.y += Math.sin(g.time * 2) * 0.08
    was.copy(b.position); b.position.lerp(at, b.position.distanceTo(at) > 4 || held || out ? 1 : part(dt, 24)); const spin = rests ? 0.45 : 1; b.rotation.x += dt * 1.3 * spin; b.rotation.y += dt * 2.1 * spin
    const team = held ? g.side(m[M.thing_by]) : -1, c = team < 0 ? GOLD : team === g.team ? OURS : THEIRS; b.userData.light.value.lerp(c, part(dt, 9)); if (!b.visible) return
    fx.flares.add(b.position, 2 + c.r * 4, 1.6 + c.g * 4, 1 + c.b * 4, 4)
    // Whoever carries it is lit by it from the front, so everybody knows whom to stop.
    if (man) { fx.flares.add(at.copy(man.root.position).setY(man.root.position.y + 1.1), c.r * 5 + 0.4, c.g * 5 + 0.4, c.b * 5 + 0.4, 2.6); fx.kit.glow.add(at, 0, 0, 0, { life: 0.001, a: 2.3, b: 2.3, pic: SOFT, r: c.r * 2.2 + 0.2, g: c.g * 2.2 + 0.2, bl: c.b * 2.2 + 0.2, k: 0.5, fade: 0, soft: 0.6 }) }
    // A tail of light when it moves, embers when it rests.
    const far = was.distanceTo(b.position); if (far < 4) for (let d = 0; d < far && far > 0.03; d += 0.14) fx.kit.glow.add(was.lerp(b.position, 0.14 / far), any(0.2), any(0.2), any(0.2), { life: held ? 0.6 : 0.42, a: held ? 0.2 : 0.3, b: 0.04, pic: 12, r: c.r * 3, g: c.g * 3, bl: c.b * 3, k: held ? 0.35 : 0.5 })
    if (Math.random() < dt * 26) fx.kit.glow.add(at.copy(b.position).add(was.set(any(0.14), any(0.14), any(0.14))), any(0.4), 0.5, any(0.4), { life: 0.7, a: 0.03, b: 0.008, pic: 23, r: c.r * 9, g: c.g * 9, bl: c.b * 9, wobble: 0.15 })
  }
  private fuse(m: Uint32Array, f: Float32Array) {
    const g = this.g, { fx } = g, set = m[M.thing] === 3, b = this.bomb; b.visible = set || m[M.thing] === 2; at.set(f[M.thing_x], f[M.thing_y] - (set ? 0.12 : 0.1), f[M.thing_z])
    b.position.lerp(at, b.position.distanceTo(at) > 3 ? 1 : 0.5); if (!set || m[M.phase] > 1) { b.show(-1, 0); return }
    const left = f[M.thing_t]
    if (g.time > this.nextBeep || this.nextBeep - g.time > 1.1) {
      this.gap = left > 10 ? 1 : left > 4 ? 0.5 : 0.22; this.nextBeep = g.time + this.gap; g.sound.play('beep', { at: b.position }); at.copy(b.position).setY(b.position.y + 0.03); this.sites[m[M.site]]?.flare(0.45)
      fx.kit.glow.add(at, 0, 1, 0, { life: 0.7, a: 0.4, b: left > 10 ? 4 : 6, how: 3, pic: 18, r: 5, g: 0.5, bl: 0.12, k: 0.7 })
    }
    const beat = Math.exp(-(this.gap - (this.nextBeep - g.time)) * 7); fx.flares.add(at.copy(b.position).setY(b.position.y + 0.5), 14 * beat + 1, beat + 0.08, 0.3 * beat, 5); b.show(Math.max(0, left), clamp(beat))
  }
  private flying(s: Snapshot, dt: number, eyes: number, snaps: readonly Snapshot[], tick: number, now: boolean) {
    const [a, b, k, late] = around(snaps, tick), over = now ? Math.min(late, 6) * TICK : 0, seen = new Set<number>(); this.g.fx.thin = this.bare ? 0.3 : 1
    for (const n of b.nades) {
      if (n.kind === L.T_CLOUD) { this.g.fx.smoke(n.k, at.set(n.x, n.y, n.z), n.left); this.hiss(n.k, at, n.left); continue }
      if (n.kind === L.T_FIRE) { this.g.fx.embers(at.set(n.x, n.y, n.z), n.left, dt); continue }
      // What has burst is told at once, before the picture gets there.
      if (now && (this.own.has(n.k) || !s.nades.some(x => x.k === n.k))) continue
      const o = a.nades.find(x => x.k === n.k), p = o && Math.abs(o.x - n.x) + Math.abs(o.z - n.z) < 3 ? o : n; seen.add(n.k); at.set(mix(p.x, n.x, k) + n.vx * over, mix(p.y, n.y, k) + n.vy * over, mix(p.z, n.z, k) + n.vz * over)
      const on = n.kind === L.T_SEMTEX ? this.stuck.get(n.k) : undefined; if (on) this.clings(on, at, eyes)
      this.nade(n.k, n.kind, at, on ? 0 : Math.hypot(n.vx, n.vz), dt, on?.seat === eyes)
    }
    for (const [k, can] of this.cans) if (!b.nades.some(n => n.k === k && n.kind === L.T_CLOUD)) { can.stop(); this.cans.delete(k) }
    if (now) for (const [name, fast, kind] of this.own.all(at)) { seen.add(name); const on = this.stuck.get(name); if (on) this.clings(on, at, eyes); this.nade(name, kind, at, fast, dt) }
    for (const [name, q] of this.nades) if (!seen.has(name)) { this.g.group.remove(q.o); this.spare.push(q); this.nades.delete(name); this.stuck.delete(name) }
  }
  /** A can of smoke is empty long before its cloud is gone. */
  private hiss(k: number, at: V, left: number) { let can = this.cans.get(k); if (!can) this.cans.set(k, (can = this.g.sound.hum('gas'))); can.set(clamp((left - L.SMOKE_TIME + HISS) / 2), at) }
  private nade(name: number, kind: number, at: V, fast: number, dt: number, ours = false) {
    const g = this.g
    let q = this.nades.get(name)
    if (!q) { const i = this.spare.findIndex(x => x.kind === kind); q = { o: i < 0 ? equipment(FLYING[kind] ?? 'frag') : this.spare.splice(i, 1)[0].o, kind, age: 0, lit: false }; q.o.position.copy(at); q.o.scale.setScalar(1.35); this.nades.set(name, q); g.group.add(q.o) }
    const o = q.o; was.copy(o.position); o.position.copy(at); q.age += dt; o.visible = !ours; o.rotation.x += dt * fast * 1.4; o.rotation.z += dt * Math.min(4, fast)
    if (ours) g.fx.pinned(q.age); else g.fx.trail(kind, was, o.position, q.age)
    // One hears it blink, so there is time to get away from it. The semtex says so loudest.
    const on = kind !== L.T_SMOKE && kind !== L.T_STUN && lit(kind, q.age); if (on && !q.lit) g.sound.play(kind === L.T_SEMTEX ? 'arm' : 'fuse', { at: o.position, foe: g.news.thrown[name] }); q.lit = on
  }
  /** A semtex has caught on somebody: from now on it goes where they go, on the side where it hit them. */
  caught(k: number, seat: number, x: number, y: number, z: number) {
    const o = this.g.people.get(seat), p = o?.man.root.position ?? this.g.view.camera.position, yaw = o?.man.root.rotation.y ?? this.g.input.yaw, dx = x - p.x, dz = z - p.z, l = Math.max(0.05, Math.hypot(dx, dz)), r = 0.2 / l
    this.stuck.set(k, { seat, x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * r, y: clamp(o ? y - p.y : 1.2, 0.5, 1.6), z: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * r })
  }
  private clings(on: Stuck, out: V, eyes: number) {
    const o = on.seat === eyes ? undefined : this.g.people.get(on.seat); if (!o) return
    const { position: p, rotation: { y } } = o.man.root; out.set(p.x + on.x * Math.cos(y) + on.z * Math.sin(y), p.y + on.y * clamp(o.man.doing.h / 1.8), p.z - on.x * Math.sin(y) + on.z * Math.cos(y))
  }
  /** After a jump in time nothing is where it was. */
  cut() { for (const x of this.all) x.cut(); this.stuck.clear(); for (const q of this.nades.values()) { this.g.group.remove(q.o); this.spare.push(q) } this.nades.clear() }
  /** A film leaves out what is marked on the ground and thins the smoke: it would veil whoever falls. */
  bare = false
  /** Clears the ground for the winners. */
  hide() { for (const x of this.all) x.mesh.visible = false; this.ball.visible = this.bomb.visible = false; for (const q of this.nades.values()) q.o.visible = false }
  /** Where something thrown is now, while it is still there. */
  flies(name: number) { return this.nades.get(name)?.o.position }
  /** Somebody brought the core into a goal. */
  scored(at: V) { [...this.bays].sort((a, b) => a.at.distanceTo(at) - b.at.distanceTo(at))[0]?.flare() }
  dispose() {
    for (const can of this.cans.values()) can.stop()
    const objs = [this.ball, this.bomb, ...this.all.map(x => x.mesh)], mats: THREE.Material[] = []
    for (const o of objs) o.traverse(c => { const m = (c as THREE.Mesh).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])) })
    free(...objs); retire(mats)
    for (const n of this.spare) n.o.dispose()
    for (const q of this.nades.values()) q.o.dispose()
    this.spare = []; this.nades.clear()
  }
}
