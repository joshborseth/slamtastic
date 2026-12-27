/** As much of a browser as the pages of the game ask for: elements that can be found and pressed, and nothing that is seen or heard. */
import './time.ts'

/** Whatever is asked of it, it is there and does nothing: a canvas, an audio device. */
export const anything: any = new Proxy(function () {}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'length' || k === 'width' ? 0 : k === 'then' ? undefined : anything,
  set: () => true, apply: () => anything, construct: () => anything,
})
const SIDE = { left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }

export class El {
  children: El[] = []; parentElement: El | null = null; dataset: Record<string, string> = {}; attrs: Record<string, unknown> = {}; style = { setProperty() {}, removeProperty() {} }
  hidden = false; disabled = false; value = ''; defaultValue = ''; innerHTML = ''; type = ''; scrollTop = 0; width = 0; height = 0; onclick: ((e: unknown) => void) | null = null
  isConnected = true; offsetWidth = 100; offsetHeight = 20; clientWidth = 100; clientHeight = 100; scrollHeight = 100
  private names = new Set<string>(); private own = ''
  constructor(readonly tagName = 'DIV') {}

  get className() { return [...this.names].join(' ') } set className(s: string) { this.names = new Set(s.split(/\s+/).filter(Boolean)) }
  get classList() { const { names } = this; return { add: (...a: string[]) => a.forEach(x => names.add(x)), remove: (...a: string[]) => a.forEach(x => names.delete(x)), contains: (x: string) => names.has(x), toggle: (x: string, on = !names.has(x)) => { if (on) names.add(x); else names.delete(x); return on } } }
  get textContent(): string { return [this.own, ...this.children.map(c => c.textContent)].join(' ').trim() } set textContent(s: string) { this.children = []; this.own = s }
  get childNodes() { return this.children } get options() { return this.children } get firstChild(): El | null { return this.children[0] ?? null } get firstElementChild(): El | null { return this.firstChild } get lastElementChild(): El | null { return this.children.at(-1) ?? null }
  get offsetParent(): El | null { return this.hidden ? null : this.parentElement }

  append(...a: unknown[]) { for (const x of a) if (x instanceof El) { x.remove(); x.parentElement = this; this.children.push(x) } else if (x != null) this.own += x }
  prepend(...a: unknown[]) { this.append(...a) } appendChild(x: El) { this.append(x); return x } insertBefore(x: El) { this.append(x) } removeChild(x: El) { x.remove() } before() {} after() {}
  replaceChildren(...a: unknown[]) { this.textContent = ''; this.append(...a) }
  replaceWith(x: El) { const p = this.parentElement; if (p) { p.children = p.children.map(c => c === this ? x : c); x.parentElement = p } }
  /** Without what was hung on it, as in a browser. */
  cloneNode(deep = false): El { const e = make(this.tagName.toLowerCase()); e.className = this.className; e.innerHTML = this.innerHTML; e.attrs = { ...this.attrs }; e.own = this.own; if (deep) e.append(...this.children.map(c => c.cloneNode(true))); return e }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter(c => c !== this); this.parentElement = null }
  contains(x: El): boolean { return x === this || this.children.some(c => c.contains(x)) }

  /** Everything below it. */
  all(): El[] { return this.children.flatMap(c => [c, ...c.all()]) }
  /** By the last word of a selector only: its tag and its classes. */
  matches(q: string): boolean {
    const w = q.trim().split(/\s+/).at(-1)!.replace(/:not\([^)]*\)/g, ''), tag = /^[a-z]+/.exec(w)?.[0], names = [...w.matchAll(/\.([\w-]+)/g)].map(m => m[1])
    return !!(tag || names.length) && (!tag || this.tagName === tag.toUpperCase()) && names.every(c => this.names.has(c))
  }
  querySelectorAll(q: string) { const any = q.split(','); return this.all().filter(e => any.some(s => e.matches(s))) } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null }
  closest(q: string): El | null { return this.matches(q) ? this : this.parentElement?.closest(q) ?? null }

  setAttribute(k: string, v: unknown) { this.attrs[k] = v } getAttribute(k: string) { return this.attrs[k] ?? null } removeAttribute(k: string) { delete this.attrs[k] }
  focus() { page.activeElement = this } blur() { if (page.activeElement === this) page.activeElement = page.body }
  click() { this.onclick?.({ preventDefault() {}, stopPropagation() {}, target: this, currentTarget: this }) }
  addEventListener() {} removeEventListener() {} dispatchEvent() { return true } setPointerCapture() {} select() {} scrollTo() {} scrollBy() {} scrollIntoView() {}
  getContext() { return anything } getBoundingClientRect() { return SIDE } getClientRects() { return [SIDE] } checkVisibility() { return true } toBlob(f: (b: null) => void) { f(null) } toDataURL() { return '' }
  animate() { return { finished: Promise.resolve(), cancel() {}, finish() {} } }
}
class Input extends El {}
export class Canvas extends El {}
const make = (tag: string) => tag === 'input' ? new Input('INPUT') : tag === 'canvas' ? new Canvas('CANVAS') : new El(tag.toUpperCase()), none = () => {}

const body = new El('BODY'), page = {
  body, documentElement: new El('HTML'), head: new El('HEAD'), activeElement: body, hidden: false, title: '', fullscreenElement: null,
  createElement: make, createElementNS: (_: string, tag: string) => make(tag), createTextNode: (s: string) => s, createDocumentFragment: () => new El(), 
  // All pages of a test share this one, and each makes a loading screen of its own.
  querySelector: (q: string) => q === '.load' ? null : body.querySelector(q), querySelectorAll: (q: string) => body.querySelectorAll(q), getElementById: () => null,
  addEventListener: none, removeEventListener: none, exitFullscreen: async () => {}, exitPointerLock: none, fonts: { load: async () => [], ready: Promise.resolve(), add: none, check: () => true },
}
class Watcher { observe() {} disconnect() {} }
const shelf = { getItem: () => null, setItem: none, removeItem: none }
/** What a page left for itself before it was loaded again. */
export const left: { key: string | null } = { key: null }
Object.assign(globalThis, {
  document: page, window: globalThis, HTMLElement: El, HTMLInputElement: Input, HTMLCanvasElement: Canvas, HTMLButtonElement: El, Element: El, Node: El, Image: class extends El {},
  location: { origin: 'http://game', host: 'game', protocol: 'http:', search: '', href: 'http://game/', reload() { throw new Error('a page read itself in again') } }, history: { replaceState: none, pushState: none }, localStorage: shelf, sessionStorage: { ...shelf, getItem: () => left.key },
  addEventListener: none, removeEventListener: none, MutationObserver: Watcher, ResizeObserver: Watcher, IntersectionObserver: Watcher, matchMedia: () => ({ matches: false, addEventListener: none }), getComputedStyle: () => ({ getPropertyValue: () => '' }),
  KeyboardEvent: class {}, Worker: class { postMessage() {} addEventListener() {} terminate() {} }, AudioContext: anything, FontFace: class { load = async () => this }, OffscreenCanvas: anything, Path2D: anything, ImageData: anything, createImageBitmap: async () => anything,
  screen: { width: 1920, height: 1080 }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1, alert: none, confirm: () => true,
})
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async () => {} }, getGamepads: () => [], userAgent: '', platform: '', hardwareConcurrency: 8, language: 'en', maxTouchPoints: 0 }, configurable: true })
