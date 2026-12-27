/** Ranked: where you stand and how you got there, your numbers by mode and map, the best 250, and the rules. */
import type { App } from '../../app.ts'
import { api, type Ranking } from '../api.ts'
import { banned, bannedGun, bannedPerk, strict } from '../../../shared/classes.ts'
import { PERKS } from '../../../shared/gear.ts'
import { GRIP, LASER, partInfo } from '../../../shared/kits.ts'
import { MAINS, MODES, QUEUES } from '../../../shared/modes.ts'
import type { Input, Queue } from '../../../shared/net.ts'
import { DAWN, ENOUGH, DIVISIONS, FIRST_WIN, PLACEMENTS, rankOf, SHIELDS, TOP } from '../../../shared/ranks.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { patch } from '../card.ts'
import { graph } from '../graph.ts'
import { button, empty, h, tabs } from '../kit.ts'
import { modeMark } from '../marks.ts'
import { byMap, byMode, rate, wins } from '../numbers.ts'
import { playbox, queues } from '../playbox.ts'
import { badge, form, standing, thousands } from '../ranks.ts'
import { bar, inTurn, top, turns, type Page } from './page.ts'

const cell = (v: string, what: string) => h('div', {}, h('b', {}, v), h('span', {}, what))

function season(app: App, box: { root: HTMLElement }) {
  const which = app.settings.queue, input = app.hand(which), r = app.rating(which), c = app.career, sr = r?.sr ?? null, now = sr === null ? -1 : DIVISIONS.indexOf(rankOf(sr).now), points = c?.graph.filter(p => p.queue === which && p.input === input) ?? []
  return h('div', { class: 'season' },
    inTurn(h('div', { class: 'front' }, queues(app), standing(r, { form: form(c, which, input, r?.played ?? 0), note: app.me ? undefined : 'Sign up and play five placement matches to get your rank.' }), box.root,
      h('div', { class: 'numbers' }, cell(r ? wins(r) : '-', 'Record'), cell(r ? rate(r, r.played) : '-', 'Win rate'), cell(r?.top ? thousands(r.top) : '-', 'Best SR'), cell(r?.place ? `#${r.place}` : '-', 'Leaderboard')),
      r && r.shield > 0 && sr !== null ? h('p', { class: 'fine' }, `New in ${rankOf(sr).now.name}: ${r.shield === 1 ? 'your next loss costs' : `your next ${r.shield} losses cost`} no SR.`) : null)),
    h('div', { class: 'climbed up' },
      points.length > 1 ? graph(points, id => app.openGame(id)) : empty('No history yet', sr === null ? `Your ${PLACEMENTS} placement matches decide your division. After that this graph shows your skill rating (SR), match by match.` : 'After your next match this graph shows your skill rating (SR), match by match.'),
      h('div', { class: 'ladder' }, ...DIVISIONS.map((d, i) => h('div', { class: i === now ? 'now' : i < now ? 'done' : '', style: `--c:${d.color}` }, badge(d.from || 1, 90), h('b', {}, d.name), h('span', {}, d.from ? thousands(d.from) : 'Start'))))))
}
function numbers(app: App) {
  const which = app.settings.queue, all = app.career?.split.filter(s => s.now && s.queue === which) ?? []
  return h('div', { class: 'tables scroll up' }, queues(app), ...(all.length ? [byMode(all, QUEUES[which].modes), byMap(all)] : [empty('No stats yet', 'Your ranked matches of this season show up here, by mode and by map.')]))
}
function board(app: App) {
  const queue = app.board.queue ?? app.settings.queue, k = { queue, input: app.board.input ?? app.hand(queue) }, list = h('div', { class: 'scroll up' })
  const pick = <T extends string>(all: readonly (readonly [T, string])[], now: T, set: (v: T) => void) => h('div', { class: 'queues' }, ...all.map(([v, name]) => h('button', { type: 'button', key: `board:${v}`, class: v === now ? 'on' : '', onclick: () => { set(v); app.fresh() } }, name)))
  const own = app.board.friends && !!app.me
  void api<Ranking>(`board?queue=${k.queue}&input=${k.input}${own ? '&friends=1' : ''}`).then(({ all, rows }) => {
    if (!list.isConnected && app.at !== 'ranked') return
    const mine = app.me?.ratings.find(r => r.queue === k.queue && r.input === k.input)
    list.replaceChildren(...(rows.length ? rows.map(r => h('button', { type: 'button', class: `rung ${r.name === app.me?.name ? 'me' : ''}`, key: `rung:${r.name}`, onclick: () => app.openPerson(r.name) },
      h('i', {}, `${r.place}`), patch(r.patch, 64), h('b', {}, r.name), badge(r.sr, 40), h('span', {}, rankOf(r.sr).name), h('b', {}, thousands(r.sr)), h('span', {}, `${rate(r, r.played)} of ${r.played - r.drawn} won`), h('span', { class: r.streak > 1 ? 'good' : r.streak < -1 ? 'bad' : '' }, Math.abs(r.streak) > 1 ? `${Math.abs(r.streak)} ${r.streak > 0 ? 'wins' : 'losses'} in a row` : ''))) : own ? [empty('No friends here yet', 'You and your friends stand here once you have finished your placement matches in this queue.', button('Friends', () => app.go('friends'), 'first'))] : [empty('Nobody here yet', `Finish your ${PLACEMENTS} placement matches and you are number one.`)]))
    place.textContent = own ? '' : mine?.place ? `You are #${thousands(mine.place)} of ${thousands(all)}` : all ? `${thousands(all)} ranked players` : ''
  }, (e: Error) => list.replaceChildren(empty('Leaderboard not loaded', e.message, button('Try again', () => app.fresh(), 'first'))))
  const place = h('p', { class: 'fine' })
  return h('div', { class: 'board' }, h('div', { class: 'picks' }, pick<Queue>([['squad', '4v4'], ['duel', '1v1']], k.queue, v => { app.board.queue = v }), pick<Input>([['pad', 'Controller'], ['mouse', 'Mouse and keyboard']], k.input, v => { app.board.input = v }), app.me && pick<'all' | 'friends'>([['all', 'Everybody'], ['friends', 'Friends']], own ? 'friends' : 'all', v => { app.board.friends = v === 'friends' }), place), list)
}
function rules(app: App) {
  const out = banned(app.settings.load), part = (title: string, ...lines: string[]) => h('section', {}, h('h3', {}, title), ...lines.map(l => h('p', {}, l)))
  const mode = (m: number) => { const { name, limit, minutes, unit } = MODES[m]; return h('p', { class: 'set' }, modeMark(m), h('b', {}, name), h('span', {}, `First to ${limit} ${unit}${minutes ? `, ${minutes} minutes` : ''}`)) }
  return h('div', { class: 'rules scroll up' },
    part('Your rank', `${PLACEMENTS} placement matches decide your first division. After that you win skill rating (SR) with every win and lose some with every loss: beating a better team gives more, losing to one costs less. If you play above your rank, wins give more and losses cost less until your SR has caught up. If your SR is ahead of your results, it is the other way round.`, `Bonus SR: ${FIRST_WIN} for your first win of the day, and 5, 10, then 15 for each win from your third in a row. A loss in your first match of the day costs nothing, and neither do your first ${SHIELDS} losses in a new division.`, 'Controller and mouse have separate queues and separate ranks. A party is in the controller queue if everybody in it plays with a controller, and in the mouse queue if not. A match counts for your rank in the queue it was found in, and you play it with what you held then.', `A new day begins at ${new Date(new Date().setUTCHours(DAWN, 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} your time. A new season starts you a little lower.`),
    part('The match', 'Friendly fire is on. Whoever keeps hitting teammates is removed. Each team bans one of three maps, and you play the one that is left.', 'Up to four can queue together. Only winning or losing changes your SR, not your kills.', 'Leaving costs 50 SR, or a loss in your placements, and you have to wait before your next ranked match. If your connection drops, your place is kept for a while, so come back. Your team loses no SR for a match it lost a player short, except for players in the same party as whoever left.', `Matches against the same players count for SR ${ENOUGH.duel} times a day in 1v1 and ${ENOUGH.squad} times in 4v4.`),
    h('section', {}, h('h3', {}, 'Modes'), h('p', {}, '4v4'), ...QUEUES.squad.modes.map(mode), h('p', {}, '1v1'), ...QUEUES.duel.modes.map(mode)),
    h('section', {}, h('h3', {}, 'Restricted'), h('p', {}, `Guns: ${MAINS.filter(bannedGun).map(g => GUN_NAMES[g]).join(' and ')}. Attachment: ${partInfo(0, GRIP, LASER).name}. Perk: ${PERKS.filter((_, i) => bannedPerk(i)).map(p => p.name).join(', ')}.`),
      h('p', {}, out.length ? `Your current class has ${out.join(' and ')}. In ranked you play it without${strict(app.settings.load).gun === app.settings.load.gun ? '' : `, and with the ${GUN_NAMES[strict(app.settings.load).gun]}`}.` : 'Your current class is allowed in ranked.'), button('Classes', () => app.show('classes'))),
    )
}
export function ranked(app: App): Page {
  const at = app.tab.ranked ?? 0, box = playbox(app), s = app.career?.season ?? app.me?.season, ends = s?.ends ? `, until ${new Date(s.ends).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''
  return {
    shot: 'side',
    body: [top(app, 'Ranked', s ? `Season ${s.n}${ends}` : ''), h('div', { class: 'ranked-page' }, tabs(['Season', 'Your stats', `Top ${TOP}`, 'Rules'], at, i => { app.tab.ranked = i; app.fresh() }), [season, numbers, board, rules][at](app, box)), bar(app, [turns(app)])],
    frame: box.live,
  }
}
