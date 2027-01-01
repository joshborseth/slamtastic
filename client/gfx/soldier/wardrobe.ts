/** What each choice in a look is made of: which pieces, and which tiles of which sheet they need. */
import type { Look } from '../../../shared/look.ts'
import { breath } from '../breath.ts'
import { spread } from '../spread.ts'
import { NAMES, REST } from './bones.ts'
import { HAIR } from './paint.ts'
import { CORNER, fresh, joined, parts, piece, type Change } from './parts.ts'
import { sheets } from './sheets.ts'

/** Name of the tile, its sheet, and its quarter there. tools/soldiers puts the corners where these say. */
type Tile = readonly [string, number, number]
type Thing = { names: string[]; tiles: Tile[] }
const face = (i: number): Tile => [`f${i}`, 4 + (i >> 2), i & 3], whole = (name: string, i: number): Tile[] => [0, 1, 2, 3].map(q => [name + q, i, q])
/** The scans whose clothes each outfit is put together from. Carriers, belts and pouches share a sheet. */
const GEAR = whole('w', 2), KITS: Tile[][] = [[0, 1], [0, 1], [1, 3], [1, 3]].map(l => [...l.flatMap(i => whole(`k${i}`, i)), ...GEAR])
/** The two outfits with cloth, boots and gloves of their own (tools/soldiers/operators.py). */
const OWN: Tile[] = [['o0', 11, 0], ['o1', 11, 1]]; KITS.push([...OWN, ['o2', 11, 2]], [...OWN, ...GEAR])
const SOFT: Tile = ['s0', 10, 1], ASSAULT: Tile = ['h1', 8, 0]
const HEADGEAR: Thing[] = [
  { names: [], tiles: [] }, { names: ['head1'], tiles: [ASSAULT] }, { names: ['head2'], tiles: [['h2', 8, 1]] }, { names: ['head3'], tiles: [['h3', 8, 2]] }, { names: ['head4'], tiles: [['e1', 7, 3]] },
  { names: ['head5'], tiles: [SOFT] }, { names: ['head6'], tiles: [SOFT] }, { names: ['head7'], tiles: [['s1', 10, 2]] }, { names: ['head8'], tiles: [['h8', 9, 0]] }, { names: ['head9'], tiles: [SOFT] },
  { names: ['head10'], tiles: [['o3', 11, 3]] },
]
const GOGGLES: Thing = { names: ['head1g'], tiles: [ASSAULT] }, SOFTS: Tile = ['m0', 10, 0], HARDS: Tile = ['m1', 10, 3]
const MASKED: Thing[] = [
  { names: [], tiles: [] }, { names: ['mask1'], tiles: [SOFTS] }, { names: ['mask2'], tiles: [HARDS] }, { names: ['mask3'], tiles: [SOFTS] }, { names: ['mask4'], tiles: [HARDS] }, { names: ['mask5'], tiles: [SOFTS] }, { names: ['mask6'], tiles: [HARDS] }, GOGGLES,
]

