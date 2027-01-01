/** What a player can change about their soldier. Everything here is only for the eye: all soldiers are hit in the same place. */
export type Look = {
  /** Which person, and how broad (0 to 1). */
  face: number; build: number
  head: number; mask: number; kit: number; pack: number
  cloth: string; vest: string; gear: string; camo: number
  gun: string; gunCamo: number
  /** The pistol's own camouflage. */
  sideCamo: number
  /** Worn on the arm, with up to five letters on the vest. */
  patch: number; tag: string
  /** The move on the winners' stage. */
  win: number
  card: number; title: number
}
export const FACES = ['Rook', 'Slate', 'Hale', 'Vance', 'Cole', 'Onyx', 'Wren', 'Sable', 'Flint', 'Dune', 'Frost', 'Marsh', 'Ember', 'Lark']
export const HEADS = ['Bare head', 'Assault helmet', 'Night vision', 'Patrol helmet', 'Headset', 'Field cap', 'Beanie', 'Hood', 'Visor helmet', 'Beret', 'Raid helmet', 'Quad goggles', 'Ragged hood']
export const MASKS = ['None', 'Balaclava', 'Respirator', 'Shemagh', 'Shades', 'Skull', 'Breather', 'Goggles', 'Gas mask', 'Steel face', 'Demon']
export const KITS = ['Light rig', 'Plate carrier', 'Heavy armor', 'Recon', 'Siege armor', 'Raider', 'Shroud', 'Field jacket']
/** What is carried on the back. */
export const PACKS = ['Plates only', 'Radio', 'Breacher', 'Medic', 'Assault pack', 'Patrol pack']
/** Patterns for cloth. */
export const CAMOS = ['Plain', 'Woodland', 'Digital', 'Tiger', 'Splinter', 'Fleck', 'Brush', 'Contour', 'Hex']
/** Patterns for guns: the first ones take the gun's colour, the rest bring their own. The last nine are for winners: one for each division, a wreath, and what falls from the roof after a final. Everybody has them all. */
export const GUN_CAMOS = ['Plain', 'Woodland', 'Digital', 'Tiger', 'Splinter', 'Gold', 'Damascus', 'Forged Carbon', 'Oil Slick', 'Ember', 'Nebula', 'Tide', 'Neon Grid', 'Aurora', 'Cherry Lacquer', 'Circuit', 'Prism', 'Storm', 'Kintsugi', 'Riot',
  'Cast Iron', 'Cold Steel', 'Cobalt Bloom', 'Titanium Scale', 'Osmium', 'Iridium', 'Slammer', 'Laurel', 'Confetti']
