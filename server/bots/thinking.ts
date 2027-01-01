/** Bots think on a thread of their own: most steps cost them next to nothing, but now and then one looks for a way through the whole map, and people in other matches must not feel that. */
import { Core } from '../../shared/core.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { Ground } from './ground.ts'
import { readLearnt } from './grounds.ts'
import { Minds, type Move, type Step, type Table } from './minds.ts'

/** What the thread is told: the rules first of all, then of matches that begin, go on and end, and what a map is like once somebody has learnt that. */
export type Told = { t: 'rules'; wasm: ArrayBuffer } | ({ t: 'begin' } & Table) | ({ t: 'step' } & Step) | { t: 'end'; run: number } | { t: 'learnt'; map: string; bytes: Uint8Array }
/** `need` is a map nobody here knows yet, `ready` a match whose bots can play. */
export type Says = { t: 'need'; map: string } | { t: 'ready'; run: number } | { t: 'moves'; run: number; moves: Move[] }

declare const self: Worker
/** How many maps are kept that nobody plays on any more: one is several megabytes. */
const SPARE = 1
const minds = new Minds(), grounds = new Map<string, Ground>(), waiting = new Map<number, Table>(), say = (s: Says) => self.postMessage(s)
let rules: WebAssembly.Module
const begin = (t: Table, g: Ground) => {
  minds.begin(t, g); grounds.delete(t.map); grounds.set(t.map, g); say({ t: 'ready', run: t.run })
  const idle = [...grounds.keys()].filter(m => !minds.on(m)); for (const m of idle.slice(0, Math.max(0, idle.length - SPARE))) grounds.delete(m)
}
self.onmessage = ({ data: m }: MessageEvent<Told>) => {
  if (m.t === 'rules') rules = new WebAssembly.Module(m.wasm)
  else if (m.t === 'step') say({ t: 'moves', run: m.run, moves: minds.step(m) })
  else if (m.t === 'end') { waiting.delete(m.run); minds.end(m.run) }
  else if (m.t === 'begin') { const g = grounds.get(m.map); if (g) return begin(m, g); const asked = [...waiting.values()].some(t => t.map === m.map); waiting.set(m.run, m); if (!asked) say({ t: 'need', map: m.map }) }
  else { const g = new Ground(Core.now(rules), wholeMap(m.map), readLearnt(m.bytes)); for (const [run, t] of waiting) if (t.map === m.map) { waiting.delete(run); begin(t, g) } }
}
