/** Where the picture is taken from: our own eyes, or somewhere better when we are down or it is over. Also moves the hands and our shadow. */
import { scoped } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { Hands, LENS, type HandsState } from '../gfx/hands.ts'
import { ropeFrom } from '../gfx/hands/ride.ts'
import { Soldier } from '../gfx/soldier.ts'
import { core as coreModel, grenade, OURS } from '../gfx/things.ts'
import type { Look, Paint } from '../../shared/look.ts'
import { settings } from '../settings.ts'
import { HandSounds } from '../sound/hands.ts'
import { Down } from './down.ts'
import { Feel } from './feel.ts'
import { lit } from './lasers.ts'
import { Magazines } from './magazines.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, floats, mix, part, spotOf, turnBy, V } from './util.ts'

const P = L.Player, G = L.Gun, EYE = 0.14, t1 = new V(), t2 = new V()
export class Eyes {
  readonly hands: Hands; readonly ghost: Soldier; readonly feel = new Feel()
  /** Our guns are here. */
  readonly ready: Promise<void>
  /** Looking through the scope, where there is no gun to see. */
  scoped = false
  /** Where in the picture our shots go, and which way that is. The head nods and trembles, the gun does not follow it. */
  readonly aim = { x: 0, y: 0 }; readonly way = new V(0, 0, -1)
  /** While we are down: how long, who did it and what there is to show of it. */
  dead: Down | null = null
  private stairs = 0; private lastY = 0; private lastYaw = 0; private lastPitch = 0; private steps = 0; private hurt = 0; private orbit = 0; private limbo = 0
  /** Our look, with the camouflage of every gun we have. */
  private wears: Look & Paint = settings.look
  private armed: (number | string)[] = []; private readout = { ammo: 0, mag: 1, hp: 100, clock: 0, yaw: 0 }
  private flame; private rail; private air; private noise; private mags; private jet = false; private dry = false; private through = -1; private beat = 0; private puff = 0; private life = 0; private mends = false; private tap = 0

  constructor(private g: Game) {
    this.hands = new Hands(settings.look); const held = coreModel(1); held.userData.light.value = OURS; this.hands.ball.add(held); this.hands.nade.add(grenade(1)); this.ready = this.arm()
    this.ghost = new Soldier(settings.look, true); this.flame = g.sound.hum('jet'); this.rail = g.sound.hum('zip'); this.air = g.sound.hum('whizair'); this.noise = new HandSounds(g.sound); this.mags = new Magazines(g.fx)
    g.group.add(this.hands.root, this.ghost.root)
  }
  /** The player changed how they look or what they carry. */
  redress() { void this.hands.wear(settings.look); void this.arm(); void this.ghost.wear(settings.look) }
  /** Brings our gun, the one for the next life and the pistol. The rest would only fill the graphics card. */
  private arm() { const l = settings.look, u = this.g.rules.own.u; this.armed = [u[P.main], u[P.kit], settings.gun, settings.kit, l.gunCamo, l.gun, l.sideCamo]; this.wears = { ...l, camos: [...settings.camos] }; return this.hands.carry([[u[P.main], u[P.kit]], [settings.gun, settings.kit], [L.SIDEARM, 0]], this.wears) }
  back() { const f = this.g.rules.own.f; this.dead = null; this.limbo = 0; this.g.input.face(f[P.yaw], 0); this.lastYaw = this.g.input.yaw; this.lastPitch = 0; this.stairs = 0; this.lastY = f[P.y]; this.feel.still(); const flourish = this.g.last?.match[L.Match.phase] === 0; this.hands.begin(flourish); this.noise.begin(flourish) }
  /** We were hit from `yaw`, where 0 is straight ahead. */
  hit(much: number, yaw = 0) { this.hurt = Math.min(1, this.hurt + much / 90); const k = clamp(much / 60, 0.15, 0.8); this.feel.struck(Math.sin(yaw), k); this.hands.struck(Math.sin(yaw), k) }
  /** We took somebody down. */
  punch(k = 1) { this.feel.punch(k) }
  landed(speed: number) { this.hands.landed(speed); this.feel.landed(speed) }
  hop() { this.hands.hop(); this.feel.hop() }
  /** We went down: our body falls where our shadow stood, and the camera lets go of it. */
  fall(by: number, push: V, deed?: Deed) {
    const g = this.g, f = g.rules.own.f, o = g.people.get(g.me), moving = new V(f[P.vx], f[P.vy], f[P.vz])
    this.dead = new Down(g, g.view.camera.position.clone(), by, moving, push, deed); const killer = deed && g.people.get(by); if (killer) g.pov.dress(killer)
    g.sound.play('down'); if (!o) return
    Object.assign(o.man.doing, this.ghost.doing); o.man.root.position.copy(this.ghost.root.position); o.man.root.rotation.copy(this.ghost.root.rotation)
    void o.man.arm(g.self.gun, o.who?.look, g.self.kit); o.man.update(0.016, g.view.camera.position); g.people.fall(g.me, push, moving, 0.7)
  }

