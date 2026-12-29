/** The class editor. First the list of classes with what is in the marked one beside it, then the class itself, and behind each of its places everything that fits there. */
import type { App } from '../../app.ts'
import { className, CLASS_NAME, inHand, READY, ROLES, type Class, type Load } from '../../../shared/classes.ts'
import { callsBenny, codeOf, fromCode } from '../../../shared/code.ts'
import { EACH } from '../../../shared/gear.ts'
import * as L from '../../../shared/layout.ts'
import { offers, over, pieceName, swaps } from '../../../shared/pieces.ts'
import { extras, gunSide, writeName } from '../classcard.ts'
import { button, h, tabs, write } from '../kit.ts'
import { Album } from '../loadout/album.ts'
import { carousel } from '../loadout/carousel.ts'
import { Editor } from '../loadout/editor.ts'
import { Facts } from '../loadout/facts.ts'
import { overview } from '../loadout/overview.ts'
import { personal, personalTitle, shotOf, TABS } from '../loadout/personal.ts'
import { pieceIcon, Points } from '../loadout/points.ts'
import { board, PARTS_2, price, rack, type Slot, type Thing } from '../loadout/slots.ts'
import { pieces } from '../bybit.ts'
import { bar, titled, top, type Hint, type Page } from './page.ts'

/** Kept while other pages are up: what can be undone, what was copied, and the place of the class whose shelf is open. */
let kept: Editor | null = null, copied: Class | null = null, from = 'gun'
/** What is open: the list, one class, the looks of either gun, the ready classes, the code, or from `RACK` on one of the pages of `rack`. */
const LIST = 0, EDIT = 1, COAT_1 = 2, COAT_2 = 3, READIES = 4, CODE = 5, RACK = 6
const RULE = 'Ten points. Everything you carry costs one.', NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five'], points = (n: number) => `${NUMBER[Math.abs(n)] ?? Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}`

