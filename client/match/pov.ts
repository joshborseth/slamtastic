/** Looks out of somebody else's eyes, with their hands, their gun and their colours. */
import { quiet, scoped } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { Hands, type HandsState, type Piece } from '../gfx/hands.ts'
import { ropeFrom } from '../gfx/hands/ride.ts'
import { core as coreModel, grenade, OURS, THEIRS } from '../gfx/things.ts'
import { settings } from '../settings.ts'
import { HandSounds } from '../sound/hands.ts'
import { Feel } from './feel.ts'
import { lit } from './lasers.ts'
import type { Other } from './people.ts'
import { BREAKER, ease, mix, part, turnBy, V } from './util.ts'

const G = L.Gun, EYE = 0.14
export class Pov {
  readonly hands = new Hands(settings.look); private core = coreModel(1); readonly ready: Promise<void>
  /** Whose eyes these are, or -1. */
  seat = -1
  private look = settings.look; private yaw = 0; private pitch = 0; private stairs = 0; private lastY = 0; private beat = 0; private feel = new Feel(); private bolt = -1; private worn = ''; private h = 1.8; private work = 0; private tap = 0; private readonly noise
  constructor(private g: Game) {
    this.noise = new HandSounds(g.sound); this.hands.ball.add(this.core); this.hands.nade.add(grenade(1)); this.ready = this.hands.carry([[0, 0]], settings.look)
    this.hands.root.visible = false; g.group.add(this.hands.root)
  }
  /** Puts on their gloves and takes their guns before anyone looks. `used` are guns they had back then and may have changed since. */
  dress(o: Other, used: readonly Piece[] = []) {
    const look = o.who?.look ?? settings.look, key = JSON.stringify(look), all: Piece[] = [...used, [o.seen?.gun ?? 0, o.seen?.kit ?? 0], [o.who?.gun ?? 0, o.who?.kit ?? 0], [L.SIDEARM, 0]], guns = [...new Map(all.map(p => [p.join(), p])).values()]
    this.look = look
    if (key !== this.worn) { this.worn = key; void this.hands.wear(look) }
    void this.hands.carry(guns, look)
  }
  enter(o: Other, used?: readonly Piece[]) { this.dress(o, used); this.core.userData.light.value = this.g.side(o.seat) === this.g.team ? OURS : THEIRS; this.seat = o.seat; this.yaw = o.yaw; this.pitch = o.man.doing.pitch; this.stairs = 0; this.lastY = o.at.y; this.feel.still(); this.bolt = -1; this.work = 0; this.tap = 0; this.h = o.man.doing.h; this.noise.rest(); this.g.view.cut = true }
  leave() { this.seat = -1; this.work = 0; this.tap = 0; this.hands.root.visible = false }

