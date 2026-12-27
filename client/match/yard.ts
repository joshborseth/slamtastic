/** The Range: its targets, its guns, the track and the course, and everything that goes against the clock there. */
import { armed, inHand } from '../../shared/classes.ts'
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import { Aim, KICK } from '../../shared/practice/aim.ts'
import { better, clock, markOf, medalOf, MEDALS, shown, type Card, type Drill } from '../../shared/practice/drill.ts'
import { Bench, type Place } from '../../shared/practice/bench.ts'
import { loadOf } from '../../shared/practice/folk.ts'
import { cardOf } from '../../shared/practice/list.ts'
import { Race, RACES } from '../../shared/practice/race.ts'
import type { Said } from '../../shared/practice/rhythm.ts'
import { COURSE_START, onTrack, TRACK } from '../../shared/practice/yard.ts'
import type { Game } from '../game.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import type { Training } from '../hud/trainer.ts'
import type { Prompt } from '../hud/types.ts'
import { add, askFirst, bestOf, didDrill, firstOf, lastDrill, send, tapeOf } from '../scores.ts'
import { kitFor, save, settings } from '../settings.ts'
import { Board } from './board.ts'
import { Gates } from './gates.ts'
import { Ghost } from './ghost.ts'
import { Lesson } from './lesson.ts'
import { Rack } from './rack.ts'
import { Strip } from './track.ts'
import { Tally, Trainer } from './trainer.ts'
import { V } from './util.ts'
import { Wall } from './wall.ts'

const P = L.Player, way = new V()
const PLACES: [string, Place][] = [['Lanes', { x: 0, z: 6, yaw: 0 }], ['Track', { x: TRACK.x0, z: TRACK.start + 2.6, yaw: 0 }], ['Course', COURSE_START], ['Recoil wall', { x: KICK.x, z: KICK.z, yaw: 0 }], ['Grenade room', { x: KICK.x, z: KICK.wall - 1.6, yaw: 0 }]]
export class Yard extends Trainer {
  private rack: Rack; private strip = new Strip(); private board = new Board(); private gates = new Gates(); private ghost: Ghost; private wall: Wall
  private card: Training['card'] = null; private cardAge = 0; private going = false; private counted = 0; private passed = 0
  /** Dead targets come back by themselves only when nothing is running. */
  private back = new Map<number, number>()
  private heardSlide: Said | null | undefined
  /** The tutorial, while it goes on. */
  private lesson: Lesson | null = null; /** Whether this run was made with a controller and nothing else. */ private pad = false
  /** Whose race goes on beside ours, when it is not our own. */
  private rival: ReturnType<typeof firstOf> = null
  constructor(g: Game) {
    super(g); this.rack = new Rack(g); this.ghost = new Ghost(settings.look, 0x3fd2ff, g.cast)
    this.wall = new Wall(new Bench(g.rules.core, g.map, settings.load))
    this.ask(); g.group.add(this.strip.group, this.gates.group, this.ghost.man.root, this.wall.group, this.board.group)
  }
  override get ready(): Promise<unknown> { return Promise.all([this.rack.ready, this.ghost.ready, this.board.ready, ...this.folk()]) }
  /** The bodies the drills bring in are there before the first of them begins: made in the middle of one, they would stop the picture. */
  private folk() { const { people } = this.g; return [1, 2, 3, 4, 5, 6].map(seat => { const o = people.get(seat) ?? people.add(seat, 0, 0, -20, 1); return Promise.all([o.man.ready, o.man.arm(loadOf(seat).gun)]) }) }

  private ask() { if (settings.against === 'first') for (const c of RACES) void askFirst(c, this.g.input.using === 'pad') }

  // ---- The targets, when nothing goes on ----
  private home() { const { bench } = this.link, home = this.g.map.spots.filter(s => s.kind === 7); bench.clear(); this.back.clear(); this.seen.clear(); home.forEach((s, i) => { bench.steel(i + 1, false, { at: s.at, size: s.size }); this.back.set(i + 1, 0.5 + i * 0.07) }) }

