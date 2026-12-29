/** How a class looks in a few words and one picture, and the five of them side by side to pick from. */
import type { App } from '../app.ts'
import { allowed, className, inHand, strict, type Class } from '../../shared/classes.ts'
import { bits } from '../../shared/gear.ts'
import { partNames } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { wide } from './card.ts'
import { icon, iconArt } from './icons.ts'
import { h, write } from './kit.ts'

/** What stands there until the guns themselves have been drawn: any long gun, or a pistol. */
const UNTIL = [0, 1].map(i => `url("data:image/svg+xml,${encodeURIComponent(iconArt('gun', i).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}")`)
/** A gun from the side, in one colour. Of Benny there is a portrait. */
export const gunSide = (i: number) => i === L.BENNY ? h('i', { class: 'gun-side benny' }) : h('i', { class: 'gun-side', style: `--pic:var(--gun${i}, ${UNTIL[+(i === L.SIDEARM)]})` })
/** The five as they are here: without what ranked, or this private match, leaves out. */
export const carried = (app: App) => { const { list } = app.settings.classes, kind = app.game?.kind, s = kind === 'private' ? app.lobby?.setup : null; return kind === 'ranked' ? list.map(c => ({ ...strict(c), name: c.name })) : s ? list.map(c => ({ ...allowed(c, s.pro, s.out), name: c.name })) : list }
/** What is on the gun one begins with, in one line. */
export const wears = (c: Class) => { const { gun, kit } = inHand(c); return gun === L.BENNY ? 'Nine lives' : partNames(gun, kit).join(', ') || 'No attachments' }
/** Both guns by name. */
const held = (c: Class) => [c.gun, c.second].filter(g => g !== L.NO_GUN).map(g => GUN_NAMES[g]).join(', ')
/** Writes the name of a class there, and how wide it is, so that a long one is set smaller. */
export function writeName(e: HTMLElement, c: Class) { const name = className(c); write(e, name); e.style.setProperty('--w', `${wide(name.toUpperCase(), '800 100px Slam')}`); return e }
/** Everything in it that is not a gun, as pictures: perks, then what one throws. */
export const extras = (c: Class) => h('i', { class: 'extras' }, h('i', {}, ...bits(c.perks).map(i => icon('perk', i))), h('i', {}, ...Array.from({ length: c.lethals }, () => icon('lethal', c.lethal)), ...Array.from({ length: c.tacs }, () => icon('tac', c.tac))))
/** Five plates. Without `take` they are only to look at. */
export function classPick(app: App, take?: (i: number) => void) {
  const { at } = app.settings.classes, box = h('div', { class: 'class-pick' }, ...carried(app).map((c, i) => {
    const inside = [h('u', {}, `${i + 1}`), gunSide(inHand(c).gun), writeName(h('b'), c), h('span', {}, held(c)), h('em', {}, wears(c)), extras(c)], on = i === at ? 'on' : ''
    return take ? h('button', { type: 'button', key: `class${i}`, class: on, onclick: () => take(i) }, ...inside) : h('div', { class: on }, ...inside)
  }))
  box.dataset.group = 'classes'
  return box
}
/** Marks another one as the one in hand. */
export const mark = (box: HTMLElement, at: number) => [...box.children].forEach((b, i) => b.classList.toggle('on', i === at))
