const fills = new WeakMap<HTMLElement, () => void>()
/** A part that is not even made before its turn comes. It must hold nothing one can press: a page looks for its mark before that. */
export function dueLater<T extends HTMLElement>(e: T, fill: (e: T) => void) { fills.set(e, () => fill(e)); return e }
/** Makes it, if nobody has yet. */
export function make(e: HTMLElement) { const f = fills.get(e); if (f) { fills.delete(e); f() } }
const show = (e: HTMLElement) => { make(e); e.hidden = false }
/** A page that opens over a match comes in parts, one with every picture: laid out all at once it would hold up the match. */
export class ByBit {
  private left: HTMLElement[][] = []
  constructor(private ui: HTMLElement) {}
  /** Hides what is still to come. What is marked, and all before it, is there at once: the focus cannot be on something hidden. */
  begin(late: HTMLElement[][], held?: string) {
    const at = held === undefined ? -1 : late.findIndex(l => l.some(e => e.dataset.key === held || [...e.querySelectorAll<HTMLElement>('[data-key]')].some(x => x.dataset.key === held))), rest = late.slice(at + 1)
    this.end(); for (const l of late.slice(0, at + 1)) l.forEach(show); if (!rest.length) return
    // The page itself has a picture of its own first.
    this.left = [[], ...rest]; for (const l of rest) for (const e of l) e.hidden = true
    this.ui.classList.add('part')
  }
  /** The next one, with every picture. */
  next() { if (!this.left.length) return; this.left.shift()!.forEach(show); if (!this.left.length) this.end() }
  /** All of it now: another page comes, or this one has changed before it was whole. */
  end() { const { left } = this; this.left = []; for (const l of left) l.forEach(show); this.ui.classList.remove('part') }
}
/** The children of a long list after the first few, so many at a time. */
export const pieces = (list: HTMLElement, first: number, each: number) => { const all = [...list.children].slice(first) as HTMLElement[]; return Array.from({ length: Math.ceil(all.length / each) }, (_, i) => all.slice(i * each, (i + 1) * each)) }