  frame(dt: number) {
    const g = this.g, self = g.self, o = g.rules.own, f = o.f, u = o.u, cam = g.view.camera, inp = g.input, gun = self.stats, alive = self.alive, over = g.over && g.director.away
    self.soft.multiplyScalar(Math.exp(-dt * 13))
    const x = self.at(P.x) + self.soft.x, y = self.at(P.y) + self.soft.y, z = self.at(P.z) + self.soft.z, h = self.at(P.height), ads = self.at(P.ads), sprint = self.at(P.sprint), speed = Math.hypot(f[P.vx], f[P.vz]), ground = !!u[P.ground], wall = u[P.wall], slide = f[P.slide_t] > 0, jet = !!u[P.jet], zip = u[P.zip] > 0, sin = Math.sin(inp.yaw), cos = Math.cos(inp.yaw), side = f[P.vx] * cos - f[P.vz] * sin, ahead = -f[P.vx] * sin - f[P.vz] * cos, beat = this.ghost.rig.beat
    // Steps and curbs are climbed at once by the rules, and smoothly by the eye.
    const rise = y - this.lastY; if (ground && Math.abs(rise) > 0.05 && Math.abs(rise) < 0.6 && Math.abs(rise) > Math.abs(f[P.vy]) * dt * 2) this.stairs -= rise
    if (alive) g.news.wade(x, this.lastY, y, z, -f[P.vy])
    this.stairs *= Math.exp(-dt * 14); this.lastY = y
    if (alive && !over) {
      const feel = this.feel, head = this.hands.sway.head, near = 1 - ads * 0.7
      feel.step(dt, { beat, speed, side, up: f[P.vy], ground, wall, slide, jet, zip, ads, sprint }, g.fx.shake)
      cam.position.set(x, y + h - EYE + this.stairs + feel.y + head.y * settings.bob, z)
      cam.rotation.set(inp.pitch + self.at(P.kick_p) + feel.pitch + head.pitch * settings.bob * (1 - ads), inp.yaw + self.at(P.kick_y) + feel.yaw, feel.roll + head.roll * settings.bob * near, 'YXZ')
      g.view.setFov(settings.fov + feel.fov, mix(1, gun[G.zoom], ease(ads))); spotOf(cam, inp.pitch + self.at(P.kick_p), inp.yaw + self.at(P.kick_y), this.way, this.aim)
      this.lens(ads)
    } else if (over && !alive) this.gone(dt)
    else if (over && g.director.done) {
      // The place goes by from above while the numbers come in.
      this.orbit += dt * 0.05
      cam.position.set(Math.cos(this.orbit) * 24, 13, Math.sin(this.orbit) * 17); cam.lookAt(0, 1, 0); g.view.setFov(80)
    } else if (!over) { if (this.dead || (this.limbo += dt) > 0.4) this.gone(dt) }

    // Hands.
    const reload = f[P.reload_t] > 0 ? 1 - self.at(P.reload_t) / gun[G.reload] : -1, sniper = scoped(self.gun, self.kit)
    const prog = (i: number, whole: number) => (f[i] > 0 ? clamp(1 - self.at(i) / whole) : -1)
    // The rounds count before the move is over: it goes on as it began.
    if (this.through < 0 || reload < this.through) this.dry = self.ammo === 0
    this.through = reload
    const s: HandsState = { gun: self.gun, kit: self.kit, ads, sprint, speed, ground, slide, wall, jet, carry: !!u[P.carry], work: f[P.work], reload, empty: this.dry, melee: prog(P.melee_t, 0.62), nade: prog(P.nade_t, L.THROW), cook: f[P.cook] > 0 && f[P.nade_t] <= 0 ? L.FUSE - f[P.cook] : -1, swap: prog(P.swap_t, gun[G.raise]), shot: self.shot, bolt: self.bolt, turnX: turnBy(this.lastYaw, inp.yaw), turnY: inp.pitch - this.lastPitch, low: h < 1.5 ? 1 : 0, up: f[P.vy], side, ahead, beat, wet: clamp(f[P.wet] / 1.2), mantle: prog(P.mantle_t, 0.4), zip: zip ? 1 : 0, ...(zip && g.map.zips?.[u[P.zip] - 1] ? ropeFrom(g.map.zips[u[P.zip] - 1], f[P.zip_v] < 0, cam) : null), cut: g.last?.match[L.Match.attack] !== g.team, team: g.team, readout: this.readout }
    this.lastYaw = inp.yaw; this.lastPitch = inp.pitch
    const shown = this.readout; shown.ammo = self.ammo; shown.mag = gun[G.mag]; shown.hp = f[P.hp]; shown.yaw = inp.yaw; shown.clock = g.last && g.mode !== L.M_RANGE ? Math.max(0, floats(g.last.match)[L.Match.clock]) : g.time
    const a = this.armed, l = settings.look; if (a[0] !== u[P.main] || a[1] !== u[P.kit] || a[2] !== settings.gun || a[3] !== settings.kit || a[4] !== l.gunCamo || a[5] !== l.gun || a[6] !== l.sideCamo) void this.arm()
    if (inp.peeked()) { const what = this.hands.inspect(); if (what) { g.sound.play(what === 'gun' ? 'inspect' : 'knifespin'); g.hud.hints.did('inspect') } }
    this.hands.update(dt, s, this.wears, cam); if (alive && !over) { this.noise.frame(dt, s, this.hands.over); this.mags.frame(this.hands.gun, s, cam, g.view.near, t1.set(f[P.vx], f[P.vy], f[P.vz])) }
    this.scoped = sniper && ads > 0.9 && alive && !over
    g.view.handsOn = this.hands.root.visible = alive && !over && !this.scoped && !!this.hands.gun; g.fx.hold(g.view.handsOn ? this.hands.gun : null); if (g.view.handsOn && lit(self.kit, s)) g.people.lasers.own(g.me, g.team, this.way)

    // Our own shadow.
    const m = this.ghost, d = m.doing; m.root.visible = alive && !over
    m.root.position.set(x, y, z); m.root.rotation.y = inp.yaw
    d.forward = ahead; d.side = side; d.up = f[P.vy]; d.h = h; d.pitch = inp.pitch; d.ground = ground; d.wall = wall; d.slide = slide; d.ads = ads; d.sprint = sprint
    d.reload = reload; d.melee = s.melee; d.nade = s.nade; d.swap = s.swap; d.jet = jet; d.carry = s.carry; d.work = f[P.work] > 0; d.gun = self.gun; d.shot = self.shot; d.zip = zip ? 1 : 0
    if (m.gun?.id !== self.gun || m.kit !== self.kit) void m.arm(self.gun, undefined, self.kit)
    m.update(dt, cam.position)
    if (m.rig.steps !== this.steps) { this.steps = m.rig.steps; if (alive && (ground || wall) && !slide && !over && h > 1.5) g.people.step(m.root.position, speed) }
    if (this.jet && !jet) g.sound.play('jetoff')
    this.jet = jet && alive; this.flame.set(this.jet ? 1 : 0); this.rail.set(alive && zip ? 1 : 0, undefined, 0.8 + Math.abs(f[P.zip_v]) / 45); this.air.set(alive ? clamp((Math.hypot(speed, f[P.vy]) - 9) / 12) : 0)
    if (jet && alive) for (const i of [-1, 1]) g.fx.thrust(t1.set(x + sin * 0.35 + cos * 0.13 * i, y + 0.75, z + cos * 0.35 - sin * 0.13 * i), t2.set(sin * 0.3, -1, cos * 0.3).normalize(), OURS, dt, true)
    if (alive && !over) {
      g.people.stir({ vx: f[P.vx], vy: f[P.vy], vz: f[P.vz], slide, wall, zip: u[P.zip], h }, m.root.position, sin, cos, dt)
      const fast = t1.set(f[P.vx], f[P.vy], f[P.vz]).length(); if (fast > 8.5) g.fx.rush(t1, clamp((fast - 8.5) / 6) * settings.bob, dt)
    }
    if (alive && !over) { if (jet) inp.shake(0.05, 0.16, 60, 0); else if (zip) inp.shake(0.1, 0.08, 60, 0) }
    this.mood(dt, alive, over, ads)
  }
  /** What pain and death do to the picture. */
  private mood(dt: number, alive: boolean, over: boolean, ads: number) {
    const g = this.g, look = g.view.look, hp = alive ? g.rules.own.f[P.hp] : 0
    this.beat -= dt; if (alive && hp < 40 && this.beat < 0) { this.beat = 0.55 + hp / 90; g.sound.play('heart', { gain: 1.3 - hp / 50 }) }
    this.puff -= dt; if (alive && hp < 40 && this.puff < 0) { this.puff = 1.7 + hp / 50; g.sound.play('breath') }
    // The moment it gets better is a breath and a picture that clears, so nobody has to look at the number.
    if (hp > this.life && this.life > 0 && hp < 92) { if (!this.mends) { g.sound.play('breath', { gain: 1.5, rate: 0.82 }); this.puff = 2.4 } this.mends = true } else if (hp < this.life || hp >= 100) this.mends = false
    this.life = hp
    const work = alive && g.rules.own.f[P.work] > 0; this.tap = work ? this.tap - dt : 0; if (work && this.tap <= 0) { this.tap = 0.2 + Math.random() * 0.2; g.sound.play('key') }
    this.hurt *= Math.exp(-dt * 3.2)
    look.hurt = mix(look.hurt, alive ? clamp((78 - hp) / 78) * (this.mends ? 0.45 : 0.85) + this.hurt * 0.4 : over || (this.dead?.time ?? 0) > 2.6 && g.mode === L.M_FUSE ? 0 : 0.35, part(dt, 10)); look.exposure = g.map.exposure
    look.dying = mix(look.dying, alive ? clamp((34 - hp) / 30) : 0, part(dt, 6)); look.gone = mix(look.gone, alive || over ? 0 : 1, part(dt, alive ? 12 : 2.5)); look.aim = alive && !over ? ads : 0
    look.blur = mix(look.blur, over && g.director.done ? 1 : 0, part(dt, 4)); look.dark = mix(look.dark, 0, part(dt, 5)); look.flash = mix(look.flash, 0, part(dt, 12)); look.slow = mix(look.slow, 0, part(dt, 10)); look.cine = mix(look.cine, 0, part(dt, 10)); look.focus = 0
  }
  /** The longer lens for what we hold. */
  lens(ads: number) { const n = this.g.view.near, up = mix(LENS[0], LENS[1], ads); if (Math.abs(n.fov - up) > 0.05) { n.fov = up; n.updateProjectionMatrix() } }
  /** Spent brass, thrown out where the gun seems to be. */
  eject(id: number) {
    const cam = this.g.view.camera, near = this.g.view.near, k = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((near.fov * Math.PI) / 360)
    if (!this.hands.gun || this.scoped) return
    const at = this.hands.spot('eject', new V()).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); at.x *= k; at.y *= k
    this.g.fx.shell(at.applyQuaternion(cam.quaternion).add(cam.position), t2.set(1, 0.35, 0.1).applyQuaternion(cam.quaternion), id, t1.set(this.g.rules.own.f[P.vx], 0, this.g.rules.own.f[P.vz]))
  }
  private gone(dt: number) { this.dead ??= new Down(this.g, this.g.view.camera.position.clone(), -1, new V(), new V()); this.dead.frame(dt) }
  /** Somebody else has the picture: our hands and our shadow are put away, and what we felt fades. */
  rest(dt: number) {
    const look = this.g.view.look, k = part(dt, 8)
    this.hands.root.visible = this.ghost.root.visible = false; this.hush(); if (this.dead) this.dead.time += dt
    this.lastY = this.g.rules.own.f[P.y]; this.stairs = this.hurt = 0
    look.hurt = mix(look.hurt, 0, k); look.blur = mix(look.blur, 0, k); look.dying = mix(look.dying, 0, k); look.gone = mix(look.gone, 0, k); look.aim = 0; look.cine = mix(look.cine, 1, k); look.dark = mix(look.dark, 0, k); look.flash = mix(look.flash, 0, part(dt, 12)); look.exposure = this.g.map.exposure
  }
  private hush() { this.flame.set(0); this.rail.set(0); this.air.set(0); this.noise.rest() }
  dispose() { this.hands.dispose(); this.ghost.dispose(); for (const h of [this.flame, this.rail, this.air]) h.stop(); Object.assign(this.g.view.look, { hurt: 0, dying: 0, gone: 0, aim: 0, flash: 0, dark: 0, blur: 0, slow: 0, cine: 0, focus: 0 }); this.g.view.handsOn = false }
}
