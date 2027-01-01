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
export const HEADS = ['Bare head', 'Assault helmet', 'Night vision', 'Patrol helmet', 'Headset', 'Field cap', 'Beanie', 'Hood', 'Visor helmet', 'Beret', 'Raid helmet']
export const MASKS = ['None', 'Balaclava', 'Respirator', 'Shemagh', 'Shades', 'Skull', 'Breather', 'Goggles']
export const KITS = ['Light rig', 'Plate carrier', 'Heavy armor', 'Recon', 'Siege armor', 'Raider']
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
export const COLORS = ['#5b5f45', '#8a7a57', '#3b4149', '#22262a', '#6b3a2e', '#2f4d5f', '#a59d8a', '#4d5a3c', '#7a2430', '#c98a2b', '#d9d6cd', '#51406e']
export const plain = (): Look => ({
  face: 1, build: 0.5, head: 1, mask: 0, kit: 1, pack: 0, cloth: '#5b5f45', vest: '#3b4149', gear: '#22262a', camo: 1, gun: '#3b4149', gunCamo: 0, sideCamo: 0, patch: 2, tag: '', win: 0, card: 0, title: 0,
})
/** What goes together: cloth, vest, gear and patterns of one place and one trade. A soldier who was drawn from a hat looks like nobody. */
const DRESS: readonly { cloth: readonly string[]; vest: readonly string[]; gear: readonly string[]; camo: readonly number[] }[] = [
  { cloth: ['#4d5a3c', '#5b5f45'], vest: ['#5b5f45', '#8a7a57'], gear: ['#22262a', '#5b5f45'], camo: [1, 1, 5, 3, 0] },
  { cloth: ['#a59d8a', '#8a7a57'], vest: ['#8a7a57', '#5b5f45'], gear: ['#5b5f45', '#8a7a57', '#3b4149'], camo: [2, 5, 6, 0] },
  { cloth: ['#22262a', '#3b4149'], vest: ['#22262a', '#3b4149'], gear: ['#22262a'], camo: [0, 0, 7, 3] },
  { cloth: ['#2f4d5f', '#3b4149'], vest: ['#22262a', '#3b4149'], gear: ['#22262a'], camo: [0, 2, 4] },
  { cloth: ['#d9d6cd', '#a59d8a'], vest: ['#3b4149', '#a59d8a'], gear: ['#3b4149', '#22262a'], camo: [4, 6, 2] },
]
/** Head and face, in the order of `HEADS` and `MASKS`: what soldiers wear together. Nobody here shows a whole face: who wants one picks it. */
const TOPS = [[1, 1], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 1], [2, 1], [2, 3], [2, 4], [2, 5], [3, 1], [3, 2], [3, 3], [3, 4], [4, 1], [4, 5], [5, 4], [6, 1], [6, 5], [7, 1], [7, 5], [8, 0]] as const
/** The two outfits with real folds are worn more often than the rest, and with a covered face. */
const WORN = [0, 1, 2, 3, 4, 4, 4, 5, 5, 5], COVERED = [[10, 1], [10, 1], [10, 5], [10, 3], [1, 1], [3, 1], [2, 1], [7, 1]] as const
const pick = <T,>(l: readonly T[], r: () => number) => l[Math.floor(r() * l.length)]
/** Somebody new, dressed so that it goes together. Everything else is there to be chosen by hand. */
export function anyLook(seed = Math.random()): Look {
  let n = Math.floor(seed * 2147483646) + 1
  const r = () => (n = (n * 48271) % 2147483647) / 2147483647
  r()
  const at = (l: readonly unknown[]) => Math.floor(r() * l.length)
  const dress = pick(DRESS, r), kit = pick(WORN, r), [head, mask] = pick<readonly [number, number]>(kit > 3 ? COVERED : TOPS, r)
  return {
    face: at(FACES), build: r(), head, mask, kit, pack: at(PACKS), cloth: pick(dress.cloth, r), vest: pick(dress.vest, r), gear: pick(dress.gear, r), camo: pick(dress.camo, r),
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
