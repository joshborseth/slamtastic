/** The rows of the settings: each knows its name, what it does, whether it was changed and how to put it back. */
import type { App } from '../../app.ts'
import { buttonFor, padBinds, rebind, type PadButton } from '../../input.ts'
import { KEYBOARDS, keyboardNow, useKeyboard } from '../../input/keyboards.ts'
import { oneHand, useOneHand } from '../../input/pads.ts'
import { ACTIONS, defaults, keyChanged, reset, resetKey, save, settings as s, type Action, type Plain } from '../../settings.ts'
import { keyGlyph, padGlyph } from '../glyphs.ts'
import { choice, h, slider, toggle } from '../kit.ts'

/** What stands beside the list while a row has the focus: something to try it on. */
export type Test = 'aim' | 'pad' | 'sticks' | 'colours' | 'cross' | 'lane'
export type Row = {
  name: string; help: string
  /** More words somebody may look for. */
  also?: string
  test?: Test
  /** How close the sights of the gallery bring things for this one. */
  zoom?: number
  build(): HTMLElement
  /** What it is set to, so a row is drawn again when something else has changed it. */
  now(): string
  changed?(): boolean; reset?(): void
}
export type Group = { group: string; rows: Row[] }
type More = { also?: string; test?: Test; zoom?: number; after?: () => void }
type Numbers = { [K in Plain]: (typeof defaults)[K] extends number ? K : never }[Plain]
type Flags = { [K in Plain]: (typeof defaults)[K] extends boolean ? K : never }[Plain]
const put = <K extends Plain>(k: K, v: number | boolean, after?: () => void) => { (s as Record<string, unknown>)[k] = v; after?.(); save() }
const plain = (k: Plain, more: More) => ({ also: more.also, test: more.test, zoom: more.zoom, now: () => `${s[k]}`, changed: () => s[k] !== defaults[k], reset: () => { reset(k); more.after?.() } })

export const pct = (v: number) => `${Math.round(v * 100)}%`
/** A number on a line. */
export const num = (k: Numbers, name: string, min: number, max: number, step: number, help: string, show: (v: number) => string = v => `${Math.round(v * 100) / 100}`, more: More = {}): Row => ({ name, help, ...plain(k, more), build: () => slider(name, s[k], { min, max, step, show }, v => put(k, v, more.after), help) })
/** On or off. */
export const flag = (k: Flags, name: string, help: string, more: More = {}): Row => ({ name, help, ...plain(k, more), build: () => toggle(name, s[k], v => put(k, v, more.after), help) })
/** One of a few, kept as its place in the list or as yes and no. */
export const pick = (k: Numbers | Flags, name: string, list: readonly string[], help: string, more: More = {}): Row => ({ name, help, ...plain(k, more), build: () => choice(name, list, Number(s[k]), i => put(k, typeof defaults[k] === 'boolean' ? !!i : i, more.after), help) })
/** One of a few that is not a setting of its own. */
export const some = (name: string, list: readonly string[], at: () => number, set: (i: number) => void, help: string, more: More & { changed?: () => boolean; reset?: () => void } = {}): Row => ({ name, help, ...more, now: () => `${at()}`, build: () => choice(name, list, at(), set, help) })

/** When the ADS sensitivity takes over: one setting for mouse and controller, on both pages. */
export const timing = (other: string): Row => pick('adsTiming', 'ADS transition timing', ['Gradual', 'Instant', 'After zoom'], `When the ADS sensitivity takes over from the one for the hip.\nGradual: as the sights come up.\nInstant: as soon as you press aim.\nAfter zoom: once the sights are up.\nCounts for the ${other} as well.`, { also: 'aiming speed', test: 'aim' })

