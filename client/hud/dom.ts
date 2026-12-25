/** Small helpers for what lies over the picture. */
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
/** Starts a CSS animation from its beginning, also when it is still running. */
export const again = (e: Element, c: string) => { e.classList.remove(c); void e.getBoundingClientRect(); e.classList.add(c) }
/** What somebody was taken down with, when it was not a gun. */
export const HOW: Record<number, string> = { 20: 'Blade', 21: 'Grenade', 22: 'Bomb', 23: 'Fell' }

/** One element that remembers what it shows, so the page is only touched when something changes. */
export class Cell<E extends HTMLElement | SVGElement = HTMLElement> {
  private words = ''; private on = new Map<string, boolean>(); private is = new Map<string, string>()
  constructor(readonly e: E) {}
  text(t: string) { if (t !== this.words) { this.words = t; this.e.textContent = t; return true } return false }
  html(t: string) { if (t !== this.words) { this.words = t; this.e.innerHTML = t } }
  put(key: string, make: () => (Node | string)[]) { if (key !== this.words) { this.words = key; this.e.replaceChildren(...make()) } }
  cls(c: string, on: boolean) { if (this.on.get(c) !== on) { this.on.set(c, on); this.e.classList.toggle(c, on) } }
  css(p: string, v: string) { if (this.is.get(p) !== v) { this.is.set(p, v); this.e.style.setProperty(p, v) } }
  /** One class out of several. */
  tone(t: string, all: readonly string[]) { for (const c of all) this.cls(c, c === t) }
}
/** Makes cells of every element in `root` that has a `data-c`. */
export function cells(root: HTMLElement) { const out: Record<string, Cell> = {}; for (const e of root.querySelectorAll<HTMLElement>('[data-c]')) { out[e.dataset.c!] = new Cell(e); e.removeAttribute('data-c') } return out }
