/** Looks out of somebody else's eyes, with their hands, their gun and their colours. */
import { quiet, scoped } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { Hands, type HandsState, type Piece } from '../gfx/hands.ts'
import { core as coreModel, OURS, THEIRS } from '../gfx/things.ts'
import { settings } from '../settings.ts'
import { HandSounds } from '../sound/hands.ts'
import { Feel } from './feel.ts'
import { lit } from './lasers.ts'
import { Magazines } from './magazines.ts'
import type { Other } from './people.ts'
import { clamp, ease, floats, mix, part, turnBy, V } from './util.ts'

const G = L.Gun, P = L.Player, t1 = new V()
export class Pov {
  readonly hands = new Hands(settings.look); private core = coreModel(1); readonly ready: Promise<void>
  /** Whose eyes these are, or -1. */
  seat = -1
  private look = settings.look; private yaw = 0; private pitch = 0; private beat = 0; private flat = 0; private daze = 0; private held = -1; private dry = false; private climb = -1; private feel = new Feel(); private shot = 9; private gun = -1; private worn = ''; private guns: Piece[] = []; private work = 0; private tap = 0; private readout = { ammo: 0, mag: 1, hp: 100, clock: 0, yaw: 0 }; private readonly noise; private readonly mags
  constructor(private g: Game) {
    this.noise = new HandSounds(g.sound); this.mags = new Magazines(g.fx, g.view); this.hands.ball.add(this.core); this.ready = this.hands.carry([[0, 0]], settings.look)
    this.hands.root.visible = false; g.group.add(this.hands.root)
  }
  /** Puts on their gloves and takes their guns before anyone looks. `used` are guns they had back then and may have changed since. */
  dress(o: Other, used: readonly Piece[] = []) {
    const look = o.who?.look ?? settings.look, key = JSON.stringify(look), all: Piece[] = [...used, [o.seen?.gun ?? 0, o.seen?.kit ?? 0], [o.who?.gun ?? 0, o.who?.kit ?? 0], [L.SIDEARM, 0]], guns = [...new Map(all.map(p => [p.join(), p])).values()]
    this.look = look; this.guns = guns
    if (key !== this.worn) { this.worn = key; void this.hands.wear(look) }
    void this.hands.carry(guns, look)
  }
  enter(o: Other, used?: readonly Piece[]) { this.dress(o, used); this.core.userData.light.value = this.g.side(o.seat) === this.g.team ? OURS : THEIRS; this.seat = o.seat; this.yaw = o.yaw; this.pitch = o.man.doing.pitch; this.flat = this.daze = 0; this.held = -1; this.dry = false; this.climb = -1; this.feel.still(); this.shot = o.shot; this.gun = o.man.doing.gun; this.work = 0; this.tap = 0; this.noise.rest(); this.mags.reset(); this.g.view.cut = true }
  /** How much the one we look out of is stunned. */
  get dazed() { return this.seat < 0 ? 0 : this.daze }
  leave() { this.seat = -1; this.work = 0; this.tap = 0; this.hands.root.visible = false }

