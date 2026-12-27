/** First steps: a minute and a half in the Range that teaches what every match asks for. One thing at a time, and the next one comes when it was done. */
import * as L from '../../shared/layout.ts'
import { inSpot } from '../../shared/map.ts'
import { KICK } from '../../shared/practice/aim.ts'
import type { Place } from '../../shared/practice/bench.ts'
import type { Said } from '../../shared/practice/rhythm.ts'
import { TRACK } from '../../shared/practice/yard.ts'
import type { Game } from '../game.ts'
import { ALWAYS, LET_GO, PRESSED } from '../input/legs.ts'
import { settings, type Action } from '../settings.ts'
import type { Alone } from './alone.ts'
import type { V } from './util.ts'

/** What the screen says: which step of how many, what to do, with which keys, and how much of it is done. */
export type Told = { n: number; of: number; title: string; text: string; keys: Action[]; part: number }
type Step = { title: string; text: string; keys: Action[]; at?: Place; part: () => number }
const P = L.Player, TRACKS: Place = { x: TRACK.x0, z: TRACK.start + 2.6, yaw: 0 }
/** The room behind the wall: what is thrown has to end in it. */
const inRoom = (p: V) => p.x > 13.9 && p.x < 20.9 && p.z > -37.7 && p.z < -25
export class Lesson {
  private at = -1; private steps: Step[]; private rest = 0; private ran = 0; private slides = 0; private good = 0; private downs = 0; private held = 0; private landed = false
  constructor(private g: Game, private link: Alone, private go: (at: Place) => void, private landing: () => V | null) {
    const pad = g.input.using === 'pad', sprint = pad ? settings.padSprint : settings.sprint, u = g.rules.own.u, lethal = u[P.nades_of] > 0, throws = lethal || (u[P.tacs_of] > 0 && u[P.tac] !== L.STIM)
    this.steps = [
      { title: 'Sprint', text: sprint === ALWAYS ? 'Run forward. Sprint is automatic' : sprint === PRESSED || pad ? 'Press it and run along the track' : 'Hold it and run along the track', keys: pad ? ['sprint'] : ['forward', 'sprint'], at: TRACKS, part: () => this.ran / 1.2 },
      { title: 'Slide', text: 'Tap it while you sprint', keys: ['crouch'], part: () => this.slides },
      { title: 'Slide cancel', text: settings.slideEnd === LET_GO ? 'Slide, and let go early. You come out faster than you went in' : 'Slide, and tap it again early. You come out faster than you went in', keys: ['crouch'], part: () => this.good },
      { title: 'Three in a row', text: 'When the bar lights up, slide and cancel again', keys: ['crouch'], part: () => link.rhythm.chain / 3 },
      { title: 'Aim', text: 'Aim, and knock down three targets', keys: ['ads', 'fire'], at: { x: 0, z: 0, yaw: 0 }, part: () => this.downs / 3 },
      ...(throws ? [{ title: 'Throw', text: 'Look up until the dotted line ends in the room, and throw', keys: [lethal ? 'nade' : 'tac'] as Action[], at: { x: KICK.x, z: KICK.wall - 1.6, yaw: 0 }, part: () => +this.landed }] : []),
      { title: 'Plant', text: 'Stand on the site in the room and hold it until the bomb is planted', keys: ['use'], at: { x: KICK.x - 1.9, z: KICK.wall - 4, yaw: 0 }, part: () => this.held / L.PLANT },
    ]
    this.next()
  }
  get over() { return this.at >= this.steps.length }
  private next() { this.at++; this.rest = 0; const s = this.steps[this.at]; if (s?.at) this.go(s.at) }
  /** Leaves this step out. */
  skip() { this.next() }
  /** Which of the Range's helps the step needs: the beat of the slides, or the ways of throws. */
  get beats() { return this.at < 4 } get throws() { return this.steps[this.at]?.title === 'Throw' }
  slid(s: Said | null) { if (!s) this.slides = 1; else if (s.what === 'good') this.good = 1 }
  downed() { if (this.steps[this.at]?.title === 'Aim') this.downs++ }
  /** Whether we stand on the site. */
  get onSite() { const { x, y, z } = this.link.at, s = this.g.map.spots.find(s => s.kind === 3)!; return this.steps[this.at]?.title === 'Plant' && inSpot(s, x, y, z) }
  frame(dt: number) {
    const s = this.steps[this.at]; if (!s) return
    const { bench, rhythm } = this.link; if (rhythm.speed > 6.8) this.ran += dt
    if (this.onSite && bench.u(0, P.held) & L.USE) this.held += dt; else if (this.held < L.PLANT) this.held = 0
    const end = this.landing(); if (s.title === 'Throw' && end && inRoom(end)) this.landed = true
    // What was done stays done: whoever stops after the third slide has lost the chain before this is over.
    if (!this.rest && s.part() < 1) return
    if (!this.rest) this.g.sound.play('objective'); if ((this.rest += dt) > (s.title === 'Throw' ? 2.4 : 0.9)) this.next()
  }
  get told(): Told | null { const s = this.steps[this.at]; return s ? { n: this.at + 1, of: this.steps.length, title: s.title, text: s.text, keys: s.keys, part: this.rest ? 1 : Math.min(1, s.part()) } : null }
}
