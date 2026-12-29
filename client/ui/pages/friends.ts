/** Friends: where they are and one press to go there, who asks to be one, whom we have played with, and somebody looked up by name. Beside it our party and what it says. */
import type { App } from '../../app.ts'
import { mapOf, MODES, QUEUES } from '../../../shared/modes.ts'
import type { Face, Friend, Recent } from '../../../shared/net.ts'
import { api } from '../api.ts'
import { patch } from '../card.ts'
import { button, empty, h, later, tabs, toggle, write } from '../kit.ts'
import { badge } from '../ranks.ts'
import { needsAccount } from './account.ts'
import { ago, KINDS } from './career.ts'
import { bar, top, turns, type Hint, type Page } from './page.ts'

/** What was looked up, what came of it, and which of the questions is the last one: an answer that is late is for nobody. */
const search = { text: '', found: null as Face[] | null, error: '', n: 0 }
/** Whom we have played with, and when that was asked: it is asked again whenever somebody opens the page. */
const lately = { of: '', rows: null as Recent[] | null, error: '', at: -1e9 }
const STALE = 15e3
/** For whom the page shows what else one can do. */
let more = ''

const played = (r: { mode?: number; map?: string }) => `${MODES[r.mode ?? 0]?.name ?? ''} on ${mapOf(r.map ?? '')?.name ?? r.map}`
/** What a friend is doing, in words. */
export function doing(f: Friend): string {
  if (f.at === 'away') return f.seen ? `Last online ${ago(f.seen)}` : 'Offline'
  if (f.at === 'match') return f.map ? `${KINDS[f.kind ?? 'casual']}: ${played(f)}` : 'About to play'
  if (f.at === 'queue') return `Searching ranked ${f.queue ? QUEUES[f.queue].name : ''}`.trim()
  return f.room ? `In a private match lobby${f.many ? ` with ${f.many - 1} ${f.many > 2 ? 'others' : 'other'}` : ''}` : f.at === 'party' ? `In a party of ${f.many}` : 'Online'
}
const before = (r: Recent) => (r.kind === 'lobby' ? `Shared a lobby ${ago(r.at)}` : `${KINDS[r.kind]}: ${played(r)}, ${r.ours ? 'with you' : 'against you'}, ${ago(r.at)}${r.times > 1 ? `. ${r.times} matches` : ''}`)

