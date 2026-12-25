/** Words that come and go: who took down whom, points, medals and the big calls. */
import { GUN_NAMES } from '../gfx/guns.ts'
import { again, el, HOW } from './dom.ts'
import { medalArt, MEDALS, sign, type Icon, type Medal } from './icons.ts'

export type Fell = { by: string; byOurs: boolean; who: string; whoOurs: boolean; how: number; mine: boolean; alone: boolean; signs: Icon[] }
export class Ticker {
  private total = 0; private sum: HTMLElement; private lines: HTMLElement; private ends = 0; private bannerEnd = 0; private queue: Medal[] = []; private next = 0
  constructor(private feedBox: HTMLElement, private pointBox: HTMLElement, private medalBox: HTMLElement, private bannerBox: HTMLElement) {
    pointBox.append(this.sum = el('b'), this.lines = el('div')); bannerBox.append(el('b'), el('span'))
  }
  clear() { this.feedBox.replaceChildren(); this.lines.replaceChildren(); this.medalBox.replaceChildren(); this.pointBox.className = 'points'; this.bannerBox.classList.remove('on'); this.queue = []; this.total = 0; clearTimeout(this.next); this.next = 0 }

  fell(f: Fell) {
    const r = el('div', f.mine ? 'mine' : ''), arm = el('i', 'arm')
    if (!f.alone) r.append(el('b', f.byOurs ? 'ours' : 'theirs', f.by))
    if (GUN_NAMES[f.how] || (f.how >= 20 && f.how < 23)) { arm.style.setProperty('--gun', `var(--gun${f.how})`); arm.style.setProperty('--long', `var(--long${f.how})`); arm.role = 'img'; arm.ariaLabel = GUN_NAMES[f.how] ?? HOW[f.how]; r.append(arm) } else r.append(sign('skull'))
    for (const s of f.signs) r.append(sign(s))
    r.append(el('b', f.whoOurs ? 'ours' : 'theirs', f.who))
    this.feedBox.prepend(r); while (this.feedBox.children.length > 5) this.feedBox.lastChild!.remove()
    setTimeout(() => r.classList.add('old'), f.mine ? 7000 : 5200); setTimeout(() => r.remove(), f.mine ? 7400 : 5600)
  }
  /** Points add up while they keep coming. */
  points(n: number, what: string) {
    this.total += n; this.sum.textContent = `+${this.total}`; again(this.sum, 'hop'); this.pointBox.className = 'points on'
    const l = el('span', '', what); this.lines.prepend(l); while (this.lines.children.length > 4) this.lines.lastChild!.remove()
    clearTimeout(this.ends); this.ends = window.setTimeout(() => { this.pointBox.className = 'points'; this.total = 0; this.ends = window.setTimeout(() => this.lines.replaceChildren(), 260) }, 1900)
  }
  /** One after the other, side by side, the newest last. */
  medal(m: Medal) { if (this.queue.length < 6) this.queue.push(m); if (!this.next) this.show() }
  private show() {
    const m = this.queue.shift(); if (!m) { this.next = 0; return }
    const box = el('div', `won t${MEDALS[m][2]}`); box.innerHTML = medalArt(m); box.append(el('b', '', MEDALS[m][0])); this.medalBox.append(box); while (this.medalBox.children.length > 4) this.medalBox.firstChild!.remove()
    setTimeout(() => box.classList.add('old'), 2300); setTimeout(() => box.remove(), 2600); this.next = window.setTimeout(() => { this.next = 0; this.show() }, 210)
  }
  banner(a: string, b: string, ms: number, tone: string) {
    const e = this.bannerBox; e.className = `banner ${tone}`; e.children[0].textContent = a; e.children[1].textContent = b; again(e, 'on')
    clearTimeout(this.bannerEnd); this.bannerEnd = window.setTimeout(() => e.classList.remove('on'), ms)
  }
}
