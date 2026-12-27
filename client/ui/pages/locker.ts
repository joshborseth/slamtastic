/** The locker: your soldier, the paint on your guns and your card, each large in the light while you change it. */
import type { App } from '../../app.ts'
import { anyLook, CAMOS, CARDS, COLORS, FACES, GUN_CAMOS, HEADS, KITS, MASKS, PACKS, PATCHES, TITLES, WINS, type Look } from '../../../shared/look.ts'
import { REFLEX, SIGHT, withPart } from '../../../shared/kits.ts'
import { DOT_COLOURS, DOTS, dotArt } from '../../gfx/gunglass.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { playerCard } from '../card.ts'
import { GUN_LINES } from '../bars.ts'
import { cardArt } from '../cardart.ts'
import { emblem, patchId } from '../emblems.ts'
import { button, h, slider, tabs } from '../kit.ts'
import type { Fit } from '../stage.ts'
import { SIDEARM } from '../../../shared/layout.ts'
import { MAINS } from '../../../shared/modes.ts'
import { bar, top, turns, type Hint, type Page } from './page.ts'

/** What was worn before each change, to go back to. Kept while other pages are up. */
const before: { look: Look; camos: number[]; dot: number; dotColour: string }[] = []
const some = (list: readonly unknown[]) => Math.floor(Math.random() * list.length)
/** `fit` is what your soldier tries on for the pictures in the tiles. */
type Shelf = { name: string; now: () => string; shot: string; turn?: number; fit?: Fit; make: () => (Node | null)[] }
export function locker(app: App): Page {
  const s = app.settings, k = s.look, tab = app.tab.locker ?? 0, nav = tabs(['Soldier', 'Gun camo', 'Player card'], tab, i => { app.tab.locker = i; app.fresh() })
  // The paint opens at the gun in hand, which is the pistol in a class without a main gun.
  const mine = [...MAINS, SIDEARM], page = tab, part = app.tab[`locker${page}`] ?? (page === 1 ? mine.indexOf(s.gun) : 0)
  /** Remembers how it was. A slider that moves on, or a word that grows, is still the same change. */
  let last = ''
  const keep = (what = '') => { if (what && what === last) return; last = what; before.push({ look: { ...k }, camos: [...s.camos], dot: s.dot, dotColour: s.dotColour }); if (before.length > 40) before.shift(); foot() }
  const put = <K extends keyof Look>(key: K, v: Look[K]) => { if (k[key] === v) return; keep(typeof v === 'number' && Number.isInteger(v) ? '' : key); k[key] = v; app.dress(); name() }
  const undo = () => { const was = before.pop(); if (!was) return; Object.assign(k, was.look); s.camos = was.camos; s.dot = was.dot; s.dotColour = was.dotColour; app.dress(); app.fresh() }
  const paint = (g: number, i: number) => { s.camos[g] = i; if (g === SIDEARM) k.sideCamo = i; else if (g === s.gun) k.gunCamo = i }
  const on = (box: HTMLElement, b: HTMLElement) => { for (const x of box.children) x.classList.remove('on'); b.classList.add('on') }
  const tiles = (cls: string, list: readonly string[], now: number, set: (i: number) => void, face: (i: number) => Node | null, tile = '') => { const box = h('div', { class: `tile-grid ${cls}` }, ...list.map((n, i) => { const f = face(i), b = h('button', { type: 'button', class: `tile ${tile} ${i === now ? 'on' : ''}`, key: `${n}${i}`, label: n, onclick: () => { on(box, b); set(i) } }, f, f ? h('span', {}, n) : n); return b })); box.dataset.group = 'tiles'; return box }
  const fits = (key: Fit & keyof Look, list: readonly string[], cls = '') => tiles(cls, list, k[key], i => { put(key, i); if (key === 'win') app.stage.move(i) }, () => h('canvas'), 'fit')
  const colour = (title: string, now: string, set: (c: string) => void, list: readonly string[] = COLORS, names?: readonly string[]) => { const box = h('div', { class: 'tile-grid colours' }, ...list.map((c, i) => { const b = h('button', { type: 'button', class: `tile colour ${c === now ? 'on' : ''}`, style: `--c:${c}`, key: `${title}${i}`, label: names?.[i] ?? `${title} ${i + 1}`, onclick: () => { on(box, b); set(c) } }); return b })); box.dataset.group = title; return h('div', { style: 'display:grid;gap:.6em' }, h('h3', {}, title), box) }

  const soldier: Shelf[] = [
    { name: 'Face', now: () => FACES[k.face], shot: 'face', fit: 'face', make: () => [fits('face', FACES)] },
    { name: 'Headgear', now: () => HEADS[k.head], shot: 'face', turn: 0.35, fit: 'head', make: () => [fits('head', HEADS)] },
    { name: 'Mask', now: () => MASKS[k.mask], shot: 'face', turn: 0.2, fit: 'mask', make: () => [fits('mask', MASKS)] },
    { name: 'Kit', now: () => KITS[k.kit], shot: 'chest', turn: 0.3, fit: 'kit', make: () => [fits('kit', KITS, 'few'), slider('Build', k.build, { min: 0, max: 1, step: 0.05, show: v => `${Math.round(v * 100)}` }, v => put('build', v))] },
    ...(PACKS.length > 1 ? [{ name: 'Back', now: () => PACKS[k.pack], shot: 'chest', turn: Math.PI - 0.5, fit: 'pack', make: () => [fits('pack', PACKS, 'few')] } satisfies Shelf] : []),
    { name: 'Colors', now: () => 'Cloth, vest, gear', shot: 'body', turn: 0.3, make: () => [colour('Cloth', k.cloth, c => put('cloth', c)), colour('Vest', k.vest, c => put('vest', c)), colour('Gear', k.gear, c => put('gear', c))] },
    { name: 'Camo', now: () => CAMOS[k.camo], shot: 'body', turn: 0.3, fit: 'camo', make: () => [fits('camo', CAMOS), h('p', { class: 'fine' }, 'The pattern is printed in the color of your cloth.')] },
    { name: 'Victory move', now: () => WINS[k.win], shot: 'body', fit: 'win', make: () => [fits('win', WINS), h('p', { class: 'fine' }, 'What you do on the stage when your team wins.')] },
  ]
  const guns: Shelf[] = mine.map(g => ({
    name: GUN_NAMES[g], now: () => GUN_CAMOS[s.camos[g]], shot: 'gun', make: () => [
      h('div', { class: 'head' }, h('h3', {}, 'Camo'), h('button', { type: 'button', class: 'plain', key: 'every', onclick: () => { keep(); for (const x of mine) paint(x, s.camos[g]); app.dress(); name(); app.toast(`${GUN_CAMOS[s.camos[g]]} is on every gun now.`) } }, 'Use on every gun')), tiles('camos', GUN_CAMOS, s.camos[g], i => { if (s.camos[g] === i) return; keep(); paint(g, i); app.dress(); name() }, () => h('canvas'), 'swatch'), colour('Color', k.gun, c => put('gun', c)), h('p', { class: 'fine' }, 'The color shows under the first five camos. The others bring their own.')],
  }))
  // One mark for every open sight, seen the way it will be: through the glass.
  const marks = (box: HTMLElement) => { box.querySelectorAll('canvas').forEach((c, i) => { c.width = c.height = 160; dotArt(c, i + 1, s.dotColour) }); return box }
  guns.push({ name: 'Reticle', now: () => DOTS[s.dot], shot: 'sight', make: () => {
    const set = (dot: number, dotColour: string) => { if (dot === s.dot && dotColour === s.dotColour) return; keep(); Object.assign(s, { dot, dotColour }); app.changed(); name(); marks(box) }, box = marks(tiles('marks', DOTS, s.dot, i => set(i, s.dotColour), i => (i ? h('canvas') : null)))
    return [h('h3', {}, 'Shape'), box, colour('Color', s.dotColour, c => set(s.dot, c), DOT_COLOURS.map(c => c[1]), DOT_COLOURS.map(c => c[0])), h('p', { class: 'fine' }, 'Default keeps the reticle of each sight. Scopes keep their lines and take the color.')]
  } })
  const tag = () => { const i = h('input', { type: 'text', value: k.tag, placeholder: 'None', maxLength: 5, autocapitalize: 'characters', key: 'tag', oninput: () => put('tag', i.value.trim()) }); return h('div', { style: 'display:grid;gap:.6em;justify-items:start' }, h('h3', {}, 'Clan tag'), i, h('p', { class: 'fine' }, 'Up to five letters, before your name and on your vest.')) }
  const names = () => { const i = h('input', { type: 'text', value: s.name, placeholder: 'Your name', maxLength: 16, autocapitalize: 'words', key: 'name', disabled: !!app.me, oninput: () => { s.name = i.value; app.changed(); name() } }); return h('div', { style: 'display:grid;gap:.6em;justify-items:start' }, h('h3', {}, 'Name'), i, app.me && h('p', { class: 'fine' }, 'The name of an account cannot be changed.')) }
  const cards: Shelf[] = [
    { name: 'Background', now: () => CARDS[k.card], shot: 'card', make: () => [tiles('cards', CARDS, k.card, i => put('card', i), i => h('i', { style: `position:absolute;inset:0;background:${cardArt(i)} center/cover` }), 'card')] },
    { name: 'Patch', now: () => PATCHES[k.patch], shot: 'card', make: () => [tiles('', PATCHES, k.patch, i => put('patch', i), i => emblem(patchId(i), 160)), h('p', { class: 'fine' }, 'Also worn on your arm.')] },
    { name: 'Title', now: () => TITLES[k.title], shot: 'card', make: () => [tiles('flats', TITLES, k.title, i => put('title', i), () => null, 'flat')] },
    { name: 'Name and clan tag', now: () => app.name, shot: 'card', make: () => [names(), tag()] },
  ]
  const list = [soldier, guns, cards][page], shelf = h('section', { class: 'shelf' }), big = h('div', { class: 'big-card' }), facts = h('aside', { class: 'gun-facts' }), rail = h('nav', { class: 'rail' })
  const name = () => { rail.querySelectorAll('button').forEach((b, i) => { b.children[1].textContent = list[i].now() }); if (page === 2) big.replaceChildren(playerCard({ name: app.name, look: k, rating: app.me ? app.best()?.sr ?? null : undefined, note: undefined })) }
  const open = (i: number) => {
    app.tab[`locker${page}`] = i
    const x = list[i]; [...rail.children].forEach((b, j) => b.classList.toggle('on', j === i)); shelf.replaceChildren(...x.make().filter(n => n !== null)); shelf.scrollTop = 0
    if (x.fit) app.stage.fittings(x.fit, [...shelf.querySelectorAll('canvas')]); else app.stage.clear()
    if (page === 1) {
      const g = mine[i]
      if (g === undefined) app.stage.lay(0, withPart(0, SIGHT, REFLEX)); else { app.stage.lay(g); app.stage.swatches(g, [...shelf.querySelectorAll('canvas')]) }
      facts.replaceChildren(...(g === undefined ? [] : [h('div', { class: 'what' }, h('h3', {}, GUN_NAMES[g]), h('p', { class: 'says' }, GUN_LINES[g]))]))
    }
    app.stage.look(x.shot, x.turn ?? 0.18)
  }
  /** Something else of everything on this page. */
  const surprise = () => {
    keep()
    if (page === 0) Object.assign(k, anyLook(), { gun: k.gun, gunCamo: k.gunCamo, sideCamo: k.sideCamo, tag: k.tag, patch: k.patch, card: k.card, title: k.title })
    else if (page === 1) for (const g of mine) paint(g, some(GUN_CAMOS)); else Object.assign(k, { card: some(CARDS), patch: some(PATCHES), title: some(TITLES) })
    app.dress(); app.fresh()
  }
  const row = h('div', { class: 'do' }), foot = () => row.replaceChildren(button('Done', () => app.back(), 'on'), button('Random', surprise), ...(before.length ? [button('Undo', undo)] : []))
  row.dataset.group = 'do'
  rail.dataset.group = 'rail'
  rail.append(...list.map((x, i) => h('button', { type: 'button', key: `rail:${x.name}`, class: i === part ? 'on first' : '', onclick: () => open(i), onfocus: () => { if (app.steered && app.tab[`locker${page}`] !== i) open(i) } }, h('b', {}, x.name), h('span', {}, x.now()))))
  open(part); name(); foot()
  return {
    shot: list[part].shot, gone: () => { app.stage.lay(); app.stage.clear() },
    key: code => { if (code === 'KeyZ') { undo(); return true } return false },
    pad: b => { if (b !== 'back') return false; undo(); return true },
    body: [
      top(app, 'Locker'),
      h('div', { class: 'locker-page' }, nav, h('div', { class: 'cols' }, rail, shelf),
        row),
      page === 1 ? facts : null, page === 2 ? big : null,
      bar(app, page === 2 ? [turns(app)] : [turns(app), ['Turn and zoom', 'R', 'Mouse0', 'Drag to turn'], ...(app.input.using === 'pad' ? [] : [['Zoom', 'R', 'WheelUp'] as Hint])]),
    ],
  }
}
