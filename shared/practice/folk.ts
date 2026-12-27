/** Bodies for the drills that move like people who would rather not be hit. They are steered by keys under the rules, so they start, stop, slide and jump as a player does. They never shoot. */
import { armed } from '../classes.ts'
import * as L from '../layout.ts'
import type { Bench, Moves, Place } from './bench.ts'

const P = L.Player, SOUTH = Math.PI, WEST = Math.PI / 2, EAST = -Math.PI / 2
export type Dice = () => number
/** How somebody goes about it: how far they stray from where they belong, and how often a turn is a jump, a crouch or a slide. */
export type Temper = { reach: number; jump: number; low: number; slide: number; /** Steps from one turn to the next, at least and at most. */ least: number; most: number }
export const STRAFER: Temper = { reach: 4.2, jump: 0.12, low: 0.12, slide: 0.16, least: 16, most: 58 }
/** Behind something as high as a chin: only from side to side. */
export const PEEKER: Temper = { reach: 0.75, jump: 0, low: 0, slide: 0, least: 14, most: 44 }
const LOADS = [armed(0), armed(1), armed(7)]
/** What they carry, by their seat. */
export const loadOf = (seat: number) => LOADS[seat % LOADS.length]

/** They face south, where the firing line is, and go east and west. */
export class Folk {
  private way: 1 | -1 = 1; private left = 0; private what: 'strafe' | 'jump' | 'low' | 'slide' = 'strafe'; private at = 0
  /** When they came up, and when they were first hit, by the clock of the drill. */
  up = 0; first = -1
  constructor(private b: Bench, readonly seat: number, private home: Place, private temper: Temper, private dice: Dice) { this.appear(home) }
  appear(home: Place) { this.home = home; this.b.person(this.seat, loadOf(this.seat), { ...home, yaw: SOUTH }); this.way = this.dice() < 0.5 ? 1 : -1; this.left = this.at = 0; this.what = 'strafe' }
  get alive() { return this.b.u(this.seat, P.alive) === 1 }
  step() {
    const { b, seat, temper, home } = this; if (!this.alive) return
    const off = b.f(seat, P.x) - home.x
    if (--this.left <= 0) {
      this.way = off > temper.reach * 0.6 ? -1 : off < -temper.reach * 0.6 ? 1 : this.dice() < 0.72 ? (-this.way as 1 | -1) : this.way
      this.left = temper.least + Math.floor(this.dice() * (temper.most - temper.least)); this.at = 0
      const k = this.dice(); this.what = k < temper.jump ? 'jump' : k < temper.jump + temper.low ? 'low' : k < temper.jump + temper.low + temper.slide && Math.abs(off) < temper.reach * 0.5 ? 'slide' : 'strafe'
      if (this.what === 'slide') this.left = 70
    }
    // At the end of their reach they turn round, whatever they had in mind.
    if (off * this.way > temper.reach && this.what !== 'slide') this.way = -this.way as 1 | -1
    this.at++; b.steer(seat, this.moves())
  }
  private moves(): Moves {
    // Seen from the front their right is west.
    const side = -this.way
    if (this.what === 'slide') return { keys: L.SPRINT | (this.at > 30 && this.at < 46 ? L.CROUCH : 0), mx: 0, my: 1, yaw: this.way > 0 ? EAST : WEST }
    return { keys: (this.what === 'jump' && this.at < 4 ? L.JUMP : 0) | (this.what === 'low' ? L.CROUCH : 0), mx: side, my: 0, yaw: SOUTH }
  }
}
