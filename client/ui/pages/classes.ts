/** The five classes: take one, give it a gun and parts, and see on the bench what that makes of it. Every change is one press. */
import type { App } from '../../app.ts'
import { className, CLASS_NAME, READY, type Class } from '../../../shared/classes.ts'
import { Arsenal } from '../../../shared/arsenal.ts'
import { partInfo, partOf, partsFor, SLOTS, tidyKit, withPart } from '../../../shared/kits.ts'
import { MAINS } from '../../../shared/modes.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { against, Bars } from '../bars.ts'
import { GUN_LINES, gunSide, wears, writeName } from '../classcard.ts'
import { button, h, write } from '../kit.ts'
import { bar, top, type Page } from './page.ts'

let arsenal: Promise<Arsenal> | null = null
/** A gun as the rules see it. */
const numbers = (app: App) => (arsenal ??= app.core().then(c => new Arsenal(c)))
const only = (box: HTMLElement, on: Element) => { for (const x of box.children) x.classList.toggle('on', x === on) }

export function classes(app: App, nav: HTMLElement | null): Page {
  const s = app.settings, mine = () => s.classes.list[s.classes.at], bars = new Bars(), gun = h('h3'), line = h('p', { class: 'says' }), side = gunSide(s.gun), facts = h('aside', { class: 'gun-facts' }, nav ? null : side, h('div', { class: 'what' }, gun, line), bars.root)
  const rail = h('nav', { class: 'rail five' }), shelf = h('section', { class: 'shelf class' }), others = h('div', { class: 'others' }), undo = button('Undo', () => { if (was) { app.setClasses(was); was = null; all(); (rail.children[s.classes.at] as HTMLElement).focus({ preventScroll: true }) } })
  const cap = nav ? top(app, 'Locker') : top(app, 'Classes', ' '), when = cap.querySelector('p')
  let ask = 0, was: typeof s.classes | null = null
  /** The bars and the line under the gun, for the class as it is or with one part tried on. */
  const tell = (slot = -1, part = 0) => {
    const c = mine(), now = slot < 0 ? c.kit : withPart(c.kit, slot, part), x = ++ask, p = slot < 0 ? null : partInfo(c.gun, slot, part)
    gun.textContent = GUN_NAMES[c.gun]; side.style.setProperty('--pic', `var(--gun${c.gun})`); line.replaceChildren(...(p ? [h('b', {}, p.name), h('span', { class: part ? 'good' : '' }, p.gives), h('span', { class: 'bad' }, p.takes)] : [h('span', {}, GUN_LINES[c.gun])]))
    void numbers(app).then(a => { if (x === ask) bars.show(a.of(c.gun, now), a.of(c.gun, against(c.kit, slot, part)), slot >= 0) })
    app.stage.tries = now === c.kit ? -1 : now; app.stage.regard(slot)
  }
  const change = (x: Partial<Class>) => { const c = s.classes; was = null; undo.hidden = true; app.setClasses({ ...c, list: c.list.map((y, i) => (i === c.at ? { ...y, ...x } : y)) }); name() }
  const name = () => {
    s.classes.list.forEach((c, i) => { const [, who, on, pic] = rail.children[i].children as unknown as HTMLElement[]; writeName(who, c); on.textContent = wears(c); pic.style.setProperty('--pic', `var(--gun${c.gun})`) })
    only(rail, rail.children[s.classes.at]); [...others.children].forEach((b, i) => { (b as HTMLButtonElement).disabled = i === s.classes.at })
  }
  const slots = () => SLOTS.map((title, slot) => {
    const c = mine(), row = h('div', { class: 'parts' }, ...partsFor(c.gun, slot).map(p => {
      const { name } = partInfo(c.gun, slot, p), b = h('button', { type: 'button', key: `part${slot}${p}`, class: `tile part ${partOf(c.kit, slot) === p ? 'on' : ''}`, label: `${title}: ${name}`, onfocus: () => tell(slot, p), onclick: () => { change({ kit: withPart(mine().kit, slot, p) }); only(row, b); tell(slot, p) } }, h('canvas'), h('span', {}, name))
      return b
    }))
    row.dataset.group = title
    return h('div', { class: 'slot' }, h('h4', {}, title), row)
  })
  /** Everything that belongs to the class in hand. */
  const fill = () => {
    const c = mine(), called = h('input', { type: 'text', value: c.name, placeholder: className({ ...c, name: '' }), maxLength: CLASS_NAME, autocapitalize: 'words', key: 'classname', label: 'Name of the class', oninput: () => change({ name: called.value.trim() }), onfocus: () => tell() })
    const guns = h('div', { class: 'guns' }, ...MAINS.map(g => h('button', { type: 'button', key: `gun${g}`, class: `tile gun ${c.gun === g ? 'on' : ''}`, onfocus: () => tell(), onclick: () => { if (mine().gun === g) return; change({ gun: g, kit: tidyKit(g, mine().kit) }); redo(`gun${g}`) } }, gunSide(g), h('span', {}, GUN_NAMES[g]))))
    guns.dataset.group = 'guns'; const lines = slots()
    shelf.replaceChildren(h('div', { class: 'called' }, h('i', {}, `${s.classes.at + 1}`), called), guns, ...lines)
    app.stage.parts(c.gun, lines.flatMap((l, slot) => partsFor(c.gun, slot).map((part, i) => ({ canvas: l.querySelectorAll('canvas')[i], slot, part }))))
  }
  const redo = (key: string) => { fill(); tell(); shelf.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true }) }
  const all = () => { undo.hidden = !was; name(); fill(); tell() }
  const open = (i: number) => { if (i === s.classes.at) return; was = null; app.takeClass(i); all() }
  /** A bigger step than one part, so it can be taken back. */
  const over = (i: number, c: Class, said: string) => { was = s.classes; app.setClasses({ ...was, list: was.list.map((x, k) => (k === i ? { ...c } : x)) }); app.toast(said); const back = document.activeElement as HTMLElement | null; all(); back?.focus({ preventScroll: true }) }

  // Down from the parts one comes to Done, never to a button that writes over another class.
  const row = h('div', { class: 'do' }, button('Done', () => app.back(), 'on'), nav && !app.lobby && !app.queue && button('Try it', () => app.tryOut()), button('Reset', () => over(s.classes.at, READY[s.classes.at], `Class ${s.classes.at + 1} is as it came.`)), h('span', { class: 'copy' }, 'Copy over', others), undo)
  rail.dataset.group = 'rail'; row.dataset.group = 'do'
  rail.append(...s.classes.list.map((c, i) => h('button', { type: 'button', key: `class${i}`, class: i === s.classes.at ? 'on first' : '', onclick: () => open(i), onfocus: () => { if (app.steered) open(i); tell() } }, h('i', {}, `${i + 1}`), h('b'), h('span'), gunSide(c.gun))))
  others.append(...READY.map((_, i) => h('button', { type: 'button', class: 'num', key: `over${i}`, label: `Copy over class ${i + 1}`, onclick: () => over(i, mine(), `Class ${i + 1} is now a copy of ${className(mine())}.`) }, `${i + 1}`)))
  // What was only tried on comes off again.
  shelf.addEventListener('pointerleave', () => tell()); row.addEventListener('focusin', () => tell()); app.stage.shows = -1; all()
  return {
    shot: 'class', gone: () => { app.stage.tries = -1; app.stage.regard(-1); app.stage.clear() },
    frame: () => { if (when) write(when, `What you change counts ${app.counts}.`) },
    pad: b => { if (b !== 'rt' && b !== 'lt') return false; app.stage.closer(b === 'rt' ? 0.5 : -0.5); return true },
    key: code => { const i = /^Digit([1-5])$/.exec(code)?.[1]; if (!i) return false; open(+i - 1); (rail.children[+i - 1] as HTMLElement).focus({ preventScroll: true }); return true },
    body: [
      cap,
      h('div', { class: 'locker-page classes-page' }, nav, h('div', { class: 'cols' }, rail, shelf), row),
      facts, bar(app, nav ? [['Tabs', 'rb'], ['Turn', 'R', 'Mouse0', 'Drag to turn'], ['Closer', 'rt', 'WheelUp']] : []),
    ],
  }
}