export function friends(app: App): Page {
  const { me, mates, lobby: l } = app, at = app.tab.friends ?? 0, head = top(app, 'Friends')
  if (!me) return { shot: 'side', body: [head, h('div', { class: 'career-page alone' }, needsAccount(app, 'With an account you can add friends by their name, see where they are, and join them with one press.')), bar(app)] }
  const { circle } = mates, others = (l?.people ?? []).filter(p => p.id !== l!.you), full = !!l && !l.room && l.people.length > 3
  /** One person: who they are, what there is to say about them, and what one can do. */
  const pal = (f: Face, line: string, acts: (HTMLElement | null | false)[], cls = '') => h('div', { class: `pal ${cls}` }, patch(f.patch, 80),
    h('button', { type: 'button', class: 'who', key: `pal:${f.name}`, label: `${f.name}. ${line}`, onclick: () => app.openPerson(f.name) }, h('b', {}, f.tag && h('em', {}, f.tag), f.name), line && h('span', {}, line)), badge(f.sr, 48), h('div', { class: 'do' }, ...acts))
  const act = (name: string, who: string, go: () => void, cls = '') => { const b = button(name, go, cls); b.dataset.key = `${name}:${who}`; b.ariaLabel = `${name} ${who}`; return b }
  /** What is done rarely stands behind one more press. */
  const rest = (name: string, ...own: HTMLElement[]) => more === name
    ? [...own, act('Block', name, () => mates.block(name)), act('Close', name, () => { more = ''; app.fresh() })]
    : [act('More', name, () => { more = name; app.fresh() })]

  const friend = (f: Friend) => {
    const free = f.at === 'free' || f.at === 'party', with_ = others.some(p => p.name === f.name), asks = free && !with_ && !app.inMatch && !app.queue && !app.led && !full
    const own = more === f.name ? [] : [f.open && !app.inMatch && !app.queue ? act('Join', f.name, () => app.follow(f.name), 'big') : null, asks ? (mates.waits(f.name) ? act('Invited', f.name, () => {}, 'done') : act('Invite', f.name, () => mates.invite(f.name))) : null]
    return pal(f, with_ ? 'With you' : doing(f), [...own, ...rest(f.name, act('Remove friend', f.name, () => { more = ''; mates.drop(f.name) }))], `is-${f.at}`)
  }
  const group = (name: string, list: HTMLElement[]) => (list.length ? [h('h4', { class: 'label' }, name), ...list] : [])
  const RANK = { free: 0, party: 0, match: 1, queue: 1, away: 2 }
  const all = () => {
    const here = circle.friends.filter(f => f.at !== 'away').sort((a, b) => +!!b.open - +!!a.open || RANK[a.at] - RANK[b.at]), away = circle.friends.filter(f => f.at === 'away').sort((a, b) => (b.seen ?? 0) - (a.seen ?? 0))
    if (!circle.friends.length) return [empty('No friends yet', 'Look somebody up by name, or add the people you have just played with.', button('Recent players', () => { app.tab.friends = 2; app.fresh() }, 'big first'))]
    return [...group('Online', here.map(friend)), ...group('Offline', away.map(friend))]
  }
  const requests = () => {
    const { asks, asked } = circle; if (!asks.length && !asked.length) return [empty('No requests', 'Whoever wants to be your friend shows up here, and so does everybody you have asked.')]
    return [...group('Want to be your friend', asks.map(f => pal(f, '', [mates.bond(f.name, 'big'), act('Decline', f.name, () => mates.drop(f.name)), ...rest(f.name)]))), ...group('Waiting for an answer', asked.map(f => pal(f, 'Not answered yet', [act('Withdraw', f.name, () => mates.drop(f.name))])))]
  }
  const recent = () => {
    if (lately.of !== me.name) Object.assign(lately, { of: me.name, rows: null, error: '', at: -1e9 })
    if (performance.now() - lately.at > STALE) {
      lately.at = performance.now(); const done = (x: Partial<typeof lately>) => { if (lately.of !== me.name) return; Object.assign(lately, x); if (app.at === 'friends' && app.tab.friends === 2) app.fresh() }
      void api<Recent[]>('recent').then(rows => done({ rows, error: '' }), (e: Error) => done({ error: e.message }))
    }
    const { rows, error } = lately; if (!rows) return error ? [empty('Not loaded', error, button('Try again', () => { lately.at = -1e9; app.fresh() }, 'first'))] : []
    const list = rows.filter(r => mates.tie(r.name) !== 'blocked')
    return list.length ? list.map(r => pal(r, before(r), [mates.bond(r.name), ...(mates.tie(r.name) === 'friend' ? [] : rest(r.name))])) : [empty('Nobody yet', 'After a match everybody who played it with an account shows up here, from ranked, quick play and private matches.')]
  }
  const blocked = () => circle.blocked.length ? circle.blocked.map(f => pal(f, 'Cannot invite, join or message you', [mates.bond(f.name)])) : [empty('Nobody is blocked', 'Whoever you block cannot send you requests or invitations, join your party, or be heard in its chat.')]

  const nav = tabs(['Friends', 'Requests', 'Recent players', 'Blocked'], at, i => { more = ''; app.tab.friends = i; app.fresh() })
  for (const [i, n] of [circle.friends.length, circle.asks.length].entries()) if (n) nav.children[i].append(h('em', { class: `count ${i ? 'new' : ''}` }, `${n}`))

  // Looking somebody up. The answers come into the page as it stands, so that whoever types goes on typing.
  const out = h('div', { class: 'found-pals' }), fine = h('p', { class: 'fine' })
  const show = () => {
    out.replaceChildren(...(search.found ?? []).map(f => pal(f, '', [mates.bond(f.name)])))
    write(fine, search.error || (search.found && !search.found.length ? `No player has "${search.text}" in their name.` : search.found ? '' : `You are ${me.name}. Nobody else can have that name, so it is all a friend needs to find you.`)); fine.hidden = !fine.textContent
  }
  const look = () => {
    const text = field.value.trim(), n = ++search.n; search.text = text; search.error = ''; if ([...text].length < 2) { search.found = null; return show() }
    void api<Face[]>(`find?name=${encodeURIComponent(text)}`).then(found => { if (n === search.n) search.found = found }, (e: Error) => { if (n === search.n) { search.found = null; search.error = e.message } }).then(() => { if (n !== search.n) return; if (out.isConnected) show(); else if (app.at === 'friends') app.fresh() })
  }
  const field = h('input', { type: 'text', key: 'find', label: 'Find a player by name', maxLength: 16, placeholder: 'Player name', value: search.text, autocomplete: 'off', oninput: () => later('find', look, 250) }); show()
  const finder = h('form', { class: 'panel', onsubmit: e => { e.preventDefault(); look() } }, h('h3', {}, 'Add a friend'), field, fine, out)

  const party = app.inMatch ? null : h('section', { class: 'panel' }, h('h3', {}, l?.room ? 'Private match' : 'Party', l && h('span', {}, `Code ${l.code}`)),
    others.length ? h('p', { class: 'with' }, others.map(p => `${p.name}${p.away ? ' (away)' : p.host ? ' (leader)' : ''}`).join(', ')) : h('p', { class: 'fine' }, 'Nobody is with you yet. Invite a friend, or send somebody the link.'),
    l?.host ? toggle('Friends can join', l.doors, v => app.net.say({ t: 'doors', open: v })) : l ? h('p', { class: 'fine' }, l.doors ? 'Friends of anybody in it can join.' : 'Only with an invitation or the code.') : null,
    h('div', { class: 'pair' }, button('Copy link', () => app.invite()), others.length ? button(l!.room ? 'Leave' : 'Leave party', () => app.part()) : null), mates.chat())
  return {
    shot: 'side',
    body: [head, h('div', { class: 'friends-page' }, h('section', {}, nav, h('div', { class: 'scroll up' }, ...[all, requests, recent, blocked][at]())), h('aside', { class: 'up' }, mates.called ? mates.row(true) : null, finder, party)),
      bar(app, [turns(app), ...(mates.called ? [['Join', 'y', 'KeyJ'] as Hint] : [])])],
    pad: b => b === 'y' && mates.join(), key: code => code === 'KeyJ' && mates.join(),
    back: () => { if (!more) return false; more = ''; app.fresh(); return true },
    gone: () => { if (app.at !== 'friends') { more = ''; search.text = ''; search.found = null; search.error = ''; search.n++; if (app.at !== 'career') lately.at = -1e9 } },
  }
}
