/** After the match: who won, what it did to your rank and why, both sides' numbers, and one button for the next one. */
import type { App } from '../../app.ts'
import { mapOf, modeCols, MODES } from '../../../shared/modes.ts'
import { MEDALS, medalArt, type Medal } from '../../hud/icons.ts'
import { matchOf } from '../api.ts'
import { climb } from '../climb.ts'
import { dueLater } from '../bybit.ts'
import { button, h, write } from '../kit.ts'
import { thousands } from '../ranks.ts'
import { Scores } from '../scores.ts'
import { bar, cut, inTurn, picture, type Page } from './page.ts'

const share = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`
export function results(app: App): Page {
  const g = app.game, e = app.ended
  if (!g || !e) return { body: [] }
  const mine = g.team, won = e.winner > 1 ? 0.5 : e.winner === mine ? 1 : 0, rows = g.table(), me = rows.find(r => r.me), tally = app.tally() ?? [0, 0], story = app.story(), best = rows[0]?.score ? rows[0].seat : -1, ranked = g.kind === 'ranked', cols = modeCols(g.mode)
  // Over the end of a match each half is made in a picture of its own.
  let rank: ReturnType<typeof climb> | null = null
  const yours = dueLater(h('section', { class: 'yours in' }), box => {
    if (e.result) rank = climb(app, e.result, won)
    const n = (v: string | number, what: string) => h('div', {}, h('b', {}, `${v}`), h('span', {}, what))
    const sums = me ? [n(`${me.kills} / ${me.deaths} / ${me.assists}`, 'Kills, deaths, assists'), n(thousands(me.score), 'Score'), ...cols.map(c => n(c.value(me.objA, me.objB), c.label)), ...(story?.shots ? [n(share(story.hits, story.shots), 'Accuracy'), n(share(story.heads, story.hits), 'Hits to the head'), n(story.streak, 'Best killstreak'), n(`${Math.round(story.longest)} m`, 'Longest kill')] : [])] : []
    // The rarest thing one did is the best play. The rest stands beside it in small.
    const ids = Object.keys(MEDALS) as Medal[], medals = [...(story?.medals ?? [])].flatMap(([name, k]) => { const id = ids.find(x => MEDALS[x][0] === name); return id ? [{ id, k }] : [] }).sort((a, b) => MEDALS[b.id][2] - MEDALS[a.id][2] || b.k - a.k).slice(0, 7)
    const art = (id: Medal) => { const m = h('i'); m.innerHTML = medalArt(id); return m }
    const plays = medals.length ? h('div', { class: 'plays' }, h('div', { class: 'top' }, art(medals[0].id), h('div', {}, h('span', { class: 'label' }, 'Best play'), h('b', {}, MEDALS[medals[0].id][0]))), ...medals.slice(1).map(({ id, k }) => h('div', { title: MEDALS[id][0] }, art(id), h('span', {}, k > 1 ? `${MEDALS[id][0]} x${k}` : MEDALS[id][0])))) : null
    for (const x of [rank?.root, sums.length ? h('div', { class: 'numbers' }, ...sums) : null, plays]) if (x) box.append(x)
    inTurn(box)
  })
  const all = dueLater(h('section', { class: 'up' }), box => {
    // Who did the most of what counts, of all eight.
    const most = <R extends { name: string; team: number }>(rows: readonly R[], what: string, of: (r: R) => number, say = (r: R) => thousands(of(r))) => { const r = [...rows].sort((a, b) => of(b) - of(a))[0]; return r && of(r) > 0 ? h('div', { class: r.team === mine ? 'ours' : 'theirs' }, h('span', {}, what), h('b', {}, r.name), h('em', {}, say(r))) : null }
    const leaders = rows.length > 2 ? h('div', { class: 'leaders' }, most(rows, 'Most kills', r => r.kills), ...cols.slice(0, 2).map((c, i) => most(rows, c.label === 'Hill' ? 'Most hill time' : `Most ${c.label.toLowerCase()}`, r => (i ? r.objB : r.objA), r => c.value(r.objA, r.objB))), most(rows, 'Most assists', r => r.assists)) : null
    // The server has counted more than the match shows.
    if (leaders && e.game) void matchOf(e.game).then(({ lines }) => leaders.append(...[most(lines, 'Most damage', l => l.damage), g.mode === 1 ? most(lines, 'Most first bloods', l => l.firsts) : null, most(lines, 'Most trades', l => l.trades)].filter(x => x !== null)), () => {})
    // Whoever has an account and is no friend yet is one press away from being one.
    const met = app.me ? g.who.filter(w => !w.guest && w.name !== app.me!.name && app.mates.tie(w.name) !== 'friend') : []
    box.append(new Scores().show(rows.map(x => ({ ...x, best: x.seat === best })), mine, tally, g.mode, g.teams).root); if (leaders) box.append(leaders); if (met.length) box.append(h('div', { class: 'met' }, h('span', { class: 'label' }, 'Played with'), ...met.map(w => h('div', {}, h('b', {}, w.name), app.mates.bond(w.name)))))
  })

  // What comes next, and how long that takes.
  const time = h('b'), say = h('span'), then = e.then, series = e.series, casts = g.me < 0, ready = button('Ready', () => { app.net.say({ t: 'ready' }); ready.classList.add('done') }, 'big first'), lead = app.lobby?.people.find(p => p.host)?.name, party = (app.lobby?.people ?? []).filter(p => p.id !== app.lobby!.you).map(p => p.name).join(', ')
  const go = !ranked ? ready : app.led ? button('Home', () => app.quit(), 'big first') : button('Play again', () => app.again(), 'big first')
  // A caster belongs to no side, so they read which one leads.
  const [ours, others] = series ? [series.wins[mine], series.wins[1 - mine]] : [0, 0], stand = !casts || g.coach || ours === others ? `${ours} to ${others}` : `${g.teams[ours > others ? mine : 1 - mine].name} lead ${Math.max(ours, others)} to ${Math.min(ours, others)}`
  const next = then ? h('div', { class: 'then', style: picture(`map/${then.map}-s`) }, h('span', {}, series ? `Match ${series.at + 1} of ${series.plan.length}, ${stand}` : 'Next'), h('b', {}, `${MODES[then.mode].name}, ${mapOf(then.map).name}`)) : null
  let t = 0
  return {
    late: [[yours], [all]],
    body: [
      h('header', { class: `cap outcome ${won === 1 ? '' : won ? 'even' : 'bad'}` }, h('h2', {}, cut(won === 0.5 ? 'Draw' : casts && !g.coach ? `${g.teams[e.winner].name} won` : won ? 'Victory' : 'Defeat')), h('p', { class: 'tally' }, h('b', {}, `${tally[mine]}`), h('b', {}, `${tally[1 - mine]}`)), h('div', { class: 'aside' }, series && !then ? h('p', { class: 'whole' }, 'Series', h('b', {}, `${ours} : ${others}`)) : null, h('p', {}, `${ranked ? 'Ranked ' : ''}${MODES[g.mode].name}, ${g.map.name}`), e.result && e.result.input !== app.input.using ? h('p', {}, `Counts for your ${e.result.input === 'pad' ? 'controller' : 'mouse'} rank`) : null, e.game ? button('Details', () => app.openGame(e.game)) : null)),
      h('div', { class: 'results-page' }, yours, all),
      h('div', { class: 'next up' }, next, h('p', { class: 'when' }, time, say), h('div', { class: 'pair' }, ranked && app.led ? null : button(ranked ? 'Home' : 'Leave', () => app.quit()), casts ? null : go), bar(app, [], false)),
    ],
    frame: dt => {
      t += dt; rank?.frame(t)
      const left = Math.max(0, Math.ceil((e.until - performance.now()) / 1000)), [some, of] = e.ready
      write(time, ranked || e.alone ? '' : `${left}`)
      write(say, ranked ? (app.led ? `${lead} starts the next match.` : party && `Still with you: ${party}`) : some ? `${some} of ${of} ready` : g.kind === 'private' && !then ? 'seconds until everybody is back in the lobby' : 'seconds until the next match')
    },
  }
}
