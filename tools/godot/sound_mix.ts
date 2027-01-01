/** Writes down what the browser game's mix says, for godot/tests/audio/test_mix.gd to compare:  bun tools/godot/sound_mix.ts
 *  Every name the port knows, for everybody who can make the sound, with and without the competitive mix. */
import { level, lost, mix } from '../../client/sound/mix.ts'
import { surfaceOf } from '../../client/audio.ts'
import { foundry } from '../../shared/maps/foundry.ts'
import { solidsOf } from '../../shared/map.ts'

const names = [...(await Bun.file('godot/audio/mix.gd').text()).matchAll(/^\t\t"(\w+)": /gm)].map(m => m[1]), out: Record<string, unknown> = {}
for (const competitive of [true, false]) { mix.competitive = competitive; for (const n of names) for (const side of [undefined, 'foe', 'ours', 'mine'] as const) { const l = level(n, side); out[`${n} ${['', 'foe', 'ours', 'mine'].indexOf(side ?? '')} ${+competitive}`] = [l.loud, l.near, l.far, l.fall, l.rank, l.most, l.vary, l.wet, +l.told, l.wall, l.bright, +l.cue, +l.back, +l.feet, +l.scenery, ...[2, 15, 30].map(d => +lost(l, d).toFixed(4))] } }
const floors = Object.fromEntries([...new Set(solidsOf(foundry).map(s => s.mat))].filter(m => m && m !== 'none').map(m => [m, surfaceOf(m)]))
await Bun.write('godot/tests/audio/mix.json', `{"floors":${JSON.stringify(floors)},\n"levels":{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`)
console.log(names.length, 'sounds,', Object.keys(floors).length, 'floors')
// The page's sound keeps timers of its own.
process.exit(0)
