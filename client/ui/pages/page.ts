/** What every page is made of, and the lines at the top and bottom that they share. */
import type { App } from '../../app.ts'
import { asset } from '../../file.ts'
import type { PadButton } from '../../input.ts'
import { keyGlyph, padGlyph, stickGlyph } from '../glyphs.ts'
import { h } from '../kit.ts'

export type Page = {
  body: (HTMLElement | null)[]
  /** Which of the camera's places it is seen from. */
  shot?: string
  frame?: (dt: number) => void
  /** Buttons the page wants for itself. True when it took one. */
  pad?: (b: PadButton) => boolean
  key?: (code: string) => boolean
  /** The page wants the right stick for itself. Else it scrolls. */
  stick?: boolean
  gone?: () => void
}
/** What a button does. `mouse` is said instead when a mouse is in hand. */
export type Hint = [text: string, pad: PadButton | 'L' | 'R', key?: string, mouse?: string]
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="miter"/></svg>'

export function top(app: App, title: string, sub = '', ...end: (Node | null | false)[]) {
  const back = h('button', { class: 'back', type: 'button', label: 'Back', key: 'back', onclick: () => app.back() }); back.innerHTML = ARROW
  return h('header', { class: 'cap' }, back, h('h2', {}, title), sub && h('p', {}, sub), end.length > 0 && h('div', { class: 'aside' }, ...end))
}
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
    ...list.map(([text, b, key, mouse]) => h('span', { class: 'hint' }, pad ? (b === 'L' || b === 'R' ? stickGlyph(b) : padGlyph(b)) : keyGlyph(key!), pad ? text : mouse ?? text)),
    h('span', { class: 'net' }), ...more, h('button', { type: 'button', class: 'plain', key: 'full', onclick: toggleFull }, isFull ? 'Leave full screen' : 'Full screen'))
}
/** Gives the children of a list their place in the line, so they come in one after the other. */
export function inTurn<T extends HTMLElement>(box: T): T { box.classList.add('in'); [...box.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', `${i}`)); return box }
export const picture = (name: string) => `--pic:url(${asset(`/ui/${name}.webp`)})`
