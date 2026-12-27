/** Somebody's page: their card, where they stand in each queue, the seasons behind them, their matches and what their numbers say. Our own, or that of anybody one meets on a list. */
import { api, type Played, type Profile } from '../api.ts'
import type { App } from '../../app.ts'
import { mapOf, MODES, QUEUES } from '../../../shared/modes.ts'
import { plain } from '../../../shared/look.ts'
import { rankName, rankOf } from '../../../shared/ranks.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { playerCard } from '../card.ts'
import { gunSide } from '../classcard.ts'
import { button, empty, h, tabs } from '../kit.ts'
import { byMode, per, rate, share, wins } from '../numbers.ts'
import { badge, outcome, thousands } from '../ranks.ts'
import { needsAccount } from './account.ts'
import { bar, inTurn, picture, top, turns, type Page } from './page.ts'

export const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60000); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 120 ? 'an hour ago' : m < 1440 ? `${Math.floor(m / 60)} hours ago` : m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago` }
export const KINDS: Record<string, string> = { ranked: 'Ranked', private: 'Private match', casual: 'Quick play' }
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`
const game = (app: App, p: Played, i: number) => h('button', { type: 'button', class: `game ${outcome({ won: p.won }).toLowerCase()} ${i ? '' : 'first'}`, key: `game:${p.id || p.at}`, disabled: !p.id, style: picture(`map/${p.map}-s`), onclick: () => app.openGame(p.id) },
  h('b', {}, outcome(p)), h('div', {}, `${p.mine} : ${p.theirs}`, h('span', {}, 'Score')), h('div', {}, `${MODES[p.mode]?.name ?? ''}, ${mapOf(p.map)?.name ?? p.map}`, h('span', {}, `${KINDS[p.kind] ?? ''}, ${ago(p.at)}`)), h('div', {}, `${p.kills} / ${p.deaths} / ${p.assists}`, h('span', {}, 'K / D / A')), h('div', {}, thousands(p.damage), h('span', {}, 'Damage')), h('em', { class: (p.change ?? 0) < 0 ? 'bad' : p.change ? 'good' : '' }, p.change === null ? '' : signed(p.change)))

