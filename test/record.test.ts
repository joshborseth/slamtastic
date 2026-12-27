/** What is kept: accounts and ratings from older servers, seasons, everybody's page, and whole matches. */
import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { form } from '../client/ui/ranks.ts'
import { Store } from '../server/store.ts'
import { plain } from '../shared/look.ts'
import type { Kept, Line } from '../shared/record.ts'
import { dayOf, dayStart, DIVISIONS, divisionAt, fair, PLACEMENTS, rankName, settle, SHIELDS, type Standing } from '../shared/ranks.ts'

const DAY = '2026-12-25', AT = Date.parse(`${DAY}T20:00:00Z`)
const line = (l: Partial<Line> = {}): Line => ({ seat: 0, team: 0, name: 'A', look: null, guest: false, pad: true, left: false, kills: 20, deaths: 10, assists: 5, damage: 2500, score: 2000, a: 60, b: 0, firsts: 1, falls: 0, trades: 2, clutches: 1, shots: 300, hits: 90, heads: 6, streak: 7, multi: 2, guns: [[0, 15, 250, 80, 5], [4, 5, 50, 10, 1]], sr: null, change: 0, ...l })
const kept = (g: Partial<Omit<Kept, 'id' | 'series'>> = {}): Omit<Kept, 'id' | 'series'> => ({ at: AT, seconds: 480, map: 'foundry', mode: 0, kind: 'ranked', queue: 'duel', input: 'pad', season: 1, score: [250, 190], winner: 0, film: 'reel', lines: [line(), line({ seat: 1, team: 1, name: 'B', kills: 10, deaths: 20 })], legs: [], teams: ['Vanguard', 'Redline'], ...g })
/** Two people, and a match between them that `won` won. */
async function pair() {
  const s = new Store(':memory:'), a = (await s.signUp('Ada', 'long enough'))!.id, b = (await s.signUp('Bo', 'long enough'))!.id
  return { s, a, b, play: (winner: number, day = DAY, left = -1) => new Map(s.ladder.settle([a, b].map((account, team) => ({ key: account, account, team, left: team === left })), winner, 'duel', 'pad', day)) }
}

