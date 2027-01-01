/** Friends: who has asked whom, who said yes, whom somebody wants to hear no more of, and where they all are right now. A name belongs to one account only, so it is all one needs to find somebody. */
import type { Database } from 'bun:sqlite'
import { LINE, type Circle, type Face, type Friend, type Recent, type ToServer } from '../shared/net.ts'
import { plain, tidyText } from '../shared/look.ts'
import { fold } from './guard.ts'
import type { Hall } from './hall.ts'
import { around, doing, here, mates } from './mates.ts'
import type { Person } from './person.ts'

/** How many friends and open questions an account can have, how many names a search finds, how many matches back we remember who was there and how many of them are shown, and for how long nobody hears of the same question twice. */
export const MOST = 200
const FOUND = 8, BACK = 40, SHOWN = 60, QUIET = 3600e3
/** So many lines in so many ms, and the next one has to wait. */
const TALK = 5, SPAN = 6e3
/** What a `Face` is made of. */
const FACE = `a.name, ifnull(a.look ->> 'patch', ${plain().patch}) AS patch, ifnull(a.look ->> 'tag', '') AS tag, (SELECT max(sr) FROM rating WHERE account = a.id) AS sr`
type Known = Face & { id: number; seen: number | null }

export class Friends {
  /** Who has been told of whose question, and when. */
  private told = new Map<string, number>()
  /** A row in `friend` says that `a` wants `b` for a friend. They are friends once there is one each way. `no` is 1 when `b` has said no, which `a` does not hear, and 2 when `a` has taken it back since: only so nobody can ask again and again. */
  constructor(private db: Database) {
    if (!db.query<{ name: string }, []>('PRAGMA table_info(account)').all().some(c => c.name === 'seen')) db.run('ALTER TABLE account ADD COLUMN seen INTEGER')
    const two = 'a INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, at INTEGER NOT NULL'
    db.run(`CREATE TABLE IF NOT EXISTS friend (${two}, no INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b)) WITHOUT ROWID`); db.run(`CREATE TABLE IF NOT EXISTS block (${two}, PRIMARY KEY (a, b)) WITHOUT ROWID`)
    // From the other end, for whoever is asked, and for everybody who was in a match.
    db.run('CREATE INDEX IF NOT EXISTS friend_of ON friend (b)'); db.run('CREATE INDEX IF NOT EXISTS block_of ON block (b)'); db.run('CREATE INDEX IF NOT EXISTS played_game ON played (game)')
  }
  private row(a: number, b: number) { return this.db.query<{ no: number }, [number, number]>('SELECT no FROM friend WHERE a = ? AND b = ?').get(a, b) }
  private put(a: number, b: number, at: number, no: number) { this.db.query('INSERT INTO friend VALUES (?1, ?2, ?3, ?4) ON CONFLICT (a, b) DO UPDATE SET no = ?4').run(a, b, at, no) }
  private cut(a: number, b: number) { this.db.query('DELETE FROM friend WHERE a = ? AND b = ?').run(a, b) }
  are(a: number, b: number) { return !!this.row(a, b) && !!this.row(b, a) }
  /** Whether `a` has blocked `b`, and whether one of them has blocked the other. */
  blocks(a: number, b: number) { return !!this.db.query('SELECT 1 FROM block WHERE a = ? AND b = ?').get(a, b) }
  apart(a: number, b: number) { return this.blocks(a, b) || this.blocks(b, a) }
  /** The accounts of somebody's friends. */
  of(id: number) { return this.db.query<{ id: number }, [number]>('SELECT x.b AS id FROM friend x JOIN friend y ON y.a = x.b AND y.b = x.a WHERE x.a = ?').all(id).map(r => r.id) }

