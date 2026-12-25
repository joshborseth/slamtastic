/** A private match: who is on which side, what will be played, and the link to send. */
import type { App } from '../../app.ts'
import { hourName, hoursOf, mapOf, MODES, PLAY_MAPS, PLAY_MODES, TEAMS } from '../../../shared/modes.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { playerCard } from '../card.ts'
import { emblem } from '../emblems.ts'
import { button, choice, h, later, slider } from '../kit.ts'
import { bar, picture, top, type Page } from './page.ts'

/** How far a match can go, by mode. */
const SPAN: Record<number, { min: number; max: number; step: number }> = { 0: { min: 25, max: 400, step: 25 }, 1: { min: 1, max: 12, step: 1 }, 2: { min: 1, max: 40, step: 1 }, 4: { min: 5, max: 100, step: 5 } }

export function lobby(app: App): Page {
  const l = app.lobby
  if (!l) return { body: [] }
  const link = `${location.origin}/?join=${l.code}`, set = (x: object) => app.net.say({ t: 'setup', setup: x }), mode = MODES[l.setup.mode], mine = l.people.find(p => p.id === l.you)?.team ?? 0, hours = hoursOf(l.setup.map), seen = l.setup.hour || l.setup.map, map = mapOf(seen)
  const side = (t: 0 | 1) => {
    const list = l.people.filter(p => p.team === t), rest = 4 - list.length
    return h('section', { class: `side-list t${t} up`, style: t ? 'grid-column:3' : '' }, h('h3', {}, emblem(t ? 'redline' : 'vanguard', 96), TEAMS[t].name),
      ...list.map(p => playerCard({ name: p.name, look: p.look, team: t, host: p.host, me: p.id === l.you, note: `${GUN_NAMES[p.gun]}, ${p.pad ? 'controller' : 'mouse'}` })),
      ...Array.from({ length: rest }, (_, i) => i || t === mine ? h('div', { class: 'free' }, 'Open') : h('button', { type: 'button', class: 'free', key: 'side', onclick: () => app.net.say({ t: 'side', team: t }) }, `Join ${TEAMS[t].name}`)))
  }
  const copy = () => void (navigator.clipboard ? navigator.clipboard.writeText(link).then(() => app.toast('Link copied. Send it to your friends.'), () => app.toast(link)) : app.toast(link))
  return {
    shot: 'lobby',
    body: [
      top(app, 'Private match', l.host ? 'Send the link. Start when everyone is in.' : 'The host starts the match.', h('div', { class: 'code' }, h('span', { class: 'label' }, 'Code'), h('b', {}, l.code)), button('Copy link', copy)),
      h('div', { class: 'lobby-page' }, side(0), side(1),
        h('section', { class: `setup up ${l.host ? '' : 'locked'}` }, h('div', { class: 'map', style: picture(`map/${seen}-s`) }, h('b', {}, map.name), h('span', {}, map.place)),
          h('div', { class: 'rows' }, choice('Mode', PLAY_MODES.map(m => MODES[m].name), PLAY_MODES.indexOf(l.setup.mode), i => set({ mode: PLAY_MODES[i] })), choice('Map', PLAY_MAPS.map(m => mapOf(m).name), Math.max(0, (PLAY_MAPS as readonly string[]).indexOf(l.setup.map)), i => set({ map: PLAY_MAPS[i] })),
            choice('Hour', ['Any', ...hours.map(hourName)], hours.indexOf(l.setup.hour) + 1, i => set({ hour: hours[i - 1] ?? '' })),
            slider(`Play to`, l.setup.limit, { ...SPAN[l.setup.mode], show: v => `${v} ${mode.unit}` }, v => later('limit', () => set({ limit: v }))),
            l.setup.mode !== 1 ? slider('Time', l.setup.minutes, { min: 2, max: 20, step: 1, show: v => `${v} min` }, v => later('minutes', () => set({ minutes: v }))) : null),
          h('div', { class: 'do' }, l.host ? button('Start', () => { app.full(); app.net.say({ t: 'start' }) }, 'big first') : h('p', { class: 'fine' }, 'Waiting for the host'), button('Classes', () => { app.tab.locker = 0; app.show('locker') })))),
      bar(app, [['Copy link', 'y']]),
    ],
    pad: b => { if (b !== 'y') return false; copy(); return true },
  }
}
