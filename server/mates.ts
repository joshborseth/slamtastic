/** Who has been in one party or private match with whom. For a month they see each other when both are here, and ask each other along without sending a code. Friends (friends.ts) can do that for good. */
import type { Database } from 'bun:sqlite'
import type { Mate } from '../shared/net.ts'
import { tellMates } from './friends.ts'
import type { Hall } from './hall.ts'
import type { Person } from './person.ts'

/** How long two people know each other for, after how long the same one may ask again, how often without an answer, a friend more often than somebody we only know, and for how long that is remembered. Then how many are shown. */
const KNOWN = 30 * 86400e3, AGAIN = 10e3, TWICE = 2, OFTEN = 6, HOUR = 3600e3, MOST = 12

export class Mates {
  /** Who has asked whom without an answer: how often, and when last. */
  private asks = new Map<string, { n: number; at: number; /** They have said that they cannot come. */ no?: true }>()
  constructor(private db: Database) {
    db.run('CREATE TABLE IF NOT EXISTS mate (a INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID')
    db.query('DELETE FROM mate WHERE at < ?').run(Date.now() - KNOWN)
  }
  /** Somebody has joined the others. That answers whatever they had asked each other. */
  met(id: number, others: readonly number[], at: number) {
    for (const o of others) { this.asks.delete(`${id} ${o}`); this.asks.delete(`${o} ${id}`) }
    const put = this.db.query('INSERT OR REPLACE INTO mate VALUES (?, ?, ?)')
    this.db.transaction(() => { for (const o of others) if (o !== id) { put.run(id, o, at); put.run(o, id, at) } })()
  }
  /** Neither sees the other any more, until they share a lobby again. */
  part(a: number, b: number) { this.db.query('DELETE FROM mate WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').run(a, b) }
  /** Whether somebody may be asked by this one now, and remembers that they were. */
  ask(by: number, whom: number, now: number, most = TWICE) {
    const key = `${by} ${whom}`, was = this.asks.get(key), n = was && now - was.at < HOUR ? was.n : 0
    if (n >= most || (n && now - was!.at < AGAIN)) return false
    if (this.asks.size > 5000) for (const [k, x] of this.asks) if (now - x.at > HOUR) this.asks.delete(k)
    this.asks.set(key, { n: n + 1, at: now }); return true
  }
  /** Not now. Whether there was anything to answer, and whoever asked has not heard it yet. */
  answer(by: number, whom: number) { const was = this.asks.get(`${by} ${whom}`); if (!was || was.no) return false; return (was.no = true) }
  /** The accounts somebody knows, whoever they met last first. */
  of(id: number, now: number) { return this.db.query<{ b: number }, [number, number]>('SELECT b FROM mate WHERE a = ? AND at > ? ORDER BY at DESC LIMIT 100').all(id, now - KNOWN).map(r => r.b) }
}

/** What somebody is in the middle of. Only those who are free, or sit in a party, can be asked. */
export const doing = (p: Person): Mate['at'] => (p.arena || p.draft || p.lobby?.arena || p.lobby?.veto ? 'match' : p.wait ? 'queue' : p.lobby && p.lobby.folk.length > 1 ? 'party' : 'free')
/** Everybody with an account who is here, by that account. */
export function here(h: Hall) {
  const here = new Map<number, Person>()
  // Of two windows of one account the one that plays counts.
  for (const o of h.people.values()) if (o.account && !o.gone && !here.get(o.account.id)?.arena) here.set(o.account.id, o)
  return here
}
/** Whom somebody knows of those who are here, without those who are with them already: their friends first. */
export function around(h: Hall, p: Person) {
  if (!p.account) return []
  const at = here(h), { id: me } = p.account, { friends, mates } = h.store
  return [...new Set([...friends.of(me), ...mates.of(me, h.date())])].flatMap(id => { const o = at.get(id); return o && !(p.lobby && o.lobby === p.lobby) && !friends.apart(me, id) ? [o] : [] })
}
/** Those of them who are no friends: friends have a list of their own. */
export const mates = (h: Hall, p: Person): Mate[] => around(h, p).filter(o => !h.store.friends.are(p.account!.id, o.account!.id)).slice(0, MOST).map(o => ({ name: o.name, at: doing(o) }))
/** Asks somebody into the party or private match of whoever asks, which is made if there is none. */
export function invite(h: Hall, p: Person, name: string) {
  const say = (why: string) => p.tell({ t: 'say', why }), o = around(h, p).find(x => x.name === name)
  if (!o) return say('They are not online any more.')
  if (p.playing || p.wait || p.draft || (p.out && !p.lobby)) return say('You are already playing or searching.')
  const at = doing(o); if (at === 'match' || at === 'queue') return say(`${o.name} ${at === 'match' ? 'is in a match' : 'is searching for a match'}.`)
  if (!p.lobby) h.host(p)
  if (!h.store.mates.ask(p.account!.id, o.account!.id, h.now, h.store.friends.are(p.account!.id, o.account!.id) ? OFTEN : TWICE)) return say(`${o.name} has not answered yet.`)
  o.tell({ t: 'invited', by: p.name, code: p.lobby!.code, room: p.lobby!.room }); say(`${o.name} has your invitation.`)
}
/** Not now: whoever has asked need not wait. */
export function decline(h: Hall, p: Person, name: string) {
  const o = p.account && around(h, p).find(x => x.name === name); if (o && h.store.mates.answer(o.account!.id, p.account!.id)) o.tell({ t: 'say', why: `${p.name} can't join you right now.` })
}
/** Wants to hear no more of somebody, until they share a lobby again. */
export function part(h: Hall, p: Person, name: string) {
  const id = p.account && h.store.find(name); if (!id) return
  h.store.mates.part(p.account!.id, id); tellMates(h, p)
}
