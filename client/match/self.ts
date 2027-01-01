/** Our own body: plays our moves ahead of the server, and lets us see and hear them at once. */
import { quiet } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import { IDLE, roundStick, TICK, type Command, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Leaves } from './own.ts'
import { rests, Settle } from './settle.ts'
import { BREAKER, clamp, ease, mix, V } from './util.ts'

const P = L.Player, G = L.Gun, FLOATS = new Set(L.PlayerFloats)
/** How each gun feels in the hand of somebody with a controller: strong, weak, milliseconds. By gun id. */
const KICK = [[0.28, 0.38, 50], [0.16, 0.32, 38], [0.95, 0.45, 180], [0.55, 0.42, 90], [0.32, 0.48, 55], [1, 0.65, 200], [0.48, 0.55, 65], [0.24, 0.36, 45], [0.18, 0.33, 40], [0.85, 0.6, 150]] as const
/** So many of our moves without an answer, beyond the usual, and we stand still: the server lets nobody go on longer than a quarter of a second without hearing from them, and would only put us back.
 *  A line that often wavers as much as that gets a little more, up to a limit. And after so many the server has given up on what it did not hear in time. */
const SILENT = 20, WAVERS = 30, LOST = 21
export class Self {
  /** What leaves the hand in this step: 3 the lethal, 6 the tactical. */
  private threw = 0; private left: Leaves = ''; private before = new Uint32Array(L.PlayerWords); private f0 = new Float32Array(this.before.buffer)
  /** The step before that, for the moments in which the last one was taken early. */
  private older = new Uint32Array(L.PlayerWords); private f1 = new Float32Array(this.older.buffer)
  private settle = new Settle(); private pending: Command[] = []; private seq = 0; private acc = 0; /** How many moves are on their way as a rule, the last one the server has made, and how far its steps are ahead of our moves. */ private usual = 0; private wide = 0; private ack = 0; private lead = 0; private outbox: Command[] = []; private own
  /** What the server moved us by, shown a little later than it happened. */
  readonly soft = new V()
  /** Seconds since our last shot, and since the last one out of the gun in our hands. */
  shot = 9; spent = 9

  constructor(private g: Game) { this.own = g.rules.own }
  P(k: number) { return FLOATS.has(k) ? this.own.f[k] : this.own.u[k] }
  /** How much of a step the picture is behind the last one. */
  get behind() { return TICK - this.acc }
  /** Between two steps, where the picture is. */
  at(k: number) { return this.acc < 0 ? mix(this.f1[k], this.f0[k], 1 + this.acc / TICK) : mix(this.f0[k], this.own.f[k], this.acc / TICK) }
  /** What is left of a timer, where the picture is. It cannot be mixed like a place: one that has just been set would look all but run out until the picture has caught up. */
  remains(k: number) { const n = this.own.f[k]; return n > 0 ? n + this.behind : 0 }
  /** One step before now. */
  was(k: number) { return this.f0[k] }
  get f() { return this.own.f }
  get u() { return this.own.u }
  get alive() { return this.own.u[P.alive] === 1 }
  get gun() { return this.own.u[P.slot] === 0 ? this.own.u[P.main] : this.own.u[P.second] }
  /** What is on it. */
  get kit() { return this.own.u[P.slot] === 0 ? this.own.u[P.kit] : this.own.u[P.kit_b] }
  /** Dead Silence, on our own feet. */
  get silent() { return (this.own.u[P.perks] & L.PK_SILENT) !== 0 }
  get stats() { return this.g.rules.arsenal.of(this.gun, this.kit, this.own.u[P.perks]) }
  get ammo() { return this.own.u[this.own.u[P.slot] ? P.ammo_b : P.ammo_a] }

