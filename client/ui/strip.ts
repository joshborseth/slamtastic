/** The five classes at the left edge while we wait to come back, and in the countdown before it begins: one press takes one. */
import type { App } from '../app.ts'
import { inHand } from '../../shared/classes.ts'
import * as L from '../../shared/layout.ts'
import { carried, extras, gunSide, mark, wears, writeName } from './classcard.ts'
import { keyGlyph, padGlyph } from './glyphs.ts'
import { h } from './kit.ts'

/** Milliseconds. */
const STILL = 800
export class ClassStrip {
  readonly root = h('div', { class: 'class-strip' }); private list = h('div'); private how = h('p'); private drawn = ''
  on = false; private till = 0
  constructor(private app: App) {
    this.root.append(this.how, this.list)
    window.addEventListener('keydown', e => { const i = /^Digit([1-5])$/.exec(e.code)?.[1]; if (this.on && i && !e.repeat) this.take(+i - 1) })
  }
  private take(i: number) { const n = this.app.settings.classes.list.length; this.app.takeClass((i + n) % n); mark(this.list, this.app.settings.classes.at); this.app.sound.play('select', { gain: 0.6 }) }
  /** A button of the controller. True if it was meant for us. The cross goes step by step, so nobody comes back in the middle of it: each press holds that off for a moment, and any other button says that is the one. */
  pad(b: string) {
    const d = b === 'down' || b === 'right' ? 1 : b === 'up' || b === 'left' ? -1 : 0
    if (this.on) this.till = d ? performance.now() + STILL : 0
    if (this.on && d) this.take(this.app.settings.classes.at + d)
    return this.on && !!d
  }
  frame() {
    const { game: g, input } = this.app, m = g?.last?.match, wait = m?.[L.Match.phase] === 0
    // Who is out until the next round picks in the countdown to it.
    const on = !!g && !!m && input.playing && g.kind !== 'range' && !g.over && (wait || (!g.alive && g.mode !== L.M_FUSE))
    if (on !== this.on) { this.on = input.picking = on; this.root.classList.toggle('on', on) }
    if (g) g.picking = on && performance.now() < this.till
    if (!on) return
    // The scoreboard and the whole map take the picture for themselves.
    this.root.classList.toggle('on', !input.scores && !input.map)
    this.fill(); mark(this.list, this.app.settings.classes.at)
  }
  /** Draws them, if they are not what they were. Also behind the loading screen: some thirty small pictures the first time, which the moment of a death has no room for. */
  fill() {
    const { input } = this.app, pad = input.using === 'pad', list = carried(this.app), key = `${pad}${input.padName}${JSON.stringify(list)}`
    if (key === this.drawn) return
    this.drawn = key; this.how.replaceChildren('Class', ...(pad ? [padGlyph('up'), padGlyph('down')] : []))
    this.list.replaceChildren(...list.map((c, i) => h('div', {}, pad ? h('u', {}, `${i + 1}`) : keyGlyph(`Digit${i + 1}`), gunSide(inHand(c).gun), writeName(h('b'), c), h('span', {}, wears(c)), extras(c))))
  }
}
