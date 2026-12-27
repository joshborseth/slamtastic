/** The class editor. The board shows everything a class holds, each thing for a point. A press on one opens the shelf it came from, where another press takes something else. */
import type { App } from '../../app.ts'
import { className, CLASS_NAME, READY, ROLES, type Class, type Load } from '../../../shared/classes.ts'
import { codeOf, fromCode } from '../../../shared/code.ts'
import * as L from '../../../shared/layout.ts'
import { offers, over, pieceName, swaps } from '../../../shared/pieces.ts'
import { extras, gunSide, writeName } from '../classcard.ts'
import { icon } from '../icons.ts'
import { button, h, write } from '../kit.ts'
import { Editor } from '../loadout/editor.ts'
import { Facts, OFF } from '../loadout/facts.ts'
import { pieceIcon, Points } from '../loadout/points.ts'
import { board, price, shelf, SHELVES, type Slot, type Thing } from '../loadout/slots.ts'
import { pieces } from '../bybit.ts'
import { bar, top, turns, type Page } from './page.ts'

/** Kept while other pages are up: what can be undone, and what was copied. */
let kept: Editor | null = null, copied: Class | null = null
/** What is open: the board, one of the shelves behind it, the ready classes, or the code. */
const BOARD = 0, READIES = SHELVES.length + 1, CODE = READIES + 1
const RULE = 'Ten points. Everything you carry costs one.', NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five']
const points = (n: number) => `${NUMBER[Math.abs(n)] ?? Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}`

