/** Friends: asked, answered, blocked, looked up by name, found among those one has played with, and gone to with one press. And what a party says. */
import { expect, test } from 'bun:test'
import { befriend, chat, circle, follow, greet, MOST } from '../server/friends.ts'
import { Hall } from '../server/hall.ts'
import { freeze, thaw } from '../server/keep.ts'
import { decline, invite, mates } from '../server/mates.ts'
import type { Lobby } from '../server/lobby.ts'
import { LINE } from '../shared/net.ts'
import { end, hall, into, known, rules, type Known } from './stage.ts'

const of = (h: Hall, p: Known) => { const c = circle(h, p), n = (l: { name: string }[]) => l.map(f => f.name).join(); return { friends: n(c.friends), asks: n(c.asks), asked: n(c.asked), blocked: n(c.blocked) } }
const none = { friends: '', asks: '', asked: '', blocked: '' }, friend = (h: Hall, a: Known, b: Known) => { befriend(h, a, b.name, 'add'); befriend(h, b, a.name, 'add') }
const heard = (p: Known, what: string) => p.heard.filter(m => m.t === 'friend' && m.what === what).length, at = (h: Hall, p: Known, name: string) => circle(h, p).friends.find(f => f.name === name)!
/** Both in a private match that runs. */
const plays = (h: Hall, run: (s: number) => void, a: Known, b: Known): Lobby => { h.leave(a); h.host(a); const l = a.lobby!; h.room(a, true); h.join(b, l.code); h.side(a, 0); h.side(b, 1); h.start(a, true); run(1); expect(b.playing).toBe(true); return l }

test('two are friends once both want it, and either can end it', async () => {
  const { h, who: [a, b, c] } = await hall('Ada', 'Brix', 'Cyrano')
  befriend(h, a, 'brix', 'add'); expect(a.says()).toContain('Friend request sent to Brix.'); expect(of(h, a)).toEqual({ ...none, asked: 'Brix' }); expect(of(h, b)).toEqual({ ...none, asks: 'Ada' }); expect(of(h, c)).toEqual(none); expect(heard(b, 'asks')).toBe(1)
  // The other page has it without asking.
  expect(b.last('mates')!.circle.asks).toEqual([{ name: 'Ada', patch: 2, tag: '', sr: null }])
  befriend(h, b, 'Ada', 'add'); expect(heard(a, 'yes')).toBe(1); expect([of(h, a), of(h, b)]).toEqual([{ ...none, friends: 'Brix' }, { ...none, friends: 'Ada' }])
  befriend(h, a, 'Brix', 'add'); expect(of(h, a)).toEqual({ ...none, friends: 'Brix' })
  befriend(h, b, 'Ada', 'drop'); expect([of(h, a), of(h, b)]).toEqual([none, none]); expect(a.last('mates')!.circle.friends).toEqual([])
  // Not oneself, not nobody, and not without an account.
  befriend(h, a, 'Ada', 'add'); expect(a.says()).toContain('your own name'); befriend(h, a, 'Nobody', 'add'); expect(a.says()).toContain('No player has that name.')
  const guest = known(h, 'Guest'); befriend(h, guest, 'Ada', 'add'); expect(guest.says()).toContain('need an account'); expect(of(h, a)).toEqual(none)
})

test('whoever has been turned down is not told, and cannot ask again and again', async () => {
  const { h, who: [a, b] } = await hall('Ada', 'Brix'), ask = () => befriend(h, a, 'Brix', 'add'), back = () => befriend(h, a, 'Brix', 'drop')
  ask(); befriend(h, b, 'Ada', 'drop'); expect(of(h, b)).toEqual(none); expect(of(h, a)).toEqual({ ...none, asked: 'Brix' })
  back(); expect(of(h, a)).toEqual(none); ask(); expect(of(h, a)).toEqual({ ...none, asked: 'Brix' }); expect(of(h, b)).toEqual(none); expect(heard(b, 'asks')).toBe(1)
  // Whoever said no can still ask themselves, and what is on the other side counts as a yes as long as it stands.
  back(); befriend(h, b, 'Ada', 'add'); expect(of(h, a)).toEqual({ ...none, asks: 'Brix' }); ask(); expect(of(h, b)).toEqual({ ...none, friends: 'Ada' })
  // Taken back and asked again, it makes a sound only once in an hour.
  befriend(h, a, 'Brix', 'drop'); const n = heard(b, 'asks'); h.now += 3601e3; for (let i = 0; i < 4; i++) { ask(); back() } expect(heard(b, 'asks')).toBe(n + 1); ask(); expect(of(h, b)).toEqual({ ...none, asks: 'Ada' })
})

