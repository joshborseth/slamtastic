/** Small building blocks for the menus, and moving around them with a controller or the arrow keys. */
import { asset } from '../file.ts'
import { pads, type PadButton } from '../input.ts'

type Child = Node | string | null | undefined | false
type Props = {
  class?: string; id?: string; title?: string; type?: string; value?: string; placeholder?: string; maxLength?: number; disabled?: boolean; hidden?: boolean; style?: string; autocomplete?: string; autocapitalize?: string; label?: string; key?: string; tabIndex?: number; src?: string; alt?: string; role?: string; href?: string; target?: string; rel?: string
  onclick?: (e: MouseEvent) => void; oninput?: (e: Event) => void; onsubmit?: (e: Event) => void; onkeydown?: (e: KeyboardEvent) => void; onfocus?: (e: FocusEvent) => void
}
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue
    if (k === 'class') e.className = v as string
    else if (k === 'style') e.setAttribute('style', v as string)
    else if (k === 'label') e.setAttribute('aria-label', v as string)
    else if (k === 'key') e.dataset.key = v as string
    else (e as unknown as Record<string, unknown>)[k] = v
  }
  for (const c of kids) if (c || c === '') e.append(c)
  return e
}
export const button = (text: string, go: () => void, cls = '', sub = '') => h('button', { class: `btn ${cls}`, type: 'button', key: text, onclick: go }, h('b', {}, text), sub && h('span', {}, sub))

/** What is chosen wears the class `on`, except on big buttons, where it is only paint. Whoever has the menus read aloud hears it too. */
export function tellChosen(root: HTMLElement) {
  const tell = (e: Element) => { if (!e.matches('button:not(.btn)')) return; if (e.classList.contains('on')) e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current') }
  new MutationObserver(all => { for (const m of all) if (m.type === 'attributes') tell(m.target as Element); else for (const n of m.addedNodes) if (n instanceof Element) { tell(n); n.querySelectorAll('button.on').forEach(tell) } }).observe(root, { subtree: true, childList: true, attributeFilter: ['class'] })
}

/** The second press of a double click counts only where it meets what the first one met. Otherwise it is not meant for what came up under the pointer in between: another gun, or "Kick". */
export function oncePressed(root: { addEventListener(on: 'click', then: (e: MouseEvent) => void, first: true): void }) {
  let one: HTMLElement | null = null, was: string | null = null
  root.addEventListener('click', e => {
    const at = (e.target as Element).closest<HTMLElement>('button, a, input, select'), what = at && (at.dataset.key ?? at.textContent)
    if (e.detail > 1 && at !== one && what !== was) { e.stopImmediatePropagation(); e.preventDefault() } else [one, was] = [at, what]
  }, true)
}

/** Says something else, and leaves the page alone when it is the same. */
export const write = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text }

type Slide = { min: number; max: number; step: number; show?: (v: number) => string }
const tip = (row: HTMLElement, text?: string) => { if (text) row.dataset.tip = text; return row }
/** Every row is one thing to focus. Left and right change it. `help` shows beside the list while it has the focus. */
export function slider(name: string, value: number, o: Slide, set: (v: number) => void, help?: string) {
  const show = o.show ?? ((v: number) => String(Math.round(v * 100) / 100)), input = h('input', { type: 'range', label: name, key: name }), out = h('em', {}, show(value))
  input.min = `${o.min}`; input.max = `${o.max}`; input.step = `${o.step}`; input.value = `${value}`
  const paint = () => { input.style.setProperty('--at', `${((+input.value - o.min) / (o.max - o.min)) * 100}%`); input.ariaValueText = show(+input.value) }
  input.oninput = () => { out.textContent = show(+input.value); paint(); set(+input.value) }; paint()
  return tip(h('label', { class: 'row slider' }, h('span', {}, name), input, out), help)
}
export function choice(name: string, list: readonly string[], at: number, set: (i: number) => void, help?: string) {
  const out = h('em', {}, list[at]), dots = h('s', {}, ...(list.length < 9 ? list.map((_, i) => h('i', { class: i === at ? 'on' : '' })) : []))
  const move = (d: number) => { at = (at + d + list.length) % list.length; out.textContent = list[at]; [...dots.children].forEach((x, i) => x.classList.toggle('on', i === at)); say(); set(at) }
  const row = h('button', { class: 'row choice', type: 'button', key: name, onclick: e => move((e.target as HTMLElement).dataset.d === '-1' ? -1 : 1) }, h('span', {}, name), h('i', { class: 'step' }, '‹'), h('div', {}, out, dots), h('i', { class: 'step' }, '›'))
  const say = () => { row.ariaValueNow = `${at + 1}`; row.ariaValueText = list[at] }; row.role = 'spinbutton'; row.ariaLabel = name; row.ariaValueMin = '1'; row.ariaValueMax = `${list.length}`; say()
  ;(row.children[1] as HTMLElement).dataset.d = '-1'
  row.addEventListener('nudge', e => move((e as CustomEvent).detail))
  return tip(row, help)
}
export function toggle(name: string, on: boolean, set: (v: boolean) => void, help?: string) {
  const out = h('em', {}, on ? 'On' : 'Off'), put = (v: boolean) => { if (v === on) return; on = v; out.textContent = on ? 'On' : 'Off'; row.classList.toggle('yes', on); row.ariaChecked = `${on}`; set(on) }
  const row = h('button', { class: `row toggle ${on ? 'yes' : ''}`, type: 'button', key: name, onclick: () => put(!on) }, h('span', {}, name), h('i', { class: 'switch' }), out)
  row.role = 'switch'; row.ariaChecked = `${on}`
  row.addEventListener('nudge', e => put((e as CustomEvent).detail > 0))
  return tip(row, help)
}
export function tabs(names: string[], at: number, go: (i: number) => void) {
  const nav = h('nav', { class: 'tabs' }, ...names.map((n, i) => h('button', { type: 'button', key: `tab:${n}`, class: i === at ? 'on' : '', onclick: () => go(i) }, n)))
  nav.dataset.at = `${at}`; nav.role = 'tablist'; for (const [i, b] of [...nav.children].entries()) { b.role = 'tab'; b.ariaSelected = `${i === at}` }
  return nav
}
/** A picture that steps aside when there is none. */
export const img = (src: string) => { const i = h('img', { src: asset(src), alt: '' }); i.onerror = () => i.remove(); return i }
/** A label nobody can trip over, for lists that have nothing in them yet. */
export const empty = (title: string, text: string, ...more: Child[]) => h('div', { class: 'empty' }, h('h3', {}, title), h('p', {}, text), ...more)

