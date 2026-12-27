/** Which ranked queue people belong in by what they hold, and the line that says why. */
import type { Input } from './net.ts'

type Hand = { name: string; pad: boolean }
/** Controllers have a queue to themselves: one mouse in a party takes all of it to the mice. */
export const handOf = (all: readonly { pad: boolean }[]): Input => (all.every(p => p.pad) ? 'pad' : 'mouse')
/** Whether some of them hold one thing and some the other. */
export const mixed = (all: readonly { pad: boolean }[]) => all.some(p => p.pad !== all[0].pad)
/** Why that is their queue, for `you` to read. */
export function whyQueue<T extends Hand>(all: readonly T[], you: T) {
  const input = handOf(all), who = all.filter(p => p.pad === (input === 'pad')), [one] = who
  return `${input === 'pad' ? 'Controller' : 'Mouse'} queue: ${who.length > 1 ? `${who.length === all.length ? 'all' : who.length} of you play` : one === you ? 'you play' : `${one.name} plays`} with a ${input === 'pad' ? 'controller' : 'mouse'}`
}
