/** A player's card: their ground, patch, name and title, and the division they play in. Used wherever a player is named with pride. */
import { TITLES, type Look } from '../../shared/look.ts'
import { cardArt } from './cardart.ts'
import { emblem, patchId } from './emblems.ts'
import { h } from './kit.ts'
import { badge } from './ranks.ts'

export type CardOf = { name: string; look: Pick<Look, 'card' | 'title' | 'patch' | 'tag'>; team?: number; rating?: number | null; host?: boolean; note?: string; me?: boolean }
const patches = new Map<string, HTMLCanvasElement>()
/** A player's patch. Copies share one drawing. */
export function patch(i: number, size: number, cls = 'patch') {
  const key = `${i}:${size}`, c = document.createElement('canvas')
  let src = patches.get(key)
  if (!src) patches.set(key, (src = emblem(patchId(i), size)))
  c.width = c.height = size; c.className = cls; c.getContext('2d')!.drawImage(src, 0, 0)
  return c
}
const ruler = document.createElement('canvas').getContext('2d')!
/** How wide a name is, in its own font size: long ones are set smaller, never cut off. */
export const wide = (text: string) => { ruler.font = '800 100px Slam'; return ruler.measureText(text).width / 100 + 0.06 }
/** `team` 0 or 1 puts the team's colour on its edge. It is as wide as its box and 1/4 as high. */
export function playerCard(p: CardOf, cls = '') {
  const l = p.look, name = p.name || 'Recruit'
  return h('div', { class: `pcard ${cls} ${p.team === undefined ? '' : `t${p.team}`} ${p.me ? 'me' : ''}`, style: `--art:${cardArt(l.card)}` },
    h('i', { class: 'art' }), patch(l.patch, 160),
    h('div', { class: 'who' }, h('b', { style: `--w:${wide(name) + (l.tag ? wide(l.tag) + 0.34 : 0)}` }, l.tag && h('em', {}, l.tag), name), h('span', {}, p.note ?? TITLES[l.title] ?? TITLES[0])),
    p.host && h('u', {}, 'Host'), p.rating !== undefined && badge(p.rating, 72))
}