  // ---- What happens ----
  override heard(e: Happening) {
    super.heard(e)
    if (e.kind === L.E_SPAWN && e.a !== this.g.me) { this.seen.delete(e.a); this.targets.get(e.a)?.rise() }
    if (e.kind === L.E_KILL && e.b !== this.g.me && !this.run && this.targets.get(e.b)) { this.lesson?.downed(); this.link.bench.steel(e.b, false); this.back.set(e.b, 1.3) }
  }
  protected override slid(s: Said | null) { this.heardSlide = s; this.lesson?.slid(s); super.slid(s) }
  protected override step() {
    super.step(); const { bench, rhythm, load } = this.link
    if (this.run && !this.run.drill.over) this.ghost.step()
    this.strip.step(bench.f(0, P.x), bench.f(0, P.y), bench.f(0, P.z), rhythm.speed, bench.now / 60, this.heardSlide); this.heardSlide = undefined
    this.wall.step(bench, load)
  }

  override get places(): [string, Place][] { return PLACES }

  // ---- Tutorial ----
  teach() { this.stop(); this.card = null; this.lesson = new Lesson(this.g, this.link, at => this.go(at), () => this.arcs.last) }
  protected override pressed() { if (this.lesson) this.lesson.skip(); else super.pressed() }
  private taught() { this.lesson = null; settings.taught = true; save(); this.g.sound.play('drillend'); this.g.hud.banner('You are ready', 'Now try the drills, or play a match', 3200, 'good'); this.go(PLACES[1][1]) }

  // ---- Against the clock ----
  begin(id: string) {
    const { g, link } = this, card = cardOf(id); if (!card) return
    this.lesson = null; this.pad = true; this.back.clear(); this.seen.clear(); this.card = null; this.passed = 0; this.counted = 0; this.going = false; this.tally = new Tally(); this.strip.wipe(); didDrill(id)
    const drill = link.begin(card, 1 + Math.floor(Math.random() * 1e6)); if (drill.over) { this.stop((drill as Aim).why); return }
    g.input.yaw = link.bench.f(0, P.yaw); g.input.pitch = 0; g.sound.play('count')
    this.rival = drill instanceof Race && settings.against === 'first' ? firstOf(card, g.input.using === 'pad') : null
    const tape = this.rival?.tape ?? (drill instanceof Race ? tapeOf(card) : null); if (tape) this.ghost.begin(g.rules.core, g.map, tape, card); else this.ghost.end()
  }
  /** Broken off. */
  stop(why = '') { if (!this.run) return; this.link.end(); this.ghost.end(); this.home(); this.g.sound.play('nope'); if (why) this.g.hud.banner('Stopped', why, 1800); this.tally = new Tally() }
  private finish() {
    const { card, drill, tape } = this.run!, { sound, hud, input } = this.g, x = drill.result!, gun = inHand(tape.load).gun, aim = drill instanceof Aim ? drill : null
    const was = add(card, gun, { at: Date.now(), x, ...(aim ? { acc: aim.accuracy, kill: aim.killing } : {}) }, drill instanceof Race ? tape : null), best = better(card, x, was), medal = medalOf(card, x, gun)
    this.card = {
      title: card.guns ? `${card.name}, ${GUN_NAMES[gun]}` : card.name, time: shown(card, x), medal, name: MEDALS[medal] || 'No medal', best, wanted: medal < 4 ? `${MEDALS[medal + 1]} at ${shown(card, markOf(card, medal + 1, gun))}` : '',
      line: was === null ? 'First time' : best ? `New best, ${gap(card, x, was)} better` : `${gap(card, x, was)} off your best`, cells: this.cells(card, drill),
    }
    const mine = this.card; void send(tape, this.pad).then(r => { if (drill instanceof Race) this.ask(); if (r) mine.line = r.x === r.best ? `${place(r.place)} on the leaderboard` : `${mine.line}. ${place(r.place)} on the leaderboard` })
    this.cardAge = 0; this.link.end(); this.ghost.end(); this.home(); sound.play('drillend'); sound.say(best && was !== null ? 'drill_best' : 'drill_done', 3); hud.banner('', '', 1); input.shake(0.3, 0.6, 160); this.tally = new Tally()
  }
  private cells(c: Card, d: Drill): [string, string][] {
    if (d instanceof Race) return [['Clean slides', `${d.cancels}`], ['Average speed', `${d.mean.toFixed(1)} m/s`]]
    if (!(d instanceof Aim)) return []
    if (c.id === 'kick') return [['Accuracy', share(d.hit, d.shots)], ['Shots', `${d.shots}`]]
    if (c.id === 'track') return [['Accuracy', share(d.hit, d.shots)], ['Headshots', share(d.heads, d.hit)]]
    return [['Accuracy', share(d.hit, d.shots)], ['First hit', d.downs ? `${d.first.toFixed(2)} s` : '-'], ['Kill', d.downs ? `${d.killing.toFixed(2)} s` : '-'], ['Headshots', share(d.heads, d.hit)]]
  }

