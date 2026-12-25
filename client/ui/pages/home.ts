/** The first thing anybody sees: the name, five big words, and your people waiting in the light. */
import type { App } from '../../app.ts'
import { wordmark } from '../brand.ts'
import { playerCard } from '../card.ts'
import { h } from '../kit.ts'
import { bar, inTurn, type Page } from './page.ts'

export function home(app: App): Page {
  const line = h('p', { class: 'line' }), best = app.best(), count = h('b'), sub = h('span')
  const nav = (name: string, about: string, go: () => void, cls = '') => h('button', { type: 'button', class: `nav ${cls}`, key: name, onclick: go, onfocus: () => { line.textContent = about } }, h('b', {}, name))
  const live = () => { const n = app.net.online; count.textContent = app.net.state === 'open' ? (n > 1 ? `${n} online` : 'You are first in') : ''; sub.textContent = app.net.state === 'open' ? (app.net.playing > 1 ? `${app.net.playing} in a match right now` : 'Start a match and others can drop in') : '' }
  live()
  return {
    shot: 'home',
    body: [
      h('header', { class: 'cap' }, wordmark(), h('div', { class: 'aside' }, h('div', { class: 'mine' },
        h('button', { type: 'button', label: 'Your profile', key: 'me', onclick: () => app.show('career'), onfocus: () => { line.textContent = 'Your record, your rating and the leaderboards.' } }, playerCard({ name: app.name, look: app.settings.look, rating: app.me ? best?.rating ?? null : undefined })),
        !app.me && h('button', { type: 'button', class: 'plain', key: 'login', onclick: () => app.show('account'), onfocus: () => { line.textContent = 'Keep your soldier and your record, and play ranked.' } }, 'Log in or sign up')))),
      h('main', { class: 'home' }, inTurn(h('nav', { 'class': 'menu' },
        nav('Play', 'Drop into a match. Four against four.', () => app.show('play'), 'first'),
        nav('Ranked', app.me ? 'One on one, or four against four. For a rating.' : 'Play for a rating. Needs an account.', () => app.show('ranked')),
        nav('Private', 'Your own match. Send friends a link.', () => app.host()),
        nav('Locker', 'Your classes, your soldier, your card. All of it is yours.', () => app.show('locker')),
        nav('Settings', 'Controller, mouse, picture and sound.', () => app.show('settings')))), line),
      h('div', { class: 'live up' }, count, sub), bar(app, [], false, h('button', { type: 'button', class: 'plain', key: 'credits', onclick: () => app.show('credits'), onfocus: () => { line.textContent = 'Whose models, sounds and letters are in the game.' } }, 'Credits')),
    ],
    frame: () => live(),
  }
}
