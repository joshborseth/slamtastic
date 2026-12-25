/** Our own body: plays our moves ahead of the server, and lets us see and hear them at once. */
import { quiet } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import { IDLE, roundStick, TICK, type Command, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OURS } from '../gfx/things.ts'
import type { Leaves } from './own.ts'
import { Settle } from './settle.ts'
import { BREAKER, clamp, mix, V } from './util.ts'

const P = L.Player, G = L.Gun, FLOATS = new Set(L.PlayerFloats)
/** How each gun feels in the hand of somebody with a controller: strong, weak, milliseconds. By gun id. */
const KICK = [[0.28, 0.38, 50], [0.16, 0.32, 38], [0.95, 0.45, 180], [0.55, 0.42, 90], [0.32, 0.48, 55], [1, 0.65, 200], [0.48, 0.55, 65]] as const
export class Self {
  private threw = false; private left: Leaves = ''; private deaf = false; private before = new Uint32Array(L.PlayerWords); private f0 = new Float32Array(this.before.buffer)
  private settle = new Settle(); private pending: Command[] = []; private seq = 0; private acc = 0; private outbox: Command[] = []; private own
  /** What the server moved us by, shown a little later than it happened. */
  readonly soft = new V()
  /** Seconds since our last shot, and how far the bolt is through its way, or -1. */
  shot = 9; bolt = -1

  constructor(private g: Game) { this.own = g.rules.own }
  P(k: number) { return FLOATS.has(k) ? this.own.f[k] : this.own.u[k] }
  /** How much of a step the picture is behind the last one. */
  get behind() { return TICK - this.acc }
  /** Between the last two steps, where the picture is. */
  at(k: number) { return mix(this.f0[k], this.own.f[k], this.acc / TICK) }
  get f() { return this.own.f }
  get u() { return this.own.u }
  get alive() { return this.own.u[P.alive] === 1 }
  get gun() { return this.own.u[P.slot] === 0 ? this.own.u[P.main] : L.SIDEARM }
  /** What is on it. */
  get kit() { return this.own.u[P.slot] === 0 ? this.own.u[P.kit] : 0 }
  get stats() { return this.g.rules.arsenal.of(this.gun, this.kit) }
  get ammo() { return this.own.u[this.own.u[P.slot] ? P.ammo_b : P.ammo_a] }

  /** Takes the server's word for where we are, then walks the steps again that it has not seen. True when we are back in play. */
  take(s: Snapshot, first: boolean): boolean {
    const o = this.own, x = o.f[P.x], y = o.f[P.y], z = o.f[P.z], was = o.u[P.alive]
    o.u.set(s.own)
    let gone = 0; while (gone < this.pending.length && this.pending[gone].seq <= s.ack) gone++
    if (gone) this.pending.splice(0, gone)
    if (first) this.seq = Math.max(this.seq, s.ack)
    for (const c of this.pending) this.g.rules.step(c, this.g.me, this.g.held(c.seq))
    if (o.u[P.alive] && was && !first) {
      this.soft.x += x - o.f[P.x]; this.soft.y += y - o.f[P.y]; this.soft.z += z - o.f[P.z]
      if (this.soft.length() > 2) this.soft.set(0, 0, 0)
      this.f0[P.x] += o.f[P.x] - x; this.f0[P.y] += o.f[P.y] - y; this.f0[P.z] += o.f[P.z] - z
    } else { this.before.set(o.u); this.soft.set(0, 0, 0) }
    return !!o.u[P.alive] && (!was || first)
  }
  back() { this.before.set(this.own.u) }

