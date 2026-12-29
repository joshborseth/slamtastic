/** Everything that fits in one place of a class, side by side: the marked one is large and stands at the left, the rest pass by. */
import type { App } from '../../app.ts'
import { h } from '../kit.ts'
import type { Album } from './album.ts'
import { OFF } from './facts.ts'
import type { Thing } from './slots.ts'

/** `cost` is what a press would take, and whether something else has to go for it. `moved` hears which one is the large one now. */
export type Shown = { things: Thing[]; at: number; cost(t: Thing): { more: number; over: number }; tell(t: Thing): void; pick(t: Thing): void; moved(i: number): void }
/** The wheel goes one step at a time, however fast a finger turns it, in milliseconds. */
const STEP = 90
export function carousel(app: App, album: Album, o: Shown) {
  let at = -1, turned = 0
  // Only buttons and keys move the row along with the mark: under a mouse it would run away.
  const cards = o.things.map((t, i) => { const p = o.cost(t); return h('button', { type: 'button', key: t.key, class: `card ${t.on ? 'on' : ''} ${i === o.at ? 'first' : ''} ${t.shot ? 'part' : ''}`, label: `${t.kind}: ${t.name}`, onfocus: () => { if (app.steered) slide(i); o.tell(t) }, onclick: () => o.pick(t) }, album.of(t), h('b', {}, t.name), p.more > 0 && h('em', { class: p.over ? 'much' : '' }, `+${p.more}`), t.off && h('u', { class: 'barred' }, OFF)) })
  const row = h('div', { class: 'cards' }, ...cards), dots = h('div', { class: 'dots' }, ...cards.map((_, i) => h('i', { onclick: () => show(i) }))), root = h('div', { class: 'carousel' }, row, dots)
  row.dataset.group = 'things'
  const slide = (i: number) => { if (i === at) return; cards[at]?.classList.remove('large'); dots.children[at]?.classList.remove('on'); at = i; cards[i].classList.add('large'); dots.children[i].classList.add('on'); row.setAttribute('style', `--at:${i}`); o.moved(i) }
  /** Makes this one the large one and puts the mark on it. */
  const show = (i: number) => { slide(i); cards[i].focus({ preventScroll: true }); o.tell(o.things[i]) }
  root.addEventListener('wheel', e => { const now = performance.now(), to = at + Math.sign(e.deltaY || e.deltaX); if (now - turned > STEP && cards[to]) { turned = now; show(to) } }, { passive: true })
  slide(o.at); return { root, show }
}
