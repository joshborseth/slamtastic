/** Both sides before a match: who plays, with what, and where they stand. The ban of a map and the loading screen show the same rows, so one runs into the other. */
import type { Look } from '../../shared/look.ts'
import type { Team } from '../../shared/modes.ts'
import { rankName } from '../../shared/ranks.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { patch, wide } from './card.ts'
import { cardArt } from './cardart.ts'
import { gunSide } from './classcard.ts'
import { crest } from './emblems.ts'
import { h } from './kit.ts'
import { sides } from '../settings.ts'
import { badge } from './ranks.ts'

/** `sr` undefined is a match that is not ranked, null somebody still in their placements. `note` is said instead of either, `lead` marks a captain. */
export type Man = { name: string; look: Look; gun: number; sr?: number | null; me?: boolean; away?: boolean; note?: string; ready?: boolean; lead?: boolean }
/** With `pick` the whole plate can be pressed. */
export const man = (p: Man, pick?: () => void) => h(pick ? 'button' : 'div', { class: `man ${p.me ? 'me' : ''} ${p.away ? 'away' : ''}`, style: `--art:${cardArt(p.look.card)}`, ...(pick && { type: 'button', key: `man:${p.name}`, onclick: pick }) }, h('i', { class: 'art' }), patch(p.look.patch, 120),
  h('div', { class: 'who' }, h('b', { style: `--w:${wide(p.name) + (p.look.tag ? wide(p.look.tag) + 0.34 : 0)}` }, p.look.tag && h('em', {}, p.look.tag), p.name), h('span', {}, p.away ? 'Not here yet' : p.note ? p.note : p.sr === undefined ? GUN_NAMES[p.gun] : p.sr === null ? 'In placements' : rankName(p.sr))),
  gunSide(p.gun), p.sr !== undefined && badge(p.sr, 60), (p.ready || p.lead) && h('u', {}, p.ready ? 'Ready' : 'Captain'))
/** `ours` is whether it is the reader's own side: it stands on the left. */
export function lineup(team: Team, ours: boolean, men: Man[]) {
  return h('section', { class: `lineup ${ours ? 'ours' : 'theirs'}` }, h('h3', {}, crest(team.crest, 96, sides()[ours ? 0 : 1]), h('span', {}, team.name)), ...men.map(m => man(m)))
}