export function classes(app: App): Page {
  const flat = app.inMatch, ed = (kept ??= new Editor(app)), facts = new Facts(app, flat), ten = new Points()
  const nav = h('nav', { class: 'tabs' }), called = h('div', { class: 'called' }), box = h('section', { class: 'build' }), row = h('div', { class: 'do' })
  // The one rule there is stands beside the points it is about. In a match the line at the top has room for it.
  const cap = top(app, 'Classes', flat ? ' ' : ''), says = flat ? cap.querySelector('p')! : h('p', { class: 'rule' })
  let open = app.tab.slot ?? BOARD, from = ''
  const mark = (key: string) => { const e = box.querySelector<HTMLElement>(`[data-key="${key}"]`) ?? box.querySelector<HTMLElement>('button,input'); e?.focus({ preventScroll: true }); return !!e }
  /** Guns and equipment lie on the bench. For all the rest one sees who carries it. */
  const seen = () => (open === 1 || open === 2 ? 'class' : open === 4 ? 'gear' : 'kit')
  const go = (n: number, key = '') => { const was = seen(), now = document.activeElement; open = app.tab.slot = n; ed.want = null; if (seen() !== was) app.stage.look(seen()); if (now instanceof HTMLElement && box.contains(now)) now.blur(); draw(); app.inBits(bands(), key); app.mark(() => mark(key), key) }
  /** What there is to choose from, after the first band of it. */
  const bands = () => (box.firstElementChild ? pieces(box.firstElementChild as HTMLElement, 1, 1) : [])

  // ---- What one looks at ----
  const tell = (t: Thing | null, s: Slot | null = null) => {
    const l = ed.now, p = t && !s ? price(l, t) : { more: 0, over: 0 }
    ten.show(l, t?.ask && !s && p.more ? ed.would(t.ask) : null, s?.piece)
    const near = !flat && seen() === 'gear'; if (near) app.stage.item(t?.item?.[0] ?? null, t?.item?.[1])
    if (t) facts.show(near ? { ...t, pic: undefined } : t, l.perks, p.more > 0 ? `Costs ${points(p.more).toLowerCase()}` : p.more < 0 ? `Gives ${points(p.more).toLowerCase()} back` : '', p.over > 0); else if (s) facts.show({ key: s.key, kind: s.title, name: s.free || 'Nothing', gives: s.free === 'Empty' || s.free?.startsWith('No ') ? 'Press to fill it.' : 'Nothing fits here.', on: false }, l.perks)
    const arm = t?.arm ?? (l.gun === L.NO_GUN ? { gun: l.second, kit: l.kit2, slot: -1 } : { gun: l.gun, kit: l.kit, slot: -1 })
    app.stage.lay(arm.gun, arm.kit); app.stage.regard(arm.slot)
  }
  const face = (t: Thing) => (t.gun !== undefined ? gunSide(t.gun) : t.pic ? icon(...t.pic) : t.shot && !flat ? h('canvas') : null)

  /** Parts are drawn from the guns themselves. In a match there is no room for that. */
  const pictures = (all: (Thing | null)[]) => { const of = all.flatMap(t => (t?.shot ? [t.shot] : [])); if (flat) app.stage.clear(); else app.stage.parts([...box.querySelectorAll('canvas')].map((canvas, i) => ({ canvas, ...of[i] }))) }

  // ---- The board ----
  const slot = (s: Slot) => {
    const t = s.thing, shut = !t && !s.free
    return h('button', { type: 'button', key: s.key, class: `slot ${s.key === 'gun' ? 'first' : ''} ${t ? '' : 'bare'} ${/^(gun|second)$/.test(s.key) ? 'arm' : ''}`, disabled: shut, label: `${s.title}: ${t?.name ?? s.free}`, onfocus: () => tell(t, s), onclick: () => { from = s.key; go(s.page + 1, s.at) } },
      h('small', {}, s.title), t && (flat && t.shot ? icon('part', t.shot.slot) : face(t)), h('b', {}, t?.name ?? s.free ?? ''), t && s.piece?.kind !== 'gun' && s.piece?.kind !== 'second' && h('span', {}, t.gives), t?.off && h('u', { class: 'barred' }, OFF))
  }
  const drawBoard = () => { const all = board(ed.now); box.replaceChildren(h('div', { class: 'loadout' }, ...all.map(g => h('div', { class: `band ${g.key}` }, ...g.slots.map(slot))))); pictures(all.flatMap(g => g.slots.map(s => s.thing))) }
  const slotAt = () => { const key = (document.activeElement as HTMLElement | null)?.dataset.key; return open === BOARD ? board(ed.now).flatMap(g => g.slots).find(s => s.key === key) : undefined }
  const clear = () => { const s = slotAt(); if (s?.piece) { ed.clear(s.piece); mark(s.key) } return !!s }

  // ---- The shelves ----
  /** What was pressed last, to come back to once there is room for it. */
  let pressed = ''
  const press = (t: Thing) => {
    // The gun one has already: that was all one wanted here. A part one has already comes off.
    if (t.on && t.gun !== undefined) return void back()
    if (!t.ask) return
    pressed = t.key; ed.ask(t.on && t.shot && t.arm ? (t.key.startsWith('part') ? { kit: t.arm.was } : { kit2: t.arm.was }) : t.ask)
  }
  const tile = (t: Thing) => {
    const p = price(ed.now, t)
    return h('button', { type: 'button', key: t.key, class: `tile ${t.on ? 'on' : ''} ${t.gun !== undefined ? 'arm' : t.shot ? 'part' : ''}`, label: `${t.kind}: ${t.name}`, onfocus: () => tell(t), onclick: () => press(t) }, face(t), h('b', {}, t.name), t.gun === undefined && !(t.none && t.shot) && h('span', {}, t.gives), t.takes && h('span', { class: 'bad' }, t.takes), p.more > 0 && h('em', { class: p.over ? 'much' : '' }, `+${p.more}`), t.off && h('u', { class: 'barred' }, OFF))
  }
  const drawShelf = () => {
    const rows = shelf(ed.now, open - 1)
    box.replaceChildren(h('div', { class: `shelves s${open}` }, ...rows.map(r => { const list = h('div', { class: 'things' }, ...r.things.map(tile)); list.dataset.group = r.key; return h('div', { class: `line ${r.key}` }, h('h4', {}, r.title), list, r.more && h('div', { class: 'more' }, tile(r.more))) })))
    pictures(rows.flatMap(r => r.things))
  }

  // ---- More than ten ----
  const drawRoom = () => {
    const want = ed.want!, n = over(want), list = offers(want, ed.now), wild = list.every(p => p.kind === 'wild')
    box.replaceChildren(h('div', { class: 'room' }, h('h3', {}, wild ? 'Three wildcards at most. Choose one to remove.' : `${points(n)} too many. Choose what to remove.`),
      h('div', { class: 'things' }, ...list.map(p => h('button', { type: 'button', key: `drop${p.kind}${p.i}`, class: 'tile', onfocus: () => ten.show(ed.now, want, p), onclick: () => { ed.spare(p); if (!ed.want) mark(pressed) } }, pieceIcon(want, p), h('b', {}, pieceName(want, p))))),
      button('Cancel', () => { ed.drop(); mark(pressed) })))
    ten.show(ed.now, want); box.querySelector('button')?.focus({ preventScroll: true })
  }

  // ---- Ready ones, and codes ----
  const drawReady = () => box.replaceChildren(h('div', { class: 'readies' }, h('h3', {}, 'Preset classes'), ...READY.map((c, i) => h('button', {
    type: 'button', key: `ready${i}`, class: 'tile', onfocus: () => { ten.show(c); facts.show({ key: '', kind: 'Preset class', name: className(c), gives: ROLES[i], on: false, arm: { gun: c.gun, kit: c.kit, was: 0, slot: -1 } }, c.perks); app.stage.lay(c.gun, c.kit); app.stage.regard(-1) },
    onclick: () => { ed.swap(c); app.toast(`Class ${ed.at + 1} is now the ${className(c)} class.`); go(BOARD) },
  }, gunSide(c.gun), h('b', {}, className(c)), h('span', {}, ROLES[i]), extras(c)))))
  const drawCode = () => {
    const mine = codeOf(ed.now), put = h('input', { type: 'text', key: 'code', placeholder: 'XXXX-XXXX-XXXX', maxLength: 24, autocapitalize: 'characters', label: 'Class code', onfocus: () => mineAgain(), oninput: () => { const l = fromCode(put.value); if (l) { put.value = ''; got(l) } } })
    box.replaceChildren(h('div', { class: 'share' }, h('h3', {}, 'Share this class'), h('p', {}, 'Send this code. It holds everything but the name.'), h('div', { class: 'mine' }, h('b', {}, mine), button('Copy code', () => copy())), h('h3', {}, 'Use a code'), h('p', {}, `It replaces class ${ed.at + 1}. Undo brings the old one back.`), put))
  }
  const mineAgain = () => { const s = board(ed.now)[ed.now.gun === L.NO_GUN ? 1 : 0].slots[0]; tell(s.thing, s) }
  const got = (l: Load) => { ed.swap(l); app.toast(`Class ${ed.at + 1} replaced with the class from the code.`); go(BOARD) }
  const copy = () => { const code = codeOf(ed.now); copied = { ...ed.now }; void navigator.clipboard?.writeText(code).catch(() => {}); app.toast(`Class ${ed.at + 1} copied. Its code is ${code}.`); foot() }
  const paste = () => { if (!copied) return; ed.swap(copied, copied.name); app.toast(`Pasted into class ${ed.at + 1}.`); if (open !== BOARD) go(BOARD) }
  const pasted = (e: ClipboardEvent) => { const l = fromCode(e.clipboardData?.getData('text') ?? ''); if (!l) return; e.preventDefault(); if (copied && codeOf(copied) === codeOf(l)) paste(); else got(l) }

  // ---- Around it ----
  const tabs = () => {
    const five = open === BOARD || open > SHELVES.length; nav.dataset.at = `${five ? ed.at : open - 1}`; nav.className = `tabs ${five ? 'five' : ''}`
    if (five) nav.replaceChildren(...ed.all.list.map((c, i) => h('button', { type: 'button', key: `class${i}`, class: i === ed.at ? 'on' : '', onclick: () => { ed.take(i); if (open !== BOARD) go(BOARD) } }, h('i', {}, `${i + 1}`), writeName(h('b'), c))))
    else nav.replaceChildren(...SHELVES.map((name, i) => h('button', { type: 'button', key: `shelf${i}`, class: i === open - 1 ? 'on' : '', onclick: () => go(i + 1) }, name)))
  }
  const name = h('input', { type: 'text', maxLength: CLASS_NAME, autocapitalize: 'words', key: 'classname', label: 'Class name', oninput: () => { ed.name(name.value.trim()); tabs() } })
  const swapped = h('p', { class: 'fair' }); called.append(h('i'), name, swapped, flat ? '' : says, ten.root)
  const foot = () => {
    const c = ed.now, held = document.activeElement as HTMLElement | null, key = held && row.contains(held) ? held.dataset.key : ''
    ;(called.firstChild as HTMLElement).textContent = `${ed.at + 1}`; name.placeholder = className({ ...c, name: '' }); if (document.activeElement !== name) name.value = c.name
    const s = swaps(c); swapped.textContent = s.length ? `In ranked: ${s.join(' ')}` : 'Allowed in ranked'; swapped.classList.toggle('no', s.length > 0)
    row.replaceChildren(button(open === BOARD ? 'Done' : 'Back to the class', () => app.back(), 'on'), button('Preset classes', () => go(READIES)), button('Copy', copy), ...(copied ? [button('Paste', paste)] : []), button('Code', () => go(CODE)), ...(ed.undoable ? [button('Undo', () => { ed.undo(); if (open !== BOARD) go(BOARD) })] : []), ...(!flat && !app.lobby && !app.queue ? [button('Try it', () => app.tryOut())] : []))
    if (key) [...row.children].find((b): b is HTMLElement => (b as HTMLElement).dataset.key === key)?.focus({ preventScroll: true })
  }
  const draw = () => {
    const held = document.activeElement as HTMLElement | null, key = held && box.contains(held) ? held.dataset.key : '', nth = [...nav.children].indexOf(held!)
    tabs(); (nav.children[nth] as HTMLElement | undefined)?.focus({ preventScroll: true }); foot(); ten.show(ed.now)
    if (ed.want || open > SHELVES.length) app.stage.clear()
    if (ed.want) drawRoom(); else if (open === BOARD) drawBoard(); else if (open === READIES) drawReady(); else if (open === CODE) { drawCode(); mineAgain() } else drawShelf()
    // Another class at the press of its tab: what one looks at now is in that one.
    if (open === BOARD && !box.contains(document.activeElement)) mineAgain()
    if (key && !ed.want) box.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true })
  }
  const back = () => { if (ed.want) { ed.drop(); mark(pressed); return true } if (open === BOARD) return false; go(BOARD, from || 'gun'); return true }
  ed.changed = draw; ed.want = null; row.dataset.group = 'do'; nav.dataset.group = 'nav'
  box.addEventListener('contextmenu', e => { e.preventDefault(); if ((e.target as HTMLElement).closest('.slot')) clear() }); window.addEventListener('paste', pasted)
  row.addEventListener('focusin', () => { if (!ed.want) mineAgain() })
  draw(); if (open === BOARD) mineAgain()
  return {
    late: [...bands(), [facts.root]], shot: seen(), back, gone: () => { window.removeEventListener('paste', pasted); app.stage.lay(); app.stage.item(null); app.stage.regard(-1); app.stage.clear() },
    frame: () => write(says, flat ? `${RULE} Changes count ${app.counts}.` : RULE),
    pad: b => { if (b === 'x') return clear() || true; if (b === 'y') { go(READIES); return true } if (b === 'back') { ed.undo(); return true } return false },
    key: code => { const i = /^Digit([1-5])$/.exec(code)?.[1]; if (i) { ed.take(+i - 1); if (open !== BOARD) go(BOARD); return true } if (code === 'Delete' || code === 'Backspace' || code === 'KeyX') return clear(); if (code === 'KeyC') { copy(); return true } if (code === 'KeyZ') { ed.undo(); return true } return false },
    body: [cap, h('div', { class: 'classes-page' }, nav, called, box, row), facts.root, bar(app, [turns(app, 'KeyE'), ['Remove', 'x', 'KeyX'], ['Preset classes', 'y'], ...(flat ? [] : [['Turn and zoom', 'R', 'Mouse0', 'Drag to turn'] as [string, 'R', string, string]])])],
  }
}