test('whoever is blocked cannot ask, invite, follow, join or be heard, and is not told why', async () => {
  const { h, store, who: [a, b, c] } = await hall('Ada', 'Brix', 'Cyrano'); friend(h, a, b)
  befriend(h, a, 'Brix', 'block'); expect(of(h, a)).toEqual({ ...none, blocked: 'Brix' }); expect(of(h, b)).toEqual(none); expect(b.says()).not.toContain('block')
  befriend(h, b, 'Ada', 'add'); expect(b.says()).toContain('Friend request sent to Ada.'); expect(of(h, a)).toEqual({ ...none, blocked: 'Brix' }); expect(heard(a, 'asks')).toBe(0)
  invite(h, b, 'Ada'); expect(a.last('invited')).toBeUndefined(); expect(store.friends.find('ada', b.account!.id)).toEqual([]); expect(store.friends.find('brix', a.account!.id)).toEqual([])
  h.leave(b); h.host(a); h.join(b, a.lobby!.code); expect(b.lobby).toBeNull(); expect(b.says()).toContain('That lobby is closed.')
  // In a party of somebody else both are there, and one of them does not hear the other. Whoever spoke hears it.
  h.leave(a); h.host(c); h.join(a, c.lobby!.code); h.join(b, c.lobby!.code); chat(h, b, 'hello'); expect(a.last('chat')).toBeUndefined(); expect(c.last('chat')).toEqual({ t: 'chat', by: 'Brix', text: 'hello' }); expect(b.last('chat')?.text).toBe('hello')
  chat(h, a, 'hi'); expect(b.last('chat')).toEqual({ t: 'chat', by: 'Ada', text: 'hi' }); expect(store.friends.recent(a.account!.id).map(r => r.name)).toEqual(['Cyrano']); expect(store.friends.recent(b.account!.id).map(r => r.name)).toEqual(['Cyrano'])
  befriend(h, a, 'Brix', 'unblock'); expect(of(h, a)).toEqual(none); befriend(h, a, 'Brix', 'add'); expect(of(h, a).blocked).toBe('')
})

test('an account has room for so many friends and open requests, and no more', async () => {
  const { h, store, who: [a, b] } = await hall('Ada', 'Brix'), { db } = store, f = store.friends, me = a.account!.id
  db.transaction(() => { for (let i = 0; i < MOST; i++) { const { id } = db.query<{ id: number }, [string]>("INSERT INTO account (name, pass, made) VALUES (?, '', 0) RETURNING id").get(`P${i}`)!; f.add(me, id, 0) } })()
  befriend(h, a, 'Brix', 'add'); expect(a.says()).toContain(`${MOST} friends`); expect(of(h, b)).toEqual(none); befriend(h, a, 'P7', 'drop'); befriend(h, a, 'Brix', 'add'); expect(of(h, b).asks).toBe('Ada')
})

test('a name is looked up by any part of it, whatever its letters look like, and the very name comes first', async () => {
  const { store, who: [a] } = await hall('Ada', 'Brixton', 'Obrix', 'Brix', 'Zed'), f = store.friends, me = a.account!.id, names = (t: string) => f.find(t, me).map(x => x.name)
  expect(names('brix')).toEqual(['Brix', 'Brixton', 'Obrix']); expect(names('BRIXT')).toEqual(['Brixton']); expect(names('ada')).toEqual([]); expect(names('')).toEqual([])
  // These mean something to the database, and nothing here.
  for (const odd of ['%', '_', '\\', "'", '%%', 'b%x', 'b_ix']) expect(names(odd)).toEqual([])
})

