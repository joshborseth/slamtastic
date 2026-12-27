/** Before a series: the captains ban and pick its maps in turn, and everybody else watches the plan grow. */
import type { App } from '../../app.ts'
import { endsOf, inRounds, MODES } from '../../../shared/modes.ts'
import type { Turn, Veto } from '../../../shared/net.ts'
import { h, write } from '../kit.ts'
import { lineup } from '../lineup.ts'
import { modeMark } from '../marks.ts'
import { mapName, plan } from '../series.ts'
import { bar, CUT_OFF, halves, picture, type Page } from './page.ts'

/** One line of what has happened. */
const told = (t: Turn, sideOf: (team: number) => string) => { const mode = MODES[t.mode].name, map = mapName(t.map); return t.what === 'ban' ? `${sideOf(t.team)} ban ${map} for ${mode}` : t.what === 'pick' ? (t.team === 2 ? `${map} is the last map for ${mode}` : `${sideOf(t.team)} pick ${map} for ${mode}`) : inRounds(t.mode) ? `${sideOf(t.team)} ${t.end ? 'defend' : 'attack'} first on ${map}` : `${sideOf(t.team)} start ${mode} at ${endsOf(t.map)[t.end]}` }

export function veto(app: App): Page {
  if (!app.veto) return { body: [] }
  let v: Veto | null = null, stands = '', cards: { id: string; b: HTMLButtonElement; word: HTMLElement }[] = []
  const first = app.veto, sideOf = (team: number) => first.teams[team]?.name ?? '', mark = h('div', { class: 'mode' }), time = h('b'), what = h('h2'), say = h('p'), choices = h('div', { class: 'bans up' }), sides = [h('div', { class: 'left up' }), h('div', { class: 'right up' })], legs = h('div', { class: 'legs up' }), log = h('p', { class: 'line' })
  const scene = h('div', { class: 'draft-page' }, sides[0], choices, sides[1])
  const card = (id: string, name: string, pic: string, i: number, go: () => void) => {
    const word = h('em'), b = h('button', { type: 'button', class: i ? 'ban' : 'ban first', key: `turn${i}`, label: name, onclick: go }, halves('pic', () => h('i', { style: picture(`map/${pic}`) })), h('div', { class: 'say' }, h('b', {}, name), word))
    return { id, b, word }
  }
  // The second of two quick presses is not meant for a turn that has only just come up: often it is of the same captain.
  let came = 0; const choose = (n: number) => { if (v && performance.now() - came > 400) app.net.say({ t: 'veto', at: v.at, pick: n }) }
  let words = ''
  const paint = (now: Veto) => {
    const was = v; v = now; if (was?.at !== now.at) came = performance.now(); const turn = now.turns[now.at], done = !turn, last = now.turns[now.at - 1], mine = !done && now.captains[turn.team] === now.you, lead = now.people.find(p => !done && p.id === now.captains[turn.team])
    write(what, done ? 'Map list' : turn.what === 'end' ? (inRounds(turn.mode) ? 'Attack or defend' : 'Pick a side') : turn.what === 'ban' ? 'Ban a map' : 'Pick a map'); words = done ? 'Get ready.' : mine ? 'Your turn' : `${lead?.name ?? sideOf(turn.team)} decides for ${sideOf(turn.team)}`
    scene.classList.toggle('mine', mine); say.className = done ? '' : turn.team ? 'theirs' : 'ours'
    mark.replaceChildren(...(done ? [h('div', {}, h('b', {}, `Best of ${now.plan.length}`), h('span', {}, 'Private match'))] : [modeMark(turn.mode), h('div', {}, h('b', {}, MODES[turn.mode].name), h('span', {}, `Best of ${now.plan.length}`))]))
    // All maps of a mode stay in their places from its first ban to its last pick, and each choice of ends is a scene of its own.
    const scenery = done ? 'done' : turn.what === 'end' ? `end${turn.game}` : `mode${turn.mode}`
    if (scenery !== stands) {
      stands = scenery; choices.replaceChildren(); cards = []
      if (done) choices.append(plan(now.plan, -1, first.teams))
      else if (turn.what === 'end') { const map = now.plan[turn.game].map; cards = (inRounds(turn.mode) ? ['Attack first', 'Defend first'] : endsOf(map)).map((name, i) => card(`${i}`, name, map, i, () => choose(i))) }
      else { const all = [...new Set([...now.turns.filter(t => t.mode === turn.mode && t.map && t.what !== 'end').map(t => t.map), ...now.maps])].sort(); cards = all.map((id, i) => card(id, mapName(id), id, i, () => { const n = v!.maps.indexOf(id); if (n >= 0) choose(n) })) }
      choices.append(...cards.map(c => c.b)); choices.classList.toggle('whole', done)
    }
    for (const { id, b, word } of cards) {
      const t = turn?.what === 'end' ? undefined : now.turns.find(t => t.mode === turn?.mode && t.what !== 'end' && t.map === id), out = t?.what === 'ban', taken = t?.what === 'pick'
      b.classList.toggle('out', out); b.classList.toggle('mine', taken); b.disabled = !mine || !!t; write(word, out ? `${sideOf(t!.team)} ban` : taken ? `Match ${t!.game + 1}` : '')
    }
    // While the other captain chose, nothing here could be marked. Now the first map that is left is.
    if (mine && was?.at !== now.at && !cards.some(c => c.b === document.activeElement && !c.b.disabled)) cards.find(c => !c.b.disabled)?.b.focus({ preventScroll: true })
    if (was && last && was.at !== now.at) { app.sound.play(last.what === 'ban' ? 'nope' : 'select'); if (last.what !== 'end') app.sound.say(last.what === 'ban' ? 'banned' : 'picked', 2) }
    if (mine && was?.at !== now.at) app.sound.say('your_turn', 3)
    write(log, last ? `${told(last, sideOf)}.` : 'The captains take turns. If the time runs out, the pick is random.')
    legs.replaceChildren(...(done ? [] : [plan(now.plan, turn.game, first.teams)]))
    sides.forEach((s, i) => s.replaceChildren(lineup(first.teams[i], !i, now.people.filter(p => p.team === i).map(p => ({ name: p.name, look: p.look, gun: p.gun, away: p.away, me: p.id === now.you, lead: p.id === now.captains[i], note: p.pad ? 'Controller' : 'Mouse and keyboard' })))))
  }
  paint(first)
  return {
    shot: 'side',
    body: [h('header', { class: 'cap found' }, mark, h('div', { class: 'middle' }, what, say), h('div', { class: 'time' }, time)), h('div', { class: 'veto-page' }, scene, log, legs), bar(app)],
    frame: () => {
      const now = app.veto; if (!now) return
      if (now !== v) paint(now)
      write(say, app.net.state === 'open' ? words : CUT_OFF)
      const left = Math.max(0, Math.ceil((now.until - performance.now()) / 1000)); write(time, `${left}`); time.classList.toggle('late', left <= 5 && now.at < now.turns.length)
    },
  }
}