function matches(app: App, c: Profile) { return c.played.length ? h('div', { class: 'games' }, ...c.played.map((p, i) => game(app, p, i))) : empty('No matches yet', 'Every match you finish shows up here.', button('Play', () => app.go('home'), 'big first')) }
function numbers(app: App, c: Profile) {
  if (!c.record.matches) return empty('No stats yet', 'What you do in every match you finish adds up here, mode by mode.', button('Play', () => app.go('home'), 'big first'))
  const r = c.record, n = (v: string | number, what: string) => h('div', {}, h('b', {}, `${v}`), h('span', {}, what)), m = Math.max(1, r.matches)
  return h('div', { class: 'tables' }, h('div', { class: 'numbers wide' }, n(thousands(r.matches), 'Matches'), n(rate(r, r.matches), 'Win rate'), n(per(r.kills, r.deaths), 'K/D'), n((r.kills / m).toFixed(1), 'Kills per match'), n(thousands(r.damage / m), 'Damage per match'), n(share(r.hits, r.shots), 'Accuracy'), n(share(r.heads, r.kills), 'Headshot kills'), n(r.firsts, 'First bloods'), n(r.clutches, 'Clutches'), n(`${Math.round(r.seconds / 3600)} h`, 'Time played')),
    byMode(c.split, [0, 1, 5, 2, 4]),
    h('p', { class: 'fine' }, `Best match: ${c.best.kills} kills, ${thousands(c.best.damage)} damage, best streak ${c.best.streak}.`))
}
function guns(_: App, c: Profile) {
  const all = c.guns.filter(g => GUN_NAMES[g.gun] && g.shots), most = Math.max(1, ...all.map(g => g.kills))
  return all.length ? h('table', { class: 'list' }, h('tr', {}, ...['Gun', '', 'Kills', 'Accuracy', 'Headshot kills'].map(x => h('th', {}, x))), ...all.map(g => h('tr', {}, h('td', {}, h('div', { class: 'of' }, gunSide(g.gun), GUN_NAMES[g.gun])), h('td', { class: 'long' }, h('s', { class: 'meter', style: `--at:${(100 * g.kills) / most}%` }, h('i'))), h('td', {}, thousands(g.kills)), h('td', {}, share(g.hits, g.shots)), h('td', {}, share(g.heads, g.kills)))) ) : empty('No shots yet', 'Kills, accuracy and headshots with each gun show up here after your next match.')
}
/** Other people's pages, for as long as this one is open. */
const known = new Map<string, Profile>()
export function career(app: App): Page {
  const name = app.person, mine = !name, me = app.me, c = mine ? app.career : known.get(name) ?? null, at = app.tab.career ?? 0
  const head = top(app, mine ? 'Career' : name, '', !mine && me && name !== me.name && app.mates.bond(name), !mine && me && name !== me.name && h('button', { type: 'button', class: 'plain', key: 'block', onclick: () => app.mates.block(name) }, 'Block'), mine && me && h('button', { type: 'button', class: 'plain', key: 'theater', onclick: () => app.show('theater') }, 'Theater'), mine && me && h('button', { type: 'button', class: 'plain', key: 'account', onclick: () => app.show('account') }, me.safe ? 'Account' : 'Account: get a recovery code'))
  if (mine && !me) return { shot: 'side', body: [head, h('div', { class: 'career-page alone' }, needsAccount(app, 'You are playing as a guest. With an account every match counts toward your record.')), bar(app)] }
  if (!c) {
    const box = h('div', { class: 'career-page alone' }); if (!mine) void api<Profile>(`player?name=${encodeURIComponent(name)}`).then(p => { known.set(name, p); if (app.at === 'career' && app.person === name) app.fresh(true) }, (e: Error) => box.replaceChildren(empty('Player not found', e.message, button('Back', () => app.back(), 'first'))))
    return { shot: 'side', body: [head, box, bar(app)] }
  }
  const best = [...c.ratings].sort((a, b) => (b.sr ?? -1) - (a.sr ?? -1)), past = c.ratings.filter(r => r.last).map(r => ({ r, l: r.last! }))
  const hands = { pad: 'controller', mouse: 'mouse' }
  return {
    shot: 'side', gone: () => { if (app.at !== 'career' && app.at !== 'match') known.clear() },
    body: [head, h('div', { class: 'career-page' },
      inTurn(h('aside', {}, playerCard({ name: c.name, look: mine ? app.settings.look : c.look ?? plain(), rating: best[0]?.sr ?? null }),
        h('div', { class: 'stands' }, ...(best.length ? best.map(r => h('div', { style: r.sr === null ? '' : `--c:${rankOf(r.sr).now.color}` }, badge(r.sr, 60), h('b', {}, r.sr === null ? 'In placements' : rankName(r.sr, r.place)), h('em', {}, r.sr === null ? `${r.played} of 5` : thousands(r.sr)), h('span', {}, `${QUEUES[r.queue].name}, ${hands[r.input]}`), h('span', {}, wins(r)))) : [h('p', { class: 'fine' }, 'No ranked matches this season.')])),
        past.length ? h('div', { class: 'trophies' }, h('h4', { class: 'label' }, 'Past seasons'), ...past.map(({ r, l }) => h('div', { title: `${QUEUES[r.queue].name}, ${hands[r.input]}` }, badge(l.sr, 60), h('span', {}, `Season ${l.season}, ${QUEUES[r.queue].name}`), h('b', {}, rankName(l.sr, l.place))))) : null,
        h('p', { class: 'fine' }, `Playing since ${new Date(c.since).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`), mine ? button('Edit player card', () => { app.tab.locker = 2; app.show('locker') }) : null)),
      h('section', {}, tabs(['Matches', 'Stats', 'Guns'], at, i => { app.tab.career = i; app.fresh() }), h('div', { class: 'scroll up' }, [matches, numbers, guns][at](app, c)))), bar(app, [turns(app)])],
  }
}
