/** Our friends and the people we have been in a party or private match with: who is here now, who asks us along, who asks to be a friend, and what the party says. One press instead of a code. */
import type { App } from '../app.ts'
import { LINE, type Circle, type Friend, type LobbyState, type Mate, type Said, type ToClient } from '../../shared/net.ts'
import { button, h, write } from './kit.ts'

const BUSY: Partial<Record<Mate['at'], string>> = { match: 'In a match', queue: 'Searching' }
/** How many are shown, how long "Invited" stands beside a name, how long an invitation is there to be answered, and how often we ask who is here, in ms. */
const SHOWN = 4, SENT = 20e3, OPEN = 90e3, LOOK = 5e3
/** How many lines of the chat are kept, and how long after we came in ourselves nobody is announced: with us come all the others, when the server was started again. */
const LINES = 60, SETTLED = 20e3
const NOBODY: Circle = { friends: [], asks: [], asked: [], blocked: [] }
/** What we are to somebody. */
export type Tie = 'friend' | 'asks' | 'asked' | 'blocked' | 'none'
const DOES: Record<Tie, string> = { friend: 'Friends', asks: 'Accept', asked: 'Requested', blocked: 'Unblock', none: 'Add friend' }

export class Mates {
  private list: Mate[] = []; private call: Extract<ToClient, { t: 'invited' }> | null = null
  private sent = new Map<string, number>()
  circle = NOBODY
  /** What our party has said, oldest first, and where that stands on the page that is up. */
  private lines: Said[] = []; private box: HTMLElement | null = null
  /** Buttons that say what we are to somebody, wherever they stand: they change in place, because not every page can be drawn again for that. */
  private ties = new Map<HTMLElement, string>(); private count: HTMLElement | null = null
  private in = 0
  /** Until when the invitation stands, on our own clock. */
  private until = 0
  constructor(private app: App) { setInterval(() => { this.ask(); if (this.call && performance.now() > this.until) { this.call = null; this.show() } }, LOOK) }
  /** Whether somebody waits for our answer. */
  get called() { return !!this.call }
  private get seen() { return this.app.at === 'home' || this.app.at === 'lobby' || this.app.at === 'friends' }
  /** `now` asks wherever we are, and not only on the pages that show it all. */
  ask(now = false) { if (this.app.me && (now || (this.seen && !document.hidden)) && this.app.net.state === 'open') this.app.net.say({ t: 'mates' }) }
  /** We are here, on a new line. */
  arrived() { this.in = performance.now(); this.ask(true) }
  told({ mates: list, circle }: Omit<Extract<ToClient, { t: 'mates' }>, 't'>) {
    // Whoever has just been invited can be asked again after a while, which nobody tells us.
    const old = [...this.sent].filter(([, at]) => performance.now() - at > SENT); for (const [name] of old) this.sent.delete(name)
    if (!old.length && JSON.stringify([list, circle]) === JSON.stringify([this.list, this.circle])) return
    this.list = list; this.circle = circle; this.paint(); this.show()
  }
  invited(m: Extract<ToClient, { t: 'invited' }>) {
    this.call = m; this.until = performance.now() + OPEN; this.app.sound.play('open'); this.show()
    this.app.toast(`${m.by} invites you to a ${m.room ? 'private match' : 'party'}.${this.seen ? '' : ' Join under Play.'}`)
  }
  /** We hear of our lobby. If it is the one we were asked into, that is settled. Who has gone is always said: nobody looks for a match one short without knowing. */
  moved(was: LobbyState | null, now: LobbyState) {
    const [had, has] = [was, now].map(l => l?.people.filter(p => !p.bot) ?? [])
    if (this.call?.code === now.code) this.call = null
    // In another party nobody has heard what was said in the last one.
    if (!was || (was.code !== now.code && !has.some(p => p.id !== now.you && had.some(o => o.id === p.id)))) this.lines = []
    // Whoever is sent away leaves the others with a new code: nobody has come, and it is not our own doing.
    if (!was || (was.code !== now.code && (now.host || has.length < 2 || has.some(p => !had.some(o => o.id === p.id))))) return
    // A server that was started again counts its people anew, and a guest may take another name.
    const only = (a: LobbyState['people'], b: LobbyState['people']) => a.filter(p => !b.some(o => o.id === p.id || o.name === p.name)), gone = only(had, has), come = only(has, had), say = (who: LobbyState['people'], what: string) => { if (who.length) this.app.toast(`${who.map(p => p.name).join(' and ')} ${what} your ${now.room ? 'private match' : 'party'}.${what === 'left' && now.host && !was.host ? ' You lead it now.' : ''}`) }
    say(gone, 'left'); if (!this.seen) say(come, 'joined')
  }
  forget() { this.list = []; this.circle = NOBODY; this.call = null; this.lines = []; this.sent.clear(); this.paint() }
  /** Goes along with whoever asked us. False when nobody has. */
  join() { const c = this.call; if (!c) return false; this.call = null; this.app.join(c.code); return true }
  /** Whoever asked need not wait for us. */
  private later() { const c = this.call; if (!c) return; this.call = null; this.app.net.say({ t: 'decline', name: c.by }); this.show() }
  /** Neither of us is shown to the other any more, until we are in a lobby together again. */
  private part() { const c = this.call; if (!c) return; this.call = null; this.app.net.say({ t: 'part', name: c.by }); this.app.toast(`${c.by} cannot invite you any more.`); this.show() }
  private show() { if (this.seen) this.app.fresh() }
  invite(name: string) { this.sent.set(name, performance.now()); this.app.net.say({ t: 'invite', name }); this.show() }

