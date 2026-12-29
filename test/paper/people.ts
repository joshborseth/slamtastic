/** The real pages (client/app.ts, all of its pages and its line) on the real hall, without a picture and in time of their own. What the server says somebody is in, their page has to show. */
import './time.ts'
import { El, Canvas, left } from './document.ts'
import { some } from './chance.ts'
import { asked, type Game } from './stand.ts'
import { expect } from 'bun:test'
import { clear, onFail, pass, time } from './time.ts'
import type { App } from '../../client/app.ts'
import type { Hall } from '../../server/hall.ts'
import type { Person } from '../../server/person.ts'
import type { ToClient, ToServer } from '../../shared/net.ts'
// What reads the clock or the document as it is read in comes after what stands in for them.
const { App: Real } = await import('../../client/app.ts'), { find, leave } = await import('../../server/keep.ts'), { decline, invite, part } = await import('../../server/mates.ts'), { befriend, chat, follow, tellMates } = await import('../../server/friends.ts')
const { Person: Somebody } = await import('../../server/person.ts'), { Store } = await import('../../server/store.ts'), { Core } = await import('../../shared/core.ts'), { PROTOCOL } = await import('../../shared/net.ts')
const { rules } = await import('../stage.ts'), { Hall: Halls } = await import('../../server/hall.ts'), { Waits } = await import('../../server/queue.ts'), L = await import('../../shared/layout.ts')

// ---- What has gone wrong
const wrong = new Map<string, string>()
const say = (what: string, more = '') => { if (!wrong.has(what)) { wrong.set(what, more); if (process.env.TELL) console.log(`${(time() / 1000).toFixed(0)} s: ${what}\n    ${more}`) } }
export const failed = (where: string) => (e: unknown) => { const { message, stack } = e as Error; say(`${where}: ${message ?? e}`, stack?.split('\n').slice(1, 6).join(' ')) }
onFail(failed('a timer')); process.on('unhandledRejection', failed('nobody waited for')); console.error = failed('said to the console')
export const nothing = () => expect([...wrong].map(([what, more]) => `${what} (${more})`)).toEqual([])

// ---- The server: main.ts without its door
const mind = Core.now(rules)
let store = new Store(':memory:'), hall!: Hall, down = false; const lines = new Set<Line>()
const open = () => { hall = new Halls(store, rules); hall.date = () => hall.now; Object.assign(hall, { now: Date.now(), waits: new Waits(Date.now()) }) }
function hear(ws: Line, m: ToServer) {
  let p = ws.person
  if (m.t === 'hello') {
    if (p) return; expect(m.v).toBe(PROTOCOL)
    const { account } = ws, old = (p = ws.person = hall.back(m.key, account) ?? new Somebody(null)).line; p.account = account; p.name = account?.name ?? 'Guest'; p.pad = m.pad
    p.line = ws.wire = { send: x => { if (typeof x === 'string') ws.told(x) }, full: () => false, close: () => ws.close() }; old?.close()
    p.tell({ t: 'welcome', key: p.key, name: p.name, account: !!account }); if (!hall.arrived(p) && m.key) p.tell({ t: 'home', why: hall.elsewhere(p) ? 'You went on in another window.' : undefined })
    return
  }
  if (!p) return
  switch (m.t) {
    case 'me': p.pad = m.pad; return hall.dressed(p)
    case 'quick': return hall.quick(p, m.mode); case 'ranked': return hall.rank(p, m.queue); case 'leave': return hall.leave(p, m.party === true); case 'ban': return hall.ban(p, m.map)
    case 'host': return hall.host(p); case 'room': return hall.room(p, m.on); case 'join': return hall.join(p, m.code); case 'setup': return hall.set(p, m.setup); case 'side': return hall.side(p, m.team)
    case 'start': return hall.start(p, m.now === true); case 'stop': return hall.stop(p); case 'swap': return hall.swap(p); case 'move': return hall.move(p, m.id, m.team); case 'kick': return hall.kick(p, m.id); case 'captain': return hall.captain(p, m.id)
    case 'veto': return hall.veto(p, m.pick, m.at); case 'pause': return hall.pause(p, m.on); case 'back': return hall.comeBack(p); case 'ready': return hall.ready(p, m.on !== false)
    case 'mates': return tellMates(hall, p); case 'friend': return befriend(hall, p, m.name, m.what); case 'follow': return follow(hall, p, m.name); case 'decline': return decline(hall, p, m.name); case 'doors': return hall.doors(p, m.open); case 'chat': return chat(hall, p, m.text); case 'invite': return invite(hall, p, m.name); case 'part': return part(hall, p, m.name)
    case 'ping': return p.tell({ t: 'pong', at: m.at, online: hall.online, modes: hall.modes, queues: hall.queues, soon: hall.soon(p) })
  }
}
/** A line between a page and the server, 20 ms long. */
class Line {
  static CONNECTING = 0; static OPEN = 1
  readyState = 0; bufferedAmount = 0; onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: () => void
  person: Person | null = null; wire: Person['line'] = null; page = asking; account = asking.account
  constructor() { lines.add(this); setTimeout(() => { if (this.readyState) return; if (down || this.page.dead > time()) return this.die(); this.readyState = 1; this.onopen?.() }, 30) }
  send(m: unknown) { if (typeof m === 'string') setTimeout(() => { if (this.readyState === 1 && !down) try { hear(this, JSON.parse(m)) } catch (e) { failed('the server')(e) } }, 20) }
  told(s: string) { setTimeout(() => { if (this.readyState !== 1) return; const m = JSON.parse(s) as ToClient; if (!['pong', 'pings', 'mates'].includes(m.t)) this.page.heard.push(m.t); asking = this.page; try { this.onmessage?.({ data: s }) } catch (e) { failed(`a page at '${m.t}'`)(e) } }, 20) }
  /** Lost, and the server only notices after `later` ms. */
  die(later = 0) {
    if (this.readyState === 3) return; this.readyState = 3; lines.delete(this)
    const { person: p } = this, gone = () => { if (p && p.line === this.wire) hall.dropped(p) }; if (later) setTimeout(gone, later); else gone()
    setTimeout(() => this.onclose?.(), 5)
  }
  close() { this.die() }
}
Object.assign(globalThis, { WebSocket: Line })

