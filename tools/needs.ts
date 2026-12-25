/** Which files each place needs, told from the map and from what stands in it. So a page can ask for all of them at once, long before it has read the map itself, and knows how much there is to come.
 *  Nothing breaks when a file is missing here: it is asked for a moment later, by whoever needs it. */
import { packsOf } from '../client/sound/places.ts'
import type { GameMap } from '../shared/map.ts'
import { PLACES } from '../shared/maps/index.ts'
import { MATERIALS } from '../shared/mesh.ts'
import { PROPS } from '../shared/props.ts'

const PLAIN = new Set(['glass', 'glow', 'lamp', 'molten', 'metal'])
const surface = (name: string) => (PLAIN.has(name) ? [] : ['diff', 'nor', 'arm'].map(k => `/tex/${MATERIALS[name] ? name : 'concrete'}_${k}.webp`))
type Skin = { name: string; extras?: Record<string, unknown> }
/** The pictures of a prop, out of the head of its file. */
async function pictures(name: string) {
  const b = await Bun.file(`public/props/${name}.glb`).arrayBuffer(), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, new DataView(b).getUint32(12, true)))) as { materials?: Skin[] }
  return (head.materials ?? []).flatMap(m => { const own = /^(?:@|tex:)(\w+)$/.exec(m.name)?.[1]; return own && MATERIALS[own] ? surface(own) : ['map', 'nor', 'arm', 'ao', 'glow'].flatMap(k => (m.extras?.[k] ? [`/props/t/${m.extras[k]}.webp`] : [])) })
}
async function needsOf(map: GameMap) {
  const props = [...new Set(map.props.map(p => p.name))], stones = props.flatMap(p => { const g = PROPS[p]?.grain?.split(':')[0]; return g ? [`/tex/${g}_diff.webp`, `/tex/${g}_nor.webp`] : [] })
  const mats = [...new Set(map.solids.filter(s => !s.hidden).map(s => s.mat)), ...(map.ground?.layers ?? [])]
  return [...new Set([
    `/maps/${map.id}.light`, `/sky/${map.sky}.hdr`, `/sky/${map.sky}.webp`, ...packsOf(map).map(p => `/sound/${p}.pack`),
    ...props.map(p => `/props/${p}.glb`), ...mats.flatMap(surface), ...stones, ...(await Promise.all(props.map(pictures))).flat(),
  ])]
}
/** What every match needs, whoever is in it and wherever it is. The soldiers' and guns' own pictures come by who is there. */
const ALWAYS = [
  '/slam.wasm', '/work.js', '/soldiers/parts.bin', '/soldiers/moves.bin', '/soldiers/camo.webp', '/sound/game.pack', '/sound/voice.pack', '/tex/clouds.webp', '/tex/noise.webp', '/tex/sea.webp', '/tex/cloth_nor.webp',
  ...['arms', 'fx'].flatMap(d => [...new Bun.Glob('*').scanSync(`public/${d}`)].map(f => `/${d}/${f}`)),
  ...['grenade', 'knife', 'sidekick'].flatMap(g => [`/guns/${g}.glb`, ...['base', 'nor', 'arm'].map(k => `/guns/${g}_${k}.webp`)]),
]
export async function needs(files: Record<string, unknown>) {
  const out: Record<string, string[]> = { always: ALWAYS }
  for (const [id, map] of Object.entries<GameMap>(PLACES)) out[id] = await needsOf(map)
  for (const [id, list] of Object.entries(out)) out[id] = list.filter(f => files[f])
  return out
}
