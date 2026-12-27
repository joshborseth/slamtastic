/** What the legs are told: from presses of crouch, jump and sprint to the keys the rules know, for every way of sliding, cancelling and running that a player's hands may have learnt. */
import * as K from '../../shared/layout.ts'

/** What ends a slide. `EITHER`: another press, or letting go after a hold. `HOP`: another press, and a jump right after it only gets one up. */
export const EITHER = 0, AGAIN = 1, LET_GO = 2, HOP = 3
/** What a jump does in a slide: carry its speed into the air, or only end it. */
export const LEAP = 0, STAND = 1
/** How one runs: while sprint is held, from one press until one stops, or always. And when a run is a tactical sprint: by itself, after a second press, or while sprint is held. */
export const HELD = 0, PRESSED = 1, ALWAYS = 2
export const ITSELF = 0, TWICE = 1, PUSHED = 2
export type Ways = {
  slideEnd: number; slideJump: number
  /** A jump gets one up from a crouch and does no more. */
  standFirst: boolean
  /** Crouch lasts as long as it is held. */
  crouchHold: boolean
  sprint: number; tacSprint: number
  /** On a controller one press is a run until one stops, aims or shoots, and another press does not end it. */
  pad: boolean
}
/** One button: pressed since the last step, and down now. */
export type Press = { hit: boolean; hold: boolean }
export type Body = { sliding: boolean; grounded: boolean; speed: number }

/** Steps: how long a press waits for the slide once one is on the floor, how long a hold is until letting go counts (a tap is shorter, and a clean cancel later), how long after a cancel a jump is still part of it, how close two presses make a double one, how long a run takes to be fast enough for a slide, and how close crouch and jump come when a hand means both. */
const WAIT = 18, HOLD = 9, AFTER = 15, DOUBLE = 21, SOON = 12, BOTH = 4
export class Legs {
  /** Sits, and for how long already. */
  private low = false; private sat = 0
  /** Steps in which a press still wants to become a slide, and whether that one is to end as soon as it can. */
  private want = 0; private brief = false
  /** This slide is to end, how long ago the last one was ended, and whether there was one in the last step. */
  private up = false; private since = 99; private slid = false; private flew = false
  /** How long crouch has been down, and whether this press of jump has done its work. */
  private down = 0; private eaten = false
  private running = false; private flat = false; private last = 99
  /** For how many steps one has been running, and whether that is only now getting fast enough for a slide. */
  private ran = 0; private soon = false
  /** Down, or in a menu: everything begins anew. */
  still() { this.low = this.brief = this.up = this.slid = this.flew = this.eaten = this.running = this.flat = false; this.want = this.down = this.ran = this.sat = 0; this.since = this.last = 99 }
  /** One step. `push` is that they go forward, `busy` that they aim or shoot. Returns the keys for the legs. */
  step(crouch: Press, jump: Press, sprint: Press, push: boolean, busy: boolean, w: Ways, b: Body): number {
    this.since++; this.last++
    this.soon = push && !busy && !this.low && this.ran < SOON && b.grounded && b.speed <= K.RUN && (this.running || w.sprint === ALWAYS || sprint.hold || sprint.hit)
    this.sit(crouch, jump, sprint, w, b)
    let k = (jump.hit || jump.hold) && !this.eaten ? K.JUMP : 0
    if (this.low || (this.want > 0 && !this.soon) || (b.sliding && !this.up) || (crouch.hold && !b.grounded && !this.up)) k |= K.CROUCH
    this.run(sprint, push, busy, w); this.ran = this.running && push && !busy && !this.low ? this.ran + 1 : 0; this.sat = this.low ? this.sat + 1 : 0
    if (this.running && push && !(k & K.CROUCH && !b.sliding)) k |= K.SPRINT | (w.tacSprint === ITSELF || (w.tacSprint === TWICE ? this.flat : sprint.hold) ? 0 : K.EASY)
    return k
  }
  private sit(crouch: Press, jump: Press, sprint: Press, w: Ways, b: Body) {
    const over = this.slid && !b.sliding && !this.up, left = !crouch.hold && this.down > 0, long = this.down >= HOLD
    if (b.sliding && !this.slid) { this.up = this.brief; this.brief = false }
    if (!b.sliding) this.up = false
    // Down on the floor with crouch held: into a slide where the speed is there, else into a crouch.
    if (this.flew && b.grounded && crouch.hold && !crouch.hit && !b.sliding) { if (b.speed > K.RUN) this.want = WAIT; else this.low = true }
    this.flew = !b.grounded
    this.slid = b.sliding; this.down = crouch.hold ? this.down + 1 : 0
    if (crouch.hit) {
      if (b.sliding) this.up = this.up || w.slideEnd !== LET_GO
      else if (this.low && !w.crouchHold) this.low = false
      else if (this.want > 0) { this.want = WAIT; this.brief = true }
      else if (!b.grounded || b.speed > K.RUN || this.soon) this.want = WAIT
      else this.low = true
    }
    if (b.sliding) { this.want = 0; if (w.slideEnd === LET_GO ? !crouch.hold : w.slideEnd === EITHER && left && long) this.up = true }
    // Who has slowed down meanwhile only wants to sit. Whoever holds the button all the way through a slide stays down after it.
    else if (over && crouch.hold) this.low = true
    // A press in the air waits for the floor, however far down that is.
    else if (this.want > 0 && (b.grounded || w.crouchHold) && (--this.want === 0 || (b.grounded && b.speed <= K.RUN && !this.soon))) { this.low = b.grounded && (crouch.hold || !w.crouchHold); this.want = 0; this.brief = false }
    if (sprint.hit || (w.crouchHold && !crouch.hold)) this.low = false

    if (!jump.hold && !jump.hit) this.eaten = false
    if (jump.hit) {
      if (b.sliding && w.slideJump === STAND) this.up = this.eaten = true
      else if ((this.low && w.standFirst && b.grounded && this.sat >= BOTH) || (w.slideEnd === HOP && (this.up || this.since < AFTER))) this.eaten = true
      this.low = false
    }
    if (this.up) this.since = 0
  }
  private run(sprint: Press, push: boolean, busy: boolean, w: Ways) {
    const was = this.running && push
    if (w.sprint === HELD) this.running = sprint.hold
    else if (w.sprint === ALWAYS) this.running = true
    else { if (sprint.hit) this.running = w.pad || w.tacSprint === TWICE || !this.running; if (!push || (w.pad && busy)) this.running = false }
    if (sprint.hit) { if (was || this.last < DOUBLE) this.flat = true; this.last = 0 }
    if (!push || !this.running || this.low || busy) this.flat = false
  }
}