  /** On the track, and wherever somebody slides. */
  protected override get beats() { const { x, z } = this.link.at; if (this.lesson) return this.lesson.beats; return !(this.run?.drill instanceof Aim) && (Math.abs(onTrack(x, z).off) < TRACK.half + 1 || this.link.rhythm.beat !== 'run') }
  /** Before the throwing room, and whenever a frag is in the hand. */
  protected override get throws() { if (this.lesson?.throws) return true; const { x, z } = this.link.at; return !this.run && ((this.aid && z < KICK.wall && x > 5 && x < 24) || this.g.self.f[P.cook] > 0) }

  override frame(dt: number) {
    super.frame(dt)
    const { g, link } = this, { bench, rhythm } = link, f = g.self.f, x = f[P.x], z = f[P.z]
    for (const [seat, t] of this.back) if (t - dt <= 0) { this.back.delete(seat); bench.steel(seat, true) } else this.back.set(seat, t - dt)
    if (this.lesson) { this.lesson.frame(dt); if (this.lesson.over) this.taught() }
    const run = this.run, d = run?.drill
    if (d) {
      if (g.input.using !== 'pad') this.pad = false
      if (d.still) { const n = Math.ceil(-d.n / 60); if (this.counted && n !== this.counted) g.sound.play('count'); this.counted = n }
      else if (!this.going) { this.going = true; g.sound.play('drill'); g.sound.say('drill_go', 2) }
      if (d instanceof Race) while (this.passed < d.splits.length) { if (run.card.id === 'course') this.gates.passed(this.passed); if (++this.passed < d.many) g.sound.play('objective', { gain: 0.8 }); g.input.shake(0.2, 0.4, 80) }
      if (d.over) { if (d.result === null) this.stop(d instanceof Aim && d.why ? d.why : 'Out of time'); else this.finish() }
    }
    if (this.card && (this.cardAge += dt) > 16) this.card = null
    this.gates.frame(this.run?.card.id === 'course' ? this.run.drill.done : -1, dt)
    this.ghost.frame(1 - g.self.behind * 60, dt, g.view.camera.position)
    this.strip.frame(x, z, bench.now / 60, rhythm.beat, rhythm.speed, this.rhythm.rest, this.rhythm.legs, dt)
    this.rack.frame(dt, this.run); if (!run) this.board.write(g.self.gun)
  }
  /** Where to go next. */
  override mark() { const r = this.run; return r && r.card.id === 'course' && !r.drill.still ? this.gates.mark(r.drill.done) : null }
  /** What can be done where we stand. */
  override prompt(): Prompt | null {
    const { g } = this, cam = g.view.camera, f = g.self.f, x = f[P.x], z = f[P.z], use = g.input.used(), can = (text: string, go: () => void): Prompt => { g.input.near = true; if (use) go(); return { action: 'use', text, hold: -1 } }
    if (this.run) { if (this.run.drill instanceof Race) { const { id } = this.run.card; if (use) this.begin(id); g.input.near = true; /* Whoever runs knows it, and wants to see the way. */ return this.link.rhythm.speed < 4 ? { action: 'use', text: 'Start over', hold: -1 } : null } g.input.near = true; if (use) this.stop('Broken off'); return null }
    if (this.lesson) return this.lesson.onSite ? { action: 'use', text: this.lesson.told!.part ? 'Planting' : 'Plant the bomb', hold: this.lesson.told!.part } : null
    if (this.card) { const id = lastDrill(); return can('Once more', () => this.begin(id)) }
    const at = this.rack.near(cam.position, way.set(0, 0, -1).applyQuaternion(cam.quaternion))
    if (at?.kind === 'gun') return can(`Take the ${GUN_NAMES[at.gun]}`, () => { this.rack.take(at.gun); g.link.arm(armed(at.gun, kitFor(at.gun))) })
    if (at?.kind === 'box') { const card = cardOf(lastDrill())!; return can(`Start: ${card.name}`, () => this.begin(card.id)) }
    const start = Math.hypot(x - TRACK.x0, z - TRACK.start - 1) < 2.4 ? can('Run a lap', () => this.begin('lap')) : Math.hypot(x - COURSE_START.x, z - COURSE_START.z) < 2.2 ? can('Run the course', () => this.begin('course')) : null
    // Whoever only comes by at a run, or takes aim there, does not want it in the way.
    return this.link.rhythm.speed < 4 && f[P.ads] < 0.5 ? start : null
  }
  /** What the read-out over the lanes says. */
  override readout(): Training {
    const t = this.tally, run = this.run, gun = this.g.self.gun, d = run?.drill, best = run ? bestOf(run.card, inHand(run.tape.load).gun) : null
    return {
      time: d ? (d instanceof Aim && run!.card.id === 'track' ? `${(d as Aim & { share: number }).share * 100 | 0} %` : clock(d.seconds)) : '', count: this.count, pips: d ? [d.done, d.many] : null, title: run ? run.card.name : GUN_NAMES[gun], best: run && this.rival ? `${this.rival.name} ${shown(run.card, this.rival.x)}` : run && best !== null ? `Best ${shown(run.card, best)}` : '',
      cells: d ? (d instanceof Race ? this.split(d) : d instanceof Aim ? [['Accuracy', share(d.hit, d.shots)], ['Kill', d.downs ? `${d.killing.toFixed(2)} s` : '-']] : [])
        : [['Shots', `${t.shots}`], ['Accuracy', share(t.hits, t.shots)], ['Headshots', share(t.heads, t.hits)], ['Last kill', t.last ? (t.last.hits === 1 ? 'One shot' : `${t.last.time.toFixed(2)} s`) : '-']],
      card: this.card, rhythm: this.rhythm, plot: this.run || this.lesson ? null : this.wall.plot, lesson: this.lesson?.told ?? null,
    }
  }
  /** At the last gate: how far ahead of our best, or behind it. */
  private split(d: Race): [string, string][] {
    const mine = d.splits.at(-1), theirs = (this.ghost.drill as Race | null)?.splits[d.splits.length - 1]
    return [['Clean slides', `${d.cancels}`], ...(this.ghost.drill ? [[this.rival ? 'To first place' : 'To your best', mine === undefined ? '-' : theirs === undefined ? 'Ahead' : `${mine <= theirs ? '-' : '+'}${Math.abs(mine - theirs).toFixed(2)}`] as [string, string]] : [])]
  }
  override dispose() { super.dispose(); this.rack.dispose(); this.wall.dispose(); this.strip.dispose(); this.gates.dispose(); this.ghost.dispose(); this.board.dispose() }
}
const place = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const share = (a: number, b: number) => (b ? `${Math.min(100, Math.round((a / b) * 100))}%` : '-')
const gap = (c: Card, x: number, was: number) => { const d = Math.abs(x - was); return c.unit === 's' ? `${d.toFixed(2)} s` : c.unit === 'cm' ? `${d.toFixed(1)} cm` : `${d.toFixed(1)} points` }