// ---- The pages
/** What the tests look at inside a page. */
type Inside = Omit<App, 'game'> & { screen: string; ui: El; load: { up: boolean; hide(): unknown }; searching: { frame(): void }; page: { frame?(dt: number): void }; game: Game | null; coming: 'range' | 'match' | null; late: boolean; home(): unknown; key(e: object): void }
export type Page = { name: string; app: Inside; account: Person['account']; did: string[]; heard: string[]; dead: number; cut: number; since: Map<string, number> }
let pages: Page[] = [], asking!: Page
const me = ({ account: a }: Page) => a && { name: a.name, look: null, camos: null, classes: null, safe: true, ratings: [], season: { n: 1, ends: 0 }, wait: 0 }
asked.answer = async path => path === 'me' ? me(asking) : path === 'logout' ? void (asking.account = null) : new Promise(() => {})
export const login = (g: Page, account: Page['account']) => { asking = g; g.account = account; g.app.signedIn(me(g)!) }
export const logout = (g: Page) => { asking = g; g.app.signOut() }
/** The page as it is after loading. */
function load(g: Page) {
  asking = g; const app = g.app = new Real(async () => mind, new Canvas() as never) as unknown as Inside, { net } = app, go = net.open.bind(net), toast = app.toast.bind(app); app.me = me(g)
  net.open = () => { if (g.app !== app) return; asking = g; go() }
  app.toast = t => { g.heard.push(`"${t}"`); if (/gone too long|went on without/.test(t) && time() - g.cut > 30e3) say(`told they were gone: ${t.slice(0, 40)}`, about(g)); toast(t) }
  net.open(); app.show('home'); void app.load.hide(); app.home()
}
/** Somebody loads their page again. It finds its key, and nothing else. */
export function reload(g: Page) { left.key = (g.app.net as unknown as { key?: string }).key ?? null; const line = lineOf(g); load(g); line?.die(); left.key = null }
/** So many people on the front page, all with an account or with one guest. */
export async function come(n: number, guest = false) {
  clear(); lines.clear(); wrong.clear(); store = new Store(':memory:'); down = false; open(); pages = []
  for (let i = 0; i < n; i++) {
    const last = guest && i === n - 1, name = last ? 'Guest' : `P${i}`, g = { name, account: last ? null : await store.signUp(name, 'long enough'), did: [], heard: [], dead: 0, cut: -1e9, since: new Map() } as unknown as Page
    load(g); pages.push(g)
  }
  await go(3); return pages
}
/** So many seconds for everybody. The hall takes three steps in one, sixty of which are its second. */
export async function go(s: number) { for (const end = time() + s * 1000; time() < end;) { await pass(50); (hall as unknown as { slow: number }).slow += 2; hall.step(Date.now()); if ((time() / 50 | 0) % 5 === 0) for (const g of pages) look(g) } }
/** The server stops, and is back a moment later with what it wrote down: as it stopped, or a while before if it crashed. */
export const note = () => { leave(hall, 'the same rules') }
export async function restart(crash: boolean) { down = true; if (!crash) note(); for (const l of [...lines]) l.die(); for (const g of pages) g.cut = Math.max(g.cut, time() + 5000); await pass(1500); open(); find(hall, 'the same rules'); down = false }
/** Nobody has to wait for having left. */
export const forgive = () => { store.db.run('DELETE FROM penalty') }
export const lineOf = (g: Page) => [...lines].find(l => l.page === g)
export const person = (g: Page) => { const l = lineOf(g); return l?.readyState === 1 ? l.person : null }
/** Whether the page is in a match on the server, and not in the Range or a film. */
export const playing = ({ app: { game, net } }: Page) => !!game && game.link === net
export const buttons = (e: El): El[] => e.children.flatMap(c => c.hidden ? [] : [...(c.onclick && !c.disabled ? [c] : []), ...buttons(c)])
export const click = (g: Page, what: string) => { asking = g; const b = buttons(g.app.ui).find(e => e.textContent.includes(what)); if (!b) throw new Error(`no button '${what}' among ${buttons(g.app.ui).map(e => e.textContent).join(', ')}`); b.click() }
/** The line of a page is gone for so many seconds. */
export const cut = (g: Page, s: number, later = 0) => { g.cut = time() + s * 1000 + later; g.dead = s ? g.cut : 0; lineOf(g)?.die(later) }
export function finish(g: Page) {
  const a = person(g)?.arena as unknown as { over: boolean; began: number; sim: { m: { u: Uint32Array } }; finish(now: number, winner: number): void } | undefined; if (!a || a.over || hall.now - a.began < 15e3) return
  const { u } = a.sim.m, [x, y] = [some(4), some(4)]; u[L.Match.score_a] = x; u[L.Match.score_b] = y; a.finish(hall.now, x > y ? 0 : y > x ? 1 : 2)
}

