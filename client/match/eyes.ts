/** Where the picture is taken from: our own eyes, or somewhere better when we are down or it is over. Also moves the hands and our shadow. */
import { scoped } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { Hands, LENS, type HandsState } from '../gfx/hands.ts'
import { LETHALS, TACTICALS } from '../gfx/hands/items.ts'
import { Soldier, type Cause } from '../gfx/soldier.ts'
import { core as coreModel, OURS } from '../gfx/things.ts'
import type { Look, Paint } from '../../shared/look.ts'
import { settings } from '../settings.ts'
import { HandSounds } from '../sound/hands.ts'
import { Down } from './down.ts'
import { Feel } from './feel.ts'
import { lit } from './lasers.ts'
import { Magazines } from './magazines.ts'
import type { Deed } from './tape.ts'
import { clamp, ease, floats, mix, part, spotOf, turnBy, V } from './util.ts'

const P = L.Player, G = L.Gun, t1 = new V()
/** How far apart the two pictures are with so much of a stun left: it comes at once and lets go slowly. */
const dazed = (left: number) => clamp(left / L.DAZE) ** 0.7
/** A picture that nothing is done to. */
const CLEAR = { hurt: 0, dying: 0, gone: 0, dazed: 0, aim: 0, flash: 0, dark: 0, blur: 0, slow: 0, cine: 0, focus: 0 }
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
  private lastY = 0; private lastYaw = 0; private lastPitch = 0; private steps = 0; private hurt = 0; private orbit = 0; private limbo = 0
  /** Our look, with the camouflage of every gun we have. */
  private wears: Look & Paint = settings.look
  private armed: (number | string)[] = []; private now: (number | string)[] = []; private readout = { ammo: 0, mag: 1, hp: 100, clock: 0, yaw: 0 }
  private sliding = false; private noise; private mags; private dry = false; private through = -1; private beat = 0; private puff = 0; private life = 0; private held = -1; private mends = false; private tap = 0; /** What the hands were told last: the browser forgets what it knows of a kind once the last of it is gone. */ told: HandsState | null = null

  constructor(private g: Game) {
    this.hands = new Hands(settings.look); const held = coreModel(1); held.userData.light.value = OURS; this.hands.ball.add(held); this.changed(); this.ready = this.arm()
    this.ghost = new Soldier(settings.look, true); this.noise = new HandSounds(g.sound); this.mags = new Magazines(g.fx, g.view)
    g.group.add(this.hands.root, this.ghost.root)
  }
  /** The player changed how they look or what they carry. */
  redress() { void this.hands.wear(settings.look); this.changed(); void this.arm(); void this.ghost.wear(settings.look) }
  /** Brings both of our guns, and those for the next life. The rest would only fill the graphics card. */
  private arm() {
    const l = settings.look, a = this.armed; this.wears = { ...l, camos: [...settings.camos] }
    return this.hands.carry([[a[0], a[1]], [a[2], a[3]], [a[4], a[5]], [a[6], a[7]]].filter(([gun]) => gun !== L.NO_GUN) as [number, number][], this.wears)
  }
  /** Whether what we carry or how it looks has changed since the last time. */
  private changed() {
    const l = settings.look, u = this.g.rules.own.u, n = settings.load, a = this.armed, now = this.now
    now[0] = u[P.main]; now[1] = u[P.kit]; now[2] = u[P.second]; now[3] = u[P.kit_b]; now[4] = n.gun; now[5] = n.kit; now[6] = n.second; now[7] = n.kit2; now[8] = l.gun; now[9] = l.gunCamo; now[10] = l.sideCamo
    let same = true; for (let i = 0; i < now.length; i++) if (a[i] !== now[i]) { same = false; a[i] = now[i] } return !same
  }
  back() { const f = this.g.rules.own.f; this.dead = null; this.limbo = 0; this.g.input.face(f[P.yaw], 0); this.lastYaw = this.g.input.yaw; this.lastPitch = 0; this.lastY = f[P.y]; this.feel.still(); const flourish = this.g.last?.match[L.Match.phase] === 0; this.hands.begin(flourish); this.noise.begin(flourish) }
  /** Back, and nothing is left of what our eyes went through behind the loading screen. */
  fresh() { this.back(); this.scoped = false; this.hurt = 0; Object.assign(this.g.view.look, CLEAR) }
  /** We were hit from `yaw`, where 0 is straight ahead. */
  hit(much: number, yaw = 0) { this.hurt = Math.min(1, this.hurt + much / 90); const k = clamp(much / 60, 0.15, 0.8); this.feel.struck(Math.sin(yaw), k); this.hands.struck(Math.sin(yaw), k) }
  /** We took somebody down. */
  punch(k = 1) { this.feel.punch(k) }
  landed(speed: number) { this.hands.landed(speed); this.feel.landed(speed) }
  hop() { this.hands.hop(); this.feel.hop() }
  /** Into a slide, and out of it before it has run out. */
  slid() { const f = this.g.rules.own.f, yaw = this.g.input.yaw; this.hands.slid(settings.bob); this.feel.slid(f[P.vx] * Math.cos(yaw) - f[P.vz] * Math.sin(yaw)) }
  cancelled() { this.hands.cancelled(settings.bob); this.feel.cancelled() }
  /** We went down: our body falls where our shadow stood, and the camera lets go of it. */
  fall(by: number, push: V, cause: Cause, deed?: Deed) {
    const g = this.g, f = g.rules.own.f, o = g.people.get(g.me), moving = new V(f[P.vx], f[P.vy], f[P.vz])
    this.dead = new Down(g, g.view.camera.position.clone(), by, moving, push, deed); const killer = deed && g.people.get(by); if (killer) g.pov.dress(killer)
    g.sound.play('down'); if (!o) return
    Object.assign(o.man.doing, this.ghost.doing); o.man.root.position.copy(this.ghost.root.position); o.man.root.rotation.copy(this.ghost.root.rotation)
    void o.man.arm(g.self.gun, o.who?.look, g.self.kit); o.man.update(0.016, g.view.camera.position); g.people.fall(g.me, push, moving, 0.7, cause)
  }

  /** Our hands go through everything they can do, behind the loading screen, and lie still again afterwards. */
  rehearse() {
    const { rules, self, me } = this.g, { u, f } = rules.own, was = u.slice(), show = () => { self.back(); this.frame(1 / 60) }
    rules.rehearse(me, show)
    for (const [k, v] of [[P.ads, 0.37], [P.sprint, 0.6], [P.reload_t, 0.9], [P.nade_t, 0.17], [P.tac_t, 0.17], [P.melee_t, 0.31], [P.swap_t, 0.13], [P.mantle_t, 0.21], [P.cook, 0.55], [P.stun_t, 0.45], [P.wet, 0.55], [P.work, 0.45]] as const) { u.set(was); f[k] = v; show(); show() }
    u.set(was); self.back(); for (let i = 0; i < 30; i++) this.frame(1 / 30)
  }
  frame(dt: number) {
    const g = this.g, self = g.self, o = g.rules.own, f = o.f, u = o.u, cam = g.view.camera, inp = g.input, gun = self.stats, alive = self.alive, over = g.over && g.director.away
    self.soft.multiplyScalar(Math.exp(-dt * 13))
    const x = self.at(P.x) + self.soft.x, y = self.at(P.y) + self.soft.y, z = self.at(P.z) + self.soft.z, h = self.at(P.height), ads = self.at(P.ads), run = self.at(P.sprint), sprint = Math.min(1, run), flat = run > 1 || run > 0 && f[P.burst] > 0 && f[P.sprint] >= self.was(P.sprint) ? 1 : 0, stun = clamp(f[P.stun_t] * 2), speed = Math.hypot(f[P.vx], f[P.vz]), ground = !!u[P.ground], slide = f[P.slide_t] > 0, sin = Math.sin(inp.yaw), cos = Math.cos(inp.yaw), side = f[P.vx] * cos - f[P.vz] * sin, ahead = -f[P.vx] * sin - f[P.vz] * cos, beat = this.ghost.rig.beat
    if (alive) g.news.wade(x, this.lastY, y, z, -f[P.vy])
    this.lastY = y; this.feel.climb(dt, y, ground, f[P.vy])
    if (alive && !over) {
      const feel = this.feel
      feel.step(dt, { h, beat, speed, side, up: f[P.vy], ground, slide, ads, sprint, flat: clamp((run - 1) / (L.FLAT_OUT - 1)), stun }, g.fx.shake)
      feel.see(cam, x, y, z, inp.yaw + self.at(P.kick_y), inp.pitch + self.at(P.kick_p), ads, this.hands.sway.head)
      g.view.setFov(settings.fov + feel.fov, mix(1, gun[G.zoom], ease(ads))); spotOf(cam, inp.pitch + self.at(P.kick_p), inp.yaw + self.at(P.kick_y), this.way, this.aim)
      this.lens(ads)
    } else if (over && !alive) this.gone(dt)
    else if (over && g.director.done) {
      // The place goes by from above while the numbers come in.
      this.orbit += dt * 0.05
      cam.position.set(Math.cos(this.orbit) * 24, 13, Math.sin(this.orbit) * 17); cam.lookAt(0, 1, 0); g.view.setFov(80)
    } else if (!over) { if (this.dead || (this.limbo += dt) > 0.4) this.gone(dt) }

    // Hands.
    const prog = (i: number, whole: number) => (f[i] > 0 ? clamp(1 - self.remains(i) / whole) : -1), reload = prog(P.reload_t, gun[G.reload]), sniper = scoped(self.gun, self.kit)
    const tac = f[P.tac_t] > 0, needle = u[P.tac] === L.STIM; this.held = f[P.cook] > 0 && f[P.nade_t] <= 0 ? Math.max(0, this.held) + dt : -1
    // The rounds count before the move is over: it goes on as it began.
    if (this.through < 0 || reload < this.through) this.dry = self.ammo === 0
    this.through = reload
    const s: HandsState = { gun: self.gun, kit: self.kit, ads, sprint: run, flat, stun, bob: settings.bob, speed, ground, slide, carry: !!u[P.carry], work: f[P.work], reload, empty: this.dry, melee: prog(P.melee_t, 0.62), nade: tac ? prog(P.tac_t, needle ? L.NEEDLE : L.THROW) : prog(P.nade_t, L.THROW), item: tac ? TACTICALS[u[P.tac]] : LETHALS[u[P.lethal]], cook: this.held, swap: prog(P.swap_t, gun[G.raise]), shot: self.spent, turnX: turnBy(this.lastYaw, inp.yaw), turnY: inp.pitch - this.lastPitch, low: h < 1.5 ? 1 : 0, up: f[P.vy], side, ahead, beat, wet: clamp(f[P.wet] / 1.2), mantle: prog(P.mantle_t, 0.4), cut: g.last?.match[L.Match.attack] !== g.team, team: g.team, readout: this.readout }
    this.lastYaw = inp.yaw; this.lastPitch = inp.pitch; this.told = s
    const shown = this.readout; shown.ammo = self.ammo; shown.mag = gun[G.mag]; shown.hp = f[P.hp]; shown.yaw = inp.yaw; shown.clock = g.last && g.mode !== L.M_RANGE ? Math.max(0, floats(g.last.match)[L.Match.clock]) : g.time
    if (this.changed()) void this.arm()
    if (inp.peeked()) { const what = this.hands.inspect(); if (what) { g.sound.play(what === 'gun' ? 'inspect' : 'knifespin') } }
    const own = g.people.get(g.me)?.man; if (own) this.hands.legs(own.worn)
    this.scoped = sniper && ads > 0.9 && alive && !over
    this.hands.update(dt, s, this.wears, cam); if (alive && !over) { this.noise.frame(dt, s, this.hands.over); this.mags.frame(this.hands, s, t1.set(f[P.vx], f[P.vy], f[P.vz]), this.scoped) }
    g.view.handsOn = this.hands.root.visible = alive && !over && !this.scoped && !!this.hands.gun; g.fx.hold(g.view.handsOn ? this.hands.gun : null); if (g.view.handsOn && lit(self.kit, s)) g.people.lasers.own(g.me, g.team, this.way)

    // Our own shadow.
    const m = this.ghost, d = m.doing; m.root.visible = alive && !over
    m.root.position.set(x, y, z); m.root.rotation.y = inp.yaw
    d.forward = ahead; d.side = side; d.up = f[P.vy]; d.h = h; d.pitch = inp.pitch; d.ground = ground; d.slide = slide; d.ads = ads; d.sprint = sprint
    d.reload = reload; d.melee = s.melee; d.nade = s.nade; d.swap = s.swap; d.carry = s.carry; d.work = f[P.work] > 0; d.flat = run > 1; d.stun = f[P.stun_t] > 0; d.cut = g.last?.match[L.Match.attack] !== g.team; d.cook = f[P.cook] > 0 && f[P.nade_t] <= 0; d.gun = self.gun; d.shot = self.shot
    if (m.gun?.id !== self.gun || m.kit !== self.kit) void m.arm(self.gun, undefined, self.kit)
    m.update(dt, cam.position)
    if (m.rig.steps !== this.steps) { this.steps = m.rig.steps; if (alive && ground && !slide && !over && h > 1.5) g.people.step(m.root.position, speed, { flat: f[P.sprint] > 1, hush: self.silent }) }
    if (this.sliding && !slide) g.sound.slid(); this.sliding = slide
    if (alive && !over) {
      g.people.stir({ vx: f[P.vx], vy: f[P.vy], vz: f[P.vz], slide, h }, m.root.position, dt)
      const fast = t1.set(f[P.vx], f[P.vy], f[P.vz]).length(); if (fast > 8.5) g.fx.rush(t1, clamp((fast - 8.5) / 6) * settings.bob, dt)
    }
    this.mood(dt, alive, over, ads)
  }
  /** What pain and death do to the picture. */
  private mood(dt: number, alive: boolean, over: boolean, ads: number) {
    // Once the match is over nothing hurts any more, however little was left.
    const g = this.g, look = g.view.look, up = alive && !over, hp = up ? g.rules.own.f[P.hp] : 0
    this.beat -= dt; if (up && hp < 40 && this.beat < 0) { this.beat = 0.55 + hp / 90; g.sound.play('heart', { gain: 1.3 - hp / 50 }) }
    this.puff -= dt; if (up && hp < 40 && this.puff < 0) { this.puff = 1.7 + hp / 50; g.sound.play('breath') }
    // The moment it gets better is a breath and a picture that clears, so nobody has to look at the number.
    if (hp > this.life && this.life > 0 && hp < 92) { if (!this.mends) { g.sound.play('breath', { gain: 1.5, rate: 0.82 }); this.puff = 2.4 } this.mends = true } else if (hp < this.life || hp >= 100) this.mends = false
    this.life = hp
    const work = alive && g.rules.own.f[P.work] > 0; this.tap = work ? this.tap - dt : 0; if (work && this.tap <= 0) { this.tap = 0.2 + Math.random() * 0.2; g.sound.play('key') }
    this.hurt *= Math.exp(-dt * 3.2)
    look.hurt = mix(look.hurt, up ? clamp((78 - hp) / 78) * (this.mends ? 0.45 : 0.85) + this.hurt * 0.4 : over || (this.dead?.time ?? 0) > 2.6 && g.mode === L.M_FUSE ? 0 : 0.35, part(dt, 10)); look.exposure = g.map.exposure
    look.dying = mix(look.dying, up ? clamp((34 - hp) / 30) : 0, part(dt, 6)); look.gone = mix(look.gone, alive || over ? 0 : 1, part(dt, alive ? 12 : 2.5)); look.dazed = up ? dazed(g.rules.own.f[P.stun_t]) : g.pov.dazed; look.aim = up ? ads : 0
    look.blur = mix(look.blur, over && g.director.done ? 1 : 0, part(dt, 4)); look.dark = mix(look.dark, 0, part(dt, 5)); look.flash = mix(look.flash, 0, part(dt, 12)); look.slow = mix(look.slow, 0, part(dt, 10)); look.cine = mix(look.cine, 0, part(dt, 10)); look.focus = 0
  }
  /** The longer lens for what we hold. */
  lens(ads: number) { const n = this.g.view.near, up = mix(LENS[0], LENS[1], ads); if (Math.abs(n.fov - up) > 0.05) { n.fov = up; n.updateProjectionMatrix() } }
  private gone(dt: number) { this.dead ??= new Down(this.g, this.g.view.camera.position.clone(), -1, new V(), new V()); this.dead.frame(dt) }
  /** Somebody else has the picture: our hands and our shadow are put away, and what we felt fades. */
  rest(dt: number) {
    const look = this.g.view.look, k = part(dt, 8)
    this.hands.root.visible = this.ghost.root.visible = false; this.hush(); if (this.dead) this.dead.time += dt
    this.lastY = this.g.rules.own.f[P.y]; this.hurt = 0; this.feel.still()
    look.hurt = mix(look.hurt, 0, k); look.blur = mix(look.blur, 0, k); look.dying = mix(look.dying, 0, k); look.gone = mix(look.gone, 0, k); look.dazed = this.g.pov.dazed; look.aim = 0; look.cine = mix(look.cine, 1, k); look.dark = mix(look.dark, 0, k); look.flash = mix(look.flash, 0, part(dt, 12)); look.exposure = this.g.map.exposure
  }
  private hush() { this.noise.rest() }
  dispose() { this.hands.dispose(); this.ghost.dispose(); Object.assign(this.g.view.look, CLEAR); this.g.view.handsOn = false }
}
