/** Tells the HUD what to show: scores, marks on the world, the map, ammo and prompts. */
import * as L from '../../shared/layout.ts'
import { stakeOf } from '../../shared/modes.ts'
import type { Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Dot, Fall, Frame, Marker, Mate, Ping, Prompt, Tag, Tone } from '../hud/types.ts'
import type { Icon } from '../hud/icons.ts'
import { clamp, floats, V } from './util.ts'

const P = L.Player, M = L.Match, G = L.Gun, dir = new V(), c = new V(), none = new V()
/** Things that are filled in anew each frame, so nothing has to be thrown away. */
class Pool<T extends object> {
  readonly list: T[] = []; private all: T[] = []
  constructor(private make: () => T) {}
  clear() { this.list.length = 0 }
  add(x: Partial<T>) { const n = this.list.length, o = (this.all[n] ??= this.make()); Object.assign(o, x); this.list.push(o); return o }
}
export class Screen {
  private tags = new Pool<Tag>(() => ({ seat: 0, at: new V(), name: '', hp: 0, far: 0, work: false })); private dots = new Pool<Dot>(() => ({ x: 0, z: 0, yaw: 0, ours: false, loud: 0, dead: false, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 })); private pings = new Pool<Ping>(() => ({ seat: 0, at: new V(), name: '', danger: false, far: 0, age: 0, life: 6 })); private falls = new Pool<Fall>(() => ({ x: 0, z: 0, age: 0 })); private frags = new Pool<Frame['frags'][number]>(() => ({ yaw: 0, far: 0 })); private crews = [0, 1].map(() => new Pool<Mate>(() => ({ seat: 0, up: false, hp: 0, me: false, carry: false })))
  private zones; private rings; private sites
  /** For each seat, life, last hit and last death, so radar flashes and three-second death pulses never miss a step. */
  private lives = new Map<number, { hp: number; hurt: number; alive: boolean; diedAt: number; dx: number; dz: number }>()
  private count = 0; private shotAge = 9; private hurtAge = 9; private aliveAge = 0; private hp = 100; private targetAt = new V()
  constructor(private g: Game) { const of = (kind: number) => g.map.spots.filter(s => s.kind === kind).map(s => ({ ...s, over: new V(s.at[0], s.at[1] + 1.8, s.at[2]), mid: new V(...s.at) })); this.zones = of(2); this.sites = of(3); this.rings = of(4) }
  /** Who is up on one side, ourselves first, then by seat. */
  private crew(i: 0 | 1, team: number, carrier: number): Mate[] {
    const g = this.g, pool = this.crews[i]; pool.clear(); if (g.mode === L.M_RANGE) return pool.list
    for (const w of g.who) {
      if (w.team !== team) continue
      const me = w.seat === g.me; let s; for (const x of g.last!.seen) if (x.seat === w.seat) s = x
      const m = pool.add({ seat: w.seat, up: me ? g.self.alive : !!s?.alive, hp: me ? g.self.f[P.hp] : (s?.hp ?? 0), me, carry: w.seat === carrier && (i === 0 || g.mode === L.M_DUNK) })
      // It takes its place among those before it.
      const l = pool.list; for (let k = l.length - 1; k > 0 && (m.me || (!l[k - 1].me && l[k - 1].seat > m.seat)); k--) { l[k] = l[k - 1]; l[k - 1] = m }
    }
    return pool.list
  }

