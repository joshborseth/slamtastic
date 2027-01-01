/** What each choice in a look is made of: which pieces, and which tiles of which sheet they need. */
import type { Look } from '../../../shared/look.ts'
import { breath } from '../breath.ts'
import { spread } from '../spread.ts'
import { NAMES, REST } from './bones.ts'
import { EYE, HAIR } from './paint.ts'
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
/** Bare arms, plates, and the net and the hood (tools/soldiers/bodies.py). */
const ARMS: Tile = ['b0', 12, 0], PLATES: Tile = ['b1', 12, 1], RAGS: Tile = ['b2', 12, 2]; KITS[0] = [...OWN, ARMS, ...GEAR]; KITS[2] = [...OWN, PLATES, ...GEAR]; KITS.push([...OWN, RAGS, ...GEAR], [...OWN, RAGS, ...GEAR])
const SOFT: Tile = ['s0', 10, 1], ASSAULT: Tile = ['h1', 8, 0]
const HEADGEAR: Thing[] = [
  { names: [], tiles: [] }, { names: ['head1'], tiles: [ASSAULT] }, { names: ['head2'], tiles: [['h2', 8, 1]] }, { names: ['head3'], tiles: [['h3', 8, 2]] }, { names: ['head4'], tiles: [['e1', 7, 3]] },
  { names: ['head5'], tiles: [SOFT] }, { names: ['head6'], tiles: [SOFT] }, { names: ['head7'], tiles: [['s1', 10, 2]] }, { names: ['head8'], tiles: [['h8', 9, 0]] }, { names: ['head9'], tiles: [SOFT] },
  { names: ['head10'], tiles: [['o3', 11, 3]] }, { names: ['head10', 'head11', 'head11g'], tiles: [['o3', 11, 3], ['n1', 7, 2]] },
  // The hood with net and strips on it.
  { names: ['head7', 'head12'], tiles: [['s1', 10, 2], RAGS] },
]
const GOGGLES: Thing = { names: ['head1g'], tiles: [ASSAULT] }, SOFTS: Tile = ['m0', 10, 0], HARDS: Tile = ['m1', 10, 3], RUBBER: Tile = ['n0', 8, 3], STEEL: Tile = ['n1', 7, 2]
const MASKED: Thing[] = [
  { names: [], tiles: [] }, { names: ['mask1'], tiles: [SOFTS] }, { names: ['mask2'], tiles: [HARDS] }, { names: ['mask3'], tiles: [SOFTS] }, { names: ['mask4'], tiles: [HARDS] }, { names: ['mask5'], tiles: [SOFTS, STEEL] }, { names: ['mask6'], tiles: [HARDS] }, GOGGLES,
  // Over a balaclava, so that nothing of the head is left to see but what the mask leaves open.
  { names: ['mask1', 'mask8'], tiles: [SOFTS, RUBBER] }, { names: ['mask1', 'mask9'], tiles: [SOFTS, STEEL] }, { names: ['mask1', 'mask10'], tiles: [SOFTS, RUBBER] },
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
function under(names: string[], back: boolean, over = 0): Change | undefined {
  const caps = names.filter(n => piece(n).cap).map(n => {
    const c = Uint8Array.from(atob(piece(n).cap!), x => x.charCodeAt(0))
    // Right at the top some directions met nothing when this was measured: there it is as high as it is next to them, or the crown of a balaclava would stand out of a cap.
    for (let l = HIGH - 3; l < HIGH; l++) { const row = c.subarray(l * WIDE, l * WIDE + WIDE), low = Math.min(...[...row, ...c.subarray((l - 1) * WIDE, l * WIDE)].filter(k => k > 0)); if (row.some(k => k > 0) || l > HIGH - 3) for (let i = 0; i < WIDE; i++) if (!row[i] && Number.isFinite(low)) row[i] = low }
    return back && n === CAP ? c.map((_, i) => c[i - (i % WIDE) + ((i + WIDE / 2) % WIDE)]) : c })
  if (!caps.length) return
  return (at, i, raw) => {
    const o = i * 3, x = at[o] - HEART[0], y = at[o + 1] - HEART[1], z = at[o + 2] - HEART[2], r = Math.hypot(x, y, z)
    const lon = Math.min(WIDE - 1, Math.floor((Math.atan2(x, -z) / (2 * Math.PI) + 0.5) * WIDE)), lat = Math.min(HIGH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * HIGH))
    let most = r, light = 1
    for (const c of caps) { const k = c[lat * WIDE + lon] / 1000; if (k && k + over < most) most = k + over; light = Math.min(light, shaded(c, lon, (Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * HIGH, r)) }
    raw[i * CORNER + 31] *= light
    if (most < r) { if (raw[i * CORNER + 29] & HAIR) return true; const k = most / r; at[o] = HEART[0] + x * k; at[o + 1] = HEART[1] + y * k; at[o + 2] = HEART[2] + z * k }
  }
}
/** Black paint round the eyes, for whoever looks out through holes: in the sun bare skin would glow there. */
const blackened: Change = (at, i, raw) => {
  const o = i * 3, x = Math.abs(at[o]) - Math.abs(EYES[0]), y = at[o + 1] - EYES[1]
  if (!(raw[i * CORNER + 29] & EYE) && at[o + 2] < EYES[2] + 0.05 && x * x + y * y * 1.5 < 0.0016) raw[i * CORNER + 31] *= 0.12
}
/** And all round the quad goggles, past the temples: a sliver of skin beside them would be the brightest thing on him. */
const darkened: Change = (at, i, raw) => {
  const o = i * 3, y = at[o + 1] - EYES[1]
  if (!(raw[i * CORNER + 29] & EYE) && y > -0.05 && y < 0.07 && at[o + 2] < EYES[2] + 0.13) raw[i * CORNER + 31] *= 0.1
}
/** Worn the other way round. */
const behind: Change = (at, i, raw) => { const o = i * 3, n = new Int8Array(raw.buffer, raw.byteOffset + i * CORNER + 8, 3); at[o] *= -1; at[o + 2] = 2 * HEART[2] + 0.012 - at[o + 2]; n[0] = Math.max(-127, -n[0]); n[2] = Math.max(-127, -n[2]) }
const CAP = 'head5', HEADSET = 'head4', WOOL = 'mask1', SKULL = 'mask5', TUBES = 'head11', LENSES = 'head11g'
/** What is worn over the balaclava and presses it down. */
const OVER = /^mask(8|9|10)$/
/** The Raid helmet's strap goes under a mask, and not through its chin. */
const STRAPPED = 'head10', loose: Change = (at, i) => at[i * 3 + 1] < 1.645 && at[i * 3 + 2] < -0.035
/** One after the other, until one of them does not want it. */
const all = (...c: (Change | false | undefined)[]): Change | undefined => { const l = c.filter(x => !!x); return l.length ? (at, i, raw) => l.some(f => f(at, i, raw)) : undefined }
/** The Raider's shirt goes up to the chin, as wide as the throat. Wool is drawn over it in a tube that ends where the shoulders begin, and the throat goes inside, or they would cross in a fringe. */
const throat = (tube: boolean): Change => (at, i) => {
  const o = i * 3, x = at[o], z = at[o + 2] + 0.01, r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (1.564 - at[o + 1]) / 0.012)), to = tube ? 0.063 + 0.012 * Math.abs(x) / Math.max(r, 1e-4) : r * 0.6
  if (k > 0 && r > 0.02) { const f = 1 + k * (to / r - 1); at[o] = x * f; at[o + 2] = z * f - 0.01 }
}
/** Whatever lies under the rim of a hood is drawn in toward the middle of the head, by so much. */
const within = (much: number, from = 1.75): Change => (at, i) => {
  const o = i * 3, y = at[o + 1]; if (y < 1.6) return
  const k = 1 - much * Math.min(1, Math.max(0, (y - from) / 0.035, (at[o + 2] + 0.06) / 0.035))
  at[o] = HEART[0] + (at[o] - HEART[0]) * k; at[o + 1] = HEART[1] + (y - HEART[1]) * k; at[o + 2] = HEART[2] + (at[o + 2] - HEART[2]) * k
}
/** Cheeks and jaw under a mask, a little narrower than the wool over them. */
const drawn: Change = (at, i) => { const o = i * 3, k = 1 - 0.05 * Math.min(1, Math.max(0, (1.665 - at[o + 1]) / 0.02)); at[o] *= k; at[o + 2] = (at[o + 2] + 0.01) * k - 0.01 }
/** Nobody sees what a hood hides, and it would come through. */
const tucked: Change = (at, i) => at[i * 3 + 1] > 1.825 || (at[i * 3 + 2] > -0.01 && at[i * 3 + 1] > 1.62)
/** The quad goggles swing up on their arm when something else is before the eyes. */
const PIVOT = [1.752, -0.152], UP = [Math.cos(1.85), Math.sin(1.85)], SMALL = 0.8
const lifted: Change = (at, i, raw) => {
  const o = i * 3, y = (at[o + 1] - PIVOT[0]) * SMALL, z = (at[o + 2] - PIVOT[1]) * SMALL; if (y > 0.004) return
  const n = new Int8Array(raw.buffer, raw.byteOffset + i * CORNER + 8, 3), [, b, c] = n
  at[o + 1] = PIVOT[0] + y * UP[0] - z * UP[1]; at[o + 2] = PIVOT[1] + y * UP[1] + z * UP[0]; n[1] = b * UP[0] - c * UP[1]; n[2] = b * UP[1] + c * UP[0]
}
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
/** These wear the operator's shirt, which goes up to the chin. */
const TUCKED = [0, 2, 5, 6, 7]
export function outfit(look: Look) {
  const top = HEADGEAR[look.head], extra: Thing[] = [top]
  // The visor helmet covers the whole face. The assault helmet comes with goggles, unless something else is over the eyes.
  if (look.head !== 8) { extra.push(MASKED[look.mask]); if (look.head === 1 && ![4, 6, 7, 8, 9].includes(look.mask)) extra.push(GOGGLES) }
  const back = BACKS[look.pack], names = [`kit${look.kit}`, `face${look.face}`, ...back.names, ...extra.flatMap(e => e.names)], tiles: Tile[] = [...KITS[look.kit], face(look.face), ...back.tiles, ...extra.flatMap(e => e.tiles)]
  return { names, tiles, over: extra.flatMap(e => e.names) }
}
/** Fetches everything a look needs. */
export async function gather(look: Look) { await Promise.all(outfit(look).tiles.map(t => sheets.tile(...t))) }
/** The whole soldier as one mesh, the colour of their skin, and how much paler or darker the hands have to be to go with it. */
export async function dressed(look: Look) { await parts; await breath(); return spread.made(sewn(look)) }
export function* sewn(look: Look) {
  // A cap's peak would go through the glass of a breather or a gas mask and the brow of the steel face, so it is turned round. What is on the back sits on whatever is worn.
  const { names, over } = outfit(look); for (const name of names) if (fresh(name)) { piece(name); yield }
  const kit = piece(`kit${look.kit}`), a = kit.skin!, head = `face${look.face}`, b = piece(head).skin!, back = [6, 8, 9].includes(look.mask), out = (kit.back as number) - 0.176
  // Wool lies a little higher than the face under it, whatever presses on both.
  const hooded = look.head === 7 || look.head === 12, pressed = under(over.filter(n => OVER.test(n)), false, 0.0025), low = TUCKED.includes(look.kit), woollen = /mask(1|5)\b/.test(over.join()), deep = woollen && under(over.filter(n => OVER.test(n) || n === SKULL), false, -0.003)
  const wool = all(hooded && tucked, pressed, [CAP, 'head9'].some(n => over.includes(n)) && under(over.filter(n => n === CAP || n === 'head9'), back, -0.002), hooded && under(['head7'], false, -0.004), hooded && within(0.1), low && throat(true)), bare = all(under(over, back), look.head === 11 ? darkened : [1, 5, 9, 10, ...(hooded ? [3] : [])].includes(look.mask) && blackened, deep, woollen && look.mask > 7 && drawn, woollen && hooded && under(['head7'], false, -0.009), woollen && hooded && within(0.17, 1.72), woollen && low && throat(false))
  const up = [6, 7, 8].includes(look.mask) ? lifted : undefined
  const how: Record<string, Change | undefined> = { [head]: bare, [CAP]: back ? behind : undefined, [STRAPPED]: [5, 8, 9, 10].includes(look.mask) ? loose : undefined, [WOOL]: wool, [SKULL]: wool, [TUBES]: up, [LENSES]: up, [HEADSET]: names.includes(HEADSET) ? bent(look.face) : undefined, [BACKS[look.pack].names[0]]: (at, i) => { at[i * 3 + 2] += out } }
  if (hooded) for (const n of over) if (OVER.test(n)) how[n] = tucked
  return { ...yield* joined(names.map(name => ({ name, change: how[name] }))), skin: b.map((x, i) => x / a[i]), tone: b }
}
