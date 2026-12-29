/** Everything in a class on one board. Beside the list of classes it is only to look at, and in the editor each place can be pressed. */
import type { Load } from '../../../shared/classes.ts'
import { GUN_CAMOS } from '../../../shared/look.ts'
import { settings } from '../../settings.ts'
import { h } from '../kit.ts'
import type { Album } from './album.ts'
import { OFF } from './facts.ts'
import { board, type Slot } from './slots.ts'

/** What a press does, and what it means to look at something. `coat` is for the paint of the first gun or the second one. */
export type Hands = { press(s: Slot): void; tell(s: Slot): void; coat(first: boolean): void }
export function overview(l: Load, album: Album, on?: Hands) {
  const slot = (s: Slot) => {
    const t = s.thing, arm = /^(gun|second)$/.test(s.key), cls = `slot ${t ? '' : 'bare'} ${arm ? 'arm' : ''}`
    const inside = [h('small', {}, s.title), t && album.of(t), h('b', {}, t?.name ?? s.free ?? ''), t && !arm && h('span', {}, t.gives), t?.off && h('u', { class: 'barred' }, OFF)]
    const face = on ? h('button', { type: 'button', key: s.key, class: `${cls} ${s.key === 'gun' ? 'first' : ''}`, disabled: !t && !s.free, label: `${s.title}: ${t?.name ?? s.free}`, onfocus: () => on.tell(s), onclick: () => on.press(s) }, ...inside) : h('div', { class: cls }, ...inside)
    if (!arm) return face
    // The paint of a gun lies on its plate. In a match nobody paints.
    const first = s.key === 'gun', camo = t?.gun === undefined || album.flat ? '' : GUN_CAMOS[settings.camos[t.gun]], coat = camo ? [album.paint(t!.gun!), h('small', {}, 'Camo'), h('b', {}, camo)] : []
    return h('div', { class: 'armed' }, face, camo && (on ? h('button', { type: 'button', class: 'coat', key: first ? 'coat1' : 'coat2', label: `Camo of the ${t!.name}: ${camo}`, onfocus: () => on.tell(s), onclick: () => on.coat(first) }, ...coat) : h('div', { class: 'coat' }, ...coat)))
  }
  // Each gun has its parts under it. The perks and what is thrown stand in a column beside them, two of a kind in one row, and the wildcards lie below it all.
  const [first, second, perks, gear, wilds] = board(l), places = [...perks.slots, ...gear.slots], kinds = [...new Set(places.map(s => s.title))], band = (key: string, slots: Slot[]) => h('div', { class: `band ${key}` }, ...slots.map(slot))
  return h('div', { class: 'loadout' }, band('primary', first.slots), band('secondary', second.slots), h('div', { class: 'aside' }, ...kinds.map(k => { const of = places.filter(s => s.title === k); return band(of.length > 1 ? 'two' : '', of) })), band('wilds', wilds.slots))
}