test('everybody we have played with stands among the recent ones, from private matches too, and whoever only shared a lobby', async () => {
  const { h, store, run, who: [a, b, c, d] } = await hall('Ada', 'Brix', 'Cyrano', 'Dot'), recent = (p: Known) => store.friends.recent(p.account!.id)
  expect(recent(a)).toEqual([]); const l = plays(h, run, a, b), guest = known(h, 'Guest'); h.join(guest, l.code); run(30); end(a, 50, 20); run(1)
  expect(recent(a)).toEqual([{ name: 'Brix', patch: 2, tag: '', sr: null, at: expect.any(Number), kind: 'private', mode: l.setup.mode, map: l.setup.map, ours: false, times: 1 }]); expect(recent(b).map(r => r.name)).toEqual(['Ada'])
  run(60); h.free(a); h.free(b); h.leave(a); h.leave(b)
  // Lobbies without a match, and a ranked one that is newer than both.
  h.now += 60e3; h.host(a); h.join(c, a.lobby!.code); expect(recent(a).map(r => `${r.name} ${r.kind}`)).toEqual(['Cyrano lobby', 'Brix private']); h.leave(a); h.leave(c)
  h.now += 60e3; into(h, run, [a, d]); run(30); end(a, 250, 100); run(1); expect(recent(a).map(r => `${r.name} ${r.kind}`)).toEqual(['Dot ranked', 'Cyrano lobby', 'Brix private'])
})

test('a friend is seen where they are, and gone to with one press while there is room and the doors are open', async () => {
  const { h, run, who: [a, b, c, d] } = await hall('Ada', 'Brix', 'Cyrano', 'Dot'); friend(h, a, b)
  expect(at(h, a, 'Brix')).toMatchObject({ at: 'free' }); expect(at(h, a, 'Brix').open).toBeUndefined(); follow(h, a, 'Brix'); expect(a.says()).toContain("can't join Brix"); follow(h, a, 'Cyrano'); expect(a.says()).toContain('Cyrano is not online')
  h.host(c); h.join(b, c.lobby!.code); expect(at(h, a, 'Brix')).toMatchObject({ at: 'party', many: 2, open: true }); follow(h, a, 'Brix'); expect(a.lobby).toBe(c.lobby); h.leave(a)
  // The host shuts the door, and nobody else can. An invitation still opens it.
  h.doors(b, false); expect(c.lobby!.doors).toBe(true); h.doors(c, false); expect(b.last('party')?.lobby?.doors ?? b.last('lobby')!.lobby.doors).toBe(false); expect(at(h, a, 'Brix').open).toBeUndefined(); follow(h, a, 'Brix'); expect(a.lobby).toBeNull()
  invite(h, b, 'Ada'); h.join(a, a.last('invited')!.code); expect(a.lobby).toBe(c.lobby)
  // Whoever was sent away stays away.
  h.doors(c, true); h.kick(c, a.id); follow(h, a, 'Brix'); expect(a.lobby).toBeNull(); h.leave(b); h.leave(c)
  // Into a private match that runs, and into an open one, on their side.
  const l = plays(h, run, c, b); expect(at(h, a, 'Brix')).toMatchObject({ at: 'match', kind: 'private', room: true, open: true }); follow(h, a, 'Brix'); expect(a.lobby).toBe(l); h.stop(c); for (const p of [a, b, c]) h.leave(p)
  h.quick(b, 0); h.quick(d, 0); run(1); expect(d.arena).toBe(b.arena); expect(at(h, a, 'Brix')).toMatchObject({ at: 'match', kind: 'casual', open: true }); follow(h, a, 'Brix'); expect(a.arena).toBe(b.arena); run(0.1); expect(a.arena!.sim.player(a.seat, 'team')).toBe(b.arena!.sim.player(b.seat, 'team')); for (const p of [a, b, d]) h.leave(p)
  // A search and a ranked match are for those who are in them.
  h.rank(b, 'duel'); expect(at(h, a, 'Brix')).toMatchObject({ at: 'queue', queue: 'duel' }); expect(at(h, a, 'Brix').open).toBeUndefined(); h.leave(b); into(h, run, [b, c]); expect(at(h, a, 'Brix').open).toBeUndefined(); follow(h, a, 'Brix'); expect(a.arena).toBeNull()
})

