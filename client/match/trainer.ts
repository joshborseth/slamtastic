/** The range as a trainer: counts every shot, says how long each target took, runs the drill and the course, and remembers the best of them. */
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import type { Training } from '../hud/trainer.ts'
import type { Prompt } from '../hud/types.ts'
import { Alone } from '../link.ts'
import { settings } from '../settings.ts'
import { Course, PAR, START, Yard } from './course.ts'
import { Drill, LINE } from './drill.ts'
import { Rack } from './rack.ts'
import { Targets } from './targets.ts'
import { V } from './util.ts'

const P = L.Player, SLOT = 'slamtastic-range', way = new V()
/** Something against the clock. `time` is below zero while it counts down, `extra` is what is added at the end. */
export interface Run {
  readonly name: string; readonly many: number; readonly what: string; time: number; done: number; extra: number
  frame(dt: number): void; fell(seat: number): void; mark(): { at: V; label: string } | null; over(): void
}
/** What came of a number of shots. */
class Tally {
  shots = 0; hits = 0; heads = 0; downs = 0; damage = 0; first = 0; kill = 0; timed = 0
  /** The last target: how long from the first hit, and how many hits. */
  last: { time: number; hits: number } | null = null
}
type Kept = { drill: Record<string, number>; course: number }
const kept = (): Kept => { try { const k = JSON.parse(localStorage.getItem(SLOT) ?? '{}') as Partial<Kept>; return { drill: k.drill ?? {}, course: k.course ?? 0 } } catch { return { drill: {}, course: 0 } } }

export class Trainer {
  readonly targets: Targets; readonly best = kept()
  run: Run | null = null
  private rack: Rack; private yard: Yard | null; private tally = new Tally(); private free = 0; private card: Training['card'] = null; private cardAge = 0; private inside = true; private gun = -1
  /** For each target: when it came up, when it was first hit, and how often. */
  private seen = new Map<number, { up: number; first: number; hits: number }>()
  /** Dead targets come back by themselves only when nothing is running. */
  private back = new Map<number, number>()
  constructor(readonly g: Game) {
    this.targets = new Targets(g); this.rack = new Rack(g, this.best); this.yard = g.map.ground ? new Yard(g.map.ground) : null
    if (this.yard) g.group.add(this.yard.group)
  }
  get ready() { return this.rack.ready }
  private get link() { return this.g.link as Alone }

  // ---- The targets ----
  clear() { this.back.clear(); this.seen.clear(); for (const t of this.targets.list) this.link.target(t.seat, false) }
  stand(seat: number, to?: { at: readonly number[]; size: readonly number[] }) { this.link.target(seat, true, to) }
  /** Everything as it was before: all of them up, each at its own place. */
  private reset() { const home = this.g.map.spots.filter(s => s.kind === 7); this.clear(); this.targets.list.forEach((t, i) => this.back.set(t.seat, 0.5 + i * 0.07)); home.forEach((s, i) => this.link.target(i + 1, false, { at: s.at, size: s.size })) }

  // ---- What happens ----
  shot() { this.tally.shots++ }
  heard(e: Happening) {
    const now = this.g.time, t = this.tally
    if (e.kind === L.E_SPAWN && e.a !== this.g.me) { this.seen.set(e.a, { up: now, first: -1, hits: 0 }); this.targets.get(e.a)?.rise() }
    if (e.kind === L.E_HIT && e.a === this.g.me && e.b !== e.a) {
      const s = this.seen.get(e.b) ?? { up: now, first: -1, hits: 0 }; this.seen.set(e.b, s)
      if (s.first < 0) { s.first = now; if (this.run && this.run.time > 0) { t.first += now - s.up; t.timed++ } }
      s.hits++; t.hits++; t.damage += e.v; if (e.nx === 2) t.heads++
      this.g.hud.number(new V(e.x, e.y, e.z), e.v, e.nx, e.ny === 1)
    }
    if (e.kind === L.E_KILL && e.b !== this.g.me) {
      const s = this.seen.get(e.b); t.downs++; if (s) { t.last = { time: now - s.first, hits: s.hits }; t.kill += now - s.first }
      this.link.target(e.b, false)
      if (this.run) this.run.fell(e.b); else this.back.set(e.b, 1.3)
    }
  }