  frame(dt: number) {
    const g = this.g, self = g.self, o = g.rules.own, f = o.f, u = o.u, m = g.last!.match, mf = floats(m), mode = g.mode, hud = g.hud, team = g.team, gun = self.stats, ads = f[P.ads], score = [m[M.score_a], m[M.score_b]], us = score[team], them = score[1 - team], clock = mf[M.clock], phase = m[M.phase], limit = m[M.limit], eye = g.view.camera.position
    const marks: Marker[] = [], tags = this.tags, dots = this.dots, pings = this.pings, falls = this.falls, range = mode === L.M_RANGE, planted = mode === L.M_FUSE && m[M.thing] === 3, carrier = m[M.thing] === 1 ? m[M.thing_by] : -1
    const mark = (id: string, at: V, icon: Icon, tone: Tone, label: string, more: Partial<Marker> = {}) => marks.push({ id, at, icon, tone, label, far: Math.round(at.distanceTo(eye)), ...more })
    tags.clear(); dots.clear(); pings.clear(); falls.clear()
    if (phase === 0) for (const life of this.lives.values()) life.diedAt = -9
    let status: Frame['status'] = null
    if (g.warm) status = { icon: 'zone', text: 'Waiting for the other side', time: '', tone: 'open', part: 0 }
    if (mode === L.M_ZONE || (g.warm && mode === L.M_FUSE)) {
      const i = m[M.zone], s = this.zones[i], t = m[M.zone_team], tone: Tone = t === 3 ? 'open' : t === 2 ? 'fight' : t === team ? 'ours' : 'theirs', left = Math.max(0, mf[M.zone_t]), sign: Icon = t === 2 ? 'fight' : t === team ? 'defend' : t === 3 ? 'zone' : 'attack'
      const inside = self.alive && this.inside(s, f)
      const contested = t === 2, soon = !g.warm && mode === L.M_ZONE && left <= 10 && this.zones.length > 1
      mark('zone', s.over, sign, tone, g.map.zones[i], { part: left / 60, here: inside })
      // Before it moves, where to.
      if (soon) mark('next', this.zones[(i + 1) % this.zones.length].over, 'zone', 'open', `Next ${Math.ceil(left)}`, { part: left / 10 })
      if (!g.warm) status = { icon: sign, text: inside ? (contested ? 'Contested' : 'Holding') : g.map.zones[i], time: `${Math.ceil(left)}`, tone, part: left / 60, inside }
    }
    if (mode === L.M_DUNK) {
      const ours = g.side(carrier) === team, held = carrier >= 0, lock = m[M.thing] === 0 && mf[M.thing_t] < 0 ? -mf[M.thing_t] : 0
      for (const s of this.rings) mark(s.team ? 'ring1' : 'ring0', s.mid, s.team === team ? 'defend' : 'ring', s.team === team ? 'ours' : 'theirs', s.team === team ? 'Defend' : 'Score')
      if (carrier !== g.me) mark('core', (ours && this.head(carrier)) || g.things.ball.position.clone().add(new V(0, held ? 1.1 : 0.7, 0)), 'core', lock > 0 ? 'open' : held ? (ours ? 'ours' : 'theirs') : 'fight', lock > 0 ? `Core ${Math.ceil(lock)}` : held ? (ours ? 'Escort' : 'Stop') : 'Core', lock > 0 ? { part: 1 - clamp(lock / 4) } : { borne: held && ours })
      if (!g.warm) status = { icon: 'core', text: lock > 0 ? 'Core locked' : held ? (carrier === g.me ? 'You have the core' : `${g.name(carrier)} has the core`) : 'Core is loose', time: lock > 0 ? `${Math.ceil(lock)}` : '', tone: lock > 0 ? 'open' : held ? (ours ? 'ours' : 'theirs') : 'fight', part: lock > 0 ? 1 - clamp(lock / 4) : 0 }
    }
    if (mode === L.M_TEAM && !g.warm) {
      const by = Math.abs(us - them), top = Math.max(us, them), go = limit - top
      status = { icon: 'skull', text: m[M.overtime] ? 'Next kill wins' : !top ? `First to ${limit}` : us === them ? 'Level' : `${us > them ? 'Ahead' : 'Behind'} by ${by}`, time: top && go > 1 && go <= 10 && !m[M.overtime] ? `${go} to go` : '', tone: m[M.overtime] ? 'fight' : us > them ? 'ours' : us < them ? 'theirs' : 'open', part: 0 }
    }
    const attack = m[M.attack] === team, train = g.trainer, gate = train?.run?.mark(); if (gate) mark('gate', gate.at, 'zone', 'fight', gate.label)
    if (mode === L.M_FUSE && !g.warm) {
      const p = new V(mf[M.thing_x], mf[M.thing_y] + 0.6, mf[M.thing_z]), worker = m[M.worker] < 8 && g.side(m[M.worker]) === team ? m[M.worker] : -1
      if (!planted) this.sites.forEach((s, i) => mark(i ? 'site1' : 'site0', s.over, attack ? 'attack' : 'defend', attack ? 'theirs' : 'ours', attack ? 'Plant' : 'Defend', { letter: 'AB'[i] }))
      if (planted) mark('bomb', p, 'bomb', 'fight', attack ? 'Defend' : 'Defuse', { part: mf[M.thing_t] / 40 }); else if (attack && carrier !== g.me) mark('bomb', this.head(carrier) ?? p, 'bomb', 'ours', carrier >= 0 ? 'Escort' : 'Bomb', { borne: carrier >= 0 })
      const workText = worker >= 0 ? (worker === g.me ? (attack ? 'Planting' : 'Defusing') : `${g.name(worker)} ${attack ? 'planting' : 'defusing'}`) : ''
      status = { icon: planted ? 'bomb' : attack ? 'attack' : 'defend', text: workText || (planted ? `Bomb at ${'AB'[m[M.site]]}` : carrier === g.me ? 'You have the bomb' : attack ? 'Plant at A or B' : 'Defend A and B'), time: '', tone: worker >= 0 ? 'ours' : planted ? 'fight' : attack ? 'theirs' : 'ours', part: planted ? mf[M.thing_t] / 40 : 0 }
    }
    // Both sides, our own first.
    const ours = this.crew(0, team, carrier), theirs = this.crew(1, 1 - team, carrier), up = (l: Mate[]) => { let n = 0; for (const x of l) if (x.up) n++; return n }
    if (mode === L.M_FUSE && !g.warm && phase === 1 && self.alive && ours.length > 1 && up(ours) === 1) g.calls.last(up(theirs))
    if (mode === L.M_FUSE && !g.warm && phase === 1 && theirs.length > 1 && up(theirs) === 1 && up(ours) > 1) g.calls.nearly()

    // Names over friends, and of whoever is under the sights.
    dir.set(0, 0, -1).applyQuaternion(g.view.camera.quaternion)
    let target = '', near = 99
    for (const t of train?.targets.list ?? []) dots.add({ x: t.at.x, z: t.at.z, yaw: 0, ours: false, loud: t.up ? 1 : 0, dead: !t.up, carry: false, up: t.at.y - f[P.y], shot: 9, hurt: 9, fell: 9 })
    for (const x of g.people.rest) {
      const s = x.seen
      if (!s || x.gone && !s.alive && s.dummy) continue
      const at = x.at, friend = s.team === team, top = at.y + s.h + 0.3
      if (friend && s.alive) tags.add({ seat: s.seat, name: g.name(s.seat), hp: s.hp, far: c.set(at.x, top, at.z).distanceTo(eye), work: s.work }).at.copy(c)
      else if (s.alive && self.alive) { c.set(at.x, top, at.z).sub(eye); const l = c.length(); c.y -= 0.8; if (l < near && l < 70 && c.normalize().dot(dir) > Math.cos(0.035 + 0.5 / l) && g.cast(eye, c, l, none) > l - 1) { near = l; target = g.name(s.seat); this.targetAt.set(at.x, top, at.z) } }
      let life = this.lives.get(s.seat); if (!life) this.lives.set(s.seat, (life = { hp: s.hp, hurt: -9, alive: s.alive, diedAt: -9, dx: at.x, dz: at.z }))
      if (s.alive && life.alive && s.hp < life.hp - 0.5) life.hurt = g.time
      if (friend && life.alive && !s.alive) { life.diedAt = g.time; life.dx = at.x; life.dz = at.z }
      life.hp = s.hp; life.alive = s.alive
      if (friend && s.alive && g.time - life.diedAt < 3) falls.add({ x: life.dx, z: life.dz, age: g.time - life.diedAt })
      const fell = !s.alive ? Math.min(x.down, g.time - life.diedAt) : 9
      dots.add({ x: at.x, z: at.z, yaw: x.yaw, ours: friend, loud: friend ? 1 : clamp(1 - (g.time - x.loud) / 1.6), dead: !s.alive, carry: s.alive && s.seat === carrier && (friend || mode === L.M_DUNK), up: at.y - f[P.y], shot: x.shot, hurt: Math.min(g.time - life.hurt, g.time - x.hitAt), fell })
    }
    for (const [seat, p] of g.pings) {
      const age = g.time - p.atTime
      if (age >= 6 || age < 0) { g.pings.delete(seat); continue }
      pings.add({ seat, name: g.name(seat), danger: p.danger, far: Math.round(p.at.distanceTo(eye)), age, life: 6 }).at.copy(p.at)
    }
    this.frags.clear(); if (self.alive) for (const n of g.last!.nades) this.frag(n)
    // What is taught waits until nothing goes on.
    const hp = f[P.hp], reload = f[P.reload_t] > 0 ? clamp(1 - self.at(P.reload_t) / gun[G.reload]) : -1
    this.shotAge = Math.min(self.shot, g.time); this.hurtAge = hp < this.hp - 0.5 ? 0 : this.hurtAge + dt; this.hp = hp; this.aliveAge = self.alive ? this.aliveAge + dt : 0
    const calm = self.alive && this.aliveAge > 3 && (range || phase !== 0) && this.shotAge > 5 && this.hurtAge > 6 && hp > 99 && ads < 0.05 && reload < 0 && !target && !u[P.carry] && f[P.work] <= 0 && !dots.list.some(p => !p.ours && !p.dead && p.loud > 0.2)
    if (g.input.scores) hud.hints.did('scores'); if (f[P.mantle_t] > 0) hud.hints.did('mantle')
    // In overtime of Team Deathmatch the line below the clock says it already.
    const stake = g.warm || (mode === L.M_TEAM && m[M.overtime]) ? '' : stakeOf(mode, us, them, limit, !!m[M.overtime])
    hud.frame({
      on: g.input.playing, calm, camera: g.view.camera, marks, pings: pings.list, tags: tags.list, dots: dots.list, falls: falls.list, frags: this.frags.list, me: { x: f[P.x], z: f[P.z], yaw: g.input.yaw }, target, targetAt: target ? this.targetAt : null, us, them, limit: g.warm ? 0 : limit, clock: range ? -1 : planted ? mf[M.thing_t] : clock, urgent: planted || (clock < 30 && !range && phase === 1), bomb: planted, stake, status, ours, theirs,
      alive: self.alive, spawn: self.alive || mode === L.M_FUSE ? 0 : Math.max(0, f[P.spawn_t]), count: range ? (train?.run ? -train.run.time : 0) : phase === 0 ? mf[M.phase_t] : 0, hp, streak: range ? 0 : u[P.run], ammo: self.ammo, mag: gun[G.mag], reload, gun: self.gun, spare: u[P.slot] ? u[P.main] : L.SIDEARM,
      nades: u[P.nades], fuel: f[P.boost], burning: !!u[P.jet], carry: mode === L.M_DUNK && !!u[P.carry], bag: mode === L.M_FUSE && !g.warm && carrier === g.me, prompt: this.prompt(planted, attack, phase),
      spread: (gun[G.hip] * (1 - ads) * (1 + Math.hypot(f[P.vx], f[P.vz]) * 0.05) + gun[G.aimed]) / Math.tan((g.view.camera.fov * Math.PI) / 360), ads, scope: g.eyes.scoped, over: g.over, sprint: f[P.sprint], board: g.input.scores ? g.table() : null, pad: g.input.using === 'pad',
    }, dt, train?.readout() ?? null, seat => g.who.find(w => w.seat === seat)?.look, team)
    g.calls.score(us, them, limit, clock, m)
    if (phase === 0 && !range) { const t = Math.ceil(mf[M.phase_t]); if (t !== this.count && t <= 3 && t > 0) g.sound.play('count'); if (t !== this.count && t === 3) g.sound.say('ready', 0); this.count = t }
  }
  /** Whether we stand in a place, by the measure of the rules. */
  private inside(s: { at: readonly number[]; size: readonly number[] }, f: Float32Array) { return Math.abs(f[P.x] - s.at[0]) < s.size[0] && Math.abs(f[P.z] - s.at[2]) < s.size[2] && f[P.y] > s.at[1] - 0.6 && f[P.y] < s.at[1] + s.size[1] }
  /** Where somebody's name stands. */
  private head(seat: number) { const o = this.g.people.get(seat); return o?.seen?.alive ? new V(o.at.x, o.at.y + o.seen.h + 0.3, o.at.z) : null }
  /** A grenade that can reach us: one of theirs, or our own once it is no longer on its way. One behind a wall is told only while it still flies. */
  private frag(n: Snapshot['nades'][number]) {
    const g = this.g, f = g.rules.own.f, by = g.calls.thrown.get(n.k), fast = Math.hypot(n.vx, n.vy, n.vz); if (by === undefined || (by === g.me ? fast > 8 : g.side(by) === g.team)) return
    c.set(f[P.x] - n.x, f[P.y] + 1 - n.y, f[P.z] - n.z); const far = c.length(); if (far > 7.5) return
    const at = new V(n.x, n.y + 0.1, n.z); if (far > 0.5 && fast < 3 && g.cast(at, c.normalize(), far, none) < far - 0.4) return
    this.frags.add({ yaw: Math.atan2(-(n.x - f[P.x]), -(n.z - f[P.z])), far })
  }
  /** What can be done right here. */
  private prompt(planted: boolean, attack: boolean, phase: number): Prompt | null {
    const g = this.g, f = g.rules.own.f, u = g.rules.own.u, m = g.last!.match, mf = floats(m); g.input.near = false
    if (!g.alive || g.over) return null
    const do_ = (text: string, hold: number): Prompt => { g.input.near = true; return { action: 'use', text, hold } }
    if (g.mode === L.M_FUSE && phase === 1 && !g.warm) {
      const inside = this.sites.some(s => this.inside(s, f))
      if (m[M.thing] === 1 && m[M.thing_by] === g.me && inside) return do_(f[P.work] > 0 ? 'Planting' : 'Plant the bomb', f[P.work])
      if (planted && !attack && Math.hypot(f[P.x] - mf[M.thing_x], f[P.z] - mf[M.thing_z]) < 1.6) return do_(f[P.work] > 0 ? 'Defusing' : 'Defuse the bomb', f[P.work])
    }
    const near = g.trainer?.prompt(); if (near) return near
    if (u[P.zip]) return { action: 'jump', text: 'Let go', hold: -1 }
    if (u[P.zip_near]) return do_('Ride', -1)
    return null
  }
}
