/** The helper: a second thread for whatever would hold the page up longer than a frame. It builds places, works out their film, takes pictures apart, and paints cards. client/helper.ts asks it. */
import type { GameMap, Grade } from '../../shared/map.ts'
import { buildMap, type Group } from '../../shared/mesh.ts'
import { file, read } from '../file.ts'
import { paintCard } from './cards.ts'
import { filmBox } from './film.ts'
import { blood, dirt, drops } from './glass.ts'
import { patterns } from './patterns.ts'

const PLACES: Record<string, () => Promise<GameMap>> = {
  drydock: () => import('../../shared/maps/drydock.ts').then(m => m.drydock), drydock_storm: () => import('../../shared/maps/drydock.storm.ts').then(m => m.drydockStorm),
  foundry: () => import('../../shared/maps/foundry.ts').then(m => m.foundry), foundry_night: () => import('../../shared/maps/foundry.night.ts').then(m => m.foundryNight),
  stormbreak: () => import('../../shared/maps/stormbreak.ts').then(m => m.stormbreak), stormbreak_night: () => import('../../shared/maps/stormbreak.night.ts').then(m => m.stormbreakNight),
  range: () => import('../../shared/maps/range.ts').then(m => m.range), front: () => import('../../shared/maps/front.ts').then(m => m.front),
}
/** The mesh in lists that change threads without being copied. */
function packed(map: GameMap) {
  const mesh = buildMap(map), f = (l: Group['pos']) => new Float32Array(l)
  return { ...mesh, groups: new Map([...mesh.groups].map(([name, g]) => [name, { pos: f(g.pos), nor: f(g.nor), uv: f(g.uv), uv2: f(g.uv2), col: f(g.col), face: f(g.face), idx: g.pos.length / 3 > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx) }])) }
}
const jobs = {
  /** A place by its name: what the rules know of it, and what is drawn. */
  place: async (id: string) => { const map = await PLACES[id](); return { map, mesh: packed(map) } },
  mesh: async (map: GameMap) => packed(map),
  film: async (g: Grade) => filmBox(g),
  /** What tools/bake.ts wrote, unpacked: eight numbers that say what is in it, then all the rest. Null when there is none. */
  light: async (id: string) => {
    const got = await file(`/maps/${id}.light`).catch(e => { if (e.cause === 404) return null; throw e })
    return got && new Uint8Array(await new Response(new Blob([got]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  },
  /** The ground of a player's card, as a file. */
  card: async (i: number) => paintCard(i),
  glass: async () => ({ dirt: dirt(), blood: blood(), drops: drops() }),
  /** The patterns of the soldiers' cloth, one after another. */
  camo: async (url: string) => { const b = await read(url, r => r.blob()); return patterns(await createImageBitmap(b, { colorSpaceConversion: 'none' }).catch(() => createImageBitmap(b))) },
}
export type Jobs = typeof jobs
export type Built = Awaited<ReturnType<Jobs['mesh']>>

const buffers = (x: unknown, out: ArrayBuffer[] = []): ArrayBuffer[] => {
  if (ArrayBuffer.isView(x)) out.push(x.buffer as ArrayBuffer)
  else if (x instanceof Map) for (const v of x.values()) buffers(v, out)
  else if (x && typeof x === 'object' && !Array.isArray(x)) for (const v of Object.values(x)) buffers(v, out)
  return out
}
addEventListener('message', async e => {
  const [n, job, args] = e.data as [number, keyof Jobs, never]
  try { const r = await (jobs[job] as (...a: unknown[]) => Promise<unknown>)(...args as unknown[]); postMessage([n, r], { transfer: job === 'place' ? buffers((r as { mesh: Built }).mesh.groups) : buffers(r) }) } catch (x) { console.error(x); postMessage([n, null, `${x}`]) }
})