  // ---- Against the clock ----
  private begin(run: Run) { this.run = run; this.tally = new Tally(); this.card = null; if (run.time < 0) this.g.sound.play('count'); else this.go() }
  private go() { const { sound } = this.g; this.tally = new Tally(); sound.play('drill'); sound.say('drill_go', 2) }
  /** Broken off. */
  stop(why = '') { if (!this.run) return; this.run.over(); this.run = null; this.reset(); this.g.sound.play('nope'); this.g.hud.banner('Stopped', why, 1800); this.tally = new Tally() }
  finish() {
    const run = this.run!, t = this.tally, { sound, hud } = this.g, gun = this.g.self.gun, time = run.time + run.extra, drill = run instanceof Drill, before = drill ? (this.best.drill[gun] ?? 0) : this.best.course, best = !before || time < before, par = drill ? Drill.par(gun) : PAR
    if (best) { if (drill) this.best.drill[gun] = time; else this.best.course = time; try { localStorage.setItem(SLOT, JSON.stringify(this.best)) } catch { /* A private window may refuse. */ } }
    const rank = time <= par ? 3 : time <= par * 1.25 ? 2 : time <= par * 1.6 ? 1 : 0, wanted = rank < 3 ? `${RANKS[rank + 1]} at ${(par * [1.6, 1.25, 1][rank]).toFixed(1)}` : ''
    this.card = {
      title: drill ? `Drill, ${GUN_NAMES[gun]}` : 'Course', time: clock(time), rank, name: RANKS[rank], best, gap: before ? time - before : 0, wanted,
      cells: [['Accuracy', share(t.hits, t.shots)], ...(drill ? [['First hit', t.timed ? `${(t.first / t.timed).toFixed(2)} s` : '-'], ['Kill', t.downs ? `${(t.kill / t.downs).toFixed(2)} s` : '-'], ['Heads', share(t.heads, t.hits)]] : [['Targets', `${7 - (run as Course).standing} of 7`], ['Added', run.extra ? `+${run.extra} s` : 'None'], ['Run', clock(run.time)]]) as [string, string][]],
    }
    this.cardAge = 0; run.over(); this.run = null; this.reset(); this.rack.write()
    sound.play('drillend'); sound.say(best && before ? 'drill_best' : 'drill_done', 3); hud.banner('', '', 1); this.tally = new Tally()
  }

  frame(dt: number) {
    const { g } = this, f = g.self.f, run = this.run, x = f[P.x], z = f[P.z]; this.free += dt
    if (g.self.gun !== this.gun && !run) { this.gun = g.self.gun; this.tally = new Tally() }
    for (const [seat, t] of this.back) if (t - dt <= 0) { this.back.delete(seat); this.stand(seat) } else this.back.set(seat, t - dt)
    if (run) { const was = run.time; run.time += dt; if (was < 0) { if (run.time >= 0) this.go(); else if (Math.ceil(run.time) !== Math.ceil(was)) g.sound.play('count') } run.frame(dt) }
    if (this.card && (this.cardAge += dt) > 14) this.card = null
    // Over the line into the yard: the course begins by itself.
    const inside = x < START.x; if (!run && this.yard && this.inside && !inside && z > START.z0 && z < START.z1) this.begin(new Course(this, this.yard)); this.inside = inside
    if (!this.run && this.yard) for (const h of this.yard.hoops) h.show(9, dt)
    this.rack.frame(dt, this.run)
  }
  /** What can be done where we stand. */
  prompt(): Prompt | null {
    const { g } = this, cam = g.view.camera, at = this.rack.near(cam.position, way.set(0, 0, -1).applyQuaternion(cam.quaternion)), use = g.input.used()
    if (!at) return null
    g.input.near = true
    if (at.kind === 'gun') { if (this.run) return null; if (use) { this.rack.take(at.gun); g.link.gun(at.gun, settings.gun === at.gun ? settings.kit : 0) } return { action: 'use', text: `Take the ${GUN_NAMES[at.gun]}`, hold: -1 } }
    if (use) { if (this.run) this.stop(); else this.begin(new Drill(this)) }
    return { action: 'use', text: this.run ? 'Stop' : 'Start the drill', hold: -1 }
  }
  /** What the read-out over the lanes says. */
  readout(): Training {
    const t = this.tally, run = this.run, gun = this.g.self.gun, drill = !run || run instanceof Drill, best = drill ? this.best.drill[gun] : this.best.course
    return {
      time: run ? clock(Math.max(0, run.time)) : '', count: run && run.time < 0 ? -run.time : 0, pips: run ? [run.done, run.many] : null, title: run ? run.name : GUN_NAMES[gun], best: best ? `Best ${clock(best)}` : '',
      cells: run ? [['Accuracy', share(t.hits, t.shots)], [run instanceof Course ? 'Targets left' : 'Kill', run instanceof Course ? `${run.standing}` : t.last ? `${t.last.time.toFixed(2)} s` : '-']] : [['Shots', `${t.shots}`], ['Accuracy', share(t.hits, t.shots)], ['Heads', share(t.heads, t.hits)], ['Last kill', t.last ? (t.last.hits === 1 ? 'One shot' : `${t.last.time.toFixed(2)} s`) : '-'], ['Hits', t.last ? `${t.last.hits}` : '-']],
      card: this.card,
    }
  }
  dispose() { this.targets.dispose(); this.rack.dispose(); if (this.yard) { this.yard.group.removeFromParent(); this.yard.dispose() } }
}
const RANKS = ['Unranked', 'Trained', 'Veteran', 'Expert'] as const
const share = (a: number, b: number) => (b ? `${Math.min(100, Math.round((a / b) * 100))}%` : '-')
export const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}` : s.toFixed(2))
export { LINE }
