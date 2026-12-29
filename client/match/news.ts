/** What happens, turned into sight and sound when the picture gets there. What is said about it is in calls.ts. */
import { quiet } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Cause } from '../gfx/soldier.ts'
import { reloading } from '../sound/hands.ts'
import { deedOf } from './tape.ts'
import { BREAKER, clamp, V } from './util.ts'

/** From this close, in metres, a load of shot takes somebody off their feet. */
const CLOSE = 9
/** What a death looks like, by what the rules say about it. */
const causeOf = (e: Happening): Cause => e.v === L.HOW_FRAG || e.v === L.HOW_SEMTEX || e.v === L.HOW_BOMB || e.v === L.BENNY ? 'blast' : e.v === L.HOW_BLOW ? 'blade' : e.nx === 2 ? 'head' : e.v === BREAKER && e.nz < CLOSE ? 'shell' : 'shot'
/** Sideways and up, metres a second. */
const PUSH: Record<Cause, [number, number]> = { shot: [3, 1], head: [2.4, 0.4], blast: [5.5, 4.6], shell: [5.2, 1.5], blade: [1.6, 0] }
const pushed = (cause: Cause, way: V) => { const [far, up] = PUSH[cause]; return way.setY(0).normalize().multiplyScalar(far).setY(up) }

export class News {
  /** Where something last blew up. */
  private burst = new V()
  /** Which of the grenades in the air are theirs. */
  readonly thrown: boolean[] = []
  constructor(private g: Game) {}

