/** What a ranked match did to where one stands: the number counts from what it was to what it is, one reason after the other. */
import type { App } from '../app.ts'
import type { Result } from '../../shared/net.ts'
import { divisionAt, NOTES, PLACEMENTS, rankOf, WHYS } from '../../shared/ranks.ts'
import { moment } from './moment.ts'
import { h, write } from './kit.ts'
import { badge, fields, form, thirds, thousands } from './ranks.ts'

/** When it begins, how long each reason takes, and how long a new division waits after the last. */
const START = 0.8, EACH = 0.85, WAIT = 0.35
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
type Climb = { root: HTMLElement; /** Called with the seconds the page has been up. */ frame(t: number): void }
/** The announcer says what became of it, and the new division by its name. */
const tell = (app: App, how: string, sr: number) => { app.sound.say(how, 5); app.sound.say(`rank_${rankOf(sr).now.name.toLowerCase()}`, 4) }
export function climb(app: App, r: NonNullable<Result>, won: number): Climb {
  if (r.sr === null || (r.played <= PLACEMENTS && r.note !== 'again')) return placing(app, r, won)
  const sr = r.sr, was = sr - r.change, from = rankOf(was), to = rankOf(sr), turned = divisionAt(was) !== divisionAt(sr), parts = r.parts.length ? r.parts : [{ note: r.note, change: r.change }]
  const face = h('div', { class: 'face' }, badge(was, 160)), name = h('h3', {}, from.name), num = h('span', {}, thousands(was)), all = h('em', { class: r.change < 0 ? 'bad' : r.change ? 'good' : '' }), third = h('div'), left = h('p', { class: 'fine' })
  // What the match itself gave has no note of its own.
  const why = parts.map(p => h('li', { class: p.change < 0 ? 'bad' : p.change ? 'good' : '' }, h('b', {}, signed(p.change)), p.note ? NOTES[p.note].replace(/\.$/, '') : p.why && won !== 0.5 ? WHYS[p.why][won ? 0 : 1] : won === 1 ? 'Win' : won === 0 ? 'Loss' : 'Draw'))
  const free = r.shield && (r.note === 'new' || (turned && r.change > 0)) ? spared(r.shield, to.now.name) : null
  const root = h('section', { class: 'standing climb', style: `--c:${from.now.color}` }, face, h('div', {}, name, h('p', { class: 'sr' }, num, h('small', {}, 'SR'), all), third, left), h('ul', {}, ...why, free))
  // The number runs on, but until the new rank is told the page stays with the old one: nothing says early where this goes.
  let told = false, drawn = -1; const kept = (at: number) => (told || !turned ? at : r.change > 0 ? Math.min(at, to.now.from - 1) : Math.max(at, from.now.from))
  const draw = (at: number) => { write(num, thousands(at)); third.replaceChildren(thirds(kept(at))); const k = rankOf(at); write(left, !told && k.name !== from.name ? '\u00a0' : k.next ? `${thousands(k.left)} to ${k.next}` : 'The highest division') }
  draw(was)
  return { root, frame(t) {
    const k = Math.max(0, (t - START) / EACH), n = Math.min(parts.length, Math.floor(k)), part = n < parts.length ? 1 - (1 - (k - n)) ** 3 : 0
    let at = was + parts.slice(0, n).reduce((s, p) => s + p.change, 0) + (parts[n]?.change ?? 0) * part; if (n === parts.length) at = sr
    why.forEach((w, i) => w.classList.toggle('on', t > START && k >= i)); free?.classList.toggle('on', turned ? told : t > START && k >= 1); at = Math.max(0, Math.round(at)); if (at !== drawn) draw(drawn = at); write(all, t > START && r.change ? signed(at - was) : '')
    if (told || t < START + EACH * parts.length + (turned ? WAIT : 0)) return
    told = true; write(name, to.name); draw(sr); if (from.name === to.name) return
    root.style.setProperty('--c', to.now.color); face.replaceChildren(badge(sr, 160)); root.classList.add(r.change > 0 ? 'up' : 'down')
    if (turned) tell(app, r.change > 0 ? 'promoted' : 'demoted', sr); if (turned && r.change > 0) moment(app, `Up from ${from.now.name}`, sr); else app.sound.play(r.change > 0 ? 'medal2' : 'slow')
  } }
}
/** How many losses are still free in a division one is new to. */
const spared = (n: number, division: string) => h('li', {}, h('b'), `${n === 1 ? 'Your next loss' : `Your next ${n} losses`} in ${division} will cost no SR`)
/** One of the first five. With the last of them the division is there. */
function placing(app: App, r: NonNullable<Result>, won: number): Climb {
  const again = r.note === 'again', old = form(app.career, r.queue, r.input, r.played - (again ? 0 : 1), app.ended?.game), left = PLACEMENTS - r.played, face = h('div', { class: 'face' }, badge(null, 160)), name = h('h3', {}, 'Placements'), say = h('p', { class: 'fine' }, again ? NOTES.again : left > 0 ? `${left} more ${left === 1 ? 'match' : 'matches'} until you get your division.` : 'That was the last one.'), row = h('div', {}, fields(r.played, again ? old : [...old, won])), list = h('ul')
  const root = h('section', { class: 'standing climb' }, face, h('div', {}, name, row, say), list); let told = r.sr === null
  return { root, frame(t) {
    if (told || t < START + 1) return
    told = true; const sr = r.sr!, k = rankOf(sr); root.style.setProperty('--c', k.now.color); face.replaceChildren(badge(sr, 160)); write(name, k.name); row.replaceChildren(h('p', { class: 'sr' }, thousands(sr), h('small', {}, 'SR')), thirds(sr)); write(say, k.next ? `${thousands(k.left)} to ${k.next}` : 'The highest division'); const li = spared(r.shield, k.now.name); list.append(li); requestAnimationFrame(() => li.classList.add('on')); moment(app, 'You start in', sr, `${k.name}, ${thousands(sr)} SR`); tell(app, 'placed', sr)
  } }
}