const row = (cls: string, name: string, ...cells: HTMLElement[]) => h('div', { class: `binds ${cls}` }, h('span', {}, name), ...cells)
/** Whoever else had this key gets the one it takes the place of. */
function take(a: Action, set: 'keys' | 'keys2', code: string) {
  const had = s[set][a]
  for (const t of ['keys', 'keys2'] as const) for (const o of Object.keys(ACTIONS) as Action[]) if (s[t][o] === code && (o !== a || t !== set)) s[t][o] = had
  s[set][a] = code; save()
}
/** An action and its two keys. Press one, then the key it should be. */
export const bind = (app: App, a: Action): Row => {
  const [name, more] = ACTIONS[a].split(', ')
  const cell = (set: 'keys' | 'keys2') => {
    const id = `${set}:${a}`, code = s[set][a], waits = app.input.wanted === id
    const ask = () => { app.input.catch(id, c => { if (c === 'Backspace' || c === 'Delete') { if (set === 'keys2') { s.keys2[a] = ''; save() } } else if (c) take(a, set, c); refresh() }); refresh() }
    return h('button', { type: 'button', class: `cell ${waits ? 'waits' : ''}`, key: id, label: `${name}, ${set === 'keys' ? 'key' : 'second key'}`, onclick: () => setTimeout(ask) }, waits ? h('em', {}, 'Press a key') : code ? keyGlyph(code) : h('i', {}, '+'))
  }
  const box = h('div', { class: 'cells' }), refresh = () => { const on = box.contains(document.activeElement) ? [...box.children].indexOf(document.activeElement!) : -1; box.replaceChildren(cell('keys'), cell('keys2')); if (on >= 0) (box.children[on] as HTMLElement).focus({ preventScroll: true }) }
  return {
    name, also: `key ${more ?? ''} ${ACTIONS[a]}`, now: () => `${s.keys[a]} ${s.keys2[a]} ${app.input.wanted}`, changed: () => keyChanged(a), reset: () => resetKey(a),
    help: `${more ? `${more[0].toUpperCase()}${more.slice(1)}. ` : ''}Select a field, then press the key, mouse button or wheel you want. Both fields do the same. A key that is taken swaps places. Backspace clears the second key, Escape changes nothing.`,
    build: () => { refresh(); return row('', name, box) },
  }
}
/** All keys at once. */
export const keyLayout: Row = some('Key layout', [...KEYBOARDS.map(k => k.name), 'Custom'], () => { const i = keyboardNow(); return i < 0 ? KEYBOARDS.length : i }, useKeyboard, [...KEYBOARDS.map(k => `${k.name}: ${k.help}`), 'Custom: the keys as you set them.'].join('\n'), { also: 'left handed one hand arrow preset ijkl keyboard only mouse only' })
export const handOnly: Row = some('One hand, controller', ['Off', 'Left hand', 'Right hand'], oneHand, i => { useOneHand(i); save() }, 'One stick walks and turns: up and down to walk, left and right to turn. While you aim it looks around. The buttons you need in a fight move to the same hand; grenades stay on the other side. Aim, sprint and plant need no holding.\nLeft hand: in the menus, press the stick to select and the trigger to go back.', { also: 'one handed single stick', test: 'pad', changed: () => s.oneStick, reset: () => { useOneHand(0); save() } })
/** An action and the button of the controller that does it. */
export const button = (app: App, a: Action): Row => {
  const [name, more] = ACTIONS[a].split(', '), id = `pad:${a}`, has = () => Object.values(padBinds()).includes(a)
  const box = h('div', { class: 'cells' })
  const refresh = () => {
    const waits = app.input.wanted === id, on = box.contains(document.activeElement)
    const cell = h('button', { type: 'button', class: `cell ${waits ? 'waits' : ''}`, key: id, label: name, onclick: () => { app.input.catchPad(id, b => { if (b) { rebind(b as PadButton, a); save() } refresh() }); refresh() } }, waits ? h('em', {}, 'Press a button') : has() ? padGlyph(buttonFor(a)) : h('i', {}, '+'))
    box.replaceChildren(cell); if (on) cell.focus({ preventScroll: true })
  }
  return {
    name, also: `button remap ${more ?? ''}`, test: 'pad', now: () => `${has() && buttonFor(a)} ${app.input.wanted}`,
    help: `${more ? `${more[0].toUpperCase()}${more.slice(1)}. ` : ''}Select it, then press the button you want. A button that is taken swaps places. A paddle counts as the button it mirrors, or as one of its own if it has one.`,
    build: () => { refresh(); return row('one', name, box) },
  }
}