  /** Takes the server's word for where we are, then walks the steps again that it has not seen. True when we are back in play, as everybody is in a round that begins `anew`, whether they fell in the last one or not. */
  take(s: Snapshot, first: boolean, anew = false): boolean {
    const o = this.own, x = o.f[P.x], y = o.f[P.y], z = o.f[P.z], was = o.u[P.alive]
    o.u.set(s.own)
    const late = this.pending.length - this.usual; let gone = 0; while (gone < this.pending.length && this.pending[gone].seq <= s.ack) gone++
    if (gone) this.pending.splice(0, gone)
    const lead = s.tick - s.ack; if (first) { this.seq = Math.max(this.seq, s.ack); this.usual = this.pending.length }
    // Nobody waits for the moves that broke off with the line any more.
    if (!first && !s.owed && s.ack === this.ack && lead > this.lead + LOST) { this.pending = []; this.lead = lead }
    if (s.ack !== this.ack) { const n = this.pending.length; this.usual += (n - this.usual) * (n < this.usual ? 1 : 0.02); this.ack = s.ack; this.lead = lead; this.wide = Math.max(this.wide * 0.998, late < WAVERS ? late + 3 : 0) }
    // What we did before we knew of the new round does not turn us away from where it has us look.
    if (anew) for (const c of this.pending) { c.yaw = o.f[P.yaw]; c.pitch = o.f[P.pitch] }
    if (!first) this.g.things.own.before(s); this.g.rules.undone(s.ack)
    for (const c of this.pending) { this.g.rules.step(c, this.g.me, this.g.held(c.seq)); this.g.rules.toil(c, s.match, this.g.me); this.g.things.own.again(c.seq) }
    if (o.u[P.alive] && was && !first && !anew) {
      this.soft.x += x - o.f[P.x]; this.soft.y += y - o.f[P.y]; this.soft.z += z - o.f[P.z]
      if (this.soft.length() > 2) this.soft.set(0, 0, 0)
      for (const f of [this.f0, this.f1]) { f[P.x] += o.f[P.x] - x; f[P.y] += o.f[P.y] - y; f[P.z] += o.f[P.z] - z }
    } else { this.back(); this.soft.set(0, 0, 0) }
    return !!o.u[P.alive] && (!was || first || anew)
  }
  back() { this.before.set(this.own.u); this.older.set(this.own.u) }