test('a party is brought along to a friend by whoever leads it, if there is room for all', async () => {
  const { h, run, who: [a, b, c] } = await hall('Ada', 'Brix', 'Cyrano'); friend(h, a, b); friend(h, c, b); h.host(a); h.join(c, a.lobby!.code); h.quick(b, 0); run(1)
  follow(h, c, 'Brix'); expect(c.says()).toContain('Your party leader decides'); expect(c.arena).toBeNull(); follow(h, a, 'Brix'); expect([a.arena, c.arena]).toEqual([b.arena, b.arena])
})

test('friends are asked along without ever having shared a lobby, and whoever cannot come says so', async () => {
  const { h, who: [a, b] } = await hall('Ada', 'Brix'); invite(h, a, 'Brix'); expect(b.last('invited')).toBeUndefined(); friend(h, a, b)
  // They have a list of their own.
  expect(mates(h, a)).toEqual([]); invite(h, a, 'Brix'); expect(b.last('invited')).toMatchObject({ by: 'Ada', room: false }); decline(h, b, 'Ada'); decline(h, b, 'Ada'); expect(a.heard.filter(m => 'why' in m && `${m.why}`.includes("can't join you")).length).toBe(1)
  // Without having been asked there is nothing to decline.
  decline(h, a, 'Brix'); expect(b.says()).not.toContain("can't join"); for (let i = 0; i < 9; i++) { h.now += 11e3; invite(h, a, 'Brix') } expect(b.heard.filter(m => m.t === 'invited').length).toBe(6)
})

test('friends hear who comes in, and see when somebody was last here', async () => {
  const { h, who: [a, b, c] } = await hall('Ada', 'Brix', 'Cyrano'); friend(h, a, b); greet(h, b); expect([heard(a, 'here'), heard(c, 'here')]).toEqual([1, 0])
  expect(at(h, a, 'Brix').seen).toBeNull(); h.dropped(b); expect(at(h, a, 'Brix')).toEqual({ name: 'Brix', patch: 2, tag: '', sr: null, at: 'away', seen: h.date() })
})

test('a party talks to itself, in lines of some length and not without a pause', async () => {
  const { h, who: [a, b, c] } = await hall('Ada', 'Brix', 'Cyrano'); chat(h, a, 'alone'); h.host(a); chat(h, a, 'alone'); expect(a.last('chat')).toBeUndefined(); h.join(b, a.lobby!.code)
  chat(h, a, `  one\n\u202etwo  `); expect(b.last('chat')).toEqual({ t: 'chat', by: 'Ada', text: expect.stringMatching(/^one ?two$/) }); for (const no of ['', '   ', null, 7, {}]) { const n = b.heard.length; chat(h, a, no); if (typeof no !== 'number' && typeof no !== 'object') expect(b.heard.length).toBe(n) }
  h.now += 7e3; b.heard.length = 0; chat(h, a, 'x'.repeat(999)); expect(b.last('chat')!.text.length).toBe(LINE); for (let i = 0; i < 9; i++) chat(h, a, `${i}`); expect(b.heard.filter(m => m.t === 'chat').length).toBe(5); expect(a.says()).toContain('Too many messages'); h.now += 7e3; chat(h, a, 'again'); expect(b.last('chat')!.text).toBe('again'); expect(c.last('chat')).toBeUndefined()
})

test('a lobby whose doors are shut keeps them shut when the server is started again', async () => {
  const { h, store, who: [a, b] } = await hall('Ada', 'Brix'); h.host(a); h.join(b, a.lobby!.code); h.doors(a, false); const next = new Hall(store, rules); next.now = h.now; thaw(next, freeze(h, 'x')!, 'x'); expect([...next.lobbies.values()].map(l => l.doors)).toEqual([false])
})

test('an account that is deleted is nobody\'s friend', async () => {
  const { h, store, who: [a, b] } = await hall('Ada', 'Brix'); friend(h, a, b); h.people.delete(b.key); store.db.query('DELETE FROM account WHERE id = ?').run(b.account!.id); expect(of(h, a)).toEqual(none)
})