export function classes(app: App): Page {
  const flat = app.inMatch, ed = (kept ??= new Editor(app)), facts = new Facts(app, flat), ten = new Points(), album = new Album(app, flat)
  const page = h('div'), fair = h('p', { class: 'fair' }), says = h('p', { class: 'rule' }), number = h('i')
  const name = h('input', { type: 'text', maxLength: CLASS_NAME, autocapitalize: 'words', key: 'classname', label: 'Class name', oninput: () => ed.name(name.value.trim()) }), called = h('div', { class: 'called' }, number, name, fair, says)
  let cap = h('header'), foot = h('footer'), open = app.tab.slot ?? LIST, was = open, line = -1
  const mark = (key: string) => (page.querySelector<HTMLElement>(`[data-key="${key}"]`) ?? page.querySelector<HTMLElement>('.first') ?? page.querySelector<HTMLElement>('button,input'))?.focus({ preventScroll: true })
  const coat = () => open === COAT_1 || open === COAT_2, coatTab = () => app.tab.coat ?? 0, shot = () => (coat() ? shotOf(coatTab()) : 'kit')
  const go = (n: number, key = '') => {
    const now = document.activeElement; if (now instanceof HTMLElement && (page.contains(now) || cap.contains(now))) now.blur()
    open = app.tab.slot = n; line = -1; ed.want = null; draw(); app.inBits(bands(), key); app.mark(() => mark(key), key)
  }
  /** What the page is made of, after the first band of it. */
  const bands = () => { const all = page.querySelector<HTMLElement>('.loadout') ?? page; return all.firstElementChild ? pieces(all, 1, 1) : [] }
  const legal = (l: Load) => { const s = swaps(l); fair.textContent = s.length ? `In ranked: ${s.join(' ')}` : 'Allowed in ranked'; fair.classList.toggle('no', s.length > 0) }

  // ---- The list ----
  const drawList = () => {
    const view = h('section', { class: 'view' }); let seen = -1
    const look = (i: number) => { if (i === seen) return; seen = i; const c = ed.all.list[i], { gun, kit } = inHand(c); legal(c); ten.show(c); view.replaceChildren(fair, ten.root, overview(c, album)); album.show(); app.stage.lay(gun, kit) }
    const names = h('nav', { class: 'rail names', label: 'Classes' }, ...ed.all.list.map((c, i) => h('button', { type: 'button', key: `class${i}`, class: i === ed.at ? 'on first' : '', onfocus: () => look(i), onclick: () => { ed.take(i); go(EDIT, 'gun') } }, h('i', {}, `${i + 1}`), writeName(h('b'), c), i === ed.at && h('span', {}, 'In hand'))))
    names.dataset.group = 'names'; page.replaceChildren(h('section', { class: 'choose' }, h('h3', {}, 'Choose class'), names, h('p', { class: 'fine' }, 'Press a class to edit it. It is also the one you play with.')), view); look(ed.at)
  }

  // ---- One class ----
  const slots = () => board(ed.now).flatMap(g => g.slots), slotAt = () => { const key = (document.activeElement as HTMLElement | null)?.dataset.key; return open === EDIT ? slots().find(s => s.key === key) : undefined }
  const tell = (s: Slot) => { const l = ed.now, t = s.thing; ten.show(l, null, s.piece); facts.show(t ?? { key: s.key, kind: s.title, name: s.free || 'Nothing', gives: s.free === 'Empty' || s.free?.startsWith('No ') ? 'Press to fill it.' : 'Nothing fits here.', on: false }, l.perks) }
  const tellGun = () => tell(slots().find(s => s.piece && /^(gun|second)$/.test(s.key))!)
  const press = (s: Slot) => {
    from = s.key
    // The second of two things alike: there is nothing to choose, only one more or one less.
    if (/^(tac|lethal)s1$/.test(s.key)) { const t = rack(ed.now, s.page).cats.flatMap(c => c.things).find(t => t.key === s.key.slice(0, -1)); if (t?.ask && (s.key[0] === 't' ? ed.now.tacs : ed.now.lethals)) { was = EDIT; pressed = s.key; return ed.ask(t.ask) } }
    go(RACK + s.page, s.at)
  }
  const clear = () => { const s = slotAt(); if (s?.piece) { ed.clear(s.piece); mark(s.key) } return !!s }
  const row = () => {
    const box = h('div', { class: 'do' }, button('Done', () => void back(), 'on'), button('Preset classes', () => go(READIES)), button('Copy', copy), ...(copied ? [button('Paste', paste)] : []), button('Code', () => go(CODE)), ...(ed.undoable ? [button('Undo', () => ed.undo())] : []), ...(!flat && !app.lobby && !app.queue ? [button('Try it', () => app.tryOut())] : []))
    box.dataset.group = 'do'; box.addEventListener('focusin', tellGun); return box
  }
  const drawEdit = () => {
    const c = ed.now, { gun, kit } = inHand(c); legal(c); if (fair.parentNode !== called) name.after(fair); number.textContent = `${ed.at + 1}`; name.placeholder = className({ ...c, name: '' }); if (document.activeElement !== name) name.value = c.name
    page.replaceChildren(called, ten.root, overview(c, album, { press, tell, coat: first => go(first ? COAT_1 : COAT_2) }), row(), facts.root); tellGun(); album.show(); app.stage.lay(gun, kit)
  }

  // ---- What fits in one place ----
  /** What was pressed last, to come back to once there is room for it. */
  let pressed = ''
  /** A perk takes the place of the one that was pressed, where there are two. */
  const instead = (t: Thing): Thing => {
    const p = slots().find(s => s.key === from)?.piece, i = t.pic?.[1] ?? 0
    return !t.on && t.pic?.[0] === 'perk' && p?.kind === 'perk' && Math.floor(p.i / EACH) === Math.floor(i / EACH) ? { ...t, ask: { perks: (ed.now.perks & ~(1 << p.i)) | (1 << i) } } : t
  }
  const pick = (t: Thing) => {
    // One has it already: that was all one wanted here. Only the second of two things alike goes again.
    if (!t.ask || (t.on && !/^(tac|lethal)s$/.test(t.key))) return void back()
    pressed = t.key; was = open; open = app.tab.slot = EDIT; ed.ask(t.ask); if (!ed.want) app.mark(() => mark(from), from)
  }
  const drawRack = () => {
    const { whole, cats } = rack(ed.now, open - RACK), at = slots().find(s => s.key === from)?.at, home = Math.max(0, cats.findIndex(c => c.things.some(t => t.key === at))); if (line < 0 || line >= cats.length) line = home
    const things = (whole ? cats.flatMap(c => c.things) : cats[line].things).map(instead), first = (i: number) => cats.slice(0, i).reduce((n, c) => n + c.things.length, 0), on = things.findIndex(t => t.key === at)
    const list = h('nav', { class: 'cats', label: 'Kinds' }); list.dataset.at = '0'; list.dataset.group = 'cats'
    // The class may have changed in another window since: then there are other kinds, or this rack is gone altogether.
    const turn = (i: number) => { if (whole) return strip.show(first(i)); line = i; draw(); mark(page.querySelector<HTMLElement>('.card.on')?.dataset.key ?? (open < RACK ? from : rack(ed.now, open - RACK).cats[line].things[0].key)) }
    /** The kind one looks at stands on top, in large letters, and the others follow in turn. */
    const kinds = () => { const n = cats.length, held = list.contains(document.activeElement); list.replaceChildren(...cats.map((_, k) => { const i = (line + k) % n; return h('button', { type: 'button', key: `cat:${cats[i].key}`, class: k ? '' : 'on', onclick: () => turn(i) }, cats[i].name) })); if (held) (list.firstElementChild as HTMLElement).focus({ preventScroll: true }) }
    const strip = carousel(app, album, {
      things, at: on >= 0 ? on : whole ? first(line) : 0, cost: t => price(ed.now, t), pick,
      tell: t => { const p = price(ed.now, t); ten.show(ed.now, t.ask && p.more ? ed.would(t.ask) : null); facts.show({ ...t, pic: t.gun === undefined && !t.shot ? t.pic : undefined }, ed.now.perks, p.more > 0 ? `Costs ${points(p.more).toLowerCase()}` : p.more < 0 ? `Gives ${points(p.more).toLowerCase()} back` : '', p.over > 0) },
      moved: i => { if (!whole) return; let k = 0; while (k + 1 < cats.length && first(k + 1) <= i) k++; if (k !== line || !list.firstChild) { line = k; kinds() } },
    })
    if (!list.firstChild) kinds()
    page.replaceChildren(ten.root, strip.root, h('div', { class: 'under' }, list, facts.root)); album.show()
  }

  // ---- More than ten ----
  const cancel = () => { open = app.tab.slot = was; ed.drop(); app.mark(() => mark(was === EDIT ? from : pressed), pressed) }
  const drawRoom = () => {
    const want = ed.want!, n = over(want), list = offers(want, ed.now), wild = list.every(p => p.kind === 'wild')
    page.replaceChildren(ten.root, h('div', { class: 'room' }, h('h3', {}, wild ? 'Three wildcards at most. Choose one to remove.' : `${points(n)} too many. Choose what to remove.`),
      h('div', { class: 'things' }, ...list.map(p => h('button', { type: 'button', key: `drop${p.kind}${p.i}`, class: 'tile', onfocus: () => ten.show(ed.now, want, p), onclick: () => { ed.spare(p); if (!ed.want) mark(from) } }, pieceIcon(want, p), h('b', {}, pieceName(want, p))))), button('Cancel', cancel)))
    ten.show(ed.now, want); page.querySelector('button')?.focus({ preventScroll: true })
  }

  // ---- Ready ones, and codes ----
  const drawReady = () => page.replaceChildren(ten.root, h('div', { class: 'readies' }, ...READY.map((c, i) => h('button', { type: 'button', key: `ready${i}`, class: 'tile', onfocus: () => ten.show(c), onclick: () => { ed.swap(c); app.toast(`Class ${ed.at + 1} is now the ${className(c)} class.`); go(EDIT) } }, gunSide(c.gun), h('b', {}, className(c)), h('span', {}, ROLES[i]), extras(c)))))
  const drawCode = () => {
    const put = h('input', { type: 'text', key: 'code', placeholder: 'XXXX-XXXX-XXXX', maxLength: 24, autocapitalize: 'characters', label: 'Class code', oninput: () => { if (callsBenny(put.value)) return benny(); const l = fromCode(put.value); if (l) { put.value = ''; got(l) } } })
    ten.show(ed.now); page.replaceChildren(ten.root, h('div', { class: 'share' }, h('h3', {}, 'Share this class'), h('p', {}, 'Send this code. It holds everything but the name.'), h('div', { class: 'mine' }, h('b', {}, codeOf(ed.now)), button('Copy code', () => copy())), h('h3', {}, 'Use a code'), h('p', {}, `It replaces class ${ed.at + 1}. Undo brings the old one back.`), put))
  }
  /** The word was said. He takes the place of the first gun, with everything that was on it. */
  const benny = () => { go(EDIT, 'gun'); was = EDIT; from = pressed = 'gun'; ed.ask({ gun: L.BENNY, kit: 0 }); if (!ed.want) app.toast(`Benny is the primary of class ${ed.at + 1} now.`); void app.sound.cat().then(() => app.sound.play('cat_meow')) }
  const got = (l: Load) => { ed.swap(l); app.toast(`Class ${ed.at + 1} replaced with the class from the code.`); go(EDIT) }
  const copy = () => { const code = codeOf(ed.now); copied = { ...ed.now }; void navigator.clipboard?.writeText(code).catch(() => {}); app.toast(`Class ${ed.at + 1} copied. Its code is ${code}.`); if (open === EDIT) draw() }
  const paste = () => { if (!copied) return; ed.swap(copied, copied.name); app.toast(`Pasted into class ${ed.at + 1}.`); if (open !== EDIT) go(EDIT) }
  const pasted = (e: ClipboardEvent) => { const l = fromCode(e.clipboardData?.getData('text') ?? ''); if (!l) return; e.preventDefault(); if (copied && codeOf(copied) === codeOf(l)) paste(); else got(l) }

  // ---- The looks of a gun ----
  const drawCoat = () => {
    const c = ed.now, first = open === COAT_1, gun = first ? c.gun : c.second
    page.replaceChildren(...personal(app, gun, first ? c.kit : c.kit2, coatTab(), () => void back()))
  }

  // ---- Around it ----
  /** The line at the top and the one at the bottom. They stay as they are while one is on the same page. */
  let level = ''
  const around = () => {
    const c = ed.now, now = ed.want ? 'room' : `${open}:${coat() ? coatTab() : ''}`; if (now === level) return
    level = now
    const title = ed.want ? 'Make room' : open === LIST ? 'Classes' : open === EDIT ? 'Edit class' : coat() ? personalTitle(open === COAT_1 ? c.gun : c.second) : open === READIES ? 'Preset classes' : open === CODE ? 'Class code' : rack(c, open - RACK).title
    const next = open === LIST && !flat ? top(app, title) : titled(app, title, flat ? says : null, coat() && tabs([...TABS], coatTab(), i => { app.tab.coat = i; go(open) }))
    const many = !ed.want && open >= RACK && rack(c, open - RACK).cats.length > 1, hints: Hint[] = ed.want || open === LIST ? [] : open === EDIT ? [...(flat ? [] : [['Camo', 'y', 'KeyF'] as Hint]), ['Remove', 'x', 'KeyX']] : coat() ? [['Tabs', 'rb', 'KeyE'], ['Turn and zoom', 'R', 'Mouse0', 'Drag to turn']] : many ? [['Next kind', 'rb', 'KeyE']] : []
    const below = bar(app, hints), net = foot.querySelector('.net'); if (net) below.querySelector('.net')?.replaceWith(net)
    cap.replaceWith(next); foot.replaceWith(below); cap = next; foot = below
  }
  const draw = () => {
    const held = document.activeElement as HTMLElement | null, key = held && page.contains(held) ? held.dataset.key : ''
    if (key) held!.blur()
    // A gun that has gone since has no looks, and in a match nobody paints.
    if (coat() && (flat || (open === COAT_1 && ed.now.gun === L.BENNY) || (open === COAT_1 ? ed.now.gun : ed.now.second) === L.NO_GUN)) open = app.tab.slot = EDIT
    if (open === RACK + PARTS_2 && ed.now.second === L.NO_GUN) open = app.tab.slot = EDIT
    around(); page.className = `classes-page ${ed.want ? 'full' : open === LIST ? 'list' : open === EDIT ? 'one' : coat() ? `looks tab${coatTab()}` : open < RACK ? 'full' : 'rack'}`
    if (ed.want) { app.stage.clear(); drawRoom() } else if (open === LIST) drawList(); else if (open === EDIT) drawEdit(); else if (coat()) drawCoat(); else if (open === READIES) { app.stage.clear(); drawReady() } else if (open === CODE) { app.stage.clear(); drawCode() } else drawRack()
    if (shot() !== seen) app.stage.look((seen = shot()))
    if (key && !ed.want) page.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true })
  }
  const back = () => {
    if (ed.want) { cancel(); return true }
    if (open === LIST) return false
    if (open === EDIT) go(LIST, `class${ed.at}`); else go(EDIT, open === COAT_1 ? 'coat1' : open === COAT_2 ? 'coat2' : open < RACK ? 'Preset classes' : from)
    return true
  }
  /** The looks of the gun that is marked, or else of the first one. */
  const coatOf = () => { if (flat || open !== EDIT) return false; const key = (document.activeElement as HTMLElement | null)?.dataset.key ?? '', second = /^(second|other|coat2)/.test(key) || ed.now.gun === L.NO_GUN; go(second ? COAT_2 : COAT_1); return true }
  let seen = shot()
  ed.changed = draw; ed.want = null; window.addEventListener('paste', pasted)
  page.addEventListener('contextmenu', e => { e.preventDefault(); if ((e.target as HTMLElement).closest('.slot')) clear() })
  draw()
  return {
    late: bands(), shot: shot(), back, gone: () => { window.removeEventListener('paste', pasted); app.stage.lay(); app.stage.clear() },
    frame: () => { write(says, flat ? `${RULE} Changes count ${app.counts}.` : RULE) },
    pad: b => { if (b === 'x') return clear() || true; if (b === 'y') return coatOf() || true; if (b === 'back') { ed.undo(); return true } return false },
    key: code => {
      const i = /^Digit([1-5])$/.exec(code)?.[1]; if (i) { ed.take(+i - 1); if (open === LIST) mark(`class${+i - 1}`); else if (open !== EDIT) go(EDIT); return true }
      if (/^(Delete|Backspace|KeyX)$/.test(code)) return clear()
      if (code === 'KeyF') return coatOf()
      if (code === 'KeyC') { copy(); return true } if (code === 'KeyZ') { ed.undo(); return true } return false
    },
    body: [cap, page, foot],
  }
}
