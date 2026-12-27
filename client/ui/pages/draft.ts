/** A ranked match is found: both sides see each other, each side bans a map, and the one that is left fills the screen until the match is there. */
import type { App } from '../../app.ts'
import { mapOf, MODES, QUEUES, TEAMS } from '../../../shared/modes.ts'
import type { Draft } from '../../../shared/net.ts'
import { h, write } from '../kit.ts'
import { lineup } from '../lineup.ts'
import { modeMark } from '../marks.ts'
import { bar, cut, CUT_OFF, halves, picture, type Page } from './page.ts'

/** Who banned what, once both teams have. */
function fell({ bans, maps, team, queue }: Draft) {
  const we = queue === 'duel' ? 'You' : 'Your team'
  const name = (t: number) => (bans[t] < 0 ? '' : mapOf(maps[bans[t]]).name), ours = name(team), theirs = name(1 - team)
  return ours && ours === theirs ? `${queue === 'duel' ? 'You both' : 'Both teams'} banned ${ours}.` : [ours ? `${we} banned ${ours}.` : `${we} banned nothing.`, theirs ? `They banned ${theirs}.` : 'They banned nothing.'].join(' ')
}
export function draft(app: App): Page {
  if (!app.draft) return { body: [] }
  let d: Draft | null = null; const first = app.draft, half = first.people.length / 2
  const time = h('b'), what = h('h2'), say = h('p'), sides = [h('div', { class: 'left up' }), h('div', { class: 'right up' })]
  const maps = first.maps.map((id, i) => {
    const pips = h('div', { class: 'pips' }, ...Array.from({ length: half }, () => h('i'))), word = h('em')
    const b = h('button', { type: 'button', class: i ? 'ban' : 'ban first', key: `map${i}`, label: `Ban ${mapOf(id).name}`, onclick: () => { if (!d?.map) app.net.say({ t: 'ban', map: i }) } },
      halves('pic', () => h('i', { style: picture(`map/${id}`) })), h('div', { class: 'say' }, pips, h('b', {}, mapOf(id).name), word))
    return { id, b, pips, word }
  })
  const scene = h('div', { class: 'draft-page' }, sides[0], h('div', { class: 'bans up' }, ...maps.map(m => m.b)), sides[1])
  const words = (now: Draft) => (now.map ? fell(now) : now.mine < 0 ? (now.queue === 'duel' ? 'Ban the map you do not want to play.' : 'Your team bans the map with the most votes.') : 'You can still change your vote.')
  /** Only what is new changes, so a ban can fall and the votes can light up one by one. */
  const paint = (now: Draft) => {
    const was = d; d = now; const done = !!d.map, mine = d.team
    write(what, done ? 'Your map' : 'Ban a map')
    scene.classList.toggle('done', done)
    maps.forEach(({ id, b, pips, word }, i) => {
      const out = now.bans.includes(i), taken = done && (now.map === id || mapOf(now.map).of === id); if (out && was && !was.bans.includes(i)) { app.sound.play('nope'); app.sound.say('banned', 2) }
      b.classList.toggle('out', out); b.classList.toggle('taken', taken); b.classList.toggle('mine', now.mine === i); b.classList.toggle('gone', done && !taken); b.disabled = done
      ;[...pips.children].forEach((p, k) => p.classList.toggle('on', k < now.votes[i])); write(word, out ? 'Banned' : taken ? '' : now.mine === i ? 'Your vote' : '')
      if (taken && !was?.map) { app.sound.say('picked', 4); b.querySelector('.say b')!.replaceChildren(cut(mapOf(id).name)) }
    })
    if (!was || was.people.some((p, i) => p.away !== now.people[i]?.away)) sides.forEach((s, i) => { const t = i ? 1 - mine : mine; s.replaceChildren(lineup(TEAMS[t], !i, now.people.filter(p => p.team === t).map(p => ({ ...p, me: p.id === now.you })))) })
  }
  paint(first)
  return {
    shot: 'side',
    body: [
      h('header', { class: 'cap found' }, h('div', { class: 'mode' }, modeMark(first.mode), h('div', {}, h('b', {}, MODES[first.mode].name), h('span', {}, `Ranked ${QUEUES[first.queue].name}`))), h('div', { class: 'middle' }, what, say), h('div', { class: 'time' }, time)),
      scene, bar(app, [], false),
    ],
    frame: () => {
      const now = app.draft; if (!now) return
      if (now !== d) paint(now)
      write(say, app.net.state === 'open' ? words(now) : CUT_OFF)
      const left = Math.max(0, Math.ceil((now.until - performance.now()) / 1000)); write(time, `${left}`); time.classList.toggle('late', left <= 5 && !now.map)
    },
  }
}
