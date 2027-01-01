/** Writes down what the Foundry sounds like when nobody shoots, as the browser game works it out from the map (client/sound/places.ts), into godot/audio/foundry.json:
 *    bun tools/godot/sound_places.ts      again whenever the map or its sounds have changed
 *  `beds` go on all round, under the sky (`out`) and under a roof (`in`), so many dB beside their line in the mix. `hums` stand somewhere and go on; those with `every` come in the bursts of
 *  sparks or steam one sees there, `from` being where in its turn a burst stands when the clock starts. `strays` are heard now and then: every so many seconds, somewhere on a piece of the map
 *  (its middle, how far it reaches to each side, how it is turned), or `far` metres away and `up` above the ears. */
import { turn } from '../../client/gfx/hot.ts'
import { Places } from '../../client/sound/places.ts'
import { Space } from '../../client/sound/space.ts'
import { foundry as map } from '../../shared/maps/foundry.ts'

const known = new Set(Object.keys(JSON.parse(await Bun.file('godot/audio/index.json').text()))), round = (x: number) => +x.toFixed(3)
const beds = new Set<string>(), node = new Proxy({}, { get: (_, k) => (k === 'frequency' || k === 'Q' ? { setTargetAtTime() {} } : () => node) }) as any
const bank = { keep() {}, load: async () => {}, has: (n: string) => known.has(n), piecewise: (n: string) => { beds.add(n); return { name: n, loud: 0, secs: 1, many: 1, lead: 0, at: () => 0, piece: () => new Promise(() => {}) } } } as any
const places = new Places(bank, new Space(), { play() {}, hum: (name: string) => ({ name, set() {}, stop() {} }) as any }) as any
await places.enter(map); places.begin(map, places.scene, { createBiquadFilter: () => node, currentTime: 0 }, node)
const at = (b: { x: number; y: number; z: number }) => [b.x, b.y, b.z].map(round), life = (map.life ?? []).filter(l => l.every)
const hums = places.hums.map((h: any) => { const l = h.now && life.find(l => l.at[0] === h.at.x && l.at[1] === h.at.y && l.at[2] === h.at.z); return { name: h.hum.name, at: at(h.at), ...(l ? { kind: l.kind, every: l.every, from: round(turn(l)) } : {}) } })
const strays = places.strays.map(({ name, every, far, up, on }: any) => ({ name, every, ...(far ? { far } : {}), ...(up ? { up } : {}), ...(on ? { on: on.map((b: any) => [...at(b), round(b.w), round(b.d), round(b.yaw)]) } : {}) }))
const row = (x: unknown) => JSON.stringify(x), list = (x: unknown[]) => `[\n${x.map(row).join(',\n')}\n]`
await Bun.write('godot/audio/foundry.json', `{"out":${row(places.scene.out)},"in":${row(places.scene.in)},\n"hums":${list(hums)},\n"strays":${list(strays)}}\n`)
console.log([...beds].join(), hums.length, 'hums,', strays.length, 'strays; not in the port:', [...new Set([...hums, ...strays].map((x: any) => x.name).filter(n => !known.has(n)))].join() || 'none')
process.exit(0)
