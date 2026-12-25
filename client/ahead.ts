/** Brings the files of a place before anybody asks for them: the gun room while the page is still setting itself up, the place somebody most likely plays next while they are in the menus, the next map while the last match ends, and all of it at once when a match has been found.
 *  They land in the browser's own store. Whoever needs one asks for it as ever and has it at once, or waits for the same bytes. */
import { fetched, turn } from './carrier.ts'
import { line } from './file.ts'
import { FILES, NEEDS } from './files.ts'

const names = Object.keys(FILES), of = (place: string) => (NEEDS[place] ?? []).map(i => names[i])
/** How many bytes of each have arrived. */
const got = new Map<string, number>(), under = new Map<string, AbortController>()
/** Pictures that somebody waits for here. */
const wanted = new Map<string, { come: Promise<void>; go(): void }>(), go = (url: string) => { wanted.get(url)?.go(); wanted.delete(url) }
turn.of = url => {
  if (!under.has(url) && !list.includes(url)) return
  if (!wanted.has(url)) { let go = () => {}; const come = new Promise<void>(r => { go = r }); wanted.set(url, { come, go }) }
  return wanted.get(url)!.come
}
let list: string[] = [], wide = 0, busy = 0, now = '', heard = 0, spent = 0, since = 0

async function bring(url: string) {
  const off = new AbortController(); under.set(url, off); got.set(url, 0)
  try {
    let have = 0; const far = (n: number) => { got.set(url, n); heard += n - have; have = n }
    far(await fetched(url, far, off.signal)); got.set(url, FILES[url][1])
  } catch { got.delete(url); if (!off.signal.aborted) { line.dropped(); await new Promise(r => setTimeout(r, 1000)); list.push(url) } }
  under.delete(url); go(url)
}
async function work() {
  if (!busy++) since = performance.now()
  for (let url; busy <= wide && (url = list.shift()); ) await bring(url)
  if (!--busy) spent += performance.now() - since
}
export const ahead = {
  /** Everything one needs at this place, `many` files at a time. Asked for another place, it lets go of the last. */
  bring(place: string, many: number) {
    if (now !== place) { now = place; const all = of(place); for (const [url, off] of under) if (!all.includes(url)) off.abort(); list = all.filter(url => !got.has(url)); for (const url of wanted.keys()) if (!all.includes(url)) go(url) }
    wide = many; while (busy < wide && list.length) void work()
  },
  /** Bytes of this place that have arrived, bytes in all, and how many come in a second. */
  far(place: string) {
    let have = 0, all = 0
    for (const url of of(place)) { all += FILES[url][1]; have += got.get(url) ?? 0 }
    const time = spent + (busy ? performance.now() - since : 0)
    return { have, all, speed: time > 500 ? heard / time * 1000 : 5e6 }
  },
}
