/** Alone on a map: counts every shot, listens to every slide, and shows where a throw would go and what is where. The Range adds its own to it: see yard.ts. */
import * as L from '../../shared/layout.ts'
import { callAt } from '../../shared/map.ts'
import { endsOf } from '../../shared/modes.ts'
import type { Happening } from '../../shared/net.ts'
import type { Place } from '../../shared/practice/bench.ts'
import type { Said } from '../../shared/practice/rhythm.ts'
import type { Game } from '../game.ts'
import type { Rhythmic, Training } from '../hud/trainer.ts'
import type { Prompt } from '../hud/types.ts'
import type { Alone } from './alone.ts'
import { Arcs } from './arc.ts'
import { Targets } from './targets.ts'
import { Throws } from './throws.ts'
import { V } from './util.ts'

const P = L.Player, KNOWN = 240
/** What came of a number of shots fired just so. */
export class Tally {
  shots = 0; hits = 0; heads = 0
  /** The last target: how long from the first hit, and how many hits. */
  last: { time: number; hits: number } | null = null
}
export class Trainer {
  readonly targets: Targets
  protected arcs: Arcs; readonly lineups: Throws; protected tally = new Tally(); protected gun = -1
  /** Whether we want to see where throws go. */
  protected aid = true; private asked = false; private thrown = 0
  /** For each target: when it was first hit, and how often. */
  protected seen = new Map<number, { first: number; hits: number }>()
  /** Our speed over the last seconds, a number for each second step, for the picture. */
  private trail = new Float32Array(KNOWN); private head = 0; private said: Said | null = null; private saidAge = 99; private shownBeat = 0; protected rhythm: Rhythmic
  constructor(readonly g: Game) {
    this.targets = new Targets(g); this.arcs = new Arcs(g.rules, g.map); this.lineups = new Throws(g.rules, g.map); g.group.add(this.arcs.group, this.lineups.group)
    this.rhythm = { a: 0, beat: 'run', since: 9, rest: 0, legs: 1, chain: 0, best: 0, mean: 0, speed: 0, said: null, age: 99, trail: this.trail, head: 0 }
    this.link.onStep = () => this.step(); this.link.onSlide = s => this.slid(s)
  }
  get ready(): Promise<unknown> { return Promise.resolve() }
  protected get link() { return this.g.link as Alone }
  protected get run() { return this.link.run }
  /** Nobody moves while a clock counts down. */
  get still() { return !!this.run?.drill.still }
  /** Counts down in the middle of the picture. */
  get count() { const d = this.run?.drill; return d?.still ? -d.n / 60 : 0 }

  // ---- What happens ----
  shot() { this.tally.shots++ }
  /** Something leaves our hand: 3 the lethal, 6 the tactical, with what a frag still has to burn. */
  threw(did: number, burns: number) { this.arcs.threw(did, burns) }
  heard(e: Happening) {
    const now = this.g.time, t = this.tally
    if (e.kind === L.E_HIT && e.a === this.g.me && e.b !== e.a) {
      const s = this.seen.get(e.b) ?? { first: now, hits: 0 }; this.seen.set(e.b, s); s.hits++; t.hits++; if (e.nx === 2) t.heads++
      this.g.hud.number(new V(e.x, e.y, e.z), e.v, e.nx, e.ny === 1)
    }
    if (e.kind === L.E_KILL && e.b !== this.g.me) { const s = this.seen.get(e.b); if (s) t.last = { time: now - s.first, hits: s.hits }; this.seen.delete(e.b) }
  }
  /** A slide has begun, or it is clear what it was worth. */
  protected slid(s: Said | null) {
    if (!s) return
    this.said = s; this.saidAge = 0; if (!this.beats) return
    const { sound, input } = this.g, { chain } = this.link.rhythm
    if (s.what === 'good') { sound.play('tick', { as: 'rhythm', rate: Math.min(2, 0.9 + chain * 0.07), gain: 0.9 }); input.shake(0.05, 0.3, 40) }
    else if (s.what !== 'late') sound.play('nope', { gain: 0.6 })
  }
  /** After each step of the rules. */
  protected step() { const { bench, rhythm } = this.link; if (bench.now % 2 === 0) { this.trail[this.head] = rhythm.speed; this.head = (this.head + 1) % KNOWN } }

