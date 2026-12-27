/** The people we have been in a party or private match with who are here now, and whoever of them asks us along: one press instead of a code. */
import type { App } from '../app.ts'
import type { LobbyState, Mate, ToClient } from '../../shared/net.ts'
import { button, h } from './kit.ts'

const BUSY: Partial<Record<Mate['at'], string>> = { match: 'In a match', queue: 'Searching' }
/** How many are shown, how long "Invited" stands beside a name, how long an invitation is there to be answered, and how often we ask who is here, in ms. */
const SHOWN = 4, SENT = 20e3, OPEN = 90e3, LOOK = 5e3

export class Mates {
  private list: Mate[] = []; private call: Extract<ToClient, { t: 'invited' }> | null = null
  private sent = new Map<string, number>()
  /** Until when the invitation stands, on our own clock. */
  private until = 0
  constructor(private app: App) { setInterval(() => { this.ask(); if (this.call && performance.now() > this.until) { this.call = null; this.show() } }, LOOK) }
  /** Whether somebody waits for our answer. */
  get called() { return !!this.call }
  private get seen() { return this.app.at === 'home' || this.app.at === 'lobby' }
  ask() { if (this.app.me && this.seen && !document.hidden && this.app.net.state === 'open') this.app.net.say({ t: 'mates' }) }
  told(list: Mate[]) {
    // Whoever has just been invited can be asked again after a while, which nobody tells us.
    const old = [...this.sent].filter(([, at]) => performance.now() - at > SENT); for (const [name] of old) this.sent.delete(name)
    if (!old.length && JSON.stringify(list) === JSON.stringify(this.list)) return
    this.list = list; this.show()
  }
  invited(m: Extract<ToClient, { t: 'invited' }>) {
    this.call = m; this.until = performance.now() + OPEN; this.app.sound.play('open'); this.show()
    this.app.toast(`${m.by} invites you to a ${m.room ? 'private match' : 'party'}.${this.seen ? '' : ' Join under Play.'}`)
  }
  /** We hear of our lobby. If it is the one we were asked into, that is settled. Who has gone is always said: nobody looks for a match one short without knowing. */
  moved(was: LobbyState | null, now: LobbyState) {
    if (this.call?.code === now.code) this.call = null
    // Whoever is sent away leaves the others with a new code: nobody has come, and it is not our own doing.
    if (!was || (was.code !== now.code && (now.host || now.people.length < 2 || now.people.some(p => !was.people.some(o => o.id === p.id))))) return
    // A server that was started again counts its people anew, and a guest may take another name.
    const only = (a: LobbyState['people'], b: LobbyState['people']) => a.filter(p => !b.some(o => o.id === p.id || o.name === p.name)), gone = only(was.people, now.people), come = only(now.people, was.people), say = (who: LobbyState['people'], what: string) => { if (who.length) this.app.toast(`${who.map(p => p.name).join(' and ')} ${what} your ${now.room ? 'private match' : 'party'}.${what === 'left' && now.host && !was.host ? ' You lead it now.' : ''}`) }
    say(gone, 'left'); if (!this.seen) say(come, 'joined')
  }
  forget() { this.list = []; this.call = null; this.sent.clear() }
  /** Goes along with whoever asked us. False when nobody has. */
  join() { const c = this.call; if (!c) return false; this.call = null; this.app.join(c.code); return true }
  /** Neither of us is shown to the other any more, until we are in a lobby together again. */
  private part() { const c = this.call; if (!c) return; this.call = null; this.app.net.say({ t: 'part', name: c.by }); this.app.toast(`${c.by} cannot invite you any more.`); this.show() }
  private show() { if (this.seen) this.app.fresh() }
  private invite(name: string) { this.sent.set(name, performance.now()); this.app.net.say({ t: 'invite', name }); this.show() }

  /** `room` is whether anybody else fits in where we are. */
  row(room: boolean): HTMLElement | null {
    const { call: c, app } = this
    if (c) return h('div', { class: 'mates' }, h('b', {}, `${c.by} invites you`), button('Join', () => this.join(), 'big'), button('Don\'t ask again', () => this.part()))
    if (!room || !this.list.length || app.queue || app.led) return null
    // Those who can come first.
    const list = [...this.list].sort((a, b) => +!!BUSY[a.at] - +!!BUSY[b.at]).slice(0, SHOWN)
    return h('div', { class: 'mates' }, h('span', { class: 'label' }, 'Played with'), ...list.map(m => {
      const why = this.sent.has(m.name) ? 'Invited' : BUSY[m.at]
      return h('button', { type: 'button', class: 'btn', key: `mate:${m.name}`, label: why ? `${m.name}, ${why}` : `Invite ${m.name}`, disabled: !!why, onclick: () => this.invite(m.name) }, h('b', {}, m.name), h('span', {}, why ?? 'Invite'))
    }))
  }
}