  /** Every frame: as many steps of the rules as have come due. */
  frame(dt: number) {
    this.shot += dt; if (this.bolt >= 0) { this.bolt += dt / 1.05; if (this.bolt > 1) this.bolt = -1 }
    this.acc = Math.min(this.acc + dt, TICK * 6)
    while (this.acc >= TICK) { this.acc -= TICK; this.act() }
    // Without a line nobody will ever hear of these moves, nor of those the old one still had on it.
    if (this.outbox.length) { if (!this.g.link.commands(this.outbox)) this.pending = []; this.outbox = [] }
  }
  private act() {
    const inp = this.g.input
    this.before.set(this.own.u)
    // Whoever is down steers nothing, also not for the moment in which the server has them back in play and they do not know it yet.
    // And whoever plays on while nothing gets through would only be put back to where the line broke.
    const deaf = this.g.link.stuck, hold = !this.alive && this.g.holdingSpawn?.() ? L.WAIT : 0
    const keys = deaf ? 0 : inp.keys(this.alive) | (this.alive ? 0 : IDLE | hold), c: Command = { seq: ++this.seq, keys, mx: deaf ? 0 : roundStick(inp.mx), my: deaf ? 0 : roundStick(inp.my), yaw: Math.fround(inp.yaw), pitch: Math.fround(inp.pitch), view: Math.fround(Math.max(0, this.g.tick)) }
    // What was done before the line broke comes too late to count, or has long been made and is only not told yet.
    if (deaf && !this.deaf) this.pending = []; this.deaf = deaf
    const f = this.own.f, kick = [f[P.kick_p], f[P.kick_y]] as const, cook = f[P.cook]; this.threw = false; this.left = ''
    this.pending.push(c); if (this.pending.length > 90) this.pending.shift()
    this.outbox.push(c)
    for (let i = 0, n = this.g.rules.step(c, this.g.me, this.g.held(c.seq), this.g.hits.aim(c.seq)); i < n; i++) this.did(i * L.EventWords)
    this.g.things.own.step(this.threw ? cook : -1, this.left)
    // What is given back to the hand is taken off the kick in the picture at the same time, so nothing is seen to jump.
    const back = this.settle; back.step(c.yaw, c.pitch, kick, [f[P.kick_p], f[P.kick_y]], !this.stats[G.auto] || !(keys & L.FIRE) || !this.ammo)
    if (back.up || back.side) { inp.turn(back.side, back.up); this.f0[P.kick_p] -= back.up; this.f0[P.kick_y] -= back.side }
  }
  private did(o: number) {
    const { rules, sound: s, eyes, fx, input } = this.g, u = rules.ev.u, f = rules.ev.f, at = new V(f[o + 4], f[o + 5], f[o + 6]), v = u[o + 3], hands = eyes.hands, hints = this.g.hud.hints
    switch (u[o]) {
      case L.E_SHOT: {
        const id = u[o + 2], g = this.stats, from = hands.muzzle(new V(), this.g.view.camera, this.g.view.near), dir = at.clone().sub(from).normalize(), aimed = this.P(P.ads)
        this.shot = 0; this.g.story.shots++; this.g.trainer?.shot(); hands.fired(aimed); fx.shot(from, dir, id, true, aimed, quiet(this.kit)); fx.tracer(from, at, id, false, true)
        s.shot(id, { left: this.ammo / g[G.mag], hush: quiet(this.kit) }); this.g.news.landed(v, at, new V(f[o + 7], f[o + 8], f[o + 9]), dir, id)
        const [strong, weak, ms] = KICK[id] ?? KICK[0]; input.shake(strong, weak, ms); if (id === 2 || id === BREAKER) fx.shake = Math.max(fx.shake, 0.3 - aimed * 0.1)
        if (id === 2) this.bolt = 0; else eyes.eject(id)
        break
      }
      case L.E_PELLET: { const from = hands.muzzle(new V(), this.g.view.camera, this.g.view.near); fx.tracer(from, at, BREAKER, false, true); this.g.news.landed(v, at, new V(f[o + 7], f[o + 8], f[o + 9]), at.clone().sub(from).normalize(), BREAKER, false); break }
      case L.E_HIT: this.g.hits.guess(this.seq, u[o + 2], v, at.x, at.y, at.z, f[o + 7]); break
      case L.E_JUMP: s.play('jump'); eyes.hop(); if (v) hints.did('wall'); break
      case L.E_BOOST: s.play('jeton'); input.shake(0.35, 0.4, 120); fx.boost(at, OURS); hints.did('fly'); break
      case L.E_LAND: s.land(this.g.people.floor(at), { hard: v / 110 }); eyes.landed(v / 10); fx.land(at, rules.under(at), clamp(v / 110)); input.shake(clamp(v / 200), clamp(v / 300), 70); break
      case L.E_SLIDE: s.slide(this.g.people.floor(at)); fx.land(at, rules.under(at), 0.5); input.shake(0.1, 0.35, 160); hints.did('slide'); break
      case L.E_SWAP: s.play('swap'); break
      case L.E_WALL: input.shake(0.12, 0.25, 90); hints.did('wall'); break
      case L.E_MELEE: input.shake(0.3, 0.3, 80); hints.did('melee'); break
      case L.E_TOSS: this.left = u[o + 2] ? 'pass' : 'toss'; s.play('toss'); break
      case L.E_THROW: this.threw = true; input.shake(0.15, 0.3, 70); hints.did('nade'); break
      case L.E_DRY: s.play('dry'); input.shake(0, 0.25, 30); break
      case L.E_ZIP: s.play(v ? 'zipon' : 'zipoff'); input.shake(0.4, 0.4, 110); break
    }
  }
}
