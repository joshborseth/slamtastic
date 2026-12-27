/** What a material is made of, as far as bullets, boots and slides care. */
import { linear, MATERIALS } from '../../../shared/mesh.ts'

export type Surface = 'stone' | 'brick' | 'plaster' | 'metal' | 'wood' | 'sand' | 'dirt' | 'grass' | 'glass' | 'leaves' | 'cloth' | 'water' | 'snow'
const NAMES: [RegExp, Surface][] = [
  [/glass/, 'glass'], [/water|sea/, 'water'], [/snow|ice|trodden/, 'snow'], [/leaves|foliage|hedge|thatch|palm(?!_?bark)/, 'leaves'], [/cloth|canvas|tarp|sail|sack|bag|rope/, 'cloth'], [/grass|moss/, 'grass'], [/sand(?!stone)|dunes|beach/, 'sand'], [/dirt|mud|soil|gravel|path/, 'dirt'],
  [/container|corrugated|plate|tread|painted|rust|shutter|metal|steel|iron|copper|grate/, 'metal'], [/plank|wood|log|timber|bark|crate|deck|bamboo|larch|parquet/, 'wood'], [/brick|rooftile/, 'brick'], [/plaster|tile|stucco|bluewash|peeling|whitewash/, 'plaster'],
]
const known = new Map<string, Surface>()
export function surfaceOf(mat: string): Surface {
  let s = known.get(mat)
  if (!s) known.set(mat, (s = NAMES.find(n => n[0].test(mat))?.[1] ?? 'stone'))
  return s
}
type RGB = [number, number, number]
const DUST: Partial<Record<Surface, RGB>> = { wood: [0.4, 0.29, 0.18], sand: [0.62, 0.52, 0.37], dirt: [0.3, 0.23, 0.16], grass: [0.24, 0.2, 0.12], glass: [0.7, 0.76, 0.78], leaves: [0.18, 0.26, 0.08], cloth: [0.5, 0.47, 0.42], water: [0.75, 0.82, 0.85], snow: [0.85, 0.9, 0.96], metal: [0.3, 0.3, 0.3], plaster: [0.7, 0.68, 0.63] }
const tones = new Map<string, RGB>()
/** The colour of the dust it gives off: paler than the thing itself. */
export function dustOf(mat: string, tint = 0xffffff): RGB {
  const key = `${mat}:${tint}`; let c = tones.get(key)
  if (!c) {
    const s = surfaceOf(mat), own = MATERIALS[mat], base = DUST[s] ?? (own ? own.albedo.map(x => x * (own.gain ?? 1)) as RGB : [0.4, 0.39, 0.37]), t = s === 'metal' || s === 'glass' || s === 'water' ? [1, 1, 1] : linear(tint)
    const l = base.map((x, i) => x * (0.35 + 0.65 * t[i])) as RGB
    tones.set(key, (c = l.map(x => Math.min(0.85, x * 0.75 + 0.14)) as RGB))
  }
  return c
}
