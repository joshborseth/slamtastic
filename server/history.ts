/** Every match that was played, and what each account has done in them. */
import type { Database } from 'bun:sqlite'
import type { Look } from '../shared/look.ts'
import { TEAMS } from '../shared/modes.ts'
import type { Queue } from '../shared/net.ts'
import type { Chapter, Kept, Leg, Line, Played, Profile, Sum } from '../shared/record.ts'
import type { Ladder } from './ladder.ts'

const SUMS = ['matches', 'won', 'kills', 'deaths', 'assists', 'damage', 'heads', 'score', 'seconds', 'shots', 'hits', 'firsts', 'clutches', 'drawn'] as const
const NOTHING = Object.fromEntries(SUMS.map(k => [k, 0])) as Sum
/** What `played` keeps of a match beyond what it did at first. */
const MORE = ['game INTEGER NOT NULL DEFAULT 0', 'queue TEXT', 'input TEXT', 'season INTEGER NOT NULL DEFAULT 1', ...['damage', 'heads', 'score', 'seconds', 'shots', 'hits', 'a', 'b', 'firsts', 'falls', 'trades', 'clutches', 'streak', 'multi', 'gone'].map(c => `${c} INTEGER NOT NULL DEFAULT 0`), 'sr INTEGER', 'film TEXT', 'team INTEGER NOT NULL DEFAULT -1']
const up = (table: string, key: readonly string[], add: readonly string[]) => `INSERT INTO ${table} (${[...key, ...add].join()}) VALUES (${[...key, ...add].map((_, i) => `?${i + 1}`).join()}) ON CONFLICT (${key.join()}) DO UPDATE SET ${add.map((c, i) => `${c} = ${c} + ?${key.length + i + 1}`).join()}`
const RECORD = up('record', ['account'], SUMS), SUMMED = up('sums', ['account', 'season', 'queue', 'mode', 'map'], [...SUMS, 'a', 'b']), ARMS = up('arms', ['account', 'gun'], ['kills', 'shots', 'hits', 'heads'])
/** Neither won nor lost. The match itself says so, and only for one from before those were kept the points have to. */
const DREW = 'NOT p.won AND NOT p.gone AND ifnull(g.winner = 2, p.mine = p.theirs)'
const total = (cs: readonly string[]) => cs.map(c => `sum(${c}) AS ${c}`).join()

