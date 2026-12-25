/** Tells the HUD what to show: scores, marks on the world, the map, ammo and prompts. */
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import type { Dot, Frame, Marker, Mate, Prompt, Tag, Tone } from '../hud/types.ts'
import type { Icon } from '../hud/icons.ts'
import { clamp, floats, V } from './util.ts'

const P = L.Player, M = L.Match, G = L.Gun, dir = new V(), c = new V(), none = new V()
export class Screen {
  private count = 0; private shotAge = 9; private hurtAge = 9; private aliveAge = 0; private hp = 100; private targetAt = new V()
  constructor(private g: Game) {}

  frame(dt: number) {
    const g = this.g, self = g.self, o = g.rules.own, f = o.f, u = o.u, m = g.last!.match, mf = floats(m), mode = g.mode, hud = g.hud, team = g.team, gun = self.stats, ads = f[P.ads], score = [m[M.score_a], m[M.score_b]], us = score[team], them = score[1 - team], clock = mf[M.clock], phase = m[M.phase], limit = m[M.limit], eye = g.view.camera.position
    const marks: Marker[] = [], tags: Tag[] = [], dots: Dot[] = [], range = mode === L.M_RANGE, planted = mode === L.M_FUSE && m[M.thing] === 3, carrier = m[M.thing] === 1 ? m[M.thing_by] : -1
    const mark = (id: string, at: V, icon: Icon, tone: Tone, label: string, more: Partial<Marker> = {}) => marks.push({ id, at, icon, tone, label, far: Math.round(at.distanceTo(eye)), ...more })
    let status: Frame['status'] = null
    if (g.warm) status = { icon: 'zone', text: 'Waiting for the other side', time: '', tone: 'open', part: 0 }
    if (mode === L.M_ZONE || (g.warm && mode === L.M_FUSE)) {
      const i = m[M.zone], s = g.map.spots.filter(x => x.kind === 2)[i], t = m[M.zone_team], tone: Tone = t === 3 ? 'open' : t === 2 ? 'fight' : t === team ? 'ours' : 'theirs', left = Math.max(0, mf[M.zone_t]), sign: Icon = t === 2 ? 'fight' : t === team ? 'defend' : t === 3 ? 'zone' : 'attack'
      mark('zone', new V(s.at[0], s.at[1] + 1.8, s.at[2]), sign, tone, g.map.zones[i], { part: left / 60 })
      if (!g.warm) status = { icon: sign, text: g.map.zones[i], time: `${Math.ceil(left)}`, tone, part: left / 60 }
    }
    if (mode === L.M_DUNK) {
      const ours = g.side(carrier) === team, held = carrier >= 0
      for (const s of g.map.spots) if (s.kind === 4) mark(`ring${s.team}`, new V(...s.at), s.team === team ? 'defend' : 'ring', s.team === team ? 'ours' : 'theirs', s.team === team ? 'Defend' : 'Score')
      if (carrier !== g.me) mark('core', g.things.ball.position.clone().add(new V(0, held ? 1.1 : 0.7, 0)), 'core', held ? (ours ? 'ours' : 'theirs') : 'fight', held ? (ours ? 'Escort' : 'Stop') : 'Core')
      if (!g.warm) status = { icon: 'core', text: held ? (carrier === g.me ? 'You have the core' : `${g.name(carrier)} has the core`) : 'Core is loose', time: '', tone: held ? (ours ? 'ours' : 'theirs') : 'fight', part: 0 }
    }
    const attack = m[M.attack] === team, train = g.trainer, gate = train?.run?.mark(); if (gate) mark('gate', gate.at, 'zone', 'fight', gate.label)
    if (mode === L.M_FUSE && !g.warm) {
      const p = new V(mf[M.thing_x], mf[M.thing_y] + 0.6, mf[M.thing_z])
      if (!planted) g.map.spots.filter(x => x.kind === 3).forEach((s, i) => mark(`site${i}`, new V(s.at[0], s.at[1] + 1.8, s.at[2]), attack ? 'attack' : 'defend', attack ? 'theirs' : 'ours', attack ? 'Plant' : 'Defend', { letter: 'AB'[i] }))
      if (planted) mark('bomb', p, 'bomb', 'fight', attack ? 'Defend' : 'Defuse', { part: mf[M.thing_t] / 40 }); else if (attack && carrier !== g.me) mark('bomb', p.setY(p.y + (carrier >= 0 ? 1.7 : 0)), 'bomb', 'ours', carrier >= 0 ? 'Escort' : 'Bomb')
      status = { icon: planted ? 'bomb' : attack ? 'attack' : 'defend', text: planted ? `Bomb at ${'AB'[m[M.site]]}` : carrier === g.me ? 'You have the bomb' : attack ? 'Plant at A or B' : 'Defend A and B', time: '', tone: planted ? 'fight' : attack ? 'theirs' : 'ours', part: planted ? mf[M.thing_t] / 40 : 0 }
    }
    // Both sides, our own first.
    const crew = (t: number): Mate[] => (range ? [] : g.who.filter(w => w.team === t).map(w => { const me = w.seat === g.me, s = g.last!.seen.find(x => x.seat === w.seat); return { seat: w.seat, up: me ? self.alive : !!s?.alive, hp: me ? f[P.hp] : (s?.hp ?? 0), me, carry: w.seat === carrier && (t === team || mode === L.M_DUNK) } }).sort((a, b) => +b.me - +a.me || a.seat - b.seat))
    const ours = crew(team), theirs = crew(1 - team)
    if (mode === L.M_FUSE && !g.warm && phase === 1 && self.alive && ours.length > 1 && ours.filter(x => x.up).length === 1) g.calls.last(theirs.filter(x => x.up).length)
    if (mode === L.M_FUSE && !g.warm && phase === 1 && theirs.length > 1 && theirs.filter(x => x.up).length === 1 && ours.filter(x => x.up).length > 1) g.calls.nearly()

    // Names over friends, and of whoever is under the sights.
    dir.set(0, 0, -1).applyQuaternion(g.view.camera.quaternion)
    let target = '', near = 99
    for (const t of train?.targets.list ?? []) dots.push({ x: t.at.x, z: t.at.z, yaw: 0, ours: false, loud: t.up ? 1 : 0, dead: !t.up, carry: false, up: t.at.y - f[P.y] })
    for (const x of g.people.rest) {
      const s = x.seen
      if (!s || x.gone && !s.alive && s.dummy) continue
      const at = x.at, friend = s.team === team, head = new V(at.x, at.y + s.h + 0.3, at.z)
      if (friend && s.alive) tags.push({ seat: s.seat, at: head, name: g.name(s.seat), hp: s.hp, far: head.distanceTo(eye), carry: s.carry })
      else if (s.alive && self.alive) { c.copy(head).sub(eye); const l = c.length(); c.y -= 0.8; if (l < near && l < 70 && c.normalize().dot(dir) > Math.cos(0.035 + 0.5 / l) && g.cast(eye, c, l, none) > l - 1) { near = l; target = g.name(s.seat); this.targetAt.copy(head) } }
      dots.push({ x: at.x, z: at.z, yaw: x.yaw, ours: friend, loud: friend ? 1 : clamp(1 - (g.time - x.loud) / 1.6), dead: !s.alive, carry: s.carry, up: at.y - f[P.y] })
    }
    // What is taught waits until nothing goes on.
    const hp = f[P.hp], reload = f[P.reload_t] > 0 ? clamp(1 - self.at(P.reload_t) / gun[G.reload]) : -1
    this.shotAge = Math.min(self.shot, g.time); this.hurtAge = hp < this.hp - 0.5 ? 0 : this.hurtAge + dt; this.hp = hp; this.aliveAge = self.alive ? this.aliveAge + dt : 0
    const calm = self.alive && this.aliveAge > 3 && (range || phase !== 0) && this.shotAge > 5 && this.hurtAge > 6 && hp > 99 && ads < 0.05 && reload < 0 && !target && !u[P.carry] && f[P.work] <= 0 && !dots.some(p => !p.ours && !p.dead && p.loud > 0.2)
    if (g.input.scores) hud.hints.did('scores'); if (f[P.mantle_t] > 0) hud.hints.did('mantle')
    hud.frame({
      on: g.input.playing, calm, camera: g.view.camera, marks, tags, dots, me: { x: f[P.x], z: f[P.z], yaw: g.input.yaw }, target, targetAt: target ? this.targetAt : null, us, them, limit: g.warm ? 0 : limit, clock: range ? -1 : planted ? mf[M.thing_t] : clock, urgent: planted || (clock < 30 && !range && phase === 1), bomb: planted, status, ours, theirs,
      alive: self.alive, spawn: self.alive || mode === L.M_FUSE ? 0 : f[P.spawn_t], count: range ? (train?.run ? -train.run.time : 0) : phase === 0 ? mf[M.phase_t] : 0, hp, streak: u[P.run], ammo: self.ammo, mag: gun[G.mag], reload, gun: self.gun, spare: u[P.slot] ? u[P.main] : L.SIDEARM,
      nades: u[P.nades], fuel: f[P.boost], burning: !!u[P.jet], carry: !!u[P.carry], prompt: this.prompt(planted, attack, phase),
      spread: (gun[G.hip] * (1 - ads) * (1 + Math.hypot(f[P.vx], f[P.vz]) * 0.05) + gun[G.aimed]) / Math.tan((g.view.camera.fov * Math.PI) / 360), ads, scope: g.eyes.scoped, over: g.over, sprint: f[P.sprint], board: g.input.scores ? g.table() : null, pad: g.input.using === 'pad',
    }, dt, train?.readout() ?? null, seat => g.who.find(w => w.seat === seat)?.look, team)
    g.calls.score(us, them, limit, clock, m)
    if (phase === 0 && !range) { const t = Math.ceil(mf[M.phase_t]); if (t !== this.count && t <= 3 && t > 0) g.sound.play('count'); if (t !== this.count && t === 3) g.sound.say('ready', 0); this.count = t }
  }
  /** What can be done right here. */
  private prompt(planted: boolean, attack: boolean, phase: number): Prompt | null {
    const g = this.g, f = g.rules.own.f, u = g.rules.own.u, m = g.last!.match, mf = floats(m); g.input.near = false
    if (!g.alive || g.over) return null
    const do_ = (text: string, hold: number): Prompt => { g.input.near = true; return { action: 'use', text, hold } }
    if (g.mode === L.M_FUSE && phase === 1 && !g.warm) {
      const inside = g.map.spots.some(s => s.kind === 3 && Math.abs(f[P.x] - s.at[0]) < s.size[0] && Math.abs(f[P.z] - s.at[2]) < s.size[2] && f[P.y] > s.at[1] - 0.6 && f[P.y] < s.at[1] + s.size[1])
      if (m[M.thing] === 1 && m[M.thing_by] === g.me && inside) return do_(f[P.work] > 0 ? 'Planting' : 'Plant the bomb', f[P.work])
      if (planted && !attack && Math.hypot(f[P.x] - mf[M.thing_x], f[P.z] - mf[M.thing_z]) < 1.6) return do_(f[P.work] > 0 ? 'Defusing' : 'Defuse the bomb', f[P.work])
    }
    const near = g.trainer?.prompt(); if (near) return near
    if (u[P.zip]) return { action: 'jump', text: 'Let go', hold: -1 }
    if (u[P.zip_near]) return do_('Ride', -1)
    return null
  }
}