  /** Whether the beat of our slides is shown, and the ways of throws. */
  protected get beats() { return this.aid && this.link.rhythm.beat !== 'run' }
  protected get throws() { return this.aid }
  /** The button of the scoreboard, which nobody needs alone. */
  protected pressed() { this.aid = !this.aid }
  frame(dt: number) {
    const { g, link } = this, { bench, rhythm } = link
    if (g.input.scores && !this.asked) { this.pressed(); g.sound.play('toggle') } this.asked = g.input.scores
    if (g.self.gun !== this.gun) { if (!this.run) this.tally = new Tally(); this.gun = g.self.gun }
    const rest = bench.f(0, P.slide_cd), legs = bench.f(0, P.burst) * L.BURST * (bench.u(0, P.perks) & L.PK_DOUBLE ? 2 : 1); this.saidAge += dt
    this.shownBeat += ((this.beats ? 1 : 0) - this.shownBeat) * (1 - Math.exp(-dt * 8))
    Object.assign(this.rhythm, { a: this.shownBeat, beat: rhythm.beat, since: rhythm.since, rest, legs, chain: rhythm.chain, best: rhythm.best, mean: rhythm.mean, speed: rhythm.speed, said: this.said, age: this.saidAge, head: this.head })
    this.lineups.frame(this.aid && g.alive && !g.over, g.self.f, g.view.camera, dt)
    this.arcs.frame(this.throws && g.alive && !g.over, dt, g.view.renderer.domElement.height); const end = this.arcs.last; if (end) this.thrown = Math.hypot(end.x - g.self.f[P.x], end.z - g.self.f[P.z])
  }
  // ---- From place to place ----
  /** Where one can be put at once: before every hill and site, and where each side starts. */
  get places(): [name: string, at: Place][] {
    const { map } = this.g, of = (kind: number) => map.spots.filter(s => s.kind === kind), start = (team: number) => of(1).find(s => s.team === team)
    const all: [string, readonly number[] | undefined, number][] = [...of(2).map((s, i): [string, readonly number[], number] => [map.zones[i], s.at, 0]), ...of(3).map((s, i): [string, readonly number[], number] => [`Site ${'AB'[i]}: ${map.sites[i]}`, s.at, 0]), ...endsOf(map.id).map((end, t): [string, readonly number[] | undefined, number] => [`${end} start`, start(t)?.at, start(t)?.yaw ?? 0])]
    return all.flatMap(([name, at, yaw]) => { const free = at && this.free(at); return free ? [[name, { ...free, yaw }] as [string, Place]] : [] })
  }
  /** Room to stand, as near to a place as there is any. */
  private free([x, y, z]: readonly number[]) {
    const { rules } = this.g, down = new V(0, -1, 0), n = new V(), from = new V()
    for (let r = 0; r < 5; r += 0.5) for (let k = 0; k < (r ? 12 : 1); k++) { const a = (k * Math.PI) / 6; from.set(x + Math.sin(a) * r, y + 1.5, z + Math.cos(a) * r); const t = rules.cast(from, down, 4, n), floor = from.y - t; if (t < 3 && rules.fits(from.x, floor + 0.02, from.z)) return { x: from.x, y: floor, z: from.z } }
    return null
  }
  go(at: Place) { const { g, link } = this; if (this.run) return; link.bench.put(0, at); g.input.yaw = at.yaw; g.input.pitch = 0; g.view.cut = true; g.sound.play('spawn') }

  /** Where to go next. */
  mark(): { at: V; label: string } | null { return null }
  /** What can be done where we stand. */
  prompt(): Prompt | null { const l = this.lineups.here; return l ? { action: l.did === 3 ? 'nade' : 'tac', text: this.lineups.say(l), hold: -1 } : null }
  /** What the read-out at the top says. */
  readout(): Training {
    const f = this.g.self.f, where = callAt(this.g.map.calls, f[P.x], f[P.y], f[P.z])?.name
    return { time: '', count: 0, pips: null, title: this.g.map.name, best: '', cells: [['Place', where ?? '-'], ['Speed', `${this.link.rhythm.speed.toFixed(1)} m/s`], ['Throw lands', this.thrown ? `${this.thrown.toFixed(0)} m` : '-']], card: null, rhythm: this.rhythm }
  }
  dispose() { this.targets.dispose(); this.arcs.dispose(); this.lineups.dispose() }
}