export class History {
  constructor(private db: Database, private ladder: Ladder) {
    db.run(`CREATE TABLE IF NOT EXISTS record (account INTEGER PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE, matches INTEGER NOT NULL, won INTEGER NOT NULL, kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL, damage INTEGER NOT NULL, heads INTEGER NOT NULL, score INTEGER NOT NULL, seconds INTEGER NOT NULL)`)
    db.run(`CREATE TABLE IF NOT EXISTS played (id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, at INTEGER NOT NULL, map TEXT NOT NULL, mode INTEGER NOT NULL, kind TEXT NOT NULL, won INTEGER NOT NULL, mine INTEGER NOT NULL, theirs INTEGER NOT NULL, kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL, change REAL)`)
    db.run('CREATE INDEX IF NOT EXISTS played_order ON played (account, at DESC)')
    db.run(`CREATE TABLE IF NOT EXISTS game (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, seconds INTEGER NOT NULL, map TEXT NOT NULL, mode INTEGER NOT NULL, kind TEXT NOT NULL, queue TEXT, input TEXT, season INTEGER NOT NULL, score_a INTEGER NOT NULL, score_b INTEGER NOT NULL, winner INTEGER NOT NULL, film TEXT, lines BLOB NOT NULL)`)
    db.run('CREATE TABLE IF NOT EXISTS arms (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, gun INTEGER NOT NULL, kills INTEGER NOT NULL, shots INTEGER NOT NULL, hits INTEGER NOT NULL, heads INTEGER NOT NULL, PRIMARY KEY (account, gun))')
    const has = (table: string) => db.query<{ name: string }, []>(`PRAGMA table_info(${table})`).all().map(c => c.name)
    // The parts of a match, who watched it, and the series it belongs to by the number of its first match.
    for (const c of ["legs TEXT NOT NULL DEFAULT '[]'", "seen TEXT NOT NULL DEFAULT '[]'", 'series INTEGER NOT NULL DEFAULT 0', 'swap INTEGER NOT NULL DEFAULT 0', "teams TEXT NOT NULL DEFAULT ''"]) if (!has('game').includes(c.split(' ')[0])) db.run(`ALTER TABLE game ADD COLUMN ${c}`)
    db.run('CREATE INDEX IF NOT EXISTS game_series ON game (series) WHERE series')
    const old = has('played'); for (const c of MORE) if (!old.includes(c.split(' ')[0])) db.run(`ALTER TABLE played ADD COLUMN ${c}`)
    for (const c of ['shots', 'hits', 'firsts', 'clutches']) if (!has('record').includes(c)) db.run(`ALTER TABLE record ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`)
    if (!has('sums').length) {
      db.run(`CREATE TABLE sums (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, season INTEGER NOT NULL, queue TEXT NOT NULL, mode INTEGER NOT NULL, map TEXT NOT NULL, ${[...SUMS, 'a', 'b'].map(c => `${c} INTEGER NOT NULL`).join()}, PRIMARY KEY (account, season, queue, mode, map))`)
      // Matches from before are added up from what was kept of them.
      db.run(`INSERT INTO sums SELECT account, 1, CASE kind WHEN 'ranked' THEN kind ELSE '' END, mode, map, count(*), sum(won), sum(kills), sum(deaths), sum(assists), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 FROM played WHERE kind != 'private' GROUP BY account, kind, mode, map`)
    }
    // Draws counted as losses once, so they are looked up in what was kept of each match.
    if (!has('record').includes('drawn')) {
      db.run('ALTER TABLE record ADD COLUMN drawn INTEGER NOT NULL DEFAULT 0'); if (!has('sums').includes('drawn')) db.run('ALTER TABLE sums ADD COLUMN drawn INTEGER NOT NULL DEFAULT 0')
      const count = (table: string, where: string) => `(SELECT count(*) FROM played p LEFT JOIN game g ON g.id = p.game WHERE p.account = ${table}.account AND ${where} AND ${DREW})`
      db.run(`UPDATE record SET drawn = ${count('record', "p.kind != 'private'")}`)
      db.run(`UPDATE sums SET drawn = ${count('sums', "p.kind != 'private' AND p.season = sums.season AND p.mode = sums.mode AND p.map = sums.map AND ifnull(p.queue, CASE p.kind WHEN 'ranked' THEN p.kind ELSE '' END) = sums.queue")}`)
      db.run(`UPDATE rating SET season_drawn = ${count('rating', "p.kind = 'ranked' AND p.season = ? AND p.queue = rating.queue AND p.input = rating.input")}`, [ladder.season])
    }
  }
  /** Keeps a match. `who` says for each line whose it is, if anybody's, and how long they were in it. Private matches are kept, but add nothing to anybody's sums.
   *  `more` is for those: the accounts that watched, and the first match of the series, or 0 if this is it, or null if there is none. */
  write(g: Omit<Kept, 'id' | 'series'>, who: readonly { account: number | null; seconds: number }[], more: { seen: number[]; series: number | null; swap: boolean } = { seen: [], series: null, swap: false }) {
    const lines = Bun.gzipSync(new TextEncoder().encode(JSON.stringify(g.lines.map(({ look: _, ...l }, i) => ({ ...l, account: who[i].account })))))
    const id = Number(this.db.query('INSERT INTO game (at, seconds, map, mode, kind, queue, input, season, score_a, score_b, winner, film, lines, legs, seen, series, swap, teams) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(g.at, g.seconds, g.map, g.mode, g.kind, g.queue, g.input, g.season, ...g.score, g.winner, g.film, lines, JSON.stringify(g.legs), JSON.stringify(more.seen), more.series ?? 0, more.swap ? 1 : 0, JSON.stringify(g.teams)).lastInsertRowid)
    if (more.series === 0) this.db.query('UPDATE game SET series = id WHERE id = ?').run(id)
    for (const [i, l] of g.lines.entries()) {
      const { account, seconds } = who[i]; if (account === null) continue
      const won = !l.left && g.winner === l.team ? 1 : 0, drawn = !l.left && g.winner > 1 ? 1 : 0, sums = [1, won, l.kills, l.deaths, l.assists, l.damage, l.heads, l.score, seconds, l.shots, l.hits, l.firsts, l.clutches, drawn]
      this.db.query('INSERT INTO played (account, at, map, mode, kind, won, mine, theirs, kills, deaths, assists, change, game, queue, input, season, damage, heads, score, seconds, shots, hits, a, b, firsts, falls, trades, clutches, streak, multi, gone, sr, film, team) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(account, g.at, g.map, g.mode, g.kind, won, g.score[l.team], g.score[1 - l.team], l.kills, l.deaths, l.assists, l.change, id, g.queue, g.input, g.season, l.damage, l.heads, l.score, seconds, l.shots, l.hits, l.a, l.b, l.firsts, l.falls, l.trades, l.clutches, l.streak, l.multi, l.left ? 1 : 0, l.sr, g.film, l.team)
      if (g.kind === 'private') continue
      this.db.query(RECORD).run(account, ...sums); this.db.query(SUMMED).run(account, g.season, g.queue ?? '', g.mode, g.map, ...sums, l.a, l.b)
      for (const [gun, kills, shots, hits, heads] of l.guns) this.db.query(ARMS).run(account, gun, kills, shots, hits, heads)
    }
    return id
  }
  /** How many ranked matches since then had the same people on opposite sides. In fours one of a side may be somebody else, or changing one friend would hide the others. */
  met(sides: readonly (readonly number[])[], since: number) {
    if (sides.some(s => !s.length)) return 0
    const side = (s: readonly number[]) => `(SELECT game, team FROM played WHERE account IN (${s.join()}) AND kind = 'ranked' AND at > ? GROUP BY game, team HAVING count(*) >= ${Math.max(1, s.length - 1)})`
    return this.db.query<{ n: number }, [number, number]>(`SELECT count(*) AS n FROM ${side(sides[0])} x JOIN ${side(sides[1])} y ON y.game = x.game AND y.team = 1 - x.team`).get(since, since)!.n
  }
  /** A whole match. A private one is only for those who were in it, played or watching. */
  game(id: number, me: number | null): Kept | null {
    const g = this.db.query<Omit<Kept, 'score' | 'lines' | 'legs' | 'series' | 'teams'> & { teams: string; score_a: number; score_b: number; lines: Uint8Array<ArrayBuffer>; legs: string; seen: string; series: number; swap: number }, [number]>('SELECT * FROM game WHERE id = ?').get(id); if (!g) return null
    const lines = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(g.lines))) as (Line & { account: number | null })[]; if (g.kind === 'private' && (me === null || !lines.some(l => l.account === me) && !(JSON.parse(g.seen) as number[]).includes(me))) return null
    const { score_a, score_b, legs, teams, seen: _, series, swap: __, ...rest } = g, all = series ? this.db.query<Omit<Chapter, 'score' | 'swap'> & { a: number; b: number; swap: number }, [number]>('SELECT id, map, mode, score_a AS a, score_b AS b, winner, swap FROM game WHERE series = ? ORDER BY id').all(series) : []
    return { ...rest, score: [score_a, score_b], legs: JSON.parse(legs) as Leg[], teams: teams ? JSON.parse(teams) : [TEAMS[0].name, TEAMS[1].name], series: all.map(({ a, b, swap, ...c }) => ({ ...c, score: [a, b], swap: !!swap })), lines: lines.map(({ account, ...l }) => ({ ...l, me: account !== null && account === me, look: account === null ? null : this.look(account) })) }
  }
  private look(account: number): Look | null { const l = this.db.query<{ look: string | null }, [number]>('SELECT look FROM account WHERE id = ?').get(account)?.look; return l ? JSON.parse(l) : null }
  /** The last matches of somebody. */
  private played(account: number, n: number, own: boolean) { return this.db.query<Played, [number, number]>(`SELECT p.game AS id, p.at, p.map, p.mode, p.kind, p.queue, p.input, CASE WHEN p.won THEN 1 WHEN ${DREW} THEN 0.5 ELSE 0 END AS won, p.gone AS "left", mine, theirs, kills, deaths, assists, damage, score, a, b, sr, change, p.film FROM played p LEFT JOIN game g ON g.id = p.game WHERE account = ? ${own ? '' : "AND p.kind != 'private'"} ORDER BY p.at DESC, p.id DESC LIMIT ?`).all(account, n) }
  /** Somebody's page. Their private matches are only for themselves. */
  profile(account: number, own: boolean, today: string): Profile | null {
    const a = this.db.query<{ name: string; look: string | null; made: number }, [number]>('SELECT name, look, made FROM account WHERE id = ?').get(account); if (!a) return null
    const { season } = this.ladder, split = this.db.query<Sum & { queue: Queue | 'ranked' | ''; mode: number; map: string; now: number; a: number; b: number }, [number, number]>(`SELECT queue, mode, map, season = ?2 AS now, ${total([...SUMS, 'a', 'b'])} FROM sums WHERE account = ?1 GROUP BY queue, mode, map, season = ?2 ORDER BY sum(matches) DESC`).all(account, season)
    const { account: _, ...record } = this.db.query<Sum & { account: number }, [number]>('SELECT * FROM record WHERE account = ?').get(account) ?? { ...NOTHING, account }
    const open = this.played(account, 10, false)
    return {
      name: a.name, look: a.look ? JSON.parse(a.look) : null, since: a.made, season: { n: season, ends: this.ladder.ends }, ratings: this.ladder.ratings(account, today), record,
      split: split.map(s => ({ ...s, queue: s.queue || null, now: !!s.now })), guns: this.db.query<{ gun: number; kills: number; shots: number; hits: number; heads: number }, [number]>('SELECT gun, kills, shots, hits, heads FROM arms WHERE account = ? ORDER BY kills DESC').all(account),
      played: this.played(account, 20, own), form: open.map(p => p.won),
      graph: this.db.query<Profile['graph'][number], [number, number]>("SELECT queue, input, at, sr, game AS id FROM (SELECT * FROM played WHERE account = ? AND kind = 'ranked' AND season = ? AND sr IS NOT NULL ORDER BY at DESC, id DESC LIMIT 400) ORDER BY at, id").all(account, season),
      best: this.db.query<Profile['best'], [number]>("SELECT ifnull(max(kills), 0) AS kills, ifnull(max(damage), 0) AS damage, ifnull(max(streak), 0) AS streak, ifnull(max(score), 0) AS score FROM played WHERE account = ? AND kind != 'private'").get(account)!,
    }
  }
}
