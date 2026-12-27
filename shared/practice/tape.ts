/** A run as it was played: every move since it began. Played again under the same rules it comes to the same result, so a tape is the proof of a time, and a ghost to run against. */
import type { Load } from '../classes.ts'
import type { Command } from '../net.ts'
import type { Bench } from './bench.ts'
import type { Card, Drill } from './drill.ts'

export type Tape = { card: string; load: Load; seed: number; /** The step of the match in which it began. */ tick: number; moves: Command[] }
/** Each move: which keys, where to, where one looks, and how far behind the picture was. */
const SIZE = 20
/** Longer than any run. */
export const LONGEST = 60 * 130

export function pack(moves: readonly Command[]) {
  const d = new DataView(new ArrayBuffer(4 + moves.length * SIZE)); d.setUint32(0, moves[0]?.seq ?? 0, true)
  moves.forEach((c, i) => { const o = 4 + i * SIZE; d.setUint32(o, c.keys, true); d.setInt8(o + 4, Math.round(c.mx * 127)); d.setInt8(o + 5, Math.round(c.my * 127)); d.setFloat32(o + 8, c.yaw, true); d.setFloat32(o + 12, c.pitch, true); d.setFloat32(o + 16, c.view, true) })
  return new Uint8Array(d.buffer)
}
/** Nothing, when it cannot be a run. */
export function unpack(b: Uint8Array): Command[] | null {
  if (b.length < 4 + SIZE || (b.length - 4) % SIZE || b.length > 4 + LONGEST * SIZE) return null
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), from = d.getUint32(0, true), out: Command[] = []; if (from > 1e9) return null
  for (let o = 4; o < b.length; o += SIZE) {
    const c = { seq: from + out.length, keys: d.getUint32(o, true) & 16383, mx: d.getInt8(o + 4) / 127, my: d.getInt8(o + 5) / 127, yaw: d.getFloat32(o + 8, true), pitch: d.getFloat32(o + 12, true), view: d.getFloat32(o + 16, true) }
    if (![c.yaw, c.pitch, c.view].every(Number.isFinite) || Math.abs(c.yaw) > 1e5 || Math.abs(c.pitch) > 1.6 || Math.abs(c.mx) > 1 || Math.abs(c.my) > 1) return null
    out.push(c)
  }
  return out
}
/** Plays a tape step by step, for a ghost or for whoever wants to know if it is true. The bench may have been used for another one before. */
export class Player {
  readonly drill: Drill; private at = 0
  constructor(readonly bench: Bench, readonly tape: Tape, card: Card) { bench.fresh(tape.load); bench.from(tape.tick); bench.seq = tape.moves[0].seq - 1; this.drill = bench.going = card.make(bench, tape.seed) }
  get done() { return this.at >= this.tape.moves.length || this.drill.over }
  /** At most so many steps. True as long as there is more to come. */
  go(steps: number) { while (steps-- > 0 && !this.done) this.bench.play(this.tape.moves[this.at++]); return !this.done }
}