  /** Whether we have just asked them along. */
  waits(name: string) { return this.sent.has(name) }

  // ---- Friends ----
  /** Something about a friend that we have not asked for. Nobody is told in the middle of a match: it stands under Friends afterwards. */
  heard(m: Extract<ToClient, { t: 'friend' }>) {
    const { app } = this; this.ask(true); if (app.inMatch && !app.at) return
    if (m.what === 'here') { if (performance.now() - this.in > SETTLED) app.toast(`${m.name} is online.`); return }
    app.sound.play('open'); app.toast(m.what === 'yes' ? `${m.name} is your friend now.` : `${m.name} wants to be your friend.${app.at === 'friends' ? '' : ' Answer under Friends.'}`)
  }
  tie(name: string): Tie { const { friends, asks, asked, blocked } = this.circle, has = (l: { name: string }[]) => l.some(f => f.name === name); return has(blocked) ? 'blocked' : has(friends) ? 'friend' : has(asks) ? 'asks' : has(asked) ? 'asked' : 'none' }
  /** A button that says what somebody is to us, and does what comes next. */
  bond(name: string, cls = '') {
    const b = h('button', { type: 'button', class: `btn ${cls}`, key: `bond:${name}`, onclick: () => { const t = this.tie(name); if (t !== 'friend' && t !== 'asked') this.app.net.say({ t: 'friend', name, what: t === 'blocked' ? 'unblock' : 'add' }) } }, h('b'))
    // Those of pages long gone go first.
    this.ties.set(b, name); this.say(b, name); if (this.ties.size > 300) this.ties.delete(this.ties.keys().next().value!); return b
  }
  private say(b: HTMLElement, name: string) { const t = this.tie(name); write(b.firstElementChild as HTMLElement, DOES[t]); b.classList.toggle('done', t === 'friend' || t === 'asked'); b.ariaLabel = `${DOES[t]}: ${name}` }
  drop(name: string) { this.app.net.say({ t: 'friend', name, what: 'drop' }) }
  /** Nobody is blocked by a slip of the finger: with that a friendship is over, too. */
  block(name: string) { if (!this.app.unsure(`Press again to block ${name}.`)) this.app.net.say({ t: 'friend', name, what: 'block' }) }
  /** Beside the name of the page, in the line at the top: how many of them are here, or how many wait for an answer. */
  sign() { this.count = h('em', { class: 'count' }); this.paint(); return this.count }
  private paint() {
    for (const [b, name] of this.ties) this.say(b, name)
    const c = this.count, { asks, friends } = this.circle, n = asks.length || friends.filter(f => f.at !== 'away').length; if (!c) return
    write(c, n ? `${n}` : ''); c.hidden = !n; c.classList.toggle('new', !!asks.length); c.title = asks.length ? 'Friend requests' : 'Friends online'
  }

