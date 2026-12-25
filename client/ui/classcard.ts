/** How a class looks in a few words and one picture, and the five of them side by side to pick from. */
import type { App } from '../app.ts'
import { className, type Class } from '../../shared/classes.ts'
import { partInfo, partOf, SLOTS } from '../../shared/kits.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { wide } from './card.ts'
import { h, write } from './kit.ts'

export const GUN_LINES: Record<number, string> = {
  0: 'Assault rifle. Steady at any range.', 1: 'Submachine gun. Rules a room.', 2: 'Bolt action. One hit above the legs is enough.', 3: 'Marksman rifle. Two or three to the point.',
  4: 'Pistol. Everybody carries one.', 5: 'Pump shotgun. Nobody argues up close.', 6: 'Machine gun. Slow to lift, hard to stop.',
}
/** A gun from the side, in one colour. */
export const gunSide = (i: number) => h('i', { class: 'gun-side', style: `--pic:var(--gun${i})` })
/** What is on it, in one line. */
export const wears = (c: Class) => SLOTS.map((_, slot) => [slot, partOf(c.kit, slot)]).filter(([, p]) => p).map(([slot, p]) => partInfo(c.gun, slot, p).name).join(', ') || 'As issued'
/** Writes the name of a class there, and how wide it is, so that a long one is set smaller. */
export function writeName(e: HTMLElement, c: Class) { const name = className(c); write(e, name); e.style.setProperty('--w', `${wide(name)}`); return e }
/** Five plates. Without `take` they are only to look at. */
export function classPick(app: App, take?: (i: number) => void) {
  const { list, at } = app.settings.classes, box = h('div', { class: 'class-pick' }, ...list.map((c, i) => {
    const inside = [h('u', {}, `${i + 1}`), gunSide(c.gun), writeName(h('b'), c), h('span', {}, GUN_NAMES[c.gun]), h('em', {}, wears(c))], on = i === at ? 'on' : ''
    return take ? h('button', { type: 'button', key: `class${i}`, class: on, onclick: () => take(i) }, ...inside) : h('div', { class: on }, ...inside)
  }))
  box.dataset.group = 'classes'
  return box
}
/** Marks another one as the one in hand. */
export const mark = (box: HTMLElement, at: number) => [...box.children].forEach((b, i) => b.classList.toggle('on', i === at))
