/** What every page is made of, and the lines at the top and bottom that they share. */
import type { App } from '../../app.ts'
import { asset } from '../../file.ts'
import type { PadButton } from '../../input.ts'
import { wordmark } from '../brand.ts'
import { patch } from '../card.ts'
import { keyGlyph, padGlyph, stickGlyph } from '../glyphs.ts'
import { h } from '../kit.ts'
import { badge } from '../ranks.ts'

export type Page = {
  body: (HTMLElement | null)[]
  /** Which of the camera's places it is seen from. */
  shot?: string
  frame?: (dt: number) => void
  /** Buttons the page wants for itself. True when it took one. */
  pad?: (b: PadButton) => boolean
  key?: (code: string) => boolean
  /** One step back inside the page. True when there was one: else the page itself is left. */
  back?: () => boolean
  /** The page wants the right stick for itself. Else it scrolls. */
  stick?: boolean
  gone?: () => void
  /** Parts that take long to lay out, in the order they come. Over a match each comes a picture after the one before: all at once would hold up the match. */
  late?: HTMLElement[][]
}
/** What a button does. `mouse` is said instead when a mouse is in hand. */
export type Hint = [text: string, pad: PadButton | 'L' | 'R', key?: string, mouse?: string]
/** What turns the tabs of a page from the line at the top: in a match that line is not there, and the shoulders are free for it. */
export const turns = (app: App, key?: string): Hint => ['Tabs', app.inMatch ? 'rb' : 'rt', key]
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="miter"/></svg>'

/** The pages one goes to and fro between, in the order of the line at the top. */
export const SECTIONS: readonly (readonly [page: string, name: string])[] = [['home', 'Play'], ['classes', 'Classes'], ['locker', 'Locker'], ['ranked', 'Ranked'], ['career', 'Career'], ['friends', 'Friends'], ['settings', 'Settings']]
function sections(app: App) {
  const pad = app.input.using === 'pad', turn = (b: 'lb' | 'rb') => h('i', {}, pad ? padGlyph(b) : keyGlyph(b === 'lb' ? 'KeyQ' : 'KeyE'))
  return h('nav', { class: 'sections', label: 'Pages' }, turn('lb'), ...SECTIONS.map(([page, name]) => h('button', { type: 'button', key: `to:${page}`, class: page === app.at ? 'on' : '', onclick: () => app.go(page) }, name, page === 'friends' && app.me && app.mates.sign())), turn('rb'))
}
/** Who one is here. */
function chip(app: App) {
  return h('button', { type: 'button', class: 'chip', key: 'me', label: app.me ? 'Your account' : 'Log in or sign up', onclick: () => app.show('account') }, ...(app.me ? [patch(app.settings.look.patch, 72), h('b', {}, app.name), badge(app.best()?.sr ?? null, 44)] : [h('b', {}, 'Log in or sign up')]))
}
/** The top of a page: where one can go from here on the pages everybody goes to, or the way back and a title on all others. */
export function top(app: App, title: string, sub = '', ...end: (Node | null | false)[]) {
  const main = !app.inMatch && SECTIONS.some(([p]) => p === app.at), line = sub && h('p', {}, sub)
  if (main) return h('header', { class: 'cap' }, h('button', { type: 'button', class: 'home-mark', key: 'mark', tabIndex: -1, label: 'Slamtastic', onclick: () => app.go('home') }, wordmark()), sections(app), h('div', { class: 'aside' }, line, ...end, chip(app)))
  const back = h('button', { class: 'back', type: 'button', label: 'Back', key: 'back', onclick: () => app.back() }); back.innerHTML = ARROW
  return h('header', { class: 'cap titled' }, back, h('h2', {}, title), line, end.length > 0 && h('div', { class: 'aside' }, ...end))
}
/** The keys that can also be pressed on the line itself. The mouse takes no focus along to there: "Remove" means what is marked. */
const KEYS = /^(Key.|Escape)$/
/** The last line: what the buttons do, for the device in hand, and how the line to the server is. */
export function bar(app: App, hints: Hint[] = [], back = true, ...more: HTMLElement[]) {
  const pad = app.input.using === 'pad', list: Hint[] = pad ? [['Select', 'a'], ...(back ? [['Back', 'b'] as Hint] : []), ...hints] : [...(back ? [['Back', 'b', 'Escape'] as Hint] : []), ...hints.filter(x => x[2])]
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?(): void }, el = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): void }
  const isFull = !!(doc.fullscreenElement || doc.webkitFullscreenElement)
  const toggleFull = () => {
    try {
      const r = isFull ? (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.()) : (el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.())
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    } catch {}
  }
  return h('footer', { class: 'bar' },
    ...list.map(([text, b, key, mouse]) => h('span', { class: 'hint', ...(!pad && KEYS.test(key!) && { class: 'hint press', onmousedown: (e: Event) => e.preventDefault(), onclick: () => app.press(key!) }) }, pad ? (b === 'L' || b === 'R' ? stickGlyph(b) : padGlyph(b)) : keyGlyph(key!), pad ? text : mouse ?? text)),
    h('span', { class: 'net' }), ...more, h('button', { type: 'button', class: 'plain', key: 'full', onclick: toggleFull }, isFull ? 'Leave full screen' : 'Full screen'))
}
/** Gives the children of a list their place in the line, so they come in one after the other. */
export function inTurn<T extends HTMLElement>(box: T): T { box.classList.add('in'); [...box.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', `${i}`)); return box }
export const picture = (name: string) => `--pic:url(${asset(`/ui/${name}.webp`)})`
/** Said in place of what one can do, for as long as nothing one presses gets through. */
export const CUT_OFF = 'Connection lost. Getting back in.'
/** Big words cut once from side to side, like the name of the game. */
export const cut = (text: string, cls = '') => { const c = h('span', { class: `cut ${cls}` }, text); c.dataset.t = text; return c }
/** The same thing twice, one above the cut and one below it, so the two can slide along it. */
export function halves(cls: string, make: (low: boolean) => HTMLElement) { return h('div', { class: `halves ${cls}` }, make(false), make(true)) }
