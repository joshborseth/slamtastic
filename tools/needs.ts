/** Which files each place needs, told from the map and from what stands in it. So a page can ask for all of them at once, long before it has read the map itself, and knows how much there is to come.
 *  Nothing breaks when a file is missing here: it is asked for a moment later, by whoever needs it. */
import { MATCH } from '../client/sound/pack.ts'
import { packsOf } from '../client/sound/places.ts'
import type { GameMap } from '../shared/map.ts'
import { PLACES } from '../shared/maps/index.ts'
import { MATERIALS, slopes } from '../shared/mesh.ts'
import { PROPS } from '../shared/props.ts'

const PLAIN = new Set(['glass', 'glow', 'lamp', 'molten', 'metal'])
const sheets = (name: string) => [`/tex/${name}_diff.webp`, slopes(name), `/tex/${name}_arm.webp`]
const surface = (name: string) => (PLAIN.has(name) ? [] : sheets(MATERIALS[name] ? name : 'concrete'))
type Skin = { name: string; extras?: Record<string, unknown> }
/** The pictures of a prop, out of the head of its file. */
async function pictures(name: string) {
  const b = await Bun.file(`public/props/${name}.glb`).arrayBuffer(), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, new DataView(b).getUint32(12, true)))) as { materials?: Skin[] }
  return (head.materials ?? []).flatMap(m => { const own = /^(?:@|tex:)(\w+)$/.exec(m.name)?.[1]; return own && MATERIALS[own] ? surface(own) : ['map', 'nor', 'arm', 'ao', 'glow'].flatMap(k => (m.extras?.[k] ? [`/props/t/${m.extras[k]}.webp`] : [])) })
}
const folder = (d: string) => [...new Bun.Glob('*').scanSync(`public/${d}`)].map(f => `/${d}/${f}`)
/** What every match needs, whoever is in it. The soldiers' and guns' own pictures come by who is there. */
const RULES = ['/slam.wasm', '/work.js', '/carry.js'], AIR = ['/tex/clouds.webp', '/tex/noise.webp', '/tex/sea.webp', slopes('cloth'), '/tex/grime.webp']
const TROOPS = ['/soldiers/parts.bin', '/soldiers/moves.bin', '/soldiers/camo.webp', ...folder('arms'), ...folder('fx'), ...['grenade', 'knife', 'sidekick'].flatMap(g => [`/guns/${g}.glb`, ...['base', 'nor', 'arm'].map(k => `/guns/${g}_${k}.webp`)]), ...['kit_far', 'kit'].flatMap(g => [`/guns/${g}.glb`, ...['base', 'nor', 'arm'].map(k => `/guns/${g}_${k}.webp`)]), ...folder('guns').filter(f => f.endsWith('_mags.glb'))]
const pack = (name: string) => `/sound/${name}.pack`
/** In the order a place is built in, so that nobody waits for a file behind one that is not wanted yet: the sky, light and walls, then their surfaces, then who and what stands there, then the sounds. Last comes what a match does not wait for: the wind, the announcers and the music. */
async function needsOf(map: GameMap, match: boolean) {
  const props = [...new Set(map.props.map(p => p.name))], stones = props.flatMap(p => { const g = PROPS[p]?.grain?.split(':')[0]; return g ? [`/tex/${g}_diff.webp`, slopes(g)] : [] })
  const mats = [...new Set(map.solids.filter(s => !s.hidden).map(s => s.mat)), ...(map.ground?.layers ?? [])], some = (l: string[]) => (match ? l : [])
  return [...new Set([
    ...some(RULES), `/sky/${map.sky}.hdr`, `/sky/${map.sky}.webp`, `/maps/${map.id}.light`, ...some(AIR), ...mats.flatMap(surface), ...stones, ...props.map(p => `/props/${p}.glb`), ...some(TROOPS),
    ...(await Promise.all(props.map(pictures))).flat(), ...some([...MATCH, 'voice', 'crew'].map(pack)), ...packsOf(map).map(pack), ...some(['van', 'red', 'score'].map(pack)),
  ])]
}
export async function needs(files: string[]) {
  const at = new Map(files.map((f, i) => [f, i])), out: Record<string, number[]> = {}
  for (const [id, map] of Object.entries<GameMap>(PLACES)) out[id] = (await needsOf(map, id !== 'front')).flatMap(f => at.get(f) ?? [])
  return out
}
