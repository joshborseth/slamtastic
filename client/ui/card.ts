/** A player's card: their ground, patch, name and title, and the division they play in. Used wherever a player is named with pride. */
import { TITLES, type Look } from '../../shared/look.ts'
import { cardArt } from './cardart.ts'
import { crest, emblem, patchId } from './emblems.ts'
import { h } from './kit.ts'
import { badge } from './ranks.ts'

export type CardOf = { name: string; look: Pick<Look, 'card' | 'title' | 'patch' | 'tag'>; team?: number; rating?: number | null; host?: boolean; note?: string; me?: boolean }
const patches = new Map<string, HTMLCanvasElement>()
/** One drawing of each emblem, copied to wherever it stands: a copy takes the page a hundredth of the time. */
function copied(key: string, size: number, draw: () => HTMLCanvasElement, cls: string) {
  let src = patches.get(key); if (!src) patches.set(key, (src = draw()))
  const c = document.createElement('canvas'); c.width = c.height = size; if (cls) c.className = cls; c.getContext('2d')!.drawImage(src, 0, 0); return c
}
/** A player's patch. */
export const patch = (i: number, size: number, cls = 'patch') => copied(`${i}:${size}`, size, () => emblem(patchId(i), size), cls)
/** The emblem of a team, white with a stroke of its side's colour. */
export const sign = (team: number, size: number, side: string) => copied(`t${team}:${size}:${side}`, size, () => crest(team, size, side), '')
const ruler = document.createElement('canvas').getContext('2d')!
/** How wide a name is, in its own font size: long ones are set smaller, never cut off. */
export const wide = (text: string, face = '700 100px "Slam Text"') => { ruler.font = face; return ruler.measureText(text).width / 100 + 0.06 }
/** `team` 0 or 1 puts the team's colour on its edge. It is as wide as its box and 1/4 as high. */
export function playerCard(p: CardOf, cls = '') {
  const l = p.look, name = p.name || 'Recruit'
  return h('div', { class: `pcard ${cls} ${p.team === undefined ? '' : `t${p.team}`} ${p.me ? 'me' : ''}`, style: `--art:${cardArt(l.card)}` },
    h('i', { class: 'art' }), patch(l.patch, 160),
    h('div', { class: 'who' }, h('b', { style: `--w:${wide(name) + (l.tag ? wide(l.tag) + 0.34 : 0)}` }, l.tag && h('em', {}, l.tag), name), h('span', {}, p.note ?? TITLES[l.title] ?? TITLES[0])),
    p.host && h('u', {}, 'Host'), p.rating !== undefined && badge(p.rating, 72))
}