const CAN = 'button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]'
const seen = (e: HTMLElement) => e.offsetParent && !e.closest('[hidden],[inert]')
export const focusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(CAN)].filter(seen)
/** Where the focus goes when a page opens. */
export function begin(root: HTMLElement) { const all = focusables(root); (all.find(e => e.classList.contains('first')) ?? all.find(e => !e.closest('.tabs,.bar,.cap')) ?? all[0])?.focus({ preventScroll: true }) }
/** What stands in the corners and under a page is beside something only when it is level with it. So the end of a row is its end, and nobody comes from there to "Full screen". */
const UNDER = '.back,.do,.bar'
/** Moves the focus to the nearest thing in that direction. A group (`data-group`) is entered at the thing that is on. */
export function steer(root: HTMLElement, b: PadButton): boolean {
  const all = focusables(root), now = document.activeElement as HTMLElement | null
  if (!all.length) return false
  if (!now || !all.includes(now)) { begin(root); return true }
  const side = b === 'left' || b === 'right'
  if (now instanceof HTMLInputElement && now.type === 'range' && side) { const s = +now.step, d = Math.max(s, Math.round((+now.max - +now.min) / 24 / s) * s); now.value = `${+now.value + (b === 'left' ? -d : d)}`; now.dispatchEvent(new Event('input')); return true }
  if (now.matches('.choice,.toggle,.graph') && side) { now.dispatchEvent(new CustomEvent('nudge', { detail: b === 'left' ? -1 : 1 })); return true }
  // A slider counts as its whole row. What lies straight ahead is taken in turn, however wide or narrow it is.
  const box = (e: HTMLElement) => (e.closest('.row') ?? e).getBoundingClientRect(), r = box(now), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, home = now.closest('[data-group]'), list = side ? null : now.closest('.scroll,.shelf,.rail')
  let best: HTMLElement | null = null, score = 1e9
  for (const e of all) {
    if (e === now) continue
    const q = box(e), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2, gap = b === 'left' ? r.left - q.right : b === 'right' ? q.left - r.right : b === 'up' ? r.top - q.bottom : q.top - r.bottom
    // What stands on something larger that can be pressed too: up and to the left one is back on that.
    const on = q.left <= r.left && q.right >= r.right && q.top <= r.top && q.bottom >= r.bottom && (b === 'up' || b === 'left')
    if ((!on && gap < -Math.min(r.height, r.width) * 0.4 - 4) || (b === 'left' ? x >= cx - 2 : b === 'right' ? x <= cx + 2 : b === 'up' ? y >= cy - 2 : y <= cy + 2)) continue
    const over = side ? Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom)) : Math.max(0, Math.max(q.left - r.right, r.left - q.right))
    if (side && over > q.height && e.closest(UNDER)) continue
    const off = side ? Math.abs(y - cy) : Math.abs(x - cx), s = Math.max(0, gap) + over * 3 + off * (over ? 0.35 : 0.1) + (e.closest('[data-group]') === home ? 0 : 24)
      // A long list goes on below its edge: all of it comes before what stands under it.
        + (list && !list.contains(e) ? 1e4 : 0)
    if (s < score) { score = s; best = e }
  }
  if (!best) return false
  const group = best.closest<HTMLElement>('[data-group]')
  if (group && group !== home) best = focusables(group).find(e => e.classList.contains('on')) ?? best
  best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  return true
}
/** The sticks of the controller used last, with a dead zone: left x, left y, right x, right y. */
export function sticks(): [number, number, number, number] {
  const g = pads()[0], v = (i: number) => { const x = g?.axes[i] ?? 0; return Math.abs(x) < 0.16 ? 0 : x }
  return [v(0), v(1), v(2), v(3)]
}
const timers: Record<string, number> = {}
/** Waits until the last of a quick series of changes. */
export function later(k: string, f: () => void, ms = 220) { clearTimeout(timers[k]); timers[k] = window.setTimeout(f, ms) }