  /** `eyes` is whose eyes we look through: their own shots are drawn by the hands, not here. */
  shown(e: Happening, eyes: number) {
    const g = this.g, s = g.sound, fx = g.fx, mine = e.a === eyes, o = mine ? null : g.people.get(e.a), at = new V(e.x, e.y, e.z), foe = g.side(e.a) !== g.team, hush = !!o?.seen?.hush
    // Our own blast at our own feet was shown when we felt it.
    if (e.told && (e.kind === L.E_BLAST || e.kind === L.E_POP || e.kind === L.E_DAZE)) return
    // Our own moves were seen and heard when we made them. Somebody else's, seen through their eyes, are theirs to show.
    if (mine && eyes !== g.me) g.pov.did(e)
    switch (e.kind) {
      case L.E_SHOT: {
        if (mine) break
        const muffled = quiet(o?.seen?.kit ?? 0); if (o) { o.shot = 0; if (!muffled) o.loud = g.time }
        const enemy = o?.seen?.team !== g.team, from = o ? o.man.muzzle(new V()) : at, dir = at.clone().sub(from).normalize()
        fx.shot(from, dir, e.b, false, g.replay.quiet ? 1 : 0, muffled)
        s.shot(e.b, { at: from, foe: enemy, hush: muffled }); g.rounds.fly(true, e.a, e.b, e.v, from, at, new V(e.nx, e.ny, e.nz), enemy, false)
        break
      }
      case L.E_PELLET: if (!mine) g.rounds.fly(false, e.a, e.b, e.v, o ? o.man.muzzle(new V()) : at, at, new V(e.nx, e.ny, e.nz), o?.seen?.team !== g.team, false); break
      case L.E_HIT: this.struck(e, eyes); break
      case L.E_KILL: {
        if (g.trainer?.targets.get(e.b)) break
        // A shot through the head leaves no time for it.
        if (e.nx !== 2) g.people.cry(e.b, 'die', eyes)
        const cause = causeOf(e), from = cause === 'blast' ? this.burst : mine ? g.view.camera.position : o?.man.root.position, push = pushed(cause, at.clone().sub(from ?? at))
        if (e.b === g.me && !g.replay.on) g.eyes.fall(e.a, push, cause, e.a === e.b ? undefined : deedOf(e, g.last?.tick ?? Math.round(g.tick), g.last?.seen.find(x => x.seat === e.a)))
        else { const v = g.people.get(e.b); if (v) g.people.fall(e.b, push, new V(v.seen?.vx, v.seen?.vy, v.seen?.vz), 0, cause) }
        const v = g.people.get(e.b); if (v && !g.replay.on) v.fell = g.last!.tick
        break
      }
      case L.E_JUMP: if (!mine) s.jump({ at, foe, hush }); break
      case L.E_LAND: if (!mine) { s.land(g.people.floor(at), { at, foe, hush, hard: e.v / 100 }); fx.land(at, g.rules.under(at), clamp(e.v / 110)) } break
      case L.E_SLIDE: if (!mine) { s.slide(g.people.floor(at), { with: o?.at ?? at, foe, hush, who: e.a }); g.people.slid(at, o?.seen?.vx ?? 0, o?.seen?.vz ?? 0) } break
      case L.E_CANCEL: if (!mine) { s.cancel({ at, foe, hush, who: e.a, rested: e.v === 2 }); fx.land(at, g.rules.under(at), e.v === 2 ? 0.6 : 0.3) } break
      case L.E_RELOAD: if (!mine) { if (e.v) s.play('shell', { at, foe }); else reloading(s, e.b, at, foe, g.rules.arsenal.of(e.b, o?.seen?.kit)[L.Gun.reload], e.nx > 0) } break
      case L.E_MELEE: if (!mine) { if (o?.seen?.gun === L.BENNY) { s.play('cat_hiss', { at, foe }); fx.claws(at.clone().setY(at.y + 1.3), new V(-Math.sin(o.seen.yaw), 0, -Math.cos(o.seen.yaw)), 1) } else s.play('knifeswing', { at, foe }) } g.people.cry(e.a, 'effort', eyes); break
      case L.E_THROW: this.thrown[e.b] = foe; if (!mine) { s.play(e.v === L.T_SEMTEX ? 'arm' : 'pin', { at, foe }); s.play('throw', { at, foe }) } break
      case L.E_BOUNCE: if (g.things.own.has(e.a)) break; if (e.b === L.T_SEMTEX) s.play('stick', { at, foe: this.thrown[e.a] }); else s.bounce(g.people.floor(at), at, clamp(e.v / 9, 0.15, 1), this.thrown[e.a], e.a === 90, e.b === L.T_STUN || e.b === L.T_SMOKE); break
      case L.E_MEOW: { this.burst.copy(at); if (mine) break; const big = !!e.b; fx.roar(at, big, o?.man.muzzle(new V())); s.meow(at, big, o?.at, foe); const d = at.distanceTo(g.view.camera.position); if (big && d < 7) s.daze((7 - d) / 12); if (d < 12) g.input.shake((1 - d / 12) * (big ? 1 : 0.4), 0.5, big ? 260 : 120); break }
      case L.E_BLAST: { this.burst.copy(at); g.smoke.push({ at: at.clone().setY(at.y + 1), wide: 2, till: g.time + 0.9 }); fx.explosion(at, 1, g.rules.under(at) || undefined); s.blast(at); const d = at.distanceTo(g.view.camera.position); if (d < 9) s.daze((9 - d) / 9); if (d < 14) g.input.shake(1 - d / 14, 0.6, 260); break }
      case L.E_POP: if (e.b === L.T_STUN) { fx.stun(at); s.pop(at) } else if (e.b === L.T_SMOKE) { fx.hiss(at); s.play('smokepop', { at }) } break
      case L.E_DAZE: if (e.b === eyes) { s.stun(e.v / 100); g.view.look.flash = Math.max(g.view.look.flash, 0.2 + e.v / 650); fx.shake = Math.max(fx.shake, 0.35); g.input.shake(0.8, 0.5, 220) } break
      case L.E_STUCK: if (e.told) break; g.things.caught(e.v, e.b, e.x, e.y, e.z); fx.stick(at); s.play('stick', e.b === eyes ? {} : { at, foe }); break
      case L.E_STIM: if (!mine) { fx.stim(at); s.play('stim', { at, foe }) } break
      case L.E_BOOM: this.burst.copy(at); g.smoke.push({ at: at.clone().setY(at.y + 1.5), wide: 4.5, till: g.time + 3.5 }); fx.boom(at, g.rules.under(at) || undefined); s.blast(at, true); s.daze(0.7); g.input.shake(1, 1, 600); break
      case L.E_TOSS: if (!mine) s.play('toss', { at }); break
      case L.E_SPAWN: { if (mine) s.stun(0); const v = g.people.get(e.a); if (v) { v.man.rise(); v.gone = false; v.last.copy(at) } break }
    }
  }
  /** Somebody is hit: the body gives way, and what flies from it. */
  struck(e: Happening, eyes: number) {
    const g = this.g, s = g.sound, fx = g.fx, mine = e.a === eyes, dead = e.ny === 1, head = e.nx === 2, at = new V(e.x, e.y, e.z)
    if (g.trainer?.targets.hit(e, g.self.gun) || (e.told && !dead)) return
    if (e.b === eyes && eyes !== g.me && !dead) g.pov.hit(e)
    const m = g.people.get(e.b), from = mine ? g.view.camera.position : (g.people.get(e.a)?.man.root.position ?? at), dir = at.clone().sub(from).normalize()
    if (mine && eyes !== g.me && e.b !== eyes && !g.people.hush) { g.hud.hit(head, dead); g.calls.tick(head, dead) }
    if (e.b !== eyes) { fx.blood(at, dir, e.v, head, dead); if (!head) fx.vest(at, dir, e.v, dead); s.play(dead && head ? 'gore' : 'flesh', { at }) } else if (dead) fx.blood(at, dir, e.v, head, true)
    if (!dead) g.people.cry(e.b, 'hurt', eyes, clamp(0.55 + e.v / 80, 0.6, 1.2))
    if (m) { m.man.hit(at, dir, clamp(e.v / 40, 0.4, 1.6)); m.man.paint.own.uWet.value = clamp(m.man.paint.own.uWet.value + e.v / 400) }
  }
  /** What the first seconds of every match bring all at once: shots into a wall and into somebody, the pieces of a load, a landing, a can. Gone through behind the loading screen, seen and heard by nobody, for the first time takes the browser several times as long. The effects are cleared afterwards. */
  rehearse() {
    const { g } = this, [a, b] = g.people.rest; if (!a || !b) return
    const { x, y, z } = b.at, at = new V(x, y + 1, z), stone = [L.ON_GROUND, ...Array(g.map.solids.length).keys()].find(v => g.rules.matOf(v, at)) ?? L.ON_NOTHING
    const e = (kind: number, v: number, more: Partial<Happening> = {}): Happening => ({ kind, a: a.seat, b: 0, v, x, y: y + 1, z, nx: 0, ny: 1, nz: 0, ...more })
    for (let i = 0; i < 3; i++) for (const n of [
      e(L.E_SHOT, stone), e(L.E_PELLET, stone), e(L.E_SHOT, L.ON_BODY + b.seat), e(L.E_HIT, 30, { b: b.seat, ny: 0 }), e(L.E_JUMP, 0), e(L.E_LAND, 80), e(L.E_RELOAD, 0), e(L.E_THROW, L.T_FRAG), e(L.E_BOUNCE, 4, { a: 0, b: L.T_FRAG }), e(L.E_POP, 0, { b: L.T_STUN }), e(L.E_POP, 0, { b: L.T_SMOKE }), e(L.E_STIM, 0),
    ]) this.shown(n, g.me)
    this.thrown.length = 0; for (const o of [a, b]) { o.shot = 9; o.loud = -9; o.man.rise() }
  }
  /** Splashes when something passes the surface of the water on its way down. */
  wade(x: number, y0: number, y1: number, z: number, fall: number) {
    const w = this.g.map.water; if (w === undefined || y0 <= w || y1 > w) return
    // Walking into the surf is no dive.
    const at = new V(x, w, z), k = clamp((fall - 1.5) / 7); this.g.fx.wade(at, 0.4 + 0.6 * k); if (k > 0) this.g.sound.play('splash', { at, gain: 0.25 + 0.75 * k }); else this.g.sound.play('wade', { at, gain: 0.7 })
  }
}
