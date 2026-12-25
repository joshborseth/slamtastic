/** What one hears of a victory move, on the winners' stage and in the locker: a roar, a laugh, hands that meet. */
import { I } from '../gfx/soldier/rig.ts'

export type Cry = 'hurt' | 'die' | 'effort' | 'cheer' | 'laugh'
/** Which voice goes with a face from `FACES`. */
export const voiceOf = (face: number) => ([6, 7, 12, 13].includes(face) ? 'f' : 'm')
/** Which of the `WINS` are loud, and the one that claps. */
const CRIES: Record<number, Cry> = { 2: 'cheer', 3: 'cheer', 7: 'effort', 9: 'laugh' }, CLAP = 4
export class MoveSounds {
  private was = -1; private far = 1; private closing = false
  constructor(private cry: (what: Cry) => void, private clap: () => void) {}
  /** Once a frame. `win` is the move that plays, `pos` where the bones are. */
  frame(win: number, pos: { distanceTo(p: any): number }[]) {
    if (win !== this.was && CRIES[win]) this.cry(CRIES[win])
    this.was = win; if (win !== CLAP) return
    // Two hands meet: heard the moment they part again.
    const far = pos[I.handR].distanceTo(pos[I.handL])
    if (this.closing && far > this.far && far < 0.24) this.clap()
    this.closing = far < this.far; this.far = far
  }
}
