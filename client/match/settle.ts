/** The kick of a gun goes back by itself once it rests. Whoever has pulled the sight down against it meanwhile would then look too low, by just as much as they pulled.
 *  So what the hand took off the kick is given back to it while the kick goes: a sight held on somebody stays there, and one that was let climb comes back to where it was. */
import { turnBy } from './util.ts'

/** One way of turning: how far the hand is off to take the kick away. It never counts for more than the kick, unless that has shrunk under a hand that kept still. */
const held = (off: number, turned: number, kick: number) => Math.min(Math.max(0, -kick, off), Math.max(Math.min(0, -kick, off), off + turned))
/** Whether the kick goes by itself after a step: always, but for an automatic gun that goes on firing. The same as `goes` in core/fight.blood. */
export const rests = (auto: number, trigger: boolean, rounds: number, streak: number, reload: number) => !auto || !trigger || !rounds || !streak || reload > 0
export class Settle {
  private pitch = 0; private yaw = 0; private p = 0; private y = 0
  /** How far to turn the hand by now. */
  up = 0; side = 0
  /** After each step: where the hand looks, the kick before and after it, and whether the gun is at rest. */
  step(yaw: number, pitch: number, was: readonly [number, number], now: readonly [number, number], rests: boolean) {
    this.p = held(this.p, pitch - this.pitch, was[0]); this.y = held(this.y, turnBy(this.yaw, yaw), was[1]); this.up = this.side = 0
    if (rests) { this.up = this.back(this.p, was[0], now[0]); this.side = this.back(this.y, was[1], now[1]); this.p += this.up; this.y += this.side }
    this.pitch = pitch + this.up; this.yaw = yaw + this.side
  }
  private back(off: number, was: number, now: number) { return was * now > 0 && Math.abs(now) >= Math.abs(was) ? 0 : was * now > 0 ? -off * (1 - now / was) : -off }
}
