/** The locker: your classes, your soldier, the paint on your guns and your card, each large in the light while you change it. */
import type { App } from '../../app.ts'
import { anyLook, CAMOS, CARDS, COLORS, FACES, GUN_CAMOS, HEADS, KITS, MASKS, PACKS, PATCHES, TITLES, WINS, type Look } from '../../../shared/look.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { playerCard } from '../card.ts'
import { GUN_LINES } from '../classcard.ts'
import { cardArt } from '../cardart.ts'
import { emblem, patchId } from '../emblems.ts'
import { button, h, slider, tabs } from '../kit.ts'
import type { Fit } from '../stage.ts'
import { SIDEARM } from '../../../shared/layout.ts'
import { MAINS } from '../../../shared/modes.ts'
import { classes } from './classes.ts'
import { bar, top, type Page } from './page.ts'

/** `fit` is what your soldier tries on for the pictures in the tiles. */
type Shelf = { name: string; now: () => string; shot: string; turn?: number; fit?: Fit; make: () => (Node | null)[] }
export function locker(app: App): Page {
  const s = app.settings, k = s.look, tab = app.tab.locker ?? 0, nav = tabs(['Classes', 'Soldier', 'Gun paint', 'Card'], tab, i => { app.tab.locker = i; app.fresh() })
  // In the middle of a match there is no gun room, but one can still change what one carries.
  if (!tab || app.inMatch) return classes(app, app.inMatch ? null : nav)
  // The paint opens at the gun in hand.
  const page = tab - 1, part = app.tab[`locker${page}`] ?? (page === 1 ? MAINS.indexOf(s.gun) : 0)
  const put = <K extends keyof Look>(key: K, v: Look[K]) => { k[key] = v; app.dress(); name() }
  const on = (box: HTMLElement, b: HTMLElement) => { for (const x of box.children) x.classList.remove('on'); b.classList.add('on') }
  const tiles = (cls: string, list: readonly string[], now: number, set: (i: number) => void, face: (i: number) => Node | null, tile = '') => { const box = h('div', { class: `tile-grid ${cls}` }, ...list.map((n, i) => { const f = face(i), b = h('button', { type: 'button', class: `tile ${tile} ${i === now ? 'on' : ''}`, key: `${n}${i}`, label: n, onclick: () => { on(box, b); set(i) } }, f, f ? h('span', {}, n) : n); return b })); box.dataset.group = 'tiles'; return box }
  const fits = (key: Fit & keyof Look, list: readonly string[], cls = '') => tiles(cls, list, k[key], i => { put(key, i); if (key === 'win') app.stage.move(i) }, () => h('canvas'), 'fit')
  const colour = (title: string, now: string, set: (c: string) => void) => { const box = h('div', { class: 'tile-grid colours' }, ...COLORS.map((c, i) => { const b = h('button', { type: 'button', class: `tile colour ${c === now ? 'on' : ''}`, style: `--c:${c}`, key: `${title}${i}`, label: `${title} ${i + 1}`, onclick: () => { on(box, b); set(c) } }); return b })); box.dataset.group = title; return h('div', { style: 'display:grid;gap:.6em' }, h('h3', {}, title), box) }

  const soldier: Shelf[] = [
    { name: 'Face', now: () => FACES[k.face], shot: 'face', fit: 'face', make: () => [fits('face', FACES)] },
    { name: 'Headgear', now: () => HEADS[k.head], shot: 'face', turn: 0.35, fit: 'head', make: () => [fits('head', HEADS)] },
    { name: 'Mask', now: () => MASKS[k.mask], shot: 'face', turn: 0.2, fit: 'mask', make: () => [fits('mask', MASKS)] },
    { name: 'Kit', now: () => KITS[k.kit], shot: 'chest', turn: 0.3, fit: 'kit', make: () => [fits('kit', KITS, 'few'), slider('Build', k.build, { min: 0, max: 1, step: 0.05, show: v => `${Math.round(v * 100)}` }, v => put('build', v))] },
    { name: 'Jetpack', now: () => PACKS[k.pack], shot: 'chest', turn: Math.PI - 0.5, fit: 'pack', make: () => [fits('pack', PACKS, 'few')] },
    { name: 'Colours', now: () => 'Cloth, vest, gear', shot: 'body', turn: 0.3, make: () => [colour('Cloth', k.cloth, c => put('cloth', c)), colour('Vest', k.vest, c => put('vest', c)), colour('Gear', k.gear, c => put('gear', c))] },
    { name: 'Camo', now: () => CAMOS[k.camo], shot: 'body', turn: 0.3, fit: 'camo', make: () => [fits('camo', CAMOS), h('p', { class: 'fine' }, 'The pattern is printed in the colour of your cloth.')] },
    { name: 'Victory move', now: () => WINS[k.win], shot: 'body', fit: 'win', make: () => [fits('win', WINS), h('p', { class: 'fine' }, 'What you do on the stage when your side wins.')] },
  ]
  const mine = [...MAINS, SIDEARM], guns: Shelf[] = mine.map(g => ({
    name: GUN_NAMES[g], now: () => GUN_CAMOS[s.camos[g]], shot: 'gun', make: () => [
      h('h3', {}, 'Camo'), tiles('camos', GUN_CAMOS, s.camos[g], i => { s.camos[g] = i; if (g === SIDEARM) k.sideCamo = i; else if (g === s.gun) k.gunCamo = i; app.dress(); name() }, () => h('canvas'), 'swatch'), colour('Paint', k.gun, c => put('gun', c)), h('p', { class: 'fine' }, 'Paint shows under the first five camos. The others bring their own colours.')],
  }))
  const tag = () => { const i = h('input', { type: 'text', value: k.tag, placeholder: 'None', maxLength: 5, autocapitalize: 'characters', key: 'tag', oninput: () => put('tag', i.value.trim()) }); return h('div', { style: 'display:grid;gap:.6em;justify-items:start' }, h('h3', {}, 'Tag'), i, h('p', { class: 'fine' }, 'Up to five letters, before your name and on your vest.')) }
  const names = () => { const i = h('input', { type: 'text', value: s.name, placeholder: 'Your name', maxLength: 16, autocapitalize: 'words', key: 'name', disabled: !!app.me, oninput: () => { s.name = i.value; app.changed(); name() } }); return h('div', { style: 'display:grid;gap:.6em;justify-items:start' }, h('h3', {}, 'Name'), i, app.me && h('p', { class: 'fine' }, 'The name of an account stays as it is.')) }
  const cards: Shelf[] = [
    { name: 'Background', now: () => CARDS[k.card], shot: 'card', make: () => [tiles('cards', CARDS, k.card, i => put('card', i), i => h('i', { style: `position:absolute;inset:0;background:url(${cardArt(i)}) center/cover` }), 'card')] },
    { name: 'Patch', now: () => PATCHES[k.patch], shot: 'card', make: () => [tiles('', PATCHES, k.patch, i => put('patch', i), i => emblem(patchId(i), 160)), h('p', { class: 'fine' }, 'Also worn on your arm.')] },
    { name: 'Title', now: () => TITLES[k.title], shot: 'card', make: () => [tiles('flats', TITLES, k.title, i => put('title', i), () => null, 'flat')] },
    { name: 'Name and tag', now: () => app.name, shot: 'card', make: () => [names(), tag()] },
  ]
  const list = [soldier, guns, cards][page], shelf = h('section', { class: 'shelf' }), big = h('div', { class: 'big-card' }), facts = h('aside', { class: 'gun-facts' }), rail = h('nav', { class: 'rail' })
  const name = () => { rail.querySelectorAll('button').forEach((b, i) => { b.children[1].textContent = list[i].now() }); if (page === 2) big.replaceChildren(playerCard({ name: app.name, look: k, rating: app.me ? app.best()?.rating ?? null : undefined, note: undefined })) }
  const open = (i: number) => {
    app.tab[`locker${page}`] = i
    const x = list[i]; [...rail.children].forEach((b, j) => b.classList.toggle('on', j === i)); shelf.replaceChildren(...x.make().filter(n => n !== null)); shelf.scrollTop = 0
    if (x.fit) app.stage.fittings(x.fit, [...shelf.querySelectorAll('canvas')]); else app.stage.clear()
    if (page === 1) {
      const g = mine[i]
      app.stage.shows = g
      app.stage.swatches(g, [...shelf.querySelectorAll('canvas')])
      facts.replaceChildren(h('div', { class: 'what' }, h('h3', {}, GUN_NAMES[g]), h('p', { class: 'says' }, GUN_LINES[g])))
    }
    app.stage.look(x.shot, x.turn ?? 0.18)
  }
  rail.dataset.group = 'rail'
  rail.append(...list.map((x, i) => h('button', { type: 'button', key: `rail:${x.name}`, class: i === part ? 'on first' : '', onclick: () => open(i), onfocus: () => { if (app.steered && app.tab[`locker${page}`] !== i) open(i) } }, h('b', {}, x.name), h('span', {}, x.now()))))
  open(part); name()
  return {
    shot: list[part].shot, gone: () => { app.stage.shows = -1; app.stage.clear() },
    pad: b => { if (b !== 'rt' && b !== 'lt') return false; app.stage.closer(b === 'rt' ? 0.5 : -0.5); return true },
    body: [
      top(app, 'Locker'),
      h('div', { class: 'locker-page' }, nav, h('div', { class: 'cols' }, rail, shelf),
        h('div', { class: 'do' }, page === 0 ? button('Surprise me', () => { const a = anyLook(); Object.assign(k, a, { gun: k.gun, gunCamo: k.gunCamo, sideCamo: k.sideCamo, tag: k.tag, patch: k.patch, card: k.card, title: k.title }); app.dress(); app.fresh() }) : null, button('Done', () => app.back()))),
      page === 1 ? facts : null, page === 2 ? big : null,
      bar(app, page === 2 ? [['Tabs', 'rb']] : [['Tabs', 'rb'], ['Turn', 'R', 'Mouse0', 'Drag to turn'], ['Closer', 'rt', 'WheelUp']]),
    ],
  }
}
