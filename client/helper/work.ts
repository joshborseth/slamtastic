/** The helper: a second thread for whatever would hold the page up longer than a frame. It builds places, works out their film, takes pictures apart, and paints cards. client/helper.ts asks it. */
import { unpackLight } from '../../shared/light.ts'
import type { GameMap, Grade } from '../../shared/map.ts'
import { buildMap, type Group } from '../../shared/mesh.ts'
import { file, read } from '../file.ts'
import { paintCard } from './cards.ts'
import { paintCloths, type Painting } from './cloths.ts'
import { filmBox } from './film.ts'
import { blood, dirt, drops } from './glass.ts'
import { patterns } from './patterns.ts'
import { skyLight } from './sky.ts'

const PLACES: Record<string, () => Promise<GameMap>> = {
  drydock: () => import('../../shared/maps/drydock.ts').then(m => m.drydock), drydock_storm: () => import('../../shared/maps/drydock.storm.ts').then(m => m.drydockStorm),
  foundry: () => import('../../shared/maps/foundry.ts').then(m => m.foundry), foundry_night: () => import('../../shared/maps/foundry.night.ts').then(m => m.foundryNight),
  stormbreak: () => import('../../shared/maps/stormbreak.ts').then(m => m.stormbreak), stormbreak_night: () => import('../../shared/maps/stormbreak.night.ts').then(m => m.stormbreakNight),
  halden: () => import('../../shared/maps/halden.ts').then(m => m.halden), halden_storm: () => import('../../shared/maps/halden.storm.ts').then(m => m.haldenStorm),
  lowtown: () => import('../../shared/maps/lowtown.ts').then(m => m.lowtown), lowtown_dawn: () => import('../../shared/maps/lowtown.dawn.ts').then(m => m.lowtownDawn),
  medina: () => import('../../shared/maps/medina.ts').then(m => m.medina), medina_noon: () => import('../../shared/maps/medina.noon.ts').then(m => m.medinaNoon),
  crosswind: () => import('../../shared/maps/crosswind.ts').then(m => m.crosswind),
  range: () => import('../../shared/maps/range.ts').then(m => m.range), front: () => import('../../shared/maps/front.ts').then(m => m.front),
}
/** The mesh in lists that change threads without being copied. */
function packed(map: GameMap) {
  const mesh = buildMap(map), f = (l: Group['pos']) => new Float32Array(l)
  return { ...mesh, groups: new Map([...mesh.groups].map(([name, g]) => [name, { pos: f(g.pos), nor: f(g.nor), uv: f(g.uv), uv2: f(g.uv2), col: f(g.col), face: f(g.face), idx: g.pos.length / 3 > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx) }])) }
}
/** Cards are painted one at a time, so that a map somebody waits for is built between two of them and not after them all. */
let cards: Promise<unknown> = Promise.resolve()
const jobs = {
  /** A place by its name: what the rules know of it, and what is drawn. */
  place: async (id: string) => { const map = await PLACES[id](); return { map, mesh: packed(map) } },
  /** Only what the rules know of it, for whoever draws a plan. */
  map: async (id: string) => PLACES[id](),
  mesh: async (map: GameMap) => packed(map),
  film: async (g: Grade) => filmBox(g),
  /** The light of a sky, turned. The whole address again, as below. */
  sky: async (url: string, turn: number) => skyLight(new Uint8Array(await file(url)), turn),
  /** What tools/bake.ts wrote, unpacked. The page gives the whole address: this thread does not know the releases, and would fetch a second copy. In it are eight numbers that say what is in it, then all the rest. Null when there is none. */
  light: async (url: string) => {
    const got = await file(url).catch(e => { if (e.cause === 404) return null; throw e })
    // A server that has had the time to pack it better sends it without its own gzip.
    const zipped = got && new Uint8Array(got, 0, 2)[0] === 31
    return got && unpackLight(new Uint8Array(zipped ? await new Response(new Blob([got]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : got))
  },
  /** The ground of a player's card, as a file. */
  card: (i: number) => { const card = cards.then(() => paintCard(i)); cards = card.catch(() => {}); return card },
  cloths: (list: Painting[], w: number, h: number) => paintCloths(list, w, h, () => new Promise(r => setTimeout(r))),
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
  try { const r = await (jobs[job] as (...a: unknown[]) => Promise<unknown>)(...args as unknown[]); postMessage([n, r], { transfer: job === 'place' ? buffers((r as { mesh: Built }).mesh.groups) : job === 'map' ? [] : buffers(r) }) } catch (x) { console.error(x); postMessage([n, null, `${x}`]) }
})