  // ---- What the party says ----
  said({ by, text }: Said) {
    this.lines.push({ by, text }); if (this.lines.length > LINES) this.lines.shift(); const { app, box } = this
    if (box?.isConnected) { box.append(this.line({ by, text })); while (box.children.length > LINES) box.firstElementChild!.remove(); box.scrollTop = 1e6; if (by !== app.name) app.sound.play('hover') }
    else if (!app.inMatch || app.at) { app.sound.play('hover'); app.toast(`${by}: ${text}`) }
  }
  private line({ by, text }: Said) { return h('p', { class: by === this.app.name ? 'me' : '' }, h('b', {}, by), text) }
  /** Null as long as there is nobody to talk to. */
  chat() {
    const { app } = this, l = app.lobby; if (!l || app.folk.length < 2) return null
    const input = h('input', { type: 'text', key: 'chat', label: 'Message to your party', maxLength: LINE, placeholder: l.room ? 'Say something to the lobby' : 'Say something to your party', autocomplete: 'off' }), box = (this.box = h('div', { class: 'said' }, ...this.lines.map(x => this.line(x))))
    requestAnimationFrame(() => { box.scrollTop = 1e6 })
    return h('form', { class: 'chat', onsubmit: e => { e.preventDefault(); const text = input.value.trim(); if (text) app.net.say({ t: 'chat', text }); input.value = '' } }, box, input, h('button', { type: 'submit', class: 'btn', key: 'send' }, h('b', {}, 'Send')))
  }

  // ---- Who is here ----
  /** `room` is whether anybody else fits in where we are. */
  row(room: boolean): HTMLElement | null {
    const { call: c, app } = this
    if (c) return h('div', { class: 'mates' }, h('b', {}, `${c.by} invites you`), button('Join', () => this.join(), 'big'), button('Not now', () => this.later()), this.tie(c.by) === 'friend' ? null : button('Don\'t ask again', () => this.part()))
    // Whoever is with us already is not asked again.
    const with_ = app.folk, here = this.circle.friends.filter((f): f is Friend & Mate => f.at !== 'away' && !with_.some(p => p.name === f.name)), all: (Mate & { open?: boolean })[] = [...here, ...this.list]
    if (!room || !all.length || app.queue || app.led) return null
    // Those who can come first.
    // Whoever has a party already asks the others into it.
    const goes = (m: typeof all[number]) => !!m.open && (with_.length < 2 || !!BUSY[m.at]), off = (m: typeof all[number]) => +(!!BUSY[m.at] && !goes(m)), list = all.sort((a, b) => off(a) - off(b)).slice(0, SHOWN)
    return h('div', { class: 'mates' }, h('span', { class: 'label' }, here.length ? 'Online' : 'Played with'), ...list.map(m => {
      if (goes(m)) return h('button', { type: 'button', class: 'btn', key: `mate:${m.name}`, label: `Join ${m.name}`, onclick: () => app.follow(m.name) }, h('b', {}, m.name), h('span', {}, 'Join'))
      const why = this.sent.has(m.name) ? 'Invited' : BUSY[m.at]
      return h('button', { type: 'button', class: 'btn', key: `mate:${m.name}`, label: why ? `${m.name}, ${why}` : `Invite ${m.name}`, disabled: !!why, onclick: () => this.invite(m.name) }, h('b', {}, m.name), h('span', {}, why ?? 'Invite'))
    }))
  }
}
