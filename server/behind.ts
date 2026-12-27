/** What somebody who watches is told, so many seconds after it happened. Otherwise the picture of a caster, or the second page of a player, would show one side where the other one is.
 *  It is held back here and not in the page, because a page can be changed. */
import type { ToClient } from '../shared/net.ts'
import type { Wire } from './person.ts'

/** Said about themselves and not about the match: they hear it at once. */
const NOW: readonly ToClient['t'][] = ['welcome', 'pong', 'say', 'old']
/** For how long pictures wait for a line that is full, beyond their time, in ms. */
const SLOW = 10e3
type Held = { at: number; t: ToClient['t'] | null; x: string | Uint8Array }

export class Behind {
  private held: Held[] = []
  /** The last of every kind they have heard of the match they see. */
  private scene = new Map<ToClient['t'], string>()
  /** While `on` they watch. Afterwards they see the match to its end, and are with the others again. */
  on = true
  constructor(private now: () => number, public ms: number) {}
  /** Whether this is something that has to wait. */
  static holds(m: ToClient) { return !NOW.includes(m.t) }
  add(t: ToClient['t'] | null, x: string | Uint8Array) { this.held.push({ at: Math.max(this.now() + (this.on ? this.ms : 0), this.held.at(-1)?.at ?? 0), t, x }) }
  /** Says what is due. False once all of it is said and they do not watch any more. */
  flush(line: Wire | null) {
    const now = this.now(); let n = 0
    for (const { at, t, x } of this.held) {
      if (at > now) break
      if (t === null) { if (line?.full()) { if (now - at < SLOW) break } else line?.send(x) }
      else { if (t === 'match' || t === 'lobby' || t === 'veto') this.scene.clear(); this.scene.set(t, x as string); line?.send(x) }
      n++
    }
    if (n) this.held.splice(0, n)
    return this.on || this.held.length > 0
  }
  /** Their page came back: it hears again what it knew. False if it has nothing of the match, neither heard nor on its way. Then it is told anew, and what waits from before, such as how the match ended, must not come first. */
  again(line: Wire | null) {
    for (const x of this.scene.values()) line?.send(x)
    if (this.scene.size || this.held.some(h => h.t === 'match')) return true
    this.held = []; return false
  }
}
