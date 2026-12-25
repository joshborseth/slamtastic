/** One match as the player lives it: plays their own moves ahead, shows everyone else a blink behind, and turns what happens into sight and sound.
 *  This file keeps time and order. The work is done by the parts in client/match. */
import * as THREE from 'three'
import type { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { mapOf, MODES } from '../shared/modes.ts'
import { TICK, type Happening, type Snapshot, type Who } from '../shared/net.ts'
import type { Story } from './app.ts'
import type { Sound } from './audio.ts'
import { Effects } from './gfx/fx.ts'
import { picturesReady } from './gfx/fx/pictures.ts'
import { stock } from './gfx/guns.ts'
import { shared } from './gfx/materials.ts'
import type { View } from './gfx/view.ts'
import { tread } from './gfx/wind.ts'
import type { World } from './gfx/world.ts'
import type { Hud } from './hud.ts'
import type { Input } from './input.ts'
import type { Link } from './link.ts'
import { drawArms } from './hud/arms.ts'
import { Cine } from './hud/cine.ts'
import { Calls } from './match/calls.ts'
import { Director } from './match/director.ts'
import { Eyes } from './match/eyes.ts'
import { Hits } from './match/hits.ts'
import { News } from './match/news.ts'
import { People } from './match/people.ts'
import { Pov } from './match/pov.ts'
import { Replay } from './match/replay.ts'
import { Rules } from './match/rules.ts'
import { Screen } from './match/screen.ts'
import { Self } from './match/self.ts'
import { findStage, type Place } from './match/stage.ts'
import { round } from './match/shots.ts'
import { Tape } from './match/tape.ts'
import { Things } from './match/things.ts'
import { Trainer } from './match/trainer.ts'
import { clamp, mix } from './match/util.ts'
import { settings } from './settings.ts'

const P = L.Player, M = L.Match, G = L.Gun
export type GameInfo = { map: string; mode: number; kind: string; seat: number; warm: boolean; who: Who[] }

export class Game {
  readonly map; who: Who[]; me: number; mode: number; kind: string; warm: boolean
  readonly rules: Rules; readonly cast; readonly fx: Effects; readonly group = new THREE.Group()
  readonly self: Self; readonly people: People; readonly eyes: Eyes; readonly news: News; readonly calls: Calls; readonly hits = new Hits(this); readonly things: Things; readonly screen: Screen
  readonly tape = new Tape(); readonly pov: Pov; readonly replay: Replay; readonly director: Director; readonly cine: Cine
  /** The range has one. */
  readonly trainer: Trainer | null
  /** Where the winners stand. */
  readonly place: Place
  /** What we did ourselves, for the page after the match. */
  readonly story: Story = { medals: new Map(), streak: 0, longest: 0, shots: 0, hits: 0, heads: 0 }
  /** Called when every filmed moment of the end is over. */
  onOver: (() => void) | null = null
  /** Told when the server has decided the match. */
  winner = -1
  last: Snapshot | null = null
  /** Seconds since we came in, and the step of the match the picture shows. */
  time = 0; tick = 0
  private ready = false
  /** The last steps the server told us, oldest first. */
  snaps: Snapshot[] = []; private late: { tick: number; e: Happening }[] = []; private offset = 0; private hasOffset = false; private jitter = 0; private phase = -1

  constructor(readonly view: View, readonly world: World, core: Core, readonly input: Input, readonly sound: Sound, readonly hud: Hud, public link: Link, info: GameInfo) {
    this.map = mapOf(info.map); this.who = info.who; this.me = info.seat; this.mode = info.mode; this.kind = info.kind; this.warm = info.warm
    this.rules = new Rules(core, this.map); this.cast = this.rules.cast
    this.fx = new Effects(this.cast, view.camera); view.warps = this.fx.warps; this.fx.onWater = (at, power) => world.splash(at, power)
    this.fx.kit.brass.heard = (what, at, hard) => sound.litter(what, this.people.floor(at), at, hard)
    this.group.add(this.fx.group); view.scene.add(this.group)
    this.self = new Self(this); this.people = new People(this); this.eyes = new Eyes(this); this.news = new News(this); this.calls = new Calls(this); this.things = new Things(this); this.screen = new Screen(this)
    this.pov = new Pov(this); this.replay = new Replay(this); this.cine = new Cine(this); this.director = new Director(this); this.place = findStage(this); this.trainer = info.mode === L.M_RANGE ? new Trainer(this) : null
    input.help = (yaw, pitch, busy, dt) => this.help(yaw, pitch, busy, dt)
    hud.start(this.map, MODES[info.mode].name, info.kind, info.mode)
    sound.scene(this.map, this.rules.cast); hud.hints.shown = () => sound.play('hint')
  }
  private stocked: Promise<() => void> | null = null
  /** Behind the loading screen: everything the match will show is loaded, compiled and sent to the graphics card, so nothing stops the picture later. */
  async prepare(step: (part: number) => void) {
    const r = this.view.renderer, slug = round(), spots = this.map.spots.filter(s => s.kind === 1)
    await drawArms(r); step(0.2)
    for (const [i, w] of this.who.entries()) { const s = spots[i % Math.max(1, spots.length)]?.at ?? [0, 0, 0]; if (!this.people.get(w.seat)) this.people.add(w.seat, s[0], s[1], s[2], w.team) }
    this.stocked = stock([settings.look, ...this.who.map(w => w.look)])
    await Promise.all([picturesReady(), this.stocked, this.sound.ready(), this.eyes.ready, this.pov.ready, this.trainer?.ready, ...[...this.people.all.values()].flatMap(o => [o.man.ready, o.man.arm(o.who?.gun ?? 0, o.who?.look)])])
    step(0.5)
    this.group.add(slug); slug.visible = true; this.fx.rehearse(this.view.camera.position)
    const shown: THREE.Object3D[] = []; this.group.traverse(o => { if (!o.visible) { o.visible = true; shown.push(o) } })
    await this.view.warm(); step(0.9)
    this.view.handsOn = true; this.view.draw(0); this.view.handsOn = false
    for (const o of shown) o.visible = false; slug.visible = false; this.fx.clear()
    this.late = []; this.ready = true
  }
  /** Nobody moves before the start and after the end. */
  get held() { const p = this.last?.match[M.phase]; return p === 0 || p === 3 || this.winner >= 0 }
  get over() { return this.last?.match[M.phase] === 3 || this.winner >= 0 }
  get alive() { return this.self.alive }
  get team() { return this.who.find(w => w.seat === this.me)?.team ?? this.rules.own.u[P.team] }
  side(seat: number) { return this.who.find(w => w.seat === seat)?.team ?? this.people.get(seat)?.seen?.team ?? (this.trainer ? 1 : 0) }
  name(seat: number) { return this.who.find(w => w.seat === seat)?.name ?? 'Someone' }
  setWho(who: Who[]) { this.who = who; this.people.setWho(who) }

  // ---- What the server says ----
  onSnapshot(s: Snapshot, raw: ArrayBuffer) {
    const now = performance.now() / 1000, off = s.tick * TICK - now, first = !this.last
    if (!this.hasOffset || Math.abs(off - this.offset) > 0.5) { this.offset = off; this.hasOffset = true; this.snaps = [] } else { this.jitter = mix(this.jitter, Math.abs(off - this.offset), 0.05); this.offset = mix(this.offset, off, off > this.offset ? 0.12 : 0.02) }
    this.last = s; this.snaps.push(s); if (this.snaps.length > 50) this.snaps.shift()
    if (this.self.take(s, first)) this.back()
    if (s.match[M.phase] !== this.phase) { if (s.match[M.phase] === 0) this.calls.intro(); this.phase = s.match[M.phase] }
    this.tape.add(raw, s.tick)
    this.hits.settle(s); let blast = false
    for (const e of s.events) {
      this.tape.note(e, s.tick, this.side(e.a)); this.calls.heard(e); blast = e.kind === L.E_BLAST || e.kind === L.E_BOOM || blast && (e.kind === L.E_HIT || e.kind === L.E_KILL)
      if ((blast || this.near(e)) && this.ready && !this.director.on && !document.hidden) this.news.shown(e, this.me); else this.late.push({ tick: s.tick, e })
    }
  }
  /** What we do to somebody or they do to us is not held back until the picture gets there: marker, sound and body belong in one frame. */
  private near(e: Happening) {
    if (e.kind === L.E_SHOT || e.kind === L.E_PELLET) return e.v === L.ON_BODY + this.me
    return (e.kind === L.E_HIT || e.kind === L.E_KILL) && (e.a === this.me || e.b === this.me) && !this.trainer
  }
  /** Alive again. */
  private back() { this.self.back(); this.eyes.back(); this.sound.play('spawn') }

  // ---- Every frame ----
  frame(now: number, dt: number) {
    if (!this.ready) return
    this.time += dt; shared.time.value = this.time
    const { self, input, rules, view } = this, f = rules.own.f
    input.body = { ads: self.P(P.ads), zoom: mix(1, self.stats[G.zoom], self.P(P.ads)), sliding: f[P.slide_t] > 0, grounded: !!rules.own.u[P.ground], speed: Math.hypot(f[P.vx], f[P.vz]) }
    input.poll(dt)
    if (!this.last) return
    // Time never runs backwards, and catches up gently.
    const delay = clamp(TICK * 2 + this.jitter * 2.5, TICK * 2, 0.13), t = (now / 1000 + this.offset - delay) / TICK
    this.tick = Math.abs(t - this.tick) > 20 ? t : Math.max(this.tick, this.tick + clamp(t - this.tick, 0, (dt / TICK) * 1.6))
    self.frame(dt)
    this.trainer?.frame(dt)
    if (this.director.frame(dt)) { if (this.replay.on) this.miss(); this.eyes.rest(dt) }
    else {
      // Our own body stays hidden until the picture shows us going down.
      this.live(dt, (self.alive || !this.eyes.dead) && !(this.over && this.director.away) ? this.me : -1)
      this.eyes.frame(dt)
    }
    tread(view.camera.position, this.people.all.values())
    this.fx.update(this.replay.on ? dt * this.replay.speed : dt)
    this.sound.listen(view.camera.position, new THREE.Vector3(0, 0, -1).applyQuaternion(view.camera.quaternion))
    this.screen.frame(dt)
  }
  /** Shows the match as it is now, seen by nobody or out of somebody's eyes. */
  live(dt: number, eyes: number) {
    // After a while in another tab the news is old: nobody wants a minute of shots in one bang.
    while (this.late.length && this.late[0].tick <= this.tick + 0.5) { const { e, tick } = this.late.shift()!; if (this.tick - tick < 60) this.news.shown(e, this.me) }
    this.people.show(this.snaps, this.tick, dt, eyes, true)
    this.things.show(this.last!, dt, eyes)
  }
  /** What happens while something else is on the screen is not shown later. */
  private miss() { while (this.late.length && this.late[0].tick <= this.tick + 0.5) this.late.shift() }
  /** The end has been told. Now the numbers. */
  finished() { this.onOver?.() }
  private help(yaw: number, pitch: number, busy: number, dt: number): readonly [number, number, number] {
    let n = 0
    for (const o of this.people.rest) if (o.seen?.alive && o.seen.team !== this.team && n < 8) { const p = o.man.root.position; this.rules.foe(n++, p.x, p.y, p.z, o.seen.h, p.x - o.last.x, p.y - o.last.y, p.z - o.last.z) }
    for (const t of this.trainer?.targets.list ?? []) if (t.up) this.rules.foe(n++, t.at.x, t.at.y, t.at.z, 1.8, t.at.x - t.last.x, 0, t.at.z - t.last.z)
    return n && this.alive ? this.rules.aim(n, this.view.camera.position, yaw + this.self.P(P.kick_y), pitch + this.self.P(P.kick_p), this.self.P(P.ads), busy, dt) : NO_HELP
  }

  /** Everyone's numbers, best first. */
  table() {
    const s = this.last?.seen ?? []
    return this.who.map(w => { const x = s.find(p => p.seat === w.seat); return { seat: w.seat, name: w.name, team: w.team, ours: w.team === this.team, me: w.seat === this.me, away: w.away, pad: w.pad, kills: x?.kills ?? 0, deaths: x?.deaths ?? 0, assists: x?.assists ?? 0, score: x?.score ?? 0, alive: x?.alive ?? false } }).sort((a, b) => b.score - a.score || b.kills - a.kills)
  }
  /** The next team mate to watch. */
  next() { this.eyes.next() }
  redress() { this.eyes.redress() }
  dispose() { void this.stocked?.then(letGo => letGo()); this.trainer?.dispose(); this.director.dispose(); this.cine.dispose(); this.view.scene.remove(this.group); this.view.warps = null; this.fx.dispose(); this.things.dispose(); this.people.dispose(); this.eyes.dispose(); this.pov.hands.dispose(); this.sound.scene(null); this.input.help = null }
}
const NO_HELP = [1, 0, 0] as const
