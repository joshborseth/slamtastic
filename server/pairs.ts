/** Who plays whom: finds enough people of like strength in a queue, and splits them in two even sides without taking a party apart. */
import { PATIENT } from '../shared/modes.ts'

export type Unit = { rating: number; since: number; size: number }

/** How far apart the ratings in one match may be for somebody who has waited this long. */
const reach = (u: Unit, now: number) => 120 + ((now - u.since) / 1000) * 8
/** What it is worth to know each other, by the size of a party, and what a side is worth. */
const TOGETHER = [0, 0, 15, 30, 50]
const worth = (l: readonly Unit[]) => l.reduce((n, u) => n + (u.rating + TOGETHER[u.size]) * u.size, 0)
const largest = (l: readonly Unit[]) => Math.max(...l.map(u => u.size))
/** Both sides with `size` people each: parties against parties first, and then as even as it gets. Null when the parties do not add up to that. */
export function sides<U extends Unit>(g: readonly U[], size: number): [U[], U[]] | null {
  let best: [U[], U[]] | null = null, least = Infinity
  // The first one always stays on the first side: the other half of the splits are the same ones mirrored.
  for (let k = 1; k < 1 << g.length; k += 2) {
    const a = g.filter((_, i) => (k >> i) & 1); if (a.reduce((n, u) => n + u.size, 0) !== size) continue
    const b = g.filter((_, i) => !((k >> i) & 1)); if (b.reduce((n, u) => n + u.size, 0) !== size) continue
    const gap = Math.abs(largest(a) - largest(b)) * 1e6 + Math.abs(worth(a) - worth(b)); if (gap < least) { least = gap; best = [a, b] }
  }
  return best
}
/** How far apart the largest parties of the two sides are at best, for parties of these sizes, or Infinity if they do not make two sides. */
const KINDS = new Map<string, number>()
function apart(sizes: readonly number[], size: number) {
  const kind = [...sizes].sort().join(''); let n = KINDS.get(kind)
  if (n === undefined) { const s = sides(sizes.map(size => ({ size, rating: 0, since: 0 })), size); KINDS.set(kind, (n = s ? Math.abs(largest(s[0]) - largest(s[1])) : Infinity)) }
  return n
}
/** Every way to make `n` people out of ones, twos, threes and fours. */
const ways = (n: number, most = 4): number[][] => (!n ? [[]] : most < 1 ? [] : Array.from({ length: Math.floor(n / most) + 1 }, (_, k) => ways(n - k * most, most - 1).map(w => [...w, ...Array<number>(k).fill(most)])).flat())
const WAYS = Array.from({ length: 9 }, (_, n) => ways(n))
/** How long, in ms, somebody waits for others before they get people again whom they have met too often today. */
const FRESH = 45e3
/** The people a match can be made of, `size` in all, or null. Whoever has waited longest goes first and gets those who are nearest to them.
 *  With `me` only a match with that one in it counts. `worn` says who has met too often. */
export function pick<U extends Unit>(all: readonly U[], size: number, now: number, me?: U, worn: (a: U, b: U) => boolean = () => false): U[] | null {
  if (all.reduce((n, u) => n + u.size, 0) < size) return null
  // Forty of them a second are plenty: everybody else is asked again in a second.
  for (const one of me ? [me] : [...all].sort((a, b) => a.since - b.since).slice(0, 40)) {
    if (one.size > size / 2) continue
    const wide = reach(one, now), far = (u: Unit) => Math.abs(u.rating - one.rating), near = all.filter(u => u !== one && far(u) <= wide && (now - one.since > FRESH || !worn(one, u))).sort((a, b) => far(a) - far(b)).slice(0, 40); let best: U[] | null = null, least = Infinity
    // Nobody in a match may be farther than that from anybody else: so it lies between some rating and one that much higher.
    for (const low of [one, ...near.filter(u => u.rating < one.rating)]) {
      const here = [1, 2, 3, 4].map(n => near.filter(u => u.size === n && u.rating >= low.rating && u.rating <= low.rating + wide))
      for (const way of WAYS[size - one.size]) {
        const n = [0, 0, 0, 0]; for (const w of way) n[w - 1]++
        if (n.some((x, i) => x > here[i].length)) continue
        const g = [one, ...n.flatMap((x, i) => here[i].slice(0, x))], r = g.map(u => u.rating), gap = Math.max(...r) - Math.min(...r); if (gap >= least) continue
        const odd = apart(g.map(u => u.size), size / 2)
        if (odd < 2 || (odd < Infinity && g.some(u => u.size > 2 && now - u.since >= PATIENT * 1e3))) { least = gap; best = g }
      }
    }
    if (best) return best
  }
  return null
}
