/** A keyboard on the screen for whoever holds a controller. It opens when a controller presses a field. A real key or the mouse puts it away. */
import type { PadButton } from '../input.ts'
import { padGlyph } from './glyphs.ts'
import { h } from './kit.ts'

const LETTERS = ['1234567890', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm_.,'], SIGNS = ['`~äöüßéèñç', '!@#$%^&*()', '-_=+[]{}\\|', ';:\'"/?,.<>']
/** The last row, two columns each, and the button that does the same from anywhere. */
const DOES = [['shift', 'lt'], ['signs', 'l3'], ['space', 'y'], ['delete', 'x'], ['done', 'rt']] as const
type Does = (typeof DOES)[number][0]
const WIDE = 10, same = (b: PadButton): Does | undefined => (b === 'start' ? 'done' : DOES.find(([, p]) => p === b)?.[0])

export class Typer {
  readonly root = h('div', { class: 'typer', hidden: true, role: 'dialog', label: 'Keyboard' })
  private to: HTMLInputElement | null = null
  /** Capitals: 1 for the next letter, 2 until told otherwise. */
  private shift = 0; private signs = false; private bare = false; private row = 1; private col = 0
  /** The letter of a password typed last is seen for a moment. */
  private fresh = -1; private hide = 0
  constructor(private play: (sound: string) => void) {
    const away = (e: Event) => { const to = this.to; if (!to) return; this.close(); to.focus(); if ((e as KeyboardEvent).code === 'Escape') e.stopImmediatePropagation() }
    addEventListener('keydown', away, true); addEventListener('pointerdown', away, true)
  }
  get up() { return !!this.to }
  open(to: HTMLInputElement) {
    this.to = to; this.shift = to.autocapitalize === 'characters' ? 2 : to.autocapitalize === 'words' && !to.value ? 1 : 0; this.signs = this.bare = false; this.fresh = -1; this.row = 1; this.col = 0
    to.focus({ preventScroll: true }); to.setSelectionRange(to.value.length, to.value.length); this.root.hidden = false; this.play('open'); this.draw()
  }
  close() { if (!this.to) return; this.to = null; this.root.hidden = true; clearTimeout(this.hide) }
  /** The page was drawn again: goes on in the same field, if it is still there. */
  follow(fields: HTMLInputElement[]) { const key = this.to?.dataset.key, to = key && fields.find(f => f.dataset.key === key && !f.disabled); if (!to) return this.close(); const at = this.to!.selectionStart ?? to.value.length; this.to = to; to.setSelectionRange(at, at); this.draw() }
  /** How long the sign before or after the caret is. Some take two places. */
  private sign(d: number) { const to = this.to!, at = to.selectionStart!; return (d < 0 ? [...to.value.slice(0, at)].at(-1) : [...to.value.slice(at)][0])?.length ?? 0 }

  pad(b: PadButton) {
    const to = this.to!, d = b === 'left' ? -1 : b === 'right' ? 1 : 0
    // Around the edges, too. The last row has five keys of two columns.
    if (d) { const step = this.row === 4 ? 2 : 1; this.col = (this.col - (this.col % step) + d * step + WIDE) % WIDE; this.play('hover') }
    else if (b === 'up' || b === 'down') { this.row = (this.row + (b === 'up' ? 4 : 1)) % 5; this.play('hover') }
    else if (b === 'lb' || b === 'rb') { const at = to.selectionStart! + (b === 'lb' ? -this.sign(-1) : this.sign(1)); to.setSelectionRange(at, at) }
    else if (b === 'a') { if (this.row === 4) this.does(DOES[this.col >> 1][0]); else this.type(this.face([...(this.signs ? SIGNS : LETTERS)[this.row]][this.col])) }
    else if (b === 'b') { this.play('back'); this.close(); return }
    else if (b === 'r3') this.bare = !this.bare
    else { const what = same(b); if (what) this.does(what) }
    // What was typed may have been all the page waited for, and the field is gone.
    if (this.to?.isConnected) this.draw(); else this.close()
  }
  private does(what: Does) {
    if (what === 'space') this.type(' ')
    else if (what === 'delete') this.type('')
    else if (what === 'shift') { this.shift = (this.shift + 1) % 3; this.play('toggle') }
    else if (what === 'signs') { this.signs = !this.signs; this.play('toggle') }
    else {
      const to = this.to!, next = this.next()
      if (next) return this.open(next)
      this.play('select'); this.close(); (to.form?.querySelector<HTMLElement>('[type=submit]') ?? to).focus({ preventScroll: true })
    }
  }
  /** The next field of the form that has nothing in it yet. */
  private next() { const all = [...(this.to!.form?.querySelectorAll<HTMLInputElement>('input:not([hidden])') ?? [])]; return all.slice(all.indexOf(this.to!) + 1).find(i => !i.value) }
  /** Puts something in at the caret. Nothing at all deletes. */
  private type(text: string) {
    const to = this.to!, at = to.selectionStart!, end = to.selectionEnd!
    if (text ? to.maxLength > 0 && to.value.length - (end - at) + text.length > to.maxLength : !end) return this.play('nope')
    to.setRangeText(text, text || at < end ? at : at - this.sign(-1), end, 'end'); this.play(text ? 'select' : 'back')
    this.fresh = text ? [...to.value.slice(0, at)].length : -1; clearTimeout(this.hide); this.hide = window.setTimeout(() => { this.fresh = -1; if (this.to) this.draw() }, 900)
    if (this.shift === 1 && text.trim()) this.shift = 0
    to.dispatchEvent(new Event('input', { bubbles: true }))
  }
  private face(c: string) { const big = c.toUpperCase(); return this.shift && big.length === 1 ? big : c }

  private draw() {
    const to = this.to!, at = to.selectionStart ?? 0, secret = to.type === 'password', text = [...to.value.slice(0, at)], rest = [...to.value.slice(at)]
    const show = (c: string, i: number) => (secret && !this.bare && i !== this.fresh ? '•' : c === ' ' ? '\u00a0' : c)
    const names: Record<Does, string> = { shift: this.shift === 2 ? 'Caps' : 'Shift', signs: this.signs ? 'abc' : '#+=', space: 'Space', delete: 'Delete', done: this.next() ? 'Next' : 'Done' }
    const key = (cls: string, on: boolean, ...kids: (Node | string)[]) => h('span', { class: `cap-key ${cls} ${on ? 'on' : ''}` }, ...kids)
    const line = h('div', { class: 'typed' }, h('span', {}, ...text.map(show)), h('i'), h('span', {}, ...rest.map((c, i) => show(c, i + text.length))), !to.value && h('em', {}, to.placeholder))
    this.root.replaceChildren(
      h('header', {}, h('label', {}, to.closest('label')?.firstChild?.textContent ?? to.getAttribute('aria-label') ?? to.parentElement?.querySelector('h3')?.textContent ?? ''), line, secret && h('span', { class: 'hint' }, padGlyph('r3'), this.bare ? 'Hide' : 'Show')),
      h('div', { class: 'caps' }, ...(this.signs ? SIGNS : LETTERS).flatMap((r, y) => [...r].map((c, x) => key('', y === this.row && x === this.col, this.face(c)))),
        ...DOES.map(([what, b], i) => key(`does ${what} ${what === 'shift' && this.shift ? 'held' : ''}`, this.row === 4 && this.col >> 1 === i, padGlyph(b), names[what]))),
      h('footer', {}, h('span', { class: 'hint' }, padGlyph('a'), 'Type'), h('span', { class: 'hint' }, padGlyph('lb'), padGlyph('rb'), 'Move'), h('span', { class: 'hint' }, padGlyph('b'), 'Close')))
    const box = line.querySelector('i')!; line.scrollLeft = box.offsetLeft - line.clientWidth * 0.7
  }
}