const truth = (p: Person | null) => !p ? 'nobody' : `${p.playing ? `match${p.arena!.over ? ' over' : ''}` : p.draft ? 'draft' : p.wait ? 'queue' : ''} ${p.lobby?.code ?? 'alone'}${p.out ? ' out' : ''}`
const about = (g: Page) => { const a = g.app; return `${g.name}: screen '${a.screen}'${a.load.up ? ' loading' : ''} coming ${a.coming} game ${a.game?.kind} queue ${!!a.queue} draft ${!!a.draft} lobby ${a.lobby?.code}; server: ${truth(person(g))}; did ${g.did.slice(-9).join(', ')}; heard ${g.heard.slice(-12).join(' ')}` }
/** What may be for a moment, but must not last. */
function look(g: Page) {
  const a = g.app, p = person(g), own = playing(g), lasts = (what: string, is: boolean, s: number) => { if (!is) g.since.delete(what); else if (!g.since.has(what)) g.since.set(what, time()); else if (time() - g.since.get(what)! > s * 1000) say(what, about(g)) }
  try { a.searching.frame(); if (a.screen) a.page.frame?.(0.25) } catch (e) { failed(`a frame of ${a.screen}`)(e) }
  lasts('a loading screen that stays', a.load.up, 40); lasts('nothing on the screen', !a.load.up && !a.game && !a.coming && !a.screen, 3); lasts('a place that loads without its screen', !!a.coming && !a.load.up, 1); lasts('controls under a loading screen', a.load.up && a.input.playing, 3)
  lasts('controls in a menu', a.input.playing && !!a.screen, 3); lasts('a match without controls', own && !a.load.up && !a.ended && !a.coming && !a.screen && !a.input.playing, 3); lasts('a match that is over stays', own && !!a.ended && !a.screen && a.game!.over, 15)
  // Without a line the page cannot know.
  const on = p && a.net.state === 'open' && !p.behind, differ = (what: string, is: boolean) => lasts(what, !!on && is, 4)
  differ('in a match, the page is not', !!p?.playing && !p.arena!.over && !own && a.coming !== 'match'); differ('in no match, the page is', !p?.playing && (own && !a.ended || a.coming === 'match'))
  differ('holds something else than the server believes', !!p && p.pad !== (a.input.using === 'pad')); differ('searches in another queue than the page says', !!p?.wait && !!a.queue && p.wait.input !== a.queue.input)
  differ('searching, the page is not', !!p?.wait && !a.queue); differ('not searching, the page is', !p?.wait && !!a.queue)
  differ('maps are banned, the page is elsewhere', !!p?.draft && a.screen !== 'draft'); differ('no maps are banned, the page bans', !p?.draft && (a.screen === 'draft' || !!a.draft))
  differ('a veto, the page is elsewhere', !!p?.lobby?.veto && !p.playing && a.screen !== 'veto'); differ('no veto, the page has one', !p?.lobby?.veto && a.screen === 'veto')
  differ('somebody else than on the page', !a.late && p?.account?.name !== a.me?.name); differ('another lobby than on the page', p?.playing && p.arena !== p.lobby?.arena ? !p.lobby !== !a.lobby : p?.lobby?.code !== a.lobby?.code); differ('leads a match and does not know it', !!p?.playing && p.arena === p.lobby?.arena && p.lobby.host === p && !a.lobby?.host)
}
