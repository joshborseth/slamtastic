/** Everything a class can hold besides guns and their parts: perks, what one throws, and wildcards. What each of them does is up to the rules in core/. */

export type Item = { name: string; gives: string }
/** By bit. The first four go in the first place of a class, the next four in the second, the last four in the third. */
export const PERKS: readonly Item[] = [
  { name: 'Flak Jacket', gives: 'Take 40% less damage from frags and semtex.' }, { name: 'Tac Mask', gives: 'Stuns wear off three times as fast.' },
  { name: 'Quick Fix', gives: 'Healing starts one second after a kill, and always half a second sooner.' }, { name: 'Toughness', gives: 'Less flinch: hits move your aim 55% less.' },
  { name: 'Fast Hands', gives: 'Switching guns takes 40% less time, reloading 12% less.' }, { name: 'Gung-Ho', gives: 'Ready to fire in 40% less time after a sprint.' },
  { name: 'Restock', gives: 'Your grenades come back after 25 seconds.' }, { name: 'Steady Aim', gives: 'Hip fire is a quarter tighter.' },
  { name: 'Dead Silence', gives: 'Enemies hear you run from 9 m, not 37 m.' }, { name: 'Double Time', gives: 'Your next full slide is ready a quarter sooner.' },
  { name: 'Lightweight', gives: 'Move 4% faster. Jumps tire you half as much.' }, { name: 'Awareness', gives: 'Hear enemy footsteps from 35% farther away.' },
]
export const PLACES = 3, EACH = 4
/** The perks of one place, by number. */
export const perksIn = (place: number) => Array.from({ length: EACH }, (_, i) => place * EACH + i)
export const LETHALS: readonly Item[] = [{ name: 'None', gives: '' }, { name: 'Frag', gives: 'Hold it to cook the fuse.' }, { name: 'Semtex', gives: 'Sticks to walls and people. Short fuse.' }]
export const TACTICALS: readonly Item[] = [
  { name: 'None', gives: '' }, { name: 'Stun', gives: 'Slows whoever is near. They cannot sprint or slide.' }, { name: 'Smoke', gives: 'Blocks sight for 9 seconds. Blocks aim assist too.' },
  { name: 'Stim', gives: 'Heals you at once and shakes off a stun and tired legs.' },
]
/** By bit. */
export const GUNFIGHTER = 1, SECOND_GUNFIGHTER = 2, OVERKILL = 4, DANGER = 8, GREED = 16
export const WILDCARDS: readonly Item[] = [
  { name: 'Primary Gunfighter', gives: 'A fourth attachment on your primary.' }, { name: 'Secondary Gunfighter', gives: 'Two more attachments on your secondary.' }, { name: 'Overkill', gives: 'A primary in place of your pistol.' },
  { name: 'Danger Close', gives: 'A second lethal.' }, { name: 'Perk 1 Greed', gives: 'A second perk 1.' }, { name: 'Perk 2 Greed', gives: 'A second perk 2.' }, { name: 'Perk 3 Greed', gives: 'A second perk 3.' },
]
/** The numbers of the bits that are set. */
export const bits = (x: number) => { const all: number[] = []; for (let i = 0; x >> i; i++) if ((x >> i) & 1) all.push(i); return all }
export const many = (x: number) => bits(x).length
