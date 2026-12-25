/** What happens, turned into sight and sound when the picture gets there. What is said about it is in calls.ts. */
import { quiet } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OURS, THEIRS } from '../gfx/things.ts'
import { reloading } from '../sound/hands.ts'
import { BREAKER, clamp, V } from './util.ts'

const UP = new V(0, 1, 0)

export class News {
  /** Where something last blew up. */
  private burst = new V()
  /** Which of the grenades in the air are theirs. */
  readonly thrown: boolean[] = []
  constructor(private g: Game) {}
  private colour(seat: number) { return this.g.people.get(seat)?.seen?.team === this.g.team ? OURS : THEIRS }

  /** `eyes` is whose eyes we look through: their own shots are drawn by the hands, not here. */
  shown(e: Happening, eyes: number) {
    const g = this.g, s = g.sound, fx = g.fx, mine = e.a === eyes, o = mine ? null : g.people.get(e.a), at = new V(e.x, e.y, e.z), foe = g.side(e.a) !== g.team
    // Our own moves were seen and heard when we made them. Somebody else's, seen through their eyes, are theirs to show.
    if (mine && eyes !== g.me) g.pov.did(e)
    switch (e.kind) {
      case L.E_SHOT: {
        if (mine) break
        if (o) { o.shot = 0; if (!quiet(o.seen?.kit ?? 0)) o.loud = g.time }
        const enemy = o?.seen?.team !== g.team, from = o ? o.man.muzzle(new V()) : at, dir = at.clone().sub(from).normalize()
        fx.shot(from, dir, e.b, false, g.replay.quiet ? 1 : 0); if (!g.replay.quiet) fx.tracer(from, at, e.b, enemy)
        s.shot(e.b, { at: from, foe: enemy })
        this.landed(e.v, at, new V(e.nx, e.ny, e.nz), dir, e.b)
        const eye = g.view.camera.position, k = clamp(eye.clone().sub(from).dot(dir), 0, from.distanceTo(at)), near = from.clone().addScaledVector(dir, k)
        if (k > 2 && enemy) { const d = near.distanceTo(eye); s.bullet(near, d); if (d < 1.8) fx.whip(near, dir) }
        break
      }
      case L.E_PELLET: if (!mine) { const from = o ? o.man.muzzle(new V()) : at; fx.tracer(from, at, BREAKER, o?.seen?.team !== g.team); this.landed(e.v, at, new V(e.nx, e.ny, e.nz), at.clone().sub(from).normalize(), BREAKER, false) } break
      case L.E_HIT: this.struck(e, eyes); break
      case L.E_KILL: {
        if (g.trainer?.targets.get(e.b)) break
        // A shot through the head leaves no time for it.
        if (e.nx !== 2) g.people.cry(e.b, 'die', eyes)
        const loud = e.v === 21 || e.v === 22, from = loud ? this.burst : mine ? g.view.camera.position : o?.man.root.position, push = at.clone().sub(from ?? at).setY(0).normalize().multiplyScalar(loud ? 6 : e.v === 2 ? 5 : 3); push.y = loud ? 4 : 1
        if (e.b !== eyes) fx.kill(at.clone().setY(at.y + 1.15), push.clone().normalize(), this.colour(e.b), mine)
        if (e.b === g.me && !g.replay.on) g.eyes.fall(e.a, push, e.a === e.b ? undefined : { kind: 'kill', tick: g.last?.tick ?? Math.round(g.tick), by: e.a, to: e.b, how: e.v, head: e.nx === 2, far: e.nz, at: [e.x, e.y, e.z], hp: g.last?.seen.find(x => x.seat === e.a)?.hp })
        else { const v = g.people.get(e.b); if (v) g.people.fall(e.b, push, new V(v.seen?.vx, v.seen?.vy, v.seen?.vz), 0) }
        const v = g.people.get(e.b); if (v && !g.replay.on) v.fell = g.last!.tick
        break
      }
      case L.E_JUMP: if (!mine) s.play('jump', { at, foe }); break
      case L.E_BOOST: if (!mine) { s.play('jeton', { at, foe }); fx.boost(at, this.colour(e.a)) } break
      case L.E_LAND: if (!mine) { s.land(g.people.floor(at), { at, foe, hard: e.v / 100 }); fx.land(at, g.rules.under(at), clamp(e.v / 110)) } break
      case L.E_SLIDE: if (!mine) { s.slide(g.people.floor(at), { at, foe }); fx.land(at, g.rules.under(at), 0.5) } break
      case L.E_RELOAD: if (!mine) { if (e.v) s.play('shell', { at, foe }); else reloading(s, e.b, at, foe, g.rules.arsenal.of(e.b, o?.seen?.kit)[L.Gun.reload]) } break
      case L.E_MELEE: if (!mine) s.play('knifeswing', { at, foe }); g.people.cry(e.a, 'effort', eyes); break
      case L.E_THROW: this.thrown[e.b] = foe; if (!mine) { s.play('pin', { at, foe }); s.play('throw', { at, foe }) } break
      case L.E_BOUNCE: if (!g.things.own.has(e.a)) s.bounce(g.people.floor(at), at, clamp(e.v / 9, 0.15, 1), this.thrown[e.a], e.a === 90); break
      case L.E_BLAST: { this.burst.copy(at); g.smoke.push({ at: at.clone().setY(at.y + 1), wide: 2, till: g.time + 2 }); fx.explosion(at, 1, g.rules.under(at) || undefined); s.blast(at); const d = at.distanceTo(g.view.camera.position); if (d < 9) s.daze((9 - d) / 9); if (d < 14) g.input.shake(1 - d / 14, 0.6, 260); break }
      case L.E_BOOM: this.burst.copy(at); g.smoke.push({ at: at.clone().setY(at.y + 1.5), wide: 4.5, till: g.time + 3.5 }); fx.boom(at, g.rules.under(at) || undefined); s.blast(at, true); s.daze(0.7); g.input.shake(1, 1, 600); break
      case L.E_ZIP: if (!mine) s.play(e.v ? 'zipon' : 'zipoff', { at, foe }); break
      case L.E_TOSS: s.play('toss', { at }); break
      case L.E_SPAWN: { const v = g.people.get(e.a); if (v) { v.man.rise(); v.gone = false; v.last.copy(at) } break }
    }
  }
  /** Somebody is hit: the body gives way, and what flies from it. */
  struck(e: Happening, eyes: number) {
    const g = this.g, s = g.sound, fx = g.fx, mine = e.a === eyes, dead = e.ny === 1, head = e.nx === 2, at = new V(e.x, e.y, e.z)
    if (g.trainer?.targets.hit(e, g.self.gun) || (e.told && !dead)) return
    const m = g.people.get(e.b), from = mine ? g.view.camera.position : (g.people.get(e.a)?.man.root.position ?? at), dir = at.clone().sub(from).normalize()
    if (mine && eyes !== g.me && e.b !== eyes) { g.hud.hit(head, dead); g.calls.tick(head, dead) }
    if (e.b !== eyes) { fx.blood(at, dir, e.v, head, dead); if (!head) fx.armour(at, dir, this.colour(e.b), e.v, dead); s.play(dead && head ? 'gore' : 'flesh', { at }) } else if (dead) fx.blood(at, dir, e.v, head, true)
    if (!dead) g.people.cry(e.b, 'hurt', eyes, clamp(0.55 + e.v / 80, 0.6, 1.2))
    if (m) { m.man.hit(at, dir, clamp(e.v / 40, 0.4, 1.6)); m.man.paint.own.uWet.value = clamp(m.man.paint.own.uWet.value + e.v / 400) }
  }
  /** A bullet meets something solid. `v` is what the rules say it hit, `way` how it flew. */
  landed(v: number, at: V, n: V, way: V, gun: number, loud = true) {
    const mat = this.g.rules.matOf(v, at), s = this.g.sound
    if (!mat || n.lengthSq() < 0.5) return
    const w = this.g.map.water
    // What lies under water is not hit: the round breaks the surface on its way there.
    if (w !== undefined && at.y < w - 0.02 && way.y < 0) { const top = at.clone().addScaledVector(way, (w - at.y) / way.y); this.g.fx.impact(top, UP, 'water', way, gun); if (loud) s.wall('water', top); return }
    this.g.fx.impact(at, n, mat, way, gun, this.g.rules.tintOf(v))
    if (!loud) return
    s.wall(mat, at)
  }
  /** Splashes when something passes the surface of the water on its way down. */
  wade(x: number, y0: number, y1: number, z: number, fall: number) {
    const w = this.g.map.water; if (w === undefined || y0 <= w || y1 > w) return
    // Walking into the surf is no dive.
    const at = new V(x, w, z), k = clamp((fall - 1.5) / 7); this.g.fx.wade(at, 0.4 + 0.6 * k); if (k > 0) this.g.sound.play('splash', { at, gain: 0.25 + 0.75 * k }); else this.g.sound.play('wade', { at, gain: 0.7 })
  }
}
