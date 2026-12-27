/** Settings: what each thing does stands beside it, with something to try it on. */
import type { App } from '../../app.ts'
import { pads as gamepads } from '../../input.ts'
import { onSettings, resetKeys, save, settings as s } from '../../settings.ts'
import { button, focusables, h, tabs } from '../kit.ts'
import { curveView, padView } from '../padview.ts'
import { laneView } from '../settings/lane.ts'
import { mouse } from '../settings/mouse.ts'
import { pad } from '../settings/pad.ts'
import { play } from '../settings/play.ts'
import { access, audio, screen, video } from '../settings/rest.ts'
import type { Group, Row, Test } from '../settings/rows.ts'
import { colourView, stickView } from '../settings/views.ts'
import { trial } from '../trial.ts'
import { pieces } from '../bybit.ts'
import { bar, top, type Page } from './page.ts'

const TABS = ['Movement', 'Mouse and keyboard', 'Controller', 'Video', 'Audio', 'Interface', 'Accessibility'] as const, PAD = 2
type Part = { name: string; l: { row: Row; where: string }[] }
/** What somebody looks for right now. It stays while the page is drawn again. */
let find = ''
const fits = (text: string, words: string[]) => { const all = text.toLowerCase(); return words.every(w => all.includes(w)) }

export function settingsPage(app: App): Page {
  const at = app.tab.settings ?? (app.input.using === 'pad' ? PAD : 1)
  const lane = laneView(), sticks = stickView(), measure = () => sticks.measure(([move, look]) => { s.deadMove = Math.min(0.3, Math.ceil(move * 100 + 2) / 100); s.dead = Math.min(0.3, Math.ceil(look * 100 + 2) / 100); save(); app.sound.play('select') })
  const all: Group[][] = [play(app, () => lane.start()), mouse(app), pad(app, measure), video(app), audio(app), screen(app), access()]
  const view = padView(), curve = curveView(), colours = colourView(), gallery = trial(() => app.input.shake(0.35, 0.5, 60), name => app.sound.play(name))
  const title = h('h3'), text = h('div', { class: 'words' }), undo = h('p', { class: 'fine undo' }), pads = h('p', { class: 'fine' }), show = h('div', { class: 'show' }), about = h('aside', { class: 'about' }, title, text, undo, show)
  let on: Row | null = null, shown: Test | '' | null = null

  // ---- The list ----
  /** Every row on the page, with the element that stands for it and what that shows. */
  let rows: { row: Row; el: HTMLElement; where: string; was: string }[] = []
  const place = (row: Row, where = '') => {
    const el = row.build(); el.classList.toggle('changed', !!row.changed?.()); if (where) (el.firstElementChild ?? el).append(h('small', {}, where))
    if (row.reset && !el.matches('.words')) { const x = h('i', { class: 'back-to', title: 'Reset' }); x.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); back(row) }); el.append(x) }
    return el
  }
  const list = h('div', { class: 'scroll' }), field = h('input', { type: 'text', placeholder: 'Search', value: find, key: 'find', label: 'Search the settings', maxLength: 30, autocomplete: 'off' })
  const fill = () => {
    // What is called like that comes alone. Only when nothing is, whatever mentions it does. Each result says which part of the settings it belongs to: there is more than one "Crouch".
    const words = find.toLowerCase().split(/\s+/).filter(Boolean), hits = (text: (r: Row, g: string) => string): Part[] => all.flatMap((groups, i) => { const l = groups.flatMap(g => g.rows.filter(r => fits(text(r, g.group), words)).map(row => ({ row, where: g.group === TABS[i] ? '' : g.group }))); return l.length ? [{ name: TABS[i], l }] : [] })
    let from: Part[] = words.length ? hits((r, g) => `${r.name} ${g} ${r.also ?? ''}`) : all[at].map(g => ({ name: g.group, l: g.rows.map(row => ({ row, where: '' })) })); if (!from.length) from = hits(r => r.help)
    rows = []; list.replaceChildren(...from.flatMap(({ name, l }) => [h('p', { class: 'group' }, name), ...l.map(({ row, where }) => { const el = place(row, where); rows.push({ row, el, where, was: row.now() }); return el })]))
    if (!from.length) list.append(h('p', { class: 'fine none' }, `No setting is called "${find}".`))
    nav.children[at].classList.toggle('on', !words.length)
    if (!words.length && at === 1) list.append(button('Reset all keys', () => { resetKeys(); fill() })); if (!words.length && at <= PAD && !app.inMatch) list.append(button('Try it in the Range', () => app.tryOut()))
    list.scrollTop = 0
  }
  field.onkeydown = e => { if (e.key === 'Enter' && rows[0]) { e.preventDefault(); app.steered = true; focusables(rows[0].el.parentElement!)[0]?.focus() } }
  field.oninput = () => { find = field.value; fill(); on = find ? rows[0]?.row ?? null : null; tell() }
  /** Something was set: rows that now say something else are drawn again, but never the one in hand. */
  const quit = onSettings(() => {
    for (const r of rows) {
      const now = r.row.now(); r.el.classList.toggle('changed', !!r.row.changed?.()); if (now === r.was) continue
      const mine = r.el.contains(document.activeElement); r.was = now; if (mine && !resetting) continue
      const el = place(r.row, r.where), key = (document.activeElement as HTMLElement | null)?.dataset?.key; r.el.replaceWith(el); r.el = el; if (mine) ([el, ...el.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? el).focus({ preventScroll: true })
    }
    tell()
  })
  let resetting = false
  const back = (r: Row | null) => { if (!r?.reset || !r.changed?.()) return false; resetting = true; r.reset(); resetting = false; app.sound.play('select', { gain: 0.6 }); return true }

  // ---- What stands beside it ----
  const tell = () => {
    title.textContent = on?.name ?? TABS[at]; text.replaceChildren(...(on?.help ?? HELP[at]).split('\n').map(l => { const i = on && l.includes(': ') && on.help.includes('\n') ? l.indexOf(': ') : -1; return i > 0 ? h('p', {}, h('b', {}, l.slice(0, i)), l.slice(i + 1)) : h('p', {}, l) }))
    undo.textContent = on?.changed?.() ? `Changed. ${app.input.using === 'pad' ? 'X' : 'Backspace'} resets it.` : ''; for (const r of rows) r.el.classList.toggle('told', r.row === on); gallery.zoom = on?.zoom ?? 1.35; colours.update(on?.test === 'cross')
    const test = on?.test ?? (find ? '' : at === 0 ? 'lane' : at === 1 ? 'aim' : at === PAD ? 'pad' : at > 4 ? 'colours' : '')
    if (test === shown) return
    shown = test; const thumb = at === PAD
    show.replaceChildren(...(test === 'aim' ? (thumb ? [gallery.root, curve.root] : [gallery.root]) : test === 'pad' ? [view.root] : test === 'lane' ? [lane.root] : test === 'sticks' ? [sticks.root] : test === 'colours' || test === 'cross' ? [colours.root] : []), ...(thumb ? [pads] : []))
  }
  /** The mouse counts when it moves, not when the list moves under it. */
  const point = (e: Element | null) => { const r = rows.find(x => x.el.contains(e))?.row ?? null; if (r && r !== on) { on = r; tell() } }
  list.addEventListener('focusin', e => point(e.target as Element)); list.addEventListener('pointermove', e => point(e.target as Element))
  const nav = tabs([...TABS], at, i => { find = ''; app.tab.settings = i; app.turned() })
  fill(); if (find) on = rows[0]?.row ?? null; tell()
  return {
    shot: 'side', late: [...pieces(list, 9, 9), [about]],
    body: [top(app, 'Settings', app.inMatch ? 'The match goes on while you are here.' : '', button('Credits', () => app.show('credits'))), h('div', { class: 'settings-page' }, nav, list, about, h('label', { class: 'find' }, field)), bar(app, [['Tabs', 'rb'], ['Reset', 'x', 'Backspace'], ['Search', 'y', 'Slash']])],
    stick: at === PAD,
    gone: () => { quit(); gallery.gone(); lane.gone() },
    key: c => lane.on ? true : c === 'Backspace' || c === 'Delete' ? back(on) : c === 'Slash' ? (setTimeout(() => field.focus()), true) : false,
    pad: b => {
      if (lane.on) { if (b === 'start') lane.stop(); return true }
      if (b === 'rt' && shown === 'aim') { gallery.fire(); return true }
      if (b === 'x') return back(on)
      if (b === 'y') { app.typeIn(field); return true }
      return false
    },
    frame: dt => {
      const g = gamepads()[0] ?? null
      if (shown === 'aim') { gallery.frame(dt, at === PAD ? g : null); if (at === PAD) curve.update(g) } else if (shown === 'pad') view.update(g); else if (shown === 'sticks') sticks.update(g, dt); else if (shown === 'lane') lane.update(dt)
      if (at === PAD) pads.textContent = g ? `Connected: ${g.id.replace(/\s*\(.*/, '')}` : 'No controller yet. Plug one in and press a button.'
    },
  }
}
const HELP = ['Sprint, slide and slide cancel, on the keyboard and on a controller.', 'Sensitivity, aiming and every key.', 'Buttons, sensitivity, sticks and triggers.', 'Graphics quality, frame rate and field of view.', 'Volume of each kind of sound.', 'HUD, team colors and crosshair.', 'Easier to see and hear, less camera movement, less to hold down.']