  /** `a` wants `b` for a friend. What comes of it: they are friends now, `b` has been asked, or there is no room for more. Whoever has been turned down or blocked reads that they have asked, as they would otherwise. */
  add(a: number, b: number, at: number): 'yes' | 'asks' | 'full' | 'asked' {
    return this.db.transaction(() => {
      this.unblock(a, b); const mine = this.row(a, b), theirs = this.row(b, a)
      if (mine && theirs) return 'asked'
      if (!mine && this.db.query<{ n: number }, [number]>('SELECT count(*) AS n FROM friend WHERE a = ? AND no < 2').get(a)!.n >= MOST) return 'full'
      if (theirs && theirs.no < 2) { this.put(a, b, at, 0); this.put(b, a, at, 0); return 'yes' }
      if (mine) { if (mine.no === 2) this.put(a, b, at, 1); return 'asked' }
      // What they had asked and taken back is forgotten, now that it is the other way round.
      if (theirs) this.cut(b, a)
      const shut = this.blocks(b, a); this.put(a, b, at, shut ? 1 : 0); return shut ? 'asked' : 'asks'
    })()
  }
  /** Whether to tell `b` that `a` has asked: not again and again, whoever takes it back and asks once more. */
  news(a: number, b: number, now: number) {
    const key = `${a} ${b}`, was = this.told.get(key); if (was !== undefined && now - was < QUIET) return false
    if (this.told.size > 5000) for (const [k, at] of this.told) if (now - at > QUIET) this.told.delete(k)
    this.told.set(key, now); return true
  }
  /** Friends no more, or `a` says no, or takes back what they have asked. */
  drop(a: number, b: number) {
    this.db.transaction(() => {
      const mine = this.row(a, b), theirs = this.row(b, a)
      if (mine && theirs) { this.cut(a, b); this.cut(b, a) }
      else if (mine) { if (mine.no) this.put(a, b, 0, 2); else this.cut(a, b) }
      else if (theirs) this.put(b, a, 0, Math.max(1, theirs.no))
    })()
  }
  block(a: number, b: number, at: number) { this.db.transaction(() => { this.drop(a, b); if (this.row(a, b)) this.cut(a, b); this.db.query('INSERT OR IGNORE INTO block VALUES (?, ?, ?)').run(a, b, at) })() }
  unblock(a: number, b: number) { this.db.query('DELETE FROM block WHERE a = ? AND b = ?').run(a, b) }
  /** They have just gone. */
  left(id: number, at: number) { this.db.query('UPDATE account SET seen = ? WHERE id = ?').run(at, id) }

  /** Everybody somebody has to do with, by name. */
  lists(id: number) {
    const all = (from: string) => this.db.query<Known, [number]>(`SELECT a.id, a.seen, ${FACE} FROM ${from} ORDER BY a.name LIMIT ${MOST}`).all(id)
    return {
      friends: all('friend x JOIN friend y ON y.a = x.b AND y.b = x.a JOIN account a ON a.id = x.b WHERE x.a = ?'),
      asks: all('friend x JOIN account a ON a.id = x.a WHERE x.b = ? AND x.no = 0 AND NOT EXISTS (SELECT 1 FROM friend y WHERE y.a = x.b AND y.b = x.a)'),
      asked: all('friend x JOIN account a ON a.id = x.b WHERE x.a = ? AND x.no < 2 AND NOT EXISTS (SELECT 1 FROM friend y WHERE y.a = x.b AND y.b = x.a)'),
      blocked: all('block x JOIN account a ON a.id = x.b WHERE x.a = ?'),
    }
  }
  /** Accounts whose name has this in it: the very name first, then those that begin with it. Whoever has blocked us, or is blocked, is not among them. */
  find(text: string, me: number): Face[] {
    const like = fold(text).replace(/[\\%_]/g, c => `\\${c}`); if (!like) return []
    return this.db.query<Face, [string, string, string, number, number]>(`SELECT ${FACE} FROM account a WHERE ifnull(a.fold, a.name) LIKE ?2 ESCAPE '\\' AND a.id != ?4 AND NOT EXISTS (SELECT 1 FROM block x WHERE (x.a = ?4 AND x.b = a.id) OR (x.a = a.id AND x.b = ?4))
      ORDER BY ifnull(a.fold, a.name) = ?1 DESC, ifnull(a.fold, a.name) LIKE ?3 ESCAPE '\\' DESC, length(a.name), a.name LIMIT ?5`).all(fold(text), `%${like}%`, `${like}%`, me, FOUND)
  }
  /** Whom somebody has played with lately, in private matches too, and who was in a lobby with them. The last one first. */
  recent(me: number): Recent[] {
    const all = new Map<number, Omit<Recent, keyof Face>>()
    for (const { id, ours, ...r } of this.db.query<{ id: number; at: number; kind: Recent['kind']; mode: number; map: string; ours: number }, [number, number]>('SELECT o.account AS id, m.at, m.kind, m.mode, m.map, o.team = m.team AS ours FROM (SELECT game, team, at, kind, mode, map FROM played WHERE account = ?1 AND game > 0 ORDER BY at DESC, id DESC LIMIT ?2) m JOIN played o ON o.game = m.game AND o.account != ?1 ORDER BY m.at DESC, m.game DESC').all(me, BACK)) {
      const had = all.get(id); if (had) had.times++; else all.set(id, { ...r, ours: !!ours, times: 1 })
    }
    // Who only cast, coached or waited with us is in no list of players.
    for (const { id, at } of this.db.query<{ id: number; at: number }, [number]>('SELECT b AS id, at FROM mate WHERE a = ? ORDER BY at DESC LIMIT 100').all(me)) if (!all.has(id)) all.set(id, { at, kind: 'lobby', times: 0 })
    const face = this.db.query<Face, [number]>(`SELECT ${FACE} FROM account a WHERE a.id = ?`)
    return [...all].filter(([id]) => !this.apart(me, id)).sort(([, a], [, b]) => b.at - a.at).slice(0, SHOWN).flatMap(([id, r]) => { const f = face.get(id); return f ? [{ ...f, ...r }] : [] })
  }
}