  /** Every frame: as many steps of the rules as have come due. */
  frame(dt: number) {
    this.shot += dt; this.spent += dt
    this.acc = Math.min(this.acc + dt, TICK * 6)
    while (this.acc >= TICK) { this.acc -= TICK; this.act() }
    // A press does not wait for the next step: that one is taken now, and the one after it so much later. The picture goes on evenly all the while.
    if (this.g.input.urgent && this.acc >= 0) { this.acc -= TICK; this.act() }
    // Without a line nobody will ever hear of these moves, nor of those the old one still had on it.
    if (this.outbox.length) { if (!this.g.link.commands(this.outbox)) this.pending = []; this.outbox = [] }
  }
  /** What the hands have to know of the body. */
  tell() {
    const f = this.own.f, b = this.g.input.body
    b.ads = ease(this.at(P.ads)); b.zoom = this.stats[G.zoom]; b.sliding = f[P.slide_t] > 0; b.grounded = !!this.own.u[P.ground]; b.speed = Math.hypot(f[P.vx], f[P.vz])
    b.slot = this.own.u[P.slot]; b.carry = !!this.own.u[P.carry]; b.daze = this.alive ? Math.min(1, f[P.stun_t] * 2) : 0
  }
  private act() {
    const inp = this.g.input
    // In a pause nobody moves, and it goes on from where the server says one stands.
    if (this.g.still) { this.back(); this.pending = []; inp.keys(false); this.outbox.push({ seq: ++this.seq, keys: IDLE, mx: 0, my: 0, yaw: Math.fround(inp.yaw), pitch: Math.fround(inp.pitch), view: 0 }); return }
    this.older.set(this.before); this.before.set(this.own.u); this.tell()
    // Whoever is down steers nothing, also not for the moment in which the server has them back in play and they do not know it yet.
    // And whoever plays on while nothing gets through would only be put back to where the line broke.
    const deaf = this.g.link.stuck || this.pending.length > this.usual + Math.max(SILENT, this.wide), hold = !this.alive && this.g.holdingSpawn?.() ? L.WAIT : 0
    // Only what is held at the bomb goes on, as it does for the server.
    const keys = deaf ? inp.keys(this.alive) & (this.own.f[P.work] > 0 ? L.USE : 0) | (this.alive ? 0 : IDLE) : inp.keys(this.alive) | (this.alive ? 0 : IDLE | hold), c: Command = { seq: ++this.seq, keys, mx: deaf ? 0 : roundStick(inp.mx), my: deaf ? 0 : roundStick(inp.my), yaw: Math.fround(inp.yaw), pitch: Math.fround(inp.pitch), view: Math.fround(Math.max(0, this.g.tick)) }
    const f = this.own.f, kick = [f[P.kick_p], f[P.kick_y]] as const, cook = f[P.cook]; this.threw = 0; this.left = ''
    this.pending.push(c); if (this.pending.length > 90) this.pending.shift()
    this.outbox.push(c)
    for (let i = 0, n = this.g.rules.step(c, this.g.me, this.g.held(c.seq), this.g.hits.aim(c.seq)); i < n; i++) this.did(i * L.EventWords)
    if (this.g.last) this.g.rules.toil(c, this.g.last.match, this.g.me)
    this.g.things.own.step(this.threw, cook, this.left)
    // What is given back to the hand is taken off the kick in the picture at the same time, so nothing is seen to jump.
    const back = this.settle; back.step(c.yaw, c.pitch, kick, [f[P.kick_p], f[P.kick_y]], rests(this.stats[G.auto], !!(keys & L.FIRE), this.ammo, this.own.u[P.streak], f[P.reload_t]))
    if (back.up || back.side) { inp.turn(back.side, back.up); for (const f of [this.f0, this.f1]) { f[P.kick_p] -= back.up; f[P.kick_y] -= back.side } }
  }
  private did(o: number) {
    const { rules, sound: s, eyes, fx, input } = this.g, u = rules.ev.u, f = rules.ev.f, at = new V(f[o + 4], f[o + 5], f[o + 6]), v = u[o + 3], hands = eyes.hands, hints = this.g.hud.hints
    switch (u[o]) {
      case L.E_SHOT: {
        const id = u[o + 2], g = this.stats, from = hands.muzzle(new V(), this.g.view.camera, this.g.view.near), dir = at.clone().sub(from).normalize(), aimed = this.P(P.ads)
        this.shot = this.spent = 0; this.g.trainer?.shot(); hands.fired(aimed, this.stats); fx.shot(from, dir, id, true, aimed, quiet(this.kit))
        s.shot(id, { left: this.ammo / g[G.mag], hush: quiet(this.kit) }); this.g.rounds.fly(true, this.g.me, id, v, from, at, new V(f[o + 7], f[o + 8], f[o + 9]), false, true)
        const [strong, weak, ms] = KICK[id] ?? KICK[0]; input.shake(strong, weak, ms); if (id === 2 || id === BREAKER) fx.shake = Math.max(fx.shake, 0.3 - aimed * 0.1)
        break
      }
      // Benny: what he says is seen and heard at once.
      case L.E_MEOW: { const big = !!u[o + 2]; fx.roar(at, big, hands.muzzle(new V(), this.g.view.camera, this.g.view.near), true); s.meow(at, big); input.shake(big ? 1 : 0.6, 0.7, big ? 320 : 140); if (big) fx.shake = Math.max(fx.shake, 0.5); this.g.benny.fired(big); break }
      case L.E_PELLET: this.g.rounds.fly(false, this.g.me, u[o + 2], v, hands.muzzle(new V(), this.g.view.camera, this.g.view.near), at, new V(f[o + 7], f[o + 8], f[o + 9]), false, true); break
      case L.E_HIT: this.g.hits.guess(this.seq, u[o + 2], v, at.x, at.y, at.z, f[o + 7]); break
      case L.E_JUMP: s.jump({ hush: this.silent }); eyes.hop(); break
      case L.E_LAND: s.land(this.g.people.floor(at), { hard: v / 110, hush: this.silent }); eyes.landed(v / 10); fx.land(at, rules.under(at), clamp(v / 110)); input.shake(clamp(v / 200), clamp(v / 300), 70); break
      case L.E_SLIDE: s.slide(this.g.people.floor(at), { hush: this.silent }); this.g.people.slid(at, rules.own.f[P.vx], rules.own.f[P.vz]); input.shake(0.1, 0.35, 160); eyes.slid(); hints.did('slide'); break
      // Up out of the slide, then the jump that finishes the cancel: it keeps the feet on the floor and is heard as the snap of the whole thing.
      case L.E_CANCEL: if (v === 2) { s.cancel({ hush: this.silent, rested: true }); fx.land(at, rules.under(at), 0.6); input.shake(0.12, 0.4, 45); hints.did('cancel') } else { s.cancel({ hush: this.silent, rested: false }); eyes.cancelled(); fx.land(at, rules.under(at), 0.3) } break
      case L.E_SWAP: {
        // A rifle put away before its bolt was worked comes back with the rest of that still to do.
        const rest = rules.own.f[P.fire_cd]; this.spent = rest > 0 ? this.stats[G.gap] - rest : 9; s.play('swap'); break
      }
      case L.E_MELEE: input.shake(0.3, 0.3, 80); if (this.gun === L.BENNY) { const c = this.g.view.camera; fx.claws(c.position, c.getWorldDirection(new V()), hands.cuts % 2 ? 1 : -1); this.g.benny.clawed() } hints.did('melee'); break
      case L.E_TOSS: this.left = u[o + 2] ? 'pass' : 'toss'; s.play('toss'); break
      case L.E_THROW: this.threw = u[o + 2]; input.shake(0.15, 0.3, 70); hints.did(u[o + 2] === 6 ? 'tac' : 'nade'); break
      case L.E_STIM: hints.did('tac'); break
      case L.E_DRY: s.play('dry'); input.shake(0, 0.25, 30); break
    }
  }
}
