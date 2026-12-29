/** The looks of one gun: its camouflage, the colour under the plain ones, and the mark in every open sight. The gun itself lies beside it in the light and wears whatever one looks at. */
import type { App } from '../../app.ts'
import { COLORS, GUN_CAMOS } from '../../../shared/look.ts'
import { REFLEX, SIGHT, withPart } from '../../../shared/kits.ts'
import { DOT_COLOURS, DOTS, dotArt } from '../../gfx/gunglass.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { alive } from '../../gfx/gunskin.ts'
import { button, h } from '../kit.ts'
import { paint } from './editor.ts'

export const TABS = ['Camo', 'Color', 'Reticle'] as const
const CAMO = 0, COLOR = 1, RETICLE = 2
/** So many camouflages take the colour of the gun. */
const TINTED = 5
const about = (i: number) => (i < TINTED ? 'Takes the color of your gun.' : alive(i) ? 'Moves by itself.' : 'Brings its own colors.')
/** Where the camera looks at it from. */
export const shotOf = (tab: number) => (tab === RETICLE ? 'sight' : 'gun')
/** `done` is called when what one has already was pressed: that was all one wanted here. */
export function personal(app: App, gun: number, kit: number, tab: number, done: () => void) {
  const s = app.settings, k = s.look, title = h('h3'), text = h('p', { class: 'says' }), say = (name: string, line: string) => { title.textContent = name; text.textContent = line }
  if (tab === RETICLE) app.stage.lay(0, withPart(0, SIGHT, REFLEX)); else app.stage.lay(gun, kit)
  /** Tiles, of which one is on. What one looks at is told, and tried on. */
  const grid = (cls: string, names: readonly string[], now: number, face: (i: number) => HTMLElement | null, look: (i: number) => void, set: (i: number) => void, tile = '') => {
    const box = h('div', { class: `tile-grid ${cls}` }, ...names.map((n, i) => { const f = face(i); return h('button', { type: 'button', key: `${cls}${i}`, class: `tile ${tile} ${i === now ? 'on first' : ''}`, label: n, style: tile === 'colour' ? `--c:${cls === 'dyes' ? COLORS[i] : DOT_COLOURS[i][1]}` : undefined, onfocus: () => look(i), onclick: () => { if (i === now) return done(); box.children[now]?.classList.remove('on'); now = i; box.children[i].classList.add('on'); set(i) } }, f, tile !== 'colour' && (f ? h('span', {}, n) : n)) }))
    box.dataset.group = cls; return box
  }
  const page = (...inside: HTMLElement[]) => [h('section', { class: 'shelf' }, ...inside), h('aside', { class: 'worn' }, title, text)]
  if (tab === CAMO) {
    const swatches: { canvas: HTMLCanvasElement; camo: number }[] = [], look = (i: number) => { say(GUN_CAMOS[i], about(i)); app.stage.coat(i) }; let before: number[] | null = null
    const box = grid('camos', GUN_CAMOS, s.camos[gun], camo => { const canvas = h('canvas'); swatches.push({ canvas, camo }); return canvas }, look, i => { before = null; row(); paint(app, gun, i); app.dress() }, 'swatch')
    /** The same one everywhere, and back again. */
    const every = () => { const was = [...s.camos]; was.forEach((_, g) => paint(app, g, before ? before[g] : was[gun])); app.toast(before ? 'Every gun has its own camo again.' : `${GUN_CAMOS[was[gun]]} is on every gun now.`); before = before ? null : was; app.dress(); row(); (all.firstChild as HTMLElement).focus({ preventScroll: true }) }
    const all = h('div', { class: 'do' }), row = () => all.replaceChildren(button(before ? 'Undo' : 'Use on every gun', every))
    all.dataset.group = 'do'; row(); look(s.camos[gun]); app.stage.swatches(gun, swatches); return page(box, all)
  }
  app.stage.clear()
  if (tab === COLOR) {
    // Under a camouflage with colours of its own one would not see it.
    app.stage.coat(s.camos[gun] < TINTED ? -1 : 0)
    say('Color', `On every gun, under the first ${TINTED} camos. The others bring their own.`)
    return page(grid('dyes', COLORS.map((_, i) => `Color ${i + 1}`), COLORS.indexOf(k.gun), () => null, () => {}, i => { k.gun = COLORS[i]; app.dress() }, 'colour'))
  }
  // One mark for every open sight, seen the way it will be: through the glass.
  const marks: HTMLCanvasElement[] = [], draw = () => marks.forEach((c, i) => { c.width = c.height = 160; dotArt(c, i + 1, s.dotColour) }), set = (x: Partial<Pick<typeof s, 'dot' | 'dotColour'>>) => { Object.assign(s, x); app.changed(); draw() }
  const shapes = grid('marks', DOTS, s.dot, i => { if (!i) return null; const c = h('canvas'); marks.push(c); return c }, () => {}, dot => set({ dot }))
  const colours = grid('lights', DOT_COLOURS.map(c => c[0]), DOT_COLOURS.findIndex(c => c[1] === s.dotColour), () => null, () => {}, i => set({ dotColour: DOT_COLOURS[i][1] }), 'colour')
  draw(); say('Reticle', 'In every open sight, on every gun. Default keeps the reticle of each sight. Scopes keep their lines and take the color.')
  return page(h('h3', {}, 'Shape'), shapes, h('h3', {}, 'Color'), colours)
}
export const personalTitle = (gun: number) => `Personalize ${GUN_NAMES[gun]}`
