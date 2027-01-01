/** Getting to know a map takes the bots seconds. Here it is kept on disk, for as long as neither the map, the rules nor the way they think about it change. */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Core } from '../../shared/core.ts'
import type { GameMap } from '../../shared/map.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { Ground, type Learnt } from './ground.ts'

const DIR = join(homedir(), '.cache/slamtastic/ground'), MOST = 60
const KINDS = { spots: Float32Array, first: Int32Array, start: Int32Array, from: Int32Array, cost: Float32Array, open: Uint8Array, stands: Int32Array, standOf: Int16Array, views: Uint32Array, tolls: Float32Array, hops: Int16Array } as const, NAMES = Object.keys(KINDS) as (keyof typeof KINDS)[]
/** How the bots think is part of what they know. */
const CODE = ['flow.ts', 'nav.ts', 'ground.ts'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join()

export const rulesNow = () => new WebAssembly.Module(readFileSync(process.env.WASM ?? new URL('../../public/slam.wasm', import.meta.url)))
/** One file: how long each list is, then the lists one after the other, each on a multiple of eight. */
export function packLearnt(l: Learnt) {
  const sizes = NAMES.map(k => l[k].byteLength), room = (n: number) => Math.ceil(n / 8) * 8, out = new Uint8Array(new SharedArrayBuffer(room(NAMES.length * 4) + sizes.reduce((n, s) => n + room(s), 0)))
  new Uint32Array(out.buffer, 0, NAMES.length).set(sizes); let o = room(NAMES.length * 4)
  for (const k of NAMES) { out.set(new Uint8Array(l[k].buffer, l[k].byteOffset, l[k].byteLength), o); o += room(l[k].byteLength) }
  return out
}
export function readLearnt(b: Uint8Array): Learnt {
  const sizes = new Uint32Array(b.buffer, b.byteOffset, NAMES.length), out: Record<string, unknown> = {}; let o = Math.ceil((NAMES.length * 4) / 8) * 8
  NAMES.forEach((k, i) => { out[k] = new KINDS[k](b.buffer as ArrayBuffer, b.byteOffset + o, sizes[i] / KINDS[k].BYTES_PER_ELEMENT); o += Math.ceil(sizes[i] / 8) * 8 })
  return out as Learnt
}
/** `dir` is where it is kept, and `most` how many maps there is room for. */
export function groundOf(rules: WebAssembly.Module, id: string | GameMap, dir = DIR, most = MOST): Ground {
  const core = Core.now(rules), map = typeof id === 'string' ? wholeMap(id) : id, w = core.world(map), key = Bun.hash(CODE + JSON.stringify([map.bounds, map.water, map.spots]), Bun.hash(w.u) as bigint).toString(36), file = join(dir, `${map.id}-${key}`); w.free()
  try { const b = readFileSync(file), all = new Uint8Array(b.length); all.set(b); utimesSync(file, new Date(), new Date()); return new Ground(core, map, readLearnt(all)) } catch { /* Nobody has been here before. */ }
  const g = new Ground(core, map)
  try {
    mkdirSync(dir, { recursive: true }); const now = `${file}.${process.pid}.${Math.floor(performance.now())}`; writeFileSync(now, packLearnt(g.learnt)); renameSync(now, file)
    const old = readdirSync(dir).map(f => ({ f, t: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(most); for (const { f } of old) rmSync(join(dir, f), { force: true })
  } catch { /* It is only a shortcut. */ }
  return g
}