/** `emblem(patchId(i))` in client/ui/emblems.ts draws them, in this order. */
export const PATCHES = ['Vanguard', 'Redline', 'Dead Calm', 'Gray Wolf', 'Talon', 'Bull Rush', 'Pit Viper', 'Night Watch', 'Deep End', 'Widow', 'Night Moth', 'Oni', 'Phalanx', 'Clean Air', 'Ace', 'Lodestar', 'True North', 'Voltage', 'Burner', 'Kingmaker', 'Dry Dock', 'Tidebreaker', 'Cross Blades', 'Breach', 'Slammer', 'Pin Puller', 'Short Fuse', 'Three Round', 'Dead Center', 'Lookout', 'Full Tilt', 'Airborne', 'Old Guard', 'Helmsman', 'High Ground', 'Core Runner', 'Knuckle Up', 'Snake Eyes', 'Lucky Seven', 'Last Minute', 'Hard Cut', 'Rotation']
export const WINS = ['At ease', 'Salute', 'Fist pump', 'Arms up', 'Slow clap', 'Wave', 'Take a knee', 'Stomp', 'Point', 'Laugh', 'Gun high', 'Shoulder arms', 'Dust off']
/** The player's card: what lies behind the patch and the name, and the line under it. */
export const CARDS = ['Slate', 'Signal', 'Blueprint', 'Red Alert', 'Hazard', 'Contour', 'Blue Hour', 'Gold Coast', 'Night Shift', 'Forge', 'Carbon', 'Digital', 'Radar', 'Sunburst', 'Storm Front', 'Splinter', 'Checkpoint', 'Afterburner', 'Deep Water', 'Medal Case']
export const TITLES = ['Recruit', 'Point Man', 'First In', 'Last Out', 'Route Runner', 'Anchor', 'Entry Man', 'Shot Caller', 'Hill Keeper', 'Wire Cutter', 'One Shot', 'Long Shot', 'Door Kicker', 'Quiet One', 'Loose Cannon', 'Old Hand', 'Night Owl', 'Heavy Hitter', 'No Reload', 'Clean Sheet', 'Overtime', 'Hard Target', 'Crowd Control', 'Slammer']
export const COLORS = ['#5b5f45', '#8a7a57', '#3b4149', '#22262a', '#6b3a2e', '#2f4d5f', '#a59d8a', '#4d5a3c', '#7a2430', '#c98a2b', '#d9d6cd', '#51406e', '#101215']
/** What a whole soldier is made of, apart from who it is and what is carried. */
export type Wear = Pick<Look, 'head' | 'mask' | 'kit' | 'pack' | 'cloth' | 'vest' | 'gear' | 'camo'>
const [BLACK, COAL, SLATE, OLIVE, TAN, SAND, WHITE] = ['#101215', '#22262a', '#3b4149', '#5b5f45', '#8a7a57', '#a59d8a', '#d9d6cd']
/** Whole soldiers, each thought out as one, with the face covered: head, mask, kit, back, cloth, vest, gear and camo in the order of the lists above. Black and slate with one thing to remember each by. The first is what a new player wears; whoever is dressed by chance gets one of them. */
export const OPERATORS: readonly { name: string; wear: Wear }[] = ([
  ['Nightjar', 11, 1, 0, 0, COAL, BLACK, BLACK, 0], ['Grim', 10, 5, 5, 5, BLACK, BLACK, BLACK, 0], ['Vapor', 10, 8, 7, 0, SLATE, BLACK, BLACK, 0], ['Ronin', 7, 10, 0, 0, BLACK, COAL, BLACK, 0],
  ['Anvil', 10, 9, 2, 0, BLACK, SLATE, BLACK, 0], ['Widow', 11, 10, 7, 0, COAL, BLACK, BLACK, 7], ['Plague', 12, 8, 6, 0, SLATE, BLACK, BLACK, 0], ['Whiteout', 11, 5, 2, 0, WHITE, SLATE, COAL, 4],
  ['Hollow', 12, 5, 6, 0, BLACK, COAL, BLACK, 0], ['Bulwark', 11, 8, 2, 0, COAL, BLACK, BLACK, 8], ['Sirocco', 11, 3, 6, 0, SAND, TAN, COAL, 0], ['Scar', 7, 9, 0, 0, TAN, COAL, BLACK, 0],
] as const).map(([name, head, mask, kit, pack, cloth, vest, gear, camo]) => ({ name, wear: { head, mask, kit, pack, cloth, vest, gear, camo } }))
/** Which of them a soldier is, or -1 for one dressed by hand. */
export const operatorOf = (l: Wear) => OPERATORS.findIndex(({ wear }) => (Object.keys(wear) as (keyof Wear)[]).every(k => wear[k] === l[k]))
/** What everybody wore before there were whole soldiers to choose. */
export const FIRST_WEAR: Wear = { head: 1, mask: 0, kit: 1, pack: 0, cloth: OLIVE, vest: SLATE, gear: COAL, camo: 1 }
export const plain = (): Look => ({
  face: 1, build: 0.5, ...OPERATORS[0].wear, gun: '#3b4149', gunCamo: 0, sideCamo: 0, patch: 2, tag: '', win: 0, card: 0, title: 0,
})
const pick = <T,>(l: readonly T[], r: () => number) => l[Math.floor(r() * l.length)]
/** Somebody new: one of the whole soldiers, with a face and a card of their own. Everything else is there to be chosen by hand. */
export function anyLook(seed = Math.random()): Look {
  let n = Math.floor(seed * 2147483646) + 1
  const r = () => (n = (n * 48271) % 2147483647) / 2147483647
  r()
  const at = (l: readonly unknown[]) => Math.floor(r() * l.length)
  return {
    face: at(FACES), build: r(), ...pick(OPERATORS, r).wear,
    gun: pick(COLORS, r), gunCamo: at(GUN_CAMOS), patch: at(PATCHES), tag: '', win: at(WINS), card: at(CARDS), title: at(TITLES), sideCamo: at(GUN_CAMOS),
  }
}
/** One camo for each gun, by the gun's number. Who has never chosen gets a different showpiece on every gun. */
const FIRST = ['Kintsugi', 'Ember', 'Storm', 'Nebula', 'Gold', 'Riot', 'Aurora', 'Cherry Lacquer', 'Tide'].map(n => GUN_CAMOS.indexOf(n))
const asNum = (x: unknown) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN)
export const tidyCamos = (x: unknown) => FIRST.map((first, i) => { const v = Math.floor(asNum(Array.isArray(x) ? x[i] : first)); return v > 0 && v < GUN_CAMOS.length ? v : 0 })
/** What a gun is painted with. Whoever knows the camouflage of every gun brings them in `camos`. */
export type Paint = { gun: string; gunCamo: number; sideCamo?: number; camos?: readonly number[] }
export const camoOf = (id: number, l: Paint) => l.camos?.[id] ?? (id === 4 ? l.sideCamo : undefined) ?? l.gunCamo
/** Soldiers saved before there were real faces and kits: the nearest thing there is now. */
const before = (o: Record<string, unknown>) => ({ ...o, face: [4, 1, 3, 9, 5, 0][asNum(o.skin)] ?? 1, head: [0, 1, 5, 6, 4, 8][asNum(o.hat)] ?? 1, mask: [0, 1, 2, 7, 4, 3][asNum(o.mask)] ?? 0 })
/** Signs that show nothing, also those that call themselves letters. */
const BLANK = /[\p{C}\p{Z}\u115f\u1160\u2800\u3164\uffa0]+/gu
/** Words somebody typed stay what they make them. Only what breaks a line or a list goes. */
export const tidyText = (x: unknown, max: number) => [...(typeof x === 'string' ? x : '').normalize('NFC').replace(BLANK, ' ').replace(/(^|\p{Z})\p{M}+/gu, '$1').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, max).join('').trim()
/** Takes whatever someone sent and makes a look of it that nothing can choke on. */
export function tidyLook(x: unknown): Look {
  const was = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, o: Record<string, unknown> = 'hat' in was ? before(was) : was, d = plain()
  const num = (k: keyof Look, max: number) => { const v = asNum(o[k] ?? d[k]); return Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : (d[k] as number) }
  const one = (k: keyof Look, l: readonly unknown[]) => Math.floor(num(k, l.length - 1))
  const col = (k: keyof Look) => (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k]) ? o[k] : (d[k] as string))
  return {
    face: one('face', FACES), build: num('build', 1), head: one('head', HEADS), mask: one('mask', MASKS), kit: one('kit', KITS), pack: one('pack', PACKS), cloth: col('cloth'), vest: col('vest'), gear: col('gear'), camo: one('camo', CAMOS),
    gun: col('gun'), gunCamo: one('gunCamo', GUN_CAMOS), sideCamo: one('sideCamo', GUN_CAMOS), patch: one('patch', PATCHES), tag: tidyText(o.tag, 5), win: one('win', WINS), card: one('card', CARDS), title: one('title', TITLES),
  }
}
