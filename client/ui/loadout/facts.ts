/** What the marked thing is, on the right under the gun: its name, what it gives and takes, what it costs, and for a gun its numbers. */
import type { App } from '../../app.ts'
import { Arsenal } from '../../../shared/arsenal.ts'
import { BENNY } from '../../../shared/layout.ts'
import { Bars, gunLine } from '../bars.ts'
import { gunSide } from '../classcard.ts'
import { h } from '../kit.ts'
import { icon } from '../icons.ts'
import type { Thing } from './slots.ts'
import { Graph } from './ttk.ts'

let arsenal: Promise<Arsenal> | null = null
/** A gun as the rules see it. */
const numbers = (app: App) => (arsenal ??= app.core().then(c => new Arsenal(c)))
export const OFF = 'Restricted'
export class Facts {
  readonly root: HTMLElement; private kind = h('span', { class: 'label' }); private name = h('h3'); private line = h('p', { class: 'says' }); private off = h('u', { class: 'barred' }, OFF); private cost = h('em', { class: 'cost' }); private than = h('p', { class: 'than' }); private bars = new Bars(); private graph = new Graph(); private pic = h('div', { class: 'big' }); private nums = h('div', { class: 'counts' }); private ask = 0
  /** Without the gun room there is a picture of the gun instead of the gun. */
  constructor(private app: App, private flat: boolean) { this.root = h('aside', { class: 'facts' }, this.pic, h('div', { class: 'what' }, this.kind, h('div', { class: 'title' }, this.name, this.cost, this.off), this.line), this.nums); this.nums.append(this.graph.root, this.than, this.bars.root) }
  /** `perks` are those of the class: some of them change what a gun can do. `price` is said beside the name. */
  show(t: Thing, perks: number, price = '', tight = false) {
    const x = ++this.ask, { arm } = t
    this.kind.textContent = t.kind; this.name.textContent = t.name; this.off.hidden = !t.off; this.cost.textContent = price; this.cost.hidden = !price; this.cost.classList.toggle('tight', tight)
    const line = (gives: string) => this.line.replaceChildren(...(gives ? [h('span', { class: t.takes ? 'good' : '' }, gives)] : []), ...(t.takes ? [h('span', { class: 'bad' }, t.takes)] : []))
    line(t.gives); this.nums.hidden = !arm; this.than.textContent = arm?.than ? `Compared with ${arm.than}` : 'Compared with no attachments'; this.root.classList.toggle('gunless', !arm); this.root.classList.toggle('cat', t.gun === BENNY)
    this.pic.replaceChildren(...(t.pic ? [icon(...t.pic)] : this.flat && (arm || t.gun !== undefined) ? [gunSide(arm?.gun ?? t.gun!)] : [])); this.pic.hidden = !this.pic.firstChild
    if (arm) void numbers(this.app).then(a => { if (x !== this.ask) return; const g = a.of(arm.gun, arm.kit, perks), was = arm.slot < 0 ? null : a.of(arm.gun, arm.was, perks); this.bars.show(g, was ?? a.of(arm.gun, 0), !!was); this.graph.show(g, was); if (t.gun !== undefined) line(gunLine(arm.gun, g)) })
  }
}