  frame(dt: number, o: Other) {
    const g = this.g, d = o.man.doing, s = o.seen!, cam = g.view.camera, gun = g.rules.arsenal.of(d.gun, s.kit), speed = Math.hypot(d.forward, d.side)
    // Heard over the wire the head turns in small steps. This takes them out without falling behind the aim.
    const yaw = this.yaw + turnBy(this.yaw, o.yaw) * part(dt, 45), pitch = mix(this.pitch, d.pitch, part(dt, 32)), turnX = turnBy(this.yaw, yaw), turnY = pitch - this.pitch
    this.yaw = yaw; this.pitch = pitch; this.flat += clamp((s.flat ? 1 : 0) - this.flat, -dt / 0.12, dt / 0.05); this.daze = mix(this.daze, s.stunned ? 1 : 0, part(dt, 9))
    const ads = d.ads, feel = this.feel
    if (d.ground && !d.slide) this.beat += dt * speed * 0.72 * Math.PI
    feel.climb(dt, o.at.y, d.ground, s.vy); feel.step(dt, { h: d.h, beat: this.beat, speed, side: d.side, up: s.vy, ground: d.ground, slide: d.slide, ads, sprint: d.sprint, flat: this.flat, stun: this.daze }, g.fx.shake)
    feel.see(cam, o.at.x, o.at.y, o.at.z, yaw, pitch, ads, this.hands.sway.head)
    g.view.setFov(settings.fov + feel.fov, mix(1, gun[G.zoom], ease(ads)))
    // The gun that comes up now was not the one that fired.
    this.shot = d.gun === this.gun ? this.shot + dt : 9; this.gun = d.gun
    const cut = g.last?.match[L.Match.attack] !== s.team, all = g.replay.on ? null : g.last?.everyone?.[o.seat], shown = this.readout
    shown.mag = gun[G.mag]; shown.ammo = all ? all[all[P.slot] ? P.ammo_b : P.ammo_a] : -1; shown.hp = s.hp; shown.yaw = yaw; shown.clock = g.last && g.mode !== L.M_RANGE ? Math.max(0, floats(g.last.match)[L.Match.clock]) : g.time
    this.work = d.work ? Math.min(1, this.work + dt / (cut ? 5 : 4)) : 0
    this.tap = d.work ? this.tap - dt : 0; if (d.work && this.tap <= 0) { this.tap = 0.2 + Math.random() * 0.2; g.sound.play('key') }
    this.held = s.cook ? Math.max(0, this.held) + dt : -1
    this.climb = s.climb ? Math.max(0, this.climb) + dt / 0.4 : -1
    const h: HandsState = { gun: d.gun, kit: s.kit, ads, sprint: d.sprint, flat: 0, stun: this.daze, bob: settings.bob, speed, ground: d.ground, slide: d.slide, carry: d.carry, work: this.work, reload: d.reload, empty: this.dry, melee: d.melee, nade: d.nade, item: s.tac ? (s.stim ? 'stim' : s.other ? 'smoke' : 'stun') : s.other ? 'semtex' : 'frag', cook: this.held, swap: d.swap, shot: this.shot, turnX, turnY, low: d.h < 1.5 ? 1 : 0, up: s.vy, side: d.side, ahead: d.forward, beat: this.beat, mantle: Math.min(1, this.climb), team: s.team, cut, readout: shown }
    this.hands.legs(o.man.worn)
    // What is on their second gun shows when they take it.
    if (s.alive && !this.guns.some(p => p[0] === s.gun && p[1] === s.kit)) this.dress(o, this.guns.filter(p => p[0] !== L.SIDEARM).slice(0, 2))
    const dark = scoped(d.gun, s.kit) && ads > 0.9
    this.hands.update(dt, h, this.look, cam); this.noise.frame(dt, h); this.mags.frame(this.hands, h, t1.set(s.vx, s.vy, s.vz), dark)
    g.eyes.scoped = dark; g.eyes.lens(ads)
    // Until their gun is here there is nothing to hold.
    g.view.handsOn = this.hands.root.visible = s.alive && !dark && !!this.hands.gun; g.fx.hold(g.view.handsOn ? this.hands.gun : null); if (g.view.handsOn && d.gun === L.BENNY && this.shot > 0.15) g.fx.gather(ads, dt); if (g.view.handsOn && lit(s.kit, s)) g.people.lasers.own(o.seat, s.team)
  }
  /** A picture through somebody's eyes behind the loading screen, with the gun that is here already. */
  rehearse(o: Other) { const { guns } = this, d = o.man.doing, id = d.gun; this.guns = [[o.seen!.gun, o.seen!.kit]]; d.gun = 0; this.seat = o.seat; try { this.frame(1 / 60, o) } finally { d.gun = id; this.guns = guns } }
  /** Somebody hit the one we look out of. */
  hit(e: Happening) {
    const by = this.g.people.get(e.a)?.at, o = this.g.people.get(this.seat); if (!o) return
    const side = by && e.a !== e.b ? Math.sin(Math.atan2(o.at.x - by.x, o.at.z - by.z) - this.yaw) : 0, k = clamp(e.v / 60, 0.15, 0.8)
    this.feel.struck(side, k); this.hands.struck(side, k)
  }
  /** What they do themselves, as they saw and heard it. */
  did(e: Happening) {
    const g = this.g, s = g.sound, at = new V(e.x, e.y, e.z), o = g.people.get(e.a)
    switch (e.kind) {
      case L.E_SHOT: {
        const from = this.hands.muzzle(new V(), g.view.camera, g.view.near), dir = at.clone().sub(from).normalize(), ads = o?.man.doing.ads ?? 0
        this.shot = 0; if (o) o.shot = 0
        this.hands.fired(ads, g.rules.arsenal.of(e.b, o?.seen?.kit ?? 0)); g.fx.shot(from, dir, e.b, true, ads, quiet(o?.seen?.kit ?? 0))
        s.shot(e.b, { hush: quiet(o?.seen?.kit ?? 0) }); g.rounds.fly(true, e.a, e.b, e.v, from, at, new V(e.nx, e.ny, e.nz), false, true)
        break
      }
      case L.E_MEOW: { const big = !!e.b; g.fx.roar(at, big, this.hands.muzzle(new V(), g.view.camera, g.view.near), true); s.meow(at, big); break }
      case L.E_PELLET: g.rounds.fly(false, e.a, e.b, e.v, this.hands.muzzle(new V(), g.view.camera, g.view.near), at, new V(e.nx, e.ny, e.nz), false, true); break
      case L.E_RELOAD: if (!e.v) this.dry = e.nx > 0; break
      case L.E_SWAP: s.play('swap'); break
      case L.E_DRY: s.play('dry'); break
      case L.E_JUMP: s.jump({ hush: o?.seen?.hush }); this.hands.hop(); this.feel.hop(); break
      case L.E_LAND: s.land(g.people.floor(at), { hard: e.v / 110, hush: o?.seen?.hush }); this.hands.landed(e.v / 10); this.feel.landed(e.v / 10); break
      case L.E_SLIDE: s.slide(g.people.floor(at), { hush: o?.seen?.hush }); this.hands.slid(settings.bob); this.feel.slid(o?.man.doing.side ?? 0); g.people.slid(at, o?.seen?.vx ?? 0, o?.seen?.vz ?? 0); break
      case L.E_CANCEL: s.cancel({ hush: o?.seen?.hush, rested: e.v === 2 }); if (e.v !== 2) { this.hands.cancelled(settings.bob); this.feel.cancelled() } g.fx.land(at, g.rules.under(at), e.v === 2 ? 0.6 : 0.3); break
    }
  }
}
