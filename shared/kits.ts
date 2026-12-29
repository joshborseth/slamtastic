/** What can be put on a gun. A kit is one whole number with four bits for each place, and 0 is the gun as issued.
 *  What each part does is worked out by the rules (`fit` in core/guns.blood). Here are its name, what it says about itself, and which guns take it. */
import { SIDEARM } from './layout.ts'
import { MAINS } from './modes.ts'

export const SLOTS = ['Sight', 'Muzzle', 'Grip', 'Magazine'] as const
export const SIGHT = 0, MUZZLE = 1, GRIP = 2, MAGAZINE = 3
export const REFLEX = 1, HOLO = 2, SCOPE = 3, SUPPRESSOR = 1, COMPENSATOR = 2, LONG = 3, FOREGRIP = 1, QUICKDRAW = 2, LASER = 3, EXTENDED = 1, FAST = 2, LIGHT = 3
/** What it gives, and what it takes for that. */
export type Part = { name: string; gives: string; takes: string }
const issued = (gives: string): Part => ({ name: 'Default', gives, takes: '' })
/** By place, then by the number in the kit. */
export const PARTS: readonly (readonly Part[])[] = [
  [
    issued('The sight the gun comes with.'),
    { name: 'Reflex', gives: 'Fastest to aim.', takes: 'Less zoom.' },
    { name: 'Holo', gives: 'Slightly more zoom.', takes: 'Slightly slower to aim.' },
    { name: 'Marksman scope', gives: '2.5x zoom.', takes: 'Slower to aim.' },
  ],
  [
    issued('The muzzle the gun comes with.'),
    { name: 'Suppressor', gives: 'Shots hidden on minimap.', takes: 'Less range.' },
    { name: 'Compensator', gives: 'Less vertical recoil.', takes: 'More horizontal recoil.' },
    { name: 'Long barrel', gives: 'More range.', takes: 'Slower to aim.' },
  ],
  [
    issued('The grip the gun comes with.'),
    { name: 'Foregrip', gives: 'Less horizontal recoil.', takes: 'Slower to aim.' },
    { name: 'Quickdraw', gives: 'Faster to aim.', takes: 'More recoil.' },
    { name: 'Laser', gives: 'Tighter hip fire.', takes: 'Enemies see the dot.' },
  ],
  [
    issued('The magazine the gun comes with.'),
    { name: 'Extended', gives: 'More rounds.', takes: 'Slower reload.' },
    { name: 'Fast', gives: 'Faster reload.', takes: 'Fewer rounds.' },
    { name: 'Light', gives: 'Faster to aim and strafe.', takes: 'Fewer rounds.' },
  ],
]
/** The Verdict comes with a long scope, so its other sights are something else. What it is for is the one hit, so what a part takes of that is said in metres. */
const VERDICT = 2, OWN: readonly (readonly Part[])[] = [
  [PARTS[0][0], { name: 'Reflex', gives: 'Fastest to aim.', takes: 'Less zoom. Two body shots to kill beyond 20 m.' }, { name: 'Short scope', gives: 'Faster to aim.', takes: 'Less zoom. Two body shots to kill beyond 30 m.' }],
  [PARTS[1][0], { ...PARTS[1][1], takes: 'Two body shots to kill beyond 40 m.' }],
]
const ALL = [[1, 2, 3], [1, 2, 3], [1, 2, 3], [1, 2, 3]]
/** What fits, by gun and place. A part that would do nothing for a gun is not offered: a bolt-action has no climb to tame. */
const FITS: Readonly<Record<number, readonly (readonly number[])[]>> = {
  0: ALL,
  1: [[1, 2], [1, 2, 3], [1, 2, 3], [1, 2, 3]],
  2: [[1, 2], [1], [2, 3], [1, 2, 3]],
  3: ALL,
  [SIDEARM]: [[], [1, 2], [3], [1, 2]],
  5: [[1, 2], [1, 3], [2, 3], [1, 2, 3]],
  6: ALL,
  7: ALL,
  8: [[1, 2], [1, 2, 3], [1, 2, 3], [1, 2, 3]],
}
export const partOf = (kit: number, slot: number) => (kit >> (slot * 4)) & 15
export const withPart = (kit: number, slot: number, part: number) => (kit & ~(15 << (slot * 4))) | (part << (slot * 4))
/** What a gun takes in one place, as issued first. */
export const partsFor = (gun: number, slot: number): readonly number[] => [0, ...(FITS[gun]?.[slot] ?? [])]
/** Every gun but the two made around their scopes comes with iron sights: client/gfx/irons.ts. */
const IRONS: Part = { name: 'Iron sights', gives: 'A front post and a rear sight, as issued.', takes: '' }, SCOPED = [VERDICT, 3]
export const partInfo = (gun: number, slot: number, part: number): Part => (slot === SIGHT && !part && !SCOPED.includes(gun) ? IRONS : null) ?? (gun === VERDICT ? OWN[slot]?.[part] : null) ?? PARTS[slot]?.[part] ?? PARTS[slot][0]
/** The parts on a gun by name. None when it is as issued. */
export const partNames = (gun: number, kit: number) => SLOTS.flatMap((_, slot) => { const p = partOf(kit, slot); return p ? [partInfo(gun, slot, p).name] : [] })
/** Whatever somebody sent, as a kit this gun can carry: what does not fit is left off. */
export function tidyKit(gun: unknown, x: unknown) {
  const kit = Number.isInteger(x) && (x as number) > 0 && (x as number) < 65536 ? (x as number) : 0
  return MAINS.includes(gun as number) || gun === SIDEARM ? SLOTS.reduce((k, _, slot) => { const p = partOf(kit, slot); return partsFor(gun as number, slot).includes(p) ? withPart(k, slot, p) : k }, 0) : 0
}
/** Every kit a gun can carry. */
export const kitsFor = (gun: number) => SLOTS.reduce<number[]>((all, _, slot) => all.flatMap(k => partsFor(gun, slot).map(p => withPart(k, slot, p))), [0])
export const anyKit = (gun: number, rnd = Math.random) => { const all = kitsFor(gun); return all[Math.floor(rnd() * all.length)] }
/** Nobody hears it on the radar. */
export const quiet = (kit: number) => partOf(kit, MUZZLE) === SUPPRESSOR
/** Aiming means looking through a tube, with nothing around it. */
export const scoped = (gun: number, kit: number) => gun === VERDICT && partOf(kit, SIGHT) !== REFLEX