  frame(dt: number, o: Other) {
    const g = this.g, d = o.man.doing, s = o.seen!, cam = g.view.camera, gun = g.rules.arsenal.of(d.gun, s.kit), speed = Math.hypot(d.forward, d.side)
    const rise = o.at.y - this.lastY; if (d.ground && Math.abs(rise) > 0.05 && Math.abs(rise) < 0.6) this.stairs -= rise
    this.stairs *= Math.exp(-dt * 14); this.lastY = o.at.y
    // Heard over the wire the head turns in small steps. This takes them out without falling behind the aim.
    const yaw = this.yaw + turnBy(this.yaw, o.yaw) * part(dt, 45), pitch = mix(this.pitch, d.pitch, part(dt, 32)), turnX = turnBy(this.yaw, yaw), turnY = pitch - this.pitch
    this.yaw = yaw; this.pitch = pitch; this.h = mix(this.h, d.h, part(dt, 30))
    const ads = d.ads, feel = this.feel, zip = (d.zip ?? 0) > 0, rope = zip ? g.map.zips?.[s.zip - 1] : undefined
    if ((d.ground || d.wall) && !d.slide) this.beat += dt * speed * 0.72 * Math.PI
    feel.step(dt, { beat: this.beat, speed, side: d.side, up: s.vy, ground: d.ground, wall: d.wall, slide: d.slide, jet: d.jet, zip, ads, sprint: d.sprint }, g.fx.shake)
    cam.position.set(o.at.x, o.at.y + this.h - EYE + this.stairs + feel.y, o.at.z); cam.rotation.set(pitch + feel.pitch, yaw + feel.yaw, feel.roll, 'YXZ')
    g.view.setFov(settings.fov + feel.fov, mix(1, gun[G.zoom], ease(ads)))
    if (this.bolt >= 0) { this.bolt += dt / 1.05; if (this.bolt > 1) this.bolt = -1 }
    const cut = g.last?.match[L.Match.attack] !== s.team
    this.work = d.work ? Math.min(1, this.work + dt / (cut ? 5 : 4)) : 0
    this.tap = d.work ? this.tap - dt : 0; if (d.work && this.tap <= 0) { this.tap = 0.2 + Math.random() * 0.2; g.sound.play('key') }
    const h: HandsState = { gun: d.gun, kit: s.kit, ads, sprint: d.sprint, speed, ground: d.ground, slide: d.slide, wall: d.wall, jet: d.jet, carry: d.carry, work: this.work, reload: d.reload, empty: false, melee: d.melee, nade: d.nade, swap: d.swap, shot: o.shot, bolt: this.bolt, turnX, turnY, low: d.h < 1.5 ? 1 : 0, up: s.vy, side: d.side, ahead: d.forward, beat: this.beat, zip: zip ? 1 : 0, ...(rope ? ropeFrom(rope, false, cam) : null), team: s.team, cut }
    this.hands.update(dt, h, this.look, cam); this.noise.frame(dt, h)
    const dark = scoped(d.gun, s.kit) && ads > 0.9
    g.eyes.scoped = dark; g.eyes.lens(ads)
    // Until their gun is here there is nothing to hold.
    g.view.handsOn = this.hands.root.visible = s.alive && !dark && !!this.hands.gun; g.fx.hold(g.view.handsOn ? this.hands.gun : null); if (g.view.handsOn && lit(s.kit, s)) g.people.lasers.own(o.seat, s.team)
  }
  /** What they do themselves, as they saw and heard it. */
  did(e: Happening) {
    const g = this.g, s = g.sound, at = new V(e.x, e.y, e.z), o = g.people.get(e.a)
    switch (e.kind) {
      case L.E_SHOT: {
        const from = this.hands.muzzle(new V(), g.view.camera, g.view.near), dir = at.clone().sub(from).normalize(), ads = o?.man.doing.ads ?? 0
        if (o) o.shot = 0
        this.hands.fired(ads); g.fx.shot(from, dir, e.b, true, ads, quiet(o?.seen?.kit ?? 0)); g.fx.tracer(from, at, e.b, false, true)
        s.shot(e.b, { hush: quiet(o?.seen?.kit ?? 0) }); g.news.landed(e.v, at, new V(e.nx, e.ny, e.nz), dir, e.b); if (e.b === 2) this.bolt = 0
        break
      }
      case L.E_PELLET: { const from = this.hands.muzzle(new V(), g.view.camera, g.view.near); g.fx.tracer(from, at, BREAKER, false, true); g.news.landed(e.v, at, new V(e.nx, e.ny, e.nz), at.clone().sub(from).normalize(), BREAKER, false); break }
      case L.E_JUMP: s.play('jump'); this.hands.hop(); this.feel.hop(); break
      case L.E_BOOST: s.play('jeton'); break
      case L.E_LAND: s.land(g.people.floor(at), { hard: e.v / 110 }); this.hands.landed(e.v / 10); this.feel.landed(e.v / 10); break
      case L.E_SLIDE: s.slide(g.people.floor(at)); break
    }
  }
}
