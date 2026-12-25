/** Small helpers for what lies over the picture. */
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
/** Starts a CSS animation from its beginning, also when it is still running. */
export const again = (e: Element, c: string) => { e.classList.remove(c); void e.getBoundingClientRect(); e.classList.add(c) }
/** What somebody was taken down with, when it was not a gun. */
export const HOW: Record<number, string> = { 20: 'Blade', 21: 'Grenade', 22: 'Bomb', 23: 'Fell' }