test('a database from before there was SR keeps every account, rating and record, once and for all, and a copy of how it was', async () => {
  const dir = mkdtempSync(`${tmpdir()}/slam-old-`), file = `${dir}/slam.db`, old = new Database(file)
  // As the server before this one made it.
  for (const t of ['account (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, pass TEXT NOT NULL, look TEXT, gun INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, camos TEXT, classes TEXT, code TEXT, fold TEXT)', 'session (token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, until INTEGER NOT NULL)',
    'rating (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, queue TEXT NOT NULL, input TEXT NOT NULL, rating REAL NOT NULL, best REAL NOT NULL, played INTEGER NOT NULL, won INTEGER NOT NULL, PRIMARY KEY (account, queue, input))',
    'record (account INTEGER PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE, matches INTEGER NOT NULL, won INTEGER NOT NULL, kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL, damage INTEGER NOT NULL, heads INTEGER NOT NULL, score INTEGER NOT NULL, seconds INTEGER NOT NULL)',
    'played (id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, at INTEGER NOT NULL, map TEXT NOT NULL, mode INTEGER NOT NULL, kind TEXT NOT NULL, won INTEGER NOT NULL, mine INTEGER NOT NULL, theirs INTEGER NOT NULL, kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL, change REAL)']) old.run(`CREATE TABLE ${t}`)
  old.run('CREATE INDEX rating_order ON rating (queue, input, rating DESC)')
  const pass = await Bun.password.hash('long enough', { algorithm: 'argon2id', memoryCost: 64, timeCost: 1 })
  for (const [i, name] of ['Ada', 'Bo'].entries()) old.query('INSERT INTO account (name, pass, gun, made) VALUES (?, ?, ?, 7)').run(name, pass, i)
  old.run("INSERT INTO rating VALUES (1, 'duel', 'pad', 1210.5, 1300, 40, 25), (1, 'squad', 'pad', 1040, 1040, 3, 2), (2, 'duel', 'pad', 900, 1000, 20, 5)"); old.run('INSERT INTO record VALUES (1, 44, 27, 500, 400, 90, 60000, 80, 30000, 9000)')
  old.run("INSERT INTO played (account, at, map, mode, kind, won, mine, theirs, kills, deaths, assists, change) VALUES (1, 5, 'foundry', 0, 'ranked', 1, 250, 100, 20, 10, 3, 14), (1, 6, 'drydock', 1, 'casual', 0, 3, 6, 5, 9, 1, NULL), (1, 7, 'drydock', 1, 'casual', 1, 6, 3, 9, 5, 1, NULL), (1, 4, 'drydock', 1, 'casual', 0, 5, 5, 1, 1, 1, NULL), (1, 3, 'drydock', 1, 'private', 0, 5, 5, 1, 1, 1, NULL)"); old.close()
  try {
    for (let time = 0; time < 2; time++) {
      const s = new Store(file), a = (await s.logIn('ada', 'long enough'))!, p = s.history.profile(a.id, true, DAY)!
      expect(s.ladder.rating(1, 'duel', 'pad')).toMatchObject({ rating: 1210.5, sr: fair(1210.5), played: 40, won: 25 }); expect(s.ladder.rating(1, 'squad', 'pad')).toMatchObject({ rating: 1040, sr: null, played: 3 })
      expect(p.record).toMatchObject({ matches: 44, won: 27, drawn: 1, kills: 500, shots: 0 }); expect(p.played.map(x => [x.id, x.at, x.change, x.film])).toEqual([[0, 7, null, null], [0, 6, null, null], [0, 5, 14, null], [0, 4, null, null], [0, 3, null, null]]); expect(p.split.map(x => [x.queue, x.mode, x.map, x.matches, x.won, x.drawn, x.kills])).toEqual([[null, 1, 'drydock', 3, 1, 1, 15], ['ranked', 0, 'foundry', 1, 1, 0, 20]])
      expect(s.ladder.board('duel', 'pad')).toMatchObject({ all: 2, rows: [{ place: 1, name: 'Ada' }, { place: 2, name: 'Bo' }] }); expect(p.since).toBe(7); expect(p.graph).toEqual([]); s.end()
    }
    const was = new Database(`${file}.before`, { readonly: true }); expect(was.query('PRAGMA table_info(rating)').all().length).toBe(7); expect(was.query('SELECT rating FROM rating').values().length).toBe(3); was.close()
    const fresh = `${dir}/new.db`; new Store(fresh).end(); new Store(fresh).end(); expect(existsSync(`${fresh}.before`)).toBe(false)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('ranked: five placements, then a division; new ones are shielded, the first win of a day gives more, and the first match of a day costs nothing', async () => {
  const { s, a, b, play } = await pair(), NEXT = '2026-12-26', LATER = '2026-12-27'
  for (let i = 0; i < PLACEMENTS - 1; i++) expect(play(0).get(a)).toMatchObject({ sr: null, played: i + 1, change: 0 }); const placed = play(0); expect(placed.get(a)!.sr).toBeGreaterThan(placed.get(b)!.sr!); expect(s.ladder.board('duel', 'pad').all).toBe(2)
  // Whoever has won five placements today has had the first win of the day, whatever it was worth.
  expect(s.ladder.ratings(a, DAY)[0]).toMatchObject({ shield: SHIELDS, first: false, spare: false, place: 1, played: 5, won: 5, streak: 5 }); expect(play(0).get(a)!.parts.map(p => p.note)).toEqual(['', 'streak'])
  expect(s.ladder.ratings(a, NEXT)[0]).toMatchObject({ first: true, spare: true })
  const won = play(0, NEXT).get(a)!; expect(won.parts.map(p => p.note)).toEqual(['', 'first', 'streak']); expect(won.change).toBe(won.parts.reduce((n, p) => n + p.change, 0)); expect(s.ladder.ratings(b, NEXT)[0]).toMatchObject({ first: true, spare: false })
  // One of the three free losses in the new division went on the first day. The one of today was the first match of the day, so two are left, and then it costs.
  for (const shield of [1, 0]) expect(play(0, NEXT).get(b)).toMatchObject({ change: 0, note: 'new', shield }); expect(play(0, NEXT).get(b)!.change).toBeLessThan(-7); expect(play(0, LATER).get(b)).toMatchObject({ change: 0, note: 'day' })
  // Leaving costs fifty, whatever is free, and nobody goes below nothing.
  expect(play(0, LATER, 1).get(b)!.note).toBe('left'); for (let i = 0; i < 60; i++) play(0, LATER, 1); expect(s.ladder.rating(b, 'duel', 'pad')).toMatchObject({ sr: 0 }); expect(s.ladder.rating(b, 'duel', 'pad').rating).toBeGreaterThanOrEqual(0)
})

test('ranked: a win never looks small beside a loss, and both say why they are worth more or less than usual', () => {
  const m = { hope: 0.5, left: false, short: false, day: DAY, played: 50, last: null }, at = (sr: number): Standing => ({ sr, streak: 0, shield: 0, reached: 6, spared: DAY, paid: DAY }), one = (sr: number, won: number, hope = 0.5) => settle(at(sr), { ...m, rating: 1000, won, hope }).parts
  const home = fair(1000); expect(one(home, 1)).toEqual([{ note: '', change: 27 }]); expect(one(home, 0)).toEqual([{ note: '', change: -24 }])
  // Far below or above where they belong, against even sides.
  expect(one(home - 1700, 1)[0]).toMatchObject({ change: 57, why: 'above' }); expect(one(home - 1700, 0)[0]).toMatchObject({ change: -8, why: 'above' }); expect(one(home + 3000, 1)[0]).toMatchObject({ change: 15, why: 'below' }); expect(one(home + 3000, 0)[0]).toMatchObject({ change: -38, why: 'below' })
  expect(one(home, 1, 0.2)[0]).toMatchObject({ change: 42, why: 'strong' }); expect(one(home, 0, 0.8)[0]).toMatchObject({ change: -38, why: 'weak' }); expect(one(home + 3000, 1, 0.995)[0]).toMatchObject({ change: 1 })
  // Whoever plays little is not lifted far above those who are as good and play a lot: free losses and bonuses are for each day, not for each match.
  let dice = 7; const rnd = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  for (const [per, most] of [[3, 1300], [10, 600]]) { let all = 0; for (let k = 0; k < 40; k++) { let s = at(home); for (let i = 0; i < 300; i++) s = settle(s, { ...m, rating: 1000, won: rnd() < 0.5 ? 1 : 0, day: `${Math.floor(i / per)}` }).to; all += s.sr! - home } expect(all / 40).toBeWithin(0, most) }
})

test('a day of ranked begins at night in America, so that no evening is cut in two', () => {
  expect(dayOf(Date.parse('2026-12-26T00:30:00Z'))).toBe('2026-12-25'); expect(dayOf(Date.parse('2026-12-26T09:59:00Z'))).toBe('2026-12-25'); expect(dayOf(Date.parse('2026-12-26T10:00:00Z'))).toBe('2026-12-26')
  for (const at of ['2026-12-26T09:59:59.999Z', '2026-12-25T10:00:00Z', '2026-12-25T23:00:00Z']) expect(new Date(dayStart(Date.parse(at))).toISOString()).toBe('2026-12-25T10:00:00.000Z')
})

test('ranked: SR goes where the rating is, and no further, and nobody is placed above the fourth division without a season behind them', () => {
  const m = { hope: 0.5, won: 1, left: false, short: false, day: DAY, played: 5, last: null }, none: Standing = { sr: null, streak: 0, shield: 0, reached: 0, spared: '', paid: '' }
  expect(settle(none, { ...m, rating: 3000 }).to.sr).toBe(5000); expect(settle(none, { ...m, rating: 3000, last: 10500 }).to.sr).toBe(DIVISIONS[5].from); expect(settle(none, { ...m, rating: 1000 }).to.sr).toBe(1800)
  // Somebody who wins every other match ends up near what they are good for, wherever they were put.
  for (const from of [300, 6000]) { let s: Standing = { ...none, sr: from, reached: divisionAt(from) }; for (let i = 0; i < 600; i++) s = settle(s, { ...m, rating: 1200, won: i % 2, played: 9, day: `${i >> 3}` }).to; expect(s.sr).toBeWithin(fair(1200) - 100, fair(1200) + 1000) }
  // The last two divisions are for the best few in a hundred, and those do get there: a season of made-up people ends with one in a hundred above 1600 and one in ten above 1410 (tools/ladder.ts).
  expect(divisionAt(fair(1410))).toBe(4); expect(divisionAt(fair(1500))).toBe(5); expect(divisionAt(fair(1600))).toBe(6); for (let r = 700; r < 2400; r += 10) expect(fair(r + 10)).toBeGreaterThanOrEqual(fair(r))
  let good: Standing = { ...none, sr: 5000, reached: 3 }; for (let i = 0; i < 200; i++) good = settle(good, { ...m, rating: 1650, won: i % 2, played: 9, day: `${i >> 3}` }).to; expect(divisionAt(good.sr!)).toBe(6)
  expect(rankName(10400, 12)).toBe('Top 250, #12'); expect(rankName(10400, 251)).toBe('Slammer'); expect(rankName(0)).toBe('Iron I')
})

test('a new season: places are written down, ratings move toward the middle, everybody is placed again, and the last one stays on the card', async () => {
  const { s, a, b, play } = await pair(); for (let i = 0; i < 8; i++) play(0); const was = s.ladder.rating(a, 'duel', 'pad'); s.ladder.say(AT); expect(s.ladder.ends).toBe(AT); expect(s.ladder.turn()).toBe(2); expect(s.ladder.ends).toBeNull()
  expect(s.ladder.rating(a, 'duel', 'pad')).toMatchObject({ sr: null, played: 0, won: 0, streak: 0, last: was.sr }); expect(s.ladder.rating(a, 'duel', 'pad').rating).toBeCloseTo(1000 + (was.rating - 1000) * 0.75); expect(s.ladder.ratings(a, DAY)[0]).toMatchObject({ sr: null, place: 0, last: { season: 1, sr: was.sr, place: 1 } }); expect(s.ladder.ratings(b, DAY)[0].last!.place).toBe(2)
  expect(s.ladder.board('duel', 'pad')).toEqual({ all: 0, rows: [] }); for (let i = 0; i < PLACEMENTS; i++) play(1); expect(s.ladder.board('duel', 'pad').all).toBe(2)
  // What was played before is still theirs, apart from this season.
  s.history.write(kept({ season: 1 }), [{ account: a, seconds: 480 }, { account: b, seconds: 480 }]); s.history.write(kept({ season: 2 }), [{ account: a, seconds: 480 }, { account: b, seconds: 480 }]); expect(s.history.profile(a, false, DAY)!.split.map(x => [x.now, x.matches]).sort()).toEqual([[false, 1], [true, 1]])
})

test('the leaderboard has 250 places, in the same order as the place on everybody\'s card', async () => {
  const s = new Store(':memory:'), db = s['db']
  db.transaction(() => { for (let i = 1; i <= 300; i++) { db.query("INSERT INTO account (id, name, pass, made, look) VALUES (?, ?, '', 0, ?)").run(i, `P${i}`, i % 2 ? JSON.stringify({ ...plain(), patch: i % 40, card: 3 }) : null); db.query("INSERT INTO rating (account, queue, input, rating, best, played, won, sr, season_played, season_won) VALUES (?, 'squad', 'mouse', 1000, 1000, 9, 4, ?, 9, ?)").run(i, i > 290 ? null : 1000 + (i >> 2), i % 3) } })()
  const { all, rows } = s.ladder.board('squad', 'mouse'); expect(all).toBe(290); expect(rows.length).toBe(250); expect(rows.map(r => r.place)).toEqual(rows.map((_, i) => i + 1)); for (const r of rows) expect(s.ladder.ratings(Number(r.name.slice(1)), DAY)[0].place).toBe(r.place); expect(rows.find(r => r.name === 'P281')).toMatchObject({ patch: 1, card: 3 })
})

test('a match is kept whole, everybody\'s page adds up, and a private one is only seen by those who were in it', async () => {
  const { s, a, b } = await pair(), who = [{ account: a, seconds: 470 }, { account: b, seconds: 480 }]
  s.keep(s.account(a)!, { look: { ...plain(), tag: 'ACE' }, gun: 0, camos: [] }); const id = s.history.write(kept({ lines: [line({ sr: 1850, change: 41 }), line({ seat: 1, team: 1, name: 'B', sr: 1700, change: -30, left: true })] }), who), secret = s.history.write(kept({ kind: 'private', queue: null, input: null, at: AT + 5 }), [who[0], { account: null, seconds: 480 }])
  s.history.write(kept({ kind: 'casual', queue: null, input: null, mode: 1, winner: 2, score: [3, 3], at: AT - 5 }), who)
  const g = s.history.game(id, b)!; expect(g).toMatchObject({ id, map: 'foundry', score: [250, 190], film: 'reel', winner: 0 }); expect(g.lines.map(l => [l.name, l.me, l.look?.tag ?? null, l.guns.length])).toEqual([['A', false, 'ACE', 2], ['B', true, null, 2]]); expect(JSON.stringify(g)).not.toContain('account')
  expect(s.history.game(secret, a)).not.toBeNull(); expect(s.history.game(secret, b)).toBeNull(); expect(s.history.game(secret, null)).toBeNull(); expect(s.history.game(99, a)).toBeNull()
  const own = s.history.profile(a, true, DAY)!, seen = s.history.profile(a, false, DAY)!; expect(own.played.map(p => p.id).includes(secret)).toBe(true); expect(seen.played.map(p => p.id).includes(secret)).toBe(false)
  // Private matches add nothing to a record, a draw is neither won nor lost, and leaving is no win.
  expect(own.split.map(x => [x.mode, x.won, x.drawn])).toEqual(expect.arrayContaining([[0, 1, 0], [1, 0, 1]])); expect(own.record).toMatchObject({ matches: 2, won: 1, drawn: 1, kills: 40, seconds: 940, shots: 600, hits: 180, firsts: 2, clutches: 2 }); expect(own.guns).toEqual([{ gun: 0, kills: 30, shots: 500, hits: 160, heads: 10 }, { gun: 4, kills: 10, shots: 100, hits: 20, heads: 2 }]); expect(own.form).toEqual([1, 0.5]); expect(own.graph).toEqual([{ queue: 'duel', input: 'pad', at: AT, sr: 1850, id }])
  expect(own.split.map(x => [x.queue, x.mode, x.a])).toEqual(expect.arrayContaining([['duel', 0, 60], [null, 1, 60]])); expect(own.best).toMatchObject({ kills: 20, streak: 7 }); expect(s.history.profile(b, true, DAY)!.record.won).toBe(0); expect(s.history.profile(77, true, DAY)).toBeNull()
})

test('a ranked draw is neither won nor lost, on the card, on the leaderboard and in a database from before draws were counted', async () => {
  const dir = mkdtempSync(`${tmpdir()}/slam-drawn-`), file = `${dir}/slam.db`
  try {
    let s = new Store(file); const [a, b] = [(await s.signUp('Ada', 'long enough'))!.id, (await s.signUp('Bo', 'long enough'))!.id], who = [{ account: a, seconds: 9 }, { account: b, seconds: 9 }]
    for (let i = 0; i < PLACEMENTS + 2; i++) { const winner = i % 3; s.ladder.settle([{ key: a, account: a, team: 0, left: false }, { key: b, account: b, team: 1, left: false }], winner, 'duel', 'pad', DAY); s.history.write(kept({ winner, at: AT + i, lines: [line(), line({ seat: 1, team: 1 })] }), who) }
    const right = () => { for (const id of [a, b]) { const p = s.history.profile(id, true, DAY)!, won = id === a ? 3 : 2; expect(p.ratings[0]).toMatchObject({ played: 7, won, drawn: 2 }); expect(p.record).toMatchObject({ matches: 7, won, drawn: 2 }); expect(p.split[0]).toMatchObject({ matches: 7, won, drawn: 2 }) } expect(s.ladder.board('duel', 'pad').rows.map(r => r.drawn)).toEqual([2, 2]) }
    right(); s.end(); const old = new Database(file); for (const [t, c] of [['rating', 'season_drawn'], ['record', 'drawn'], ['sums', 'drawn']]) old.run(`ALTER TABLE ${t} DROP COLUMN ${c}`); old.close()
    s = new Store(file); right(); s.end()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('who lost with as many points has lost, and does not see a draw: a match can be decided by how far the core was carried, or by who walked out', async () => {
  const { s, a, b } = await pair(), who = [{ account: a, seconds: 470 }, { account: b, seconds: 480 }], both = (left = false) => [line({ sr: 1850, change: 30 }), line({ seat: 1, team: 1, name: 'B', sr: 1700, change: -30, left })]
  s.history.write(kept({ mode: 2, score: [4, 4], winner: 0, lines: both() }), who); s.history.write(kept({ score: [0, 0], winner: 0, at: AT + 1, lines: both(true) }), who); s.history.write(kept({ score: [3, 3], winner: 2, at: AT + 2, lines: both(true) }), who)
  expect(s.history.profile(a, true, DAY)!.played.map(p => p.won)).toEqual([0.5, 1, 1]); const seen = s.history.profile(b, true, DAY)!; expect(seen.played.map(p => [p.won, p.left])).toEqual([[0, 1], [0, 1], [0, 0]]); expect(seen.form).toEqual([0, 0, 0])
})

test('the boxes for the placement matches show these, not those of the season before or of long ago', () => {
  // Newest first, as the server tells them. A quick match and one in fours lie between.
  const was = (id: number, won: number, more = {}) => ({ id, won, kind: 'ranked', queue: 'duel', input: 'pad', ...more }), c = { played: [was(9, 1), was(8, 0, { kind: 'casual' }), was(7, 0), was(6, 1, { queue: 'squad' }), was(5, 1), was(4, 1), was(3, 1)] } as unknown as Parameters<typeof form>[0]
  expect(form(c, 'duel', 'pad', 2)).toEqual([0, 1]); expect(form(c, 'duel', 'pad', 0)).toEqual([])
  // What is no longer on the list stays open, and the rest keeps its place.
  expect(form(c, 'duel', 'pad', 7)).toEqual([-1, -1, 1, 1, 1, 0, 1]); expect(form(null, 'duel', 'pad', 2)).toEqual([-1, -1])
  // With the results of a match nobody knows whether it is on the list already.
  expect(form(c, 'duel', 'pad', 1, 9)).toEqual([0]); expect(form(c, 'duel', 'pad', 1, 10)).toEqual([1])
})

test('a match is kept with its parts, whoever watched a private one may look at it, and the matches of a series know each other', async () => {
  const { s, a, b } = await pair(), coach = (await s.signUp('Coach', 'long enough'))!.id, who = [a, b].map(account => ({ account, seconds: 400 })), legs = [{ at: 0, secs: 60, score: [40, 12], kills: [5, 3], by: 0, zone: 0, first: [0, 1] }] as Kept['legs']
  const one = s.history.write(kept({ kind: 'private', legs }), who, { seen: [coach], series: 0, swap: false }), two = s.history.write(kept({ kind: 'private', mode: 1, score: [2, 6], winner: 1 }), who, { seen: [], series: one, swap: true }), alone = s.history.write(kept({ kind: 'private' }), who)
  expect(s.history.game(one, coach)!.legs).toEqual(legs); expect(s.history.game(two, coach)).toBeNull(); expect(s.history.game(one, null)).toBeNull(); expect(s.history.game(alone, a)!.series).toEqual([])
  const all = s.history.game(two, a)!.series; expect(all.map(c => [c.id, c.swap, c.score, c.winner])).toEqual([[one, false, [250, 190], 0], [two, true, [2, 6], 1]]); expect(s.history.game(one, b)!.series).toEqual(all)
})
