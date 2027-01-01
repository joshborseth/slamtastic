/** A private match: who is on which side and who watches, what will be played, and the code to send. */
import type { App } from '../../app.ts'
import { GUN_NAMES } from '../../../shared/arsenal.ts'
import { allowed, inHand, leavable, leftOut } from '../../../shared/classes.ts'
import { BOTS, hourName, hoursOf, inRounds, isLeague, LEAGUE, lengthOf, mapOf, modeAt, MODES, ORDER, PLAY_MAPS, PLAY_MODES, SERIES, TEAMS, TEAM_NAME, teamsOf, WATCH } from '../../../shared/modes.ts'
import { type From, roomOn, type Setup, type ToServer } from '../../../shared/net.ts'
import { sides } from '../../settings.ts'
import { crest } from '../emblems.ts'
import { button, choice, h, later, slider, toggle, write } from '../kit.ts'
import { man } from '../lineup.ts'
import { plan, planOf } from '../series.ts'
import { bar, top, type Page } from './page.ts'

/** How far a match can go, by mode. */
const SPAN: Record<number, { min: number; max: number; step: number }> = { 0: { min: 25, max: 400, step: 25 }, 1: { min: 1, max: 12, step: 1 }, 2: { min: 1, max: 40, step: 1 }, 4: { min: 5, max: 100, step: 5 }, 5: { min: 1, max: 6, step: 1 } }
const clock = (s: number) => `${Math.floor(s / 60)}:${`${s % 60}`.padStart(2, '0')}`, NOTHING: From = { wins: [0, 0], score: [0, 0], clock: 0 }