/** Where a friend is, and whether `p` can go there. */
function where(h: Hall, p: Person, o: Person | undefined): Omit<Friend, keyof Face | 'seen'> {
  if (!o) return { at: 'away' }
  const at = doing(o), l = o.lobby, a = o.playing ? o.arena : null, ranked = o.wait ?? o.draft ?? a?.ranked
  return { at, ...(l && l.folk.length > 1 && { many: l.folk.length }), ...(l?.room && { room: true }), ...(ranked && { queue: ranked.queue }), ...(a && { mode: a.setup.mode, map: a.place, kind: a.kind }), ...(h.reaches(p, o) && { open: true }) }
}
const NOBODY: Circle = { friends: [], asks: [], asked: [], blocked: [] }
export function circle(h: Hall, p: Person): Circle {
  if (!p.account) return NOBODY
  const { friends, ...rest } = h.store.friends.lists(p.account.id), at = here(h), bare = ({ id: _, seen: __, ...f }: Known): Face => f
  return { friends: friends.map(f => ({ ...bare(f), seen: f.seen, ...where(h, p, at.get(f.id)) })), asks: rest.asks.map(bare), asked: rest.asked.map(bare), blocked: rest.blocked.map(bare) }
}
/** All that the page shows of people one knows. */
export const tellMates = (h: Hall, p: Person) => p.tell({ t: 'mates', mates: mates(h, p), circle: circle(h, p) })

export function befriend(h: Hall, p: Person, name: string, what: Extract<ToServer, { t: 'friend' }>['what']) {
  const say = (why: string) => p.tell({ t: 'say', why }), { friends } = h.store, me = p.account?.id
  if (!me) return say('Friends need an account. Log in or sign up first.')
  const id = h.store.find(name); if (id === null) return say('No player has that name.')
  if (id === me) return say('That is your own name.')
  const o = here(h).get(id), theirs = h.store.account(id)!.name
  if (what === 'add') {
    const is = friends.add(me, id, h.date())
    if (is === 'full') say(`You can have ${MOST} friends and open requests at most.`)
    else if (is === 'yes') { say(`You and ${theirs} are friends now.`); o?.tell({ t: 'friend', name: p.name, what: 'yes' }) }
    else { say(`Friend request sent to ${theirs}.`); if (is === 'asks' && friends.news(me, id, h.now)) o?.tell({ t: 'friend', name: p.name, what: 'asks' }) }
  } else if (what === 'drop') friends.drop(me, id)
  else if (what === 'block') { friends.block(me, id, h.date()); h.store.mates.part(me, id); say(`${theirs} is blocked.`) }
  else if (what === 'unblock') friends.unblock(me, id)
  else return
  tellMates(h, p)
  // The other page hears of it at once, or it would offer what is not there any more. Of being blocked nobody is told: their friend has gone, like any other.
  if (o) tellMates(h, o)
}
/** Goes to where a friend is. */
export function follow(h: Hall, p: Person, name: string) {
  const o = around(h, p).find(x => x.name === name && h.store.friends.are(p.account!.id, x.account!.id))
  if (!o) return p.tell({ t: 'say', why: `${tidyText(name, 16)} is not online any more.` })
  h.follow(p, o)
}
/** Somebody has come in who was not here a moment ago: their friends hear it. */
export function greet(h: Hall, p: Person) { const at = here(h); for (const id of h.store.friends.of(p.account!.id)) at.get(id)?.tell({ t: 'friend', name: p.name, what: 'here' }) }

/** Says something to everybody in the same party or lobby. */
export function chat(h: Hall, p: Person, said: unknown) {
  const l = p.lobby, text = tidyText(said, LINE); if (!l || l.folk.length < 2 || !text) return
  p.talked = p.talked.filter(at => h.now - at < SPAN)
  if (p.talked.length >= TALK) return p.tell({ t: 'say', why: 'Too many messages. Wait a moment.' })
  p.talked.push(h.now)
  for (const o of l.people.keys()) if (!(o.account && p.account && h.store.friends.blocks(o.account.id, p.account.id))) o.tell({ t: 'chat', by: p.name, text })
}
