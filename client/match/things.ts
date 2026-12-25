/** What the match is about: zones, rings, the core, the bomb, and grenades in the air. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { free, retire } from '../gfx/free.ts'
import { lit } from '../gfx/fx/blasts.ts'
import { Bomb, core as coreModel, FOUGHT, grenade, NOBODY, OURS, Ring, THEIRS, Zone, type Grenade } from '../gfx/things.ts'
import { Own } from './own.ts'
import { clamp, floats, mix, part, V } from './util.ts'
import { around } from './walk.ts'

const M = L.Match, at = new V(), was = new V(), any = (n: number) => (Math.random() - 0.5) * 2 * n, GOLD = new THREE.Color(1, 0.5, 0.08)
type Nade = { o: Grenade; age: number; lit: boolean }
export class Things {
  readonly zones: Zone[] = []; readonly rings: Ring[] = []; readonly ball = coreModel(); readonly bomb = new Bomb()
  private nades = new Map<number, Nade>(); private spare: Nade['o'][] = []; private nextBeep = 0; private gap = 1; private hums
  readonly own: Own
  constructor(private g: Game) {
    this.own = new Own(g)
    for (const s of g.map.spots) {
      if (s.kind === 2 && (g.mode === L.M_ZONE || (g.warm && g.mode === L.M_FUSE))) { const z = new Zone(s.at, s.size, g.cast); z.mesh.visible = false; this.zones.push(z); g.group.add(z.mesh) }
      if (s.kind === 4 && g.mode === L.M_DUNK) { const r = new Ring(s.size[0], s.team === g.team ? OURS : THEIRS); r.group.position.set(...s.at); this.rings.push(r); g.group.add(r.group) }
    }
    this.hums = this.rings.map(() => g.sound.hum('ring'))
    this.ball.visible = this.bomb.visible = false
    g.group.add(this.ball, this.bomb)
  }
  /** `s` is the match, or a moment of it being shown again, and `tick` where the picture is among `snaps`. `eyes` is the seat we look out of. */
  show(s: Snapshot, dt: number, eyes: number, snaps: readonly Snapshot[], tick: number, now = false) {
    const g = this.g, { fx } = g, m = s.match, f = floats(m), mode = g.mode, live = m[M.phase] <= 1, warmZone = g.warm && mode === L.M_FUSE
    this.zones.forEach((z, i) => {
      z.mesh.visible = !this.bare && (mode === L.M_ZONE || warmZone) && m[M.zone] === i; if (!z.mesh.visible) return
      const t = m[M.zone_team]; z.tint(t === 3 ? NOBODY : t === 2 ? FOUGHT : t === g.team ? OURS : THEIRS, dt)
      z.alone(); for (const p of s.seen) if (p.alive) z.near(at.set(p.x, p.y, p.z))
    })
    const own = m[M.thing_by] === eyes; let held = m[M.thing] === 1
    at.set(f[M.thing_x], f[M.thing_y], f[M.thing_z])
    if (mode === L.M_DUNK) {
      // The core that we have just thrown flies already, whatever the server has heard of it.
      const b = this.ball, out = now && this.own.core(at); if (out) held = false
      b.visible = !(own && held)
      if (held && !own) g.people.get(m[M.thing_by])?.man.hand(at); else if (!out && m[M.thing] === 0) at.y += Math.sin(g.time * 2) * 0.08
      was.copy(b.position); b.position.lerp(at, b.position.distanceTo(at) > 4 || held || out ? 1 : part(dt, 24)); b.rotation.x += dt * 1.3; b.rotation.y += dt * 2.1
      const team = held ? g.side(m[M.thing_by]) : -1, c = team < 0 ? GOLD : team === g.team ? OURS : THEIRS; b.userData.light.value.lerp(c, part(dt, 9))
      if (b.visible) {
        fx.flares.add(b.position, 2 + c.r * 4, 1.6 + c.g * 4, 1 + c.b * 4, 4)
        // A tail of light when it flies, embers when it rests.
        const far = was.distanceTo(b.position); if (far < 4) for (let d = 0; d < far && far > 0.05; d += 0.14) fx.kit.glow.add(was.lerp(b.position, 0.14 / far), any(0.2), any(0.2), any(0.2), { life: 0.42, a: 0.3, b: 0.04, pic: 12, r: c.r * 3, g: c.g * 3, bl: c.b * 3, k: 0.5 })
        if (Math.random() < dt * 26) fx.kit.glow.add(at.copy(b.position).add(was.set(any(0.14), any(0.14), any(0.14))), any(0.4), 0.5, any(0.4), { life: 0.7, a: 0.03, b: 0.008, pic: 23, r: c.r * 9, g: c.g * 9, bl: c.b * 9, wobble: 0.15 })
      }
      this.rings.forEach((r, i) => { r.update(dt, own && held ? g.view.camera.position : b.position); const p = r.group.position; this.hums[i].set(r.heat * 0.5, p, 0.9 + r.heat * 0.2); fx.flares.add(p, r.color.r * 9 * r.heat, r.color.g * 9 * r.heat, r.color.b * 9 * r.heat, 5.5) })
    }
    if (mode === L.M_FUSE && !g.warm) {
      const set = m[M.thing] === 3, b = this.bomb; b.visible = set || m[M.thing] === 2
      at.y -= set ? 0.12 : 0.1; b.position.lerp(at, b.position.distanceTo(at) > 3 ? 1 : 0.5); let beat = 0
      if (set && live) {
        const left = f[M.thing_t]
        if (g.time > this.nextBeep || this.nextBeep - g.time > 1.1) {
          this.gap = left > 10 ? 1 : left > 4 ? 0.5 : 0.22; this.nextBeep = g.time + this.gap; g.sound.play('beep', { at: b.position }); at.copy(b.position).setY(b.position.y + 0.03)
          fx.kit.glow.add(at, 0, 1, 0, { life: 0.7, a: 0.4, b: left > 10 ? 4 : 6, how: 3, pic: 18, r: 5, g: 0.5, bl: 0.12, k: 0.7 })
        }
        beat = Math.exp(-(this.gap - (this.nextBeep - g.time)) * 7); fx.flares.add(at.copy(b.position).setY(b.position.y + 0.5), 14 * beat + 1, beat + 0.08, 0.3 * beat, 5)
        b.show(Math.max(0, left), clamp(beat))
      } else b.show(-1, 0)
    }
    this.flying(s, dt, snaps, tick, now)
  }
  private flying(s: Snapshot, dt: number, snaps: readonly Snapshot[], tick: number, now: boolean) {
    const [a, b, k, late] = around(snaps, tick), over = now ? Math.min(late, 6) * TICK : 0, seen = new Set<number>()
    for (const n of b.nades) {
      // What has burst is told at once, before the picture gets there.
      if (now && (this.own.has(n.k) || !s.nades.some(x => x.k === n.k))) continue
      const o = a.nades.find(x => x.k === n.k), p = o && Math.abs(o.x - n.x) + Math.abs(o.z - n.z) < 3 ? o : n; seen.add(n.k); this.nade(n.k, at.set(mix(p.x, n.x, k) + n.vx * over, mix(p.y, n.y, k) + n.vy * over, mix(p.z, n.z, k) + n.vz * over), Math.hypot(n.vx, n.vz), dt)
    }
    if (now) for (const [name, fast] of this.own.all(at)) { seen.add(name); this.nade(name, at, fast, dt) }
    for (const [name, q] of this.nades) if (!seen.has(name)) { this.g.group.remove(q.o); this.spare.push(q.o); this.nades.delete(name) }
  }
  private nade(name: number, at: V, fast: number, dt: number) {
    const g = this.g
    let q = this.nades.get(name)
    if (!q) { q = { o: this.spare.pop() ?? grenade(), age: 0, lit: false }; q.o.visible = true; q.o.position.copy(at); q.o.scale.setScalar(1.35); this.nades.set(name, q); g.group.add(q.o) }
    const o = q.o; was.copy(o.position); o.position.copy(at); q.age += dt; o.rotation.x += dt * fast * 1.4; o.rotation.z += dt * Math.min(4, fast); g.fx.trail(was, o.position, q.age)
    // One hears it blink, so there is time to get away from it.
    const on = lit(q.age); if (on && !q.lit) g.sound.play('fuse', { at: o.position, foe: g.news.thrown[name] }); q.lit = on
  }
  /** A film leaves the walls of light around a zone out: they would veil whoever falls. */
  bare = false
  /** Clears the ground for the winners. */
  hide() { for (const z of this.zones) z.mesh.visible = false; this.ball.visible = this.bomb.visible = false; for (const q of this.nades.values()) q.o.visible = false }
  /** Somebody put the core through a ring. */
  scored(at: V) { [...this.rings].sort((a, b) => a.group.position.distanceTo(at) - b.group.position.distanceTo(at))[0]?.scored(at) }
  dispose() {
    for (const h of this.hums) h.stop()
    const objs = [this.ball, this.bomb, ...this.zones.map(z => z.mesh), ...this.rings.map(r => r.group)], mats: THREE.Material[] = []
    for (const o of objs) o.traverse(c => { const m = (c as THREE.Mesh).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])) })
    free(...objs); retire(mats)
    for (const n of this.spare) n.dispose()
    for (const q of this.nades.values()) q.o.dispose()
    this.spare = []; this.nades.clear()
  }
}