export function lobby(app: App): Page {
  const l = app.lobby
  if (!l) return { body: [] }
  const s = l.setup, teams = teamsOf(s.names), mode = MODES[s.mode], me = l.people.find(p => p.id === l.you), mine = me?.team ?? 0, players = l.people.filter(p => p.team < 2), rounds = !MODES[s.mode].minutes
  const set = (x: Partial<Setup>) => app.net.say({ t: 'setup', setup: x }), side = (team: number) => app.net.say({ t: 'side', team }), 
    // A bot makes room for everybody but another bot.
    room = (team: number, bot = false) => l.people.filter(p => p.team === team && (bot || !p.bot)).length < roomOn(team, s.watch), full = players.length > 7
  const pick = (id: number) => { app.tab.man = id; app.fresh() }, places = [teams[0].name, teams[1].name, 'Caster', 'Coach', 'Coach']

  // The host presses somebody and says where they go. Nobody else can.
  const act = (name: string, m: ToServer, cls = '') => button(name, () => { app.tab.man = -1; app.net.say(m) }, cls)
  const plate = (p: typeof l.people[number]) => l.host && app.tab.man === p.id
    ? h('div', { class: 'man acts' }, ...(p.bot ? places.slice(0, 2) : places).map((name, t) => t === p.team || (t > 2 && t - 3 !== p.team) ? null : act(name, { t: 'move', id: p.id, team: t }, room(t, p.bot) ? '' : 'done')), captains && p.team < 2 && !p.captain && !p.bot ? act('Captain', { t: 'captain', id: p.id }) : null, p.id === l.you ? null : act(p.bot ? 'Remove' : 'Kick', { t: 'kick', id: p.id }), button('Close', () => pick(-1), 'first'))
    : man({ name: p.name, look: p.look, gun: p.gun, me: p.id === l.you, away: p.away, note: p.bot ? BOTS[s.bots] : [p.host && 'host', captains && p.captain && 'captain', p.pad ? 'controller' : captains && p.captain && p.host ? 'mouse' : 'mouse and keyboard'].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()), ready: s.check && !p.bot && (p.ready || (p.host && l.check > 0)) }, l.host ? () => pick(p.id) : p.bot && p.team !== mine && !room(p.team, true) ? () => side(p.team) : undefined)
  /** The host may give each side the name of the team that plays there. */
  const named: HTMLInputElement[] = !l.host ? [] : [0, 1].map(t => h('input', { type: 'text', value: s.names[t], placeholder: TEAMS[t].name, maxLength: TEAM_NAME, autocapitalize: 'words', autocomplete: 'off', key: `name${t}`, label: `Name of ${TEAMS[t].name}`, title: 'Press to change the name', oninput: () => later('names', () => set({ names: [named[0].value, named[1].value] })) }))
  const team = (t: number) => {
    const list = l.people.filter(p => p.team === t), join = () => h('button', { type: 'button', class: 'seat', key: `side${t}`, onclick: () => side(t) }, `Join ${teams[t].name}`), bot = (i: number) => h('button', { type: 'button', class: 'seat', key: `bot${t}:${i}`, onclick: () => app.net.say({ t: 'bot', team: t }) }, 'Add bot')
    return h('section', { class: `lineup ${t ? 'theirs' : 'ours'}` }, h('h3', {}, crest(t, 96, sides()[t]), named[t] ?? h('span', {}, teams[t].name)), ...list.map(plate),
      ...Array.from({ length: 4 - list.length }, (_, i) => i || t === mine ? (l.host ? bot(i) : h('div', { class: 'seat' }, 'Open')) : l.host ? h('div', { class: 'two' }, join(), bot(i)) : join()), coach(t))
  }
  /** Under each side its coach, or the seat for one. */
  const coach = (t: number) => {
    const p = l.people.find(p => p.team === 3 + t); if (p) return l.host && app.tab.man === p.id ? plate(p) : h(l.host ? 'button' : 'div', { class: `seat coach ${p.id === l.you ? 'me' : ''}`, ...(l.host && { type: 'button', key: `man:${p.name}`, onclick: () => pick(p.id) }) }, h('span', {}, 'Coach'), h('b', {}, p.name))
    return h('button', { type: 'button', class: 'seat coach', key: `coach${t}`, title: 'A coach sees what this team sees, live, and nothing of the other one.', onclick: () => side(3 + t) }, h('span', {}, `Coach ${teams[t].name}`))
  }
  const watchers = l.people.filter(p => p.team === 2), without = leftOut(s.pro, s.out), own = inHand(app.settings.load).gun, given = inHand(allowed(app.settings.load, s.pro, s.out)).gun
  // What everybody has to know about this match, and what it makes of their own class.
  const line = () => [s.best > 1 && `Best of ${s.best}${over ? `, ${teams[champion].name} won` : s.veto && !series ? ', captains veto maps' : ''}`, without.length && `Restricted: ${without.join(', ')}`, mine < 2 && given !== own && `You get the ${GUN_NAMES[given]} instead of the ${GUN_NAMES[own]}`, mine > 2 && `You coach ${teams[mine - 3].name}: you see what they see, live`, !l.host && mine < 2 && !room(1 - mine, true) && l.people.some(p => p.bot && p.team !== mine) && `Press a bot of ${teams[1 - mine].name} to trade places`].filter(Boolean).join('. ')

  const rows = () => [
    toggle('League rules', isLeague(s), v => set(v ? LEAGUE : { best: 1, veto: false, check: false }), 'Best of five, the captains ban and pick the maps, ranked rules, full length, ready check.'),
    choice('Matches', SERIES.map(n => (n > 1 ? `Best of ${n}` : 'One match')), SERIES.indexOf(s.best), i => set({ best: SERIES[i] })),
    s.best > 1 ? toggle('Captains veto maps', s.veto, v => set({ veto: v }), 'The captains ban and pick the maps in turn. Whoever did not pick a map picks the end to start at.') : null,
    ...(s.veto ? [] : [
      choice(s.best > 1 ? 'First mode' : 'Mode', PLAY_MODES.map(m => MODES[m].name), PLAY_MODES.indexOf(s.mode), i => set({ mode: PLAY_MODES[i] })),
      choice(s.best > 1 ? 'First map' : 'Map', PLAY_MAPS.map(m => mapOf(m).name), Math.max(0, (PLAY_MAPS as readonly string[]).indexOf(s.map)), i => set({ map: PLAY_MAPS[i] })),
      s.best > 1 || hoursOf(s.map).length < 2 ? null : choice('Time of day', ['Any', ...hoursOf(s.map).map(hourName)], hoursOf(s.map).indexOf(s.hour) + 1, i => set({ hour: hoursOf(s.map)[i - 1] ?? '' })),
    ]),
    ...(s.veto && !ORDER.includes(s.mode) ? [] : [
      slider(s.best > 1 ? `${mode.name} to` : 'Play to', s.limit, { ...SPAN[s.mode], show: v => `${v} ${v === 1 ? mode.unit.slice(0, -1) : mode.unit}` }, v => later('limit', () => set({ limit: v }))),
      rounds ? null : slider(s.best > 1 ? `${mode.name} time` : 'Time', s.minutes, { min: 2, max: 20, step: 1, show: v => `${v} min` }, v => later('minutes', () => set({ minutes: v }))),
    ]),
    toggle('Ranked rules', s.pro, v => set({ pro: v }), 'Takes out of every class what ranked does not allow.'), toggle('Friendly fire', s.ff, v => set({ ff: v }), 'Shots and grenades hurt your own side too, as in ranked.'), toggle('Ready check', s.check, v => set({ check: v }), 'After Start everybody on a side has 30 seconds to press Ready.'),
    l.host ? choice('Bots', BOTS, s.bots, i => set({ bots: i }), 'How good the bots are. Add them on the open seats of a side. They make room for whoever joins.') : null,
    choice('Casters', WATCH.map(n => (n > 0 ? `${n} s delay` : n ? 'Not allowed' : 'No delay')), WATCH.indexOf(s.watch), i => set({ watch: WATCH[i] }), 'Casters see both teams. With a delay nobody can call out what they see. A coach only sees their own team, and always live.'),
    toggle('Friends can join', l.doors, v => app.net.say({ t: 'doors', open: v }), 'Friends of anybody in this lobby can come in without the code. Switched off, they need it, or an invitation.'),
    l.host ? h('button', { type: 'button', class: 'row more', key: 'out', onclick: () => { app.tab.from = 2; app.fresh() } }, h('span', {}, 'Restricted'), h('em', {}, without.length ? `${without.length}` : 'Nothing')) : null,
    l.host ? h('button', { type: 'button', class: 'row more', key: 'from', onclick: () => { app.tab.from = 1; app.fresh() } }, h('span', {}, 'Resume from a score'), h('em', {}, s.from ? `${s.from.score[0]} : ${s.from.score[1]}` : 'Off')) : null,
  ]
  /** What both teams have agreed to play without. */
  const restricted = () => {
    const out = { ...s.out }
    return [
      ...leavable(s.pro).map(([name, kind, i]) => toggle(name, !((out[kind] >> i) & 1), on => { out[kind] = on ? out[kind] & ~(1 << i) : out[kind] | (1 << i); set({ out }) }, 'Switched off, nobody in this match has it. A gun is replaced by the one nearest to it.')),
      h('div', { class: 'pair' }, button('Done', () => { app.tab.from = 0; app.fresh() }, 'first'), button('Allow all', () => { app.tab.from = 0; set({ out: { guns: 0, lethals: 0, tacs: 0 } }) })),
    ]
  }
  /** A match that broke off somewhere else goes on here: maps won, points, and what was left on the clock. */
  const score = () => {
    const f = s.from ?? NOTHING, put = (x: Partial<From>) => later('from', () => set({ from: { ...(app.lobby?.setup.from ?? NOTHING), ...x } }), 300), two = (all: readonly number[], t: number, v: number): [number, number] => (t ? [all[0], v] : [v, all[1]])
    const now = { wins: [...f.wins] as [number, number], score: [...f.score] as [number, number] }, next = modeAt(s, f.wins[0] + f.wins[1]), { limit, minutes } = lengthOf(s, next)
    return [
      ...(s.best > 1 ? [0, 1].map(t => slider(`${teams[t].name}, matches won`, f.wins[t], { min: 0, max: (s.best - 1) / 2, step: 1 }, v => { now.wins = two(now.wins, t, v); put({ wins: now.wins }) })) : []),
      ...[0, 1].map(t => slider(`${teams[t].name}, ${MODES[next].unit}`, f.score[t], { min: 0, max: limit - 1, step: 1 }, v => { now.score = two(now.score, t, v); put({ score: now.score }) })),
      inRounds(next) ? null : slider('Time left', f.clock || minutes * 60, { min: 5, max: minutes * 60, step: 5, show: clock }, v => put({ clock: v })),
      h('div', { class: 'pair' }, button('Done', () => { app.tab.from = 0; app.fresh() }, 'first'), button('Start from zero', () => { app.tab.from = 0; set({ from: null }) })),
    ]
  }

  const setup = l.host && app.tab.from === 1 ? score() : l.host && app.tab.from === 2 ? restricted() : rows()
  // Whoever has just opened it sets it up first: there is nobody to start with yet.
  if (l.host && l.people.length < 2) setup[0]?.classList.add('first')
  const ready = () => app.net.say({ t: 'ready', on: !me?.ready }), start = (now = false) => { app.full(); app.net.say({ t: 'start', now }) }, swap = () => app.net.say({ t: 'swap' }), left = h('b'), late = players.filter(p => !p.host && !p.ready).map(p => p.name)
  const playing = mine < 2, series = l.series, champion = series ? series.wins.findIndex(n => n * 2 > series.plan.length) : -1, over = champion >= 0, captains = s.veto && s.best > 1 && (!series || over)
  // Once a series is decided there is nothing to come and nothing to resume.
  const legs = series ? (over ? series.plan.slice(0, series.at) : series.plan) : planOf(s), next = series ? series.at : s.from ? s.from.wins[0] + s.from.wins[1] : 0, won = series?.wins ?? s.from?.wins
  const status = l.check ? h('p', { class: 'when' }, left, `Waiting for ${late.length > 3 ? `${late.length} players` : late.join(', ')}`)
    : h('p', { class: 'when' }, s.from && (s.from.score[0] || s.from.score[1]) ? `Resumes at ${s.from.score[0]} : ${s.from.score[1]}${s.from.clock ? ` with ${clock(s.from.clock)} left` : ''}` : !players.length ? 'Nobody has joined a team yet' : l.host ? '' : s.check && playing ? 'Press Ready when you are' : 'Waiting for the host')
  // The host reads here what the row they are on is for.
  const plain = status.textContent, about = (e: Event) => { if (!l.check) write(status, (e.target as HTMLElement).closest<HTMLElement>('.row')?.dataset.tip ?? plain) }
  const rules = h('section', { class: `setup up ${l.host ? '' : 'locked'}` }, ...setup); if (l.host) { rules.addEventListener('focusin', about); rules.addEventListener('focusout', () => { if (!l.check) write(status, plain) }) }
  const acts = l.host ? [full ? l.people.some(p => p.bot) && button('Remove bots', () => app.net.say({ t: 'bots', on: false })) : button('Fill with bots', () => app.net.say({ t: 'bots', on: true })), button('Swap sides', swap), l.check ? button('Start now', () => start(true), 'big') : button(over ? 'New series' : s.from || (series && next) ? 'Resume' : 'Start', () => start(), 'big first')] : s.check && playing ? [button(me?.ready ? 'Not ready' : 'Ready', ready, me?.ready ? 'first' : 'big first')] : []

  return {
    shot: 'side',
    body: [
      top(app, 'Private match', '', h('div', { class: 'code' }, h('span', { class: 'label' }, 'Code'), h('b', {}, l.code)), button('Copy link', () => app.invite()), app.me && button('Invite friends', () => app.show('friends'))), app.mates.row(room(0) || room(1) || room(2)),
      h('div', { class: 'lobby-page' },
        h('div', { class: 'left up' }, team(0)),
        h('div', { class: 'stand up' }, line() ? h('p', { class: 'wins' }, line(), won && (won[0] || won[1]) ? h('b', {}, `${won[0]} : ${won[1]}`) : null) : null, plan(legs, legs.length > 1 && next ? next : -1, teams, i => { const id = series?.games[i]; return id ? () => app.openGame(id) : null }), app.mates.chat()),
        h('div', { class: 'right up' }, team(1)),
        rules,
        h('section', { class: 'foot up' }, h('div', { class: 'watch' }, h('span', { class: 'label' }, 'Casters'), ...watchers.map(p => (l.host && app.tab.man === p.id ? plate(p) : h(l.host ? 'button' : 'span', { class: `seat ${p.id === l.you ? 'me' : ''}`, ...(l.host && { type: 'button', key: `man${p.id}`, onclick: () => pick(p.id) }) }, p.name))),
          mine !== 2 && room(2) ? h('button', { type: 'button', class: 'seat', key: 'watch', onclick: () => side(2) }, 'Join the casters') : null), status, h('div', { class: 'pair' }, l.last ? button('Last match', () => app.openGame(l.last)) : null, ...acts))),
      bar(app, [['Copy link', 'y'], ...(l.host ? [['Swap sides', 'x'] as const] : s.check && playing ? [[me?.ready ? 'Not ready' : 'Ready', 'x'] as const] : [])].map(([a, b]) => [a, b as 'x'])),
    ],
    frame: () => { if (l.check) write(left, `${Math.max(0, Math.ceil((app.checkEnds - performance.now()) / 1000))}`) },
    back: () => { if (!app.tab.from && (app.tab.man ?? -1) < 0) return false; app.tab.from = 0; app.tab.man = -1; app.fresh(); return true },
    pad: b => { if (b === 'y') app.invite(); else if (b === 'x' && l.host) swap(); else if (b === 'x' && s.check && playing) ready(); else return false; return true },
  }
}