/** Heads are measured from here, as in tools/soldiers/gear.py: the way out in 48 by 24 directions. */
const EYES = REST[NAMES.indexOf('eyeR')], HEART = [0, EYES[1] + 0.02, EYES[2] + 0.085], WIDE = 48, HIGH = 24
/** How much light a cap leaves a spot `r` from the middle of the head, `up` rows from below. */
function shaded(c: Uint8Array, lon: number, up: number, r: number) {
  const from = Math.max(0, Math.floor(up))
  for (let l = from; l < HIGH && l < from + 8; l++) {
    const k = c[l * WIDE + lon] / 1000; if (!k) continue
    const below = Math.max(0, l - up), out = Math.max(0, Math.min(1, (k - r) / 0.03 + 0.25))
    return 1 - 0.72 * out * Math.exp(-below * 0.55)
  }
  return 1
}
/** What is under a helmet has to be smaller than it, and gets less light; so does a brow under the rim, the less the further below it is and the less the rim stands out. Hair that stands up stays at home. */
function under(names: string[], back: boolean): Change | undefined {
  const caps = names.filter(n => piece(n).cap).map(n => { const c = Uint8Array.from(atob(piece(n).cap!), x => x.charCodeAt(0)); return back && n === CAP ? c.map((_, i) => c[i - (i % WIDE) + ((i + WIDE / 2) % WIDE)]) : c })
  if (!caps.length) return
  return (at, i, raw) => {
    const o = i * 3, x = at[o] - HEART[0], y = at[o + 1] - HEART[1], z = at[o + 2] - HEART[2], r = Math.hypot(x, y, z)
    const lon = Math.min(WIDE - 1, Math.floor((Math.atan2(x, -z) / (2 * Math.PI) + 0.5) * WIDE)), lat = Math.min(HIGH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * HIGH))
    let most = r, light = 1
    for (const c of caps) { const k = c[lat * WIDE + lon] / 1000; if (k && k < most) most = k; light = Math.min(light, shaded(c, lon, (Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * HIGH, r)) }
    raw[i * CORNER + 31] *= light
    if (most < r) { if (raw[i * CORNER + 29] & HAIR) return true; const k = most / r; at[o] = HEART[0] + x * k; at[o + 1] = HEART[1] + y * k; at[o + 2] = HEART[2] + z * k }
  }
}
/** Worn the other way round. */
const behind: Change = (at, i, raw) => { const o = i * 3, n = new Int8Array(raw.buffer, raw.byteOffset + i * CORNER + 8, 3); at[o] *= -1; at[o + 2] = 2 * HEART[2] + 0.012 - at[o + 2]; n[0] = Math.max(-127, -n[0]); n[2] = Math.max(-127, -n[2]) }
const CAP = 'head5', HEADSET = 'head4'
/** The band of the headset is bent to the head it is on. */
function bent(face: number): Change {
  const { fits, arch: y0 } = piece(HEADSET) as unknown as { fits: number[][]; arch: number }, by = fits[face], last = by.length - 1
  return (at, i, raw) => {
    if (!raw[i * CORNER + 30]) return
    const o = i * 3, x = at[o], y = at[o + 1] - y0, r = Math.hypot(x, y), f = Math.max(0, Math.min(1, Math.atan2(x, y) / Math.PI + 0.5)) * last, l = Math.min(last - 1, Math.floor(f)), k = 1 - (by[l] + (by[l + 1] - by[l]) * (f - l)) / r
    at[o] = x * k; at[o + 1] = y0 + y * k
  }
}
const BACKS: Thing[] = [{ names: [], tiles: [] }, { names: ['pack0'], tiles: [['p0', 9, 1]] }, { names: ['pack1'], tiles: [['p1', 9, 2]] }, { names: ['pack2'], tiles: [['p2', 9, 3]] }, { names: ['pack3'], tiles: [['p2', 9, 3]] }, { names: ['pack4'], tiles: [['o2', 11, 2]] }]
export function outfit(look: Look) {
  const top = HEADGEAR[look.head], extra: Thing[] = [top]
  // The visor helmet covers the whole face. The assault helmet comes with goggles, unless something else is over the eyes.
  if (look.head !== 8) { extra.push(MASKED[look.mask]); if (look.head === 1 && ![4, 6, 7].includes(look.mask)) extra.push(GOGGLES) }
  const back = BACKS[look.pack], names = [`kit${look.kit}`, `face${look.face}`, ...back.names, ...extra.flatMap(e => e.names)], tiles: Tile[] = [...KITS[look.kit], face(look.face), ...back.tiles, ...extra.flatMap(e => e.tiles)]
  return { names, tiles, over: extra.flatMap(e => e.names) }
}
/** Fetches everything a look needs. */
export async function gather(look: Look) { await Promise.all(outfit(look).tiles.map(t => sheets.tile(...t))) }
/** The whole soldier as one mesh, the colour of their skin, and how much paler or darker the hands have to be to go with it. */
export async function dressed(look: Look) { await parts; await breath(); return spread.made(sewn(look)) }
export function* sewn(look: Look) {
  // A cap's peak would go through the breather's glass, so it is turned round. What is on the back sits on whatever is worn.
  const { names, over } = outfit(look); for (const name of names) if (fresh(name)) { piece(name); yield }
  const kit = piece(`kit${look.kit}`), a = kit.skin!, head = `face${look.face}`, b = piece(head).skin!, back = look.mask === 6, out = (kit.back as number) - 0.176
  const how: Record<string, Change | undefined> = { [head]: under(over, back), [CAP]: back ? behind : undefined, [HEADSET]: names.includes(HEADSET) ? bent(look.face) : undefined, [BACKS[look.pack].names[0]]: (at, i) => { at[i * 3 + 2] += out } }
  return { ...yield* joined(names.map(name => ({ name, change: how[name] }))), skin: b.map((x, i) => x / a[i]), tone: b }
}
