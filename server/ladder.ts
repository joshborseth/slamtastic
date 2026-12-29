/** Ranked: where everybody stands, seasons, and who has to wait because they left. */
import type { Database } from 'bun:sqlite'
import { plain } from '../shared/look.ts'
import type { Input, Queue, Result } from '../shared/net.ts'
import { divisionAt, fair, PLACEMENTS, settle, softened, strength, TOP, type Standing } from '../shared/ranks.ts'
import type { Ranking, Rating } from '../shared/record.ts'

/** The hidden rating everybody begins with. */
export const START = 1000
/** How many minutes somebody waits after leaving once, twice, or more often, and after how many ms without that it begins at the first again. */
const WAITS = [2, 10, 30], FORGIVEN = 86400e3
/** How far one match can move the rating: more while there is little to go by, and more in fours, where one match says less about each of them. What a season of made-up people ends with: `bun tools/ladder.ts 600 60`. */
const STEP: Record<Queue, (played: number) => number> = { duel: n => 32 + 64 * Math.exp(-n / 15), squad: n => 40 + 80 * Math.exp(-n / 20) }
/** Who comes first in the ladder, also between those with the same SR. */
const ORDER = 'r.sr DESC, r.season_won DESC, r.account'
type Row = Standing & { rating: number; /** This season. */ played: number; won: number; last: number | null }
/** One who played, however whoever asks calls them. */
export type Played<K> = { key: K; account: number; team: number; left: boolean; /** Their line was down when it ended. They win or lose with their side, but it was a player short. */ away?: boolean; /** Who came together has the same word here, and who came alone has none. */ party?: string }

export class Ladder {
  constructor(private db: Database) {
    db.run(`CREATE TABLE IF NOT EXISTS rating (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, queue TEXT NOT NULL, input TEXT NOT NULL, rating REAL NOT NULL, best REAL NOT NULL, played INTEGER NOT NULL, won INTEGER NOT NULL, PRIMARY KEY (account, queue, input))`)
    db.run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    db.run(`CREATE TABLE IF NOT EXISTS past (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, queue TEXT NOT NULL, input TEXT NOT NULL, season INTEGER NOT NULL, sr INTEGER NOT NULL, top INTEGER NOT NULL, place INTEGER NOT NULL, played INTEGER NOT NULL, won INTEGER NOT NULL, PRIMARY KEY (account, queue, input, season))`)
    db.run('CREATE TABLE IF NOT EXISTS penalty (account INTEGER PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE, times INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL)')
    const has = db.query<{ name: string }, []>('PRAGMA table_info(rating)').all().map(c => c.name), add = (...cs: string[]) => { for (const c of cs) db.run(`ALTER TABLE rating ADD COLUMN ${c}`) }
    if (!has.includes('sr')) {
      add('sr INTEGER', 'top INTEGER', 'streak INTEGER NOT NULL DEFAULT 0', 'shield INTEGER NOT NULL DEFAULT 0', 'reached INTEGER NOT NULL DEFAULT 0', "spared TEXT NOT NULL DEFAULT ''")
      // Ratings from before there was SR start where they belong.
      for (const r of db.query<{ id: number; rating: number }, [number]>('SELECT rowid AS id, rating FROM rating WHERE played >= ?').all(PLACEMENTS)) { const sr = fair(r.rating); db.query('UPDATE rating SET sr = ?1, top = ?1, reached = ?2 WHERE rowid = ?3').run(sr, divisionAt(sr), r.id) }
    }
    if (!has.includes('season_played')) {
      add("paid TEXT NOT NULL DEFAULT ''", 'season_played INTEGER NOT NULL DEFAULT 0', 'season_won INTEGER NOT NULL DEFAULT 0')
      // What was played before there were seasons belongs to the first one.
      db.run('UPDATE rating SET season_played = played, season_won = won')
    }
    if (!has.includes('season_drawn')) add('season_drawn INTEGER NOT NULL DEFAULT 0')
    db.run('DROP INDEX IF EXISTS rating_order'); db.run('CREATE INDEX IF NOT EXISTS rating_sr ON rating (queue, input, sr DESC)')
    db.run("INSERT OR IGNORE INTO meta VALUES ('season', '1')")
  }
  /** Another program may begin a new season while we run, so it is looked up each time. */
  get season() { return Number(this.db.query<{ value: string }, []>("SELECT value FROM meta WHERE key = 'season'").get()!.value) }
  /** When this season ends, if that has been said. */
  get ends() { const v = this.db.query<{ value: string }, []>("SELECT value FROM meta WHERE key = 'ends'").get()?.value; return v ? Number(v) : null }
  /** Says when this season ends, or null for not yet. It ends when somebody turns it (tools/season.ts), not by itself. */
  say(ends: number | null) { if (ends === null) this.db.run("DELETE FROM meta WHERE key = 'ends'"); else this.db.query("INSERT OR REPLACE INTO meta VALUES ('ends', ?)").run(`${ends}`) }
  /** Ends the season: everybody's standing is written down, ratings move a little toward the middle, and placements begin again. */
  turn() {
    const { season } = this
    this.db.transaction(() => {
      this.db.query(`INSERT INTO past SELECT account, queue, input, ?, sr, ifnull(top, sr), row_number() OVER (PARTITION BY queue, input ORDER BY ${ORDER.replaceAll('r.', '')}), season_played, season_won FROM rating WHERE sr IS NOT NULL`).run(season)
      for (const r of this.db.query<{ id: number; rating: number }, []>('SELECT rowid AS id, rating FROM rating').all()) this.db.query('UPDATE rating SET rating = ? WHERE rowid = ?').run(softened(r.rating, START), r.id)
      this.db.run("UPDATE rating SET sr = NULL, top = NULL, streak = 0, shield = 0, reached = 0, spared = '', paid = '', season_played = 0, season_won = 0, season_drawn = 0")
      this.db.query("UPDATE meta SET value = ? WHERE key = 'season'").run(`${season + 1}`); this.say(null)
    })()
    return season + 1
  }
  /** `rating` is the hidden one that finds even matches, the rest is what everybody sees. */
  rating(account: number, queue: Queue, input: Input): Row {
    return this.db.query<Row, [number, string, string, number]>('SELECT rating, season_played AS played, season_won AS won, sr, streak, shield, reached, spared, paid, (SELECT sr FROM past p WHERE p.account = r.account AND p.queue = r.queue AND p.input = r.input AND p.season = ?4 - 1) AS last FROM rating r WHERE account = ?1 AND queue = ?2 AND input = ?3').get(account, queue, input, this.season)
      ?? { rating: START, played: 0, won: 0, sr: null, streak: 0, shield: 0, reached: 0, spared: '', paid: '', last: null }
  }
  /** Where somebody stands in every queue, with the place among all. */
  ratings(account: number, today: string): Rating[] {
    const { season } = this
    return this.db.query<Omit<Rating, 'last' | 'first' | 'spare'> & { spared: string; paid: string }, [number]>(`SELECT queue, input, sr, top, streak, season_played AS played, season_won AS won, season_drawn AS drawn, shield, spared, paid,
      CASE WHEN sr IS NULL THEN 0 ELSE 1 + (SELECT count(*) FROM rating o WHERE o.queue = r.queue AND o.input = r.input AND (o.sr, o.season_won, -o.account) > (r.sr, r.season_won, -r.account)) END AS place FROM rating r WHERE account = ?`).all(account)
      .map(({ spared, paid, ...r }) => ({ ...r, first: paid !== today, spare: spared !== today, last: this.db.query<{ season: number; sr: number; place: number }, [number, string, string, number]>('SELECT season, sr, place FROM past WHERE account = ? AND queue = ? AND input = ? AND season < ? ORDER BY season DESC LIMIT 1').get(account, r.queue, r.input, season) }))
  }
  /** The best of a queue, with their places. With `only` it is a board of these accounts among themselves. */
  board(queue: Queue, input: Input, only?: readonly number[]): Ranking {
    const some = only ? `AND r.account IN (${only.join()})` : ''
    return {
      all: this.db.query<{ n: number }, [string, string]>(`SELECT count(*) AS n FROM rating r WHERE queue = ? AND input = ? AND sr IS NOT NULL ${some}`).get(queue, input)!.n,
      rows: this.db.query<Ranking['rows'][number], [string, string, number]>(`SELECT row_number() OVER (ORDER BY ${ORDER}) AS place, a.name, ifnull(a.look ->> 'patch', ${plain().patch}) AS patch, ifnull(a.look ->> 'card', 0) AS card, r.sr, r.streak, r.season_played AS played, r.season_won AS won, r.season_drawn AS drawn FROM rating r JOIN account a ON a.id = r.account WHERE r.queue = ? AND r.input = ? AND r.sr IS NOT NULL ${some} ORDER BY ${ORDER} LIMIT ?`).all(queue, input, TOP),
    }
  }
  /** What a match does to everybody who played it. A side wins and loses together: what counts is how strong both were.
   *  `worn` is for people who have met too often: it counts only for those who left. */
  settle<K>(all: readonly Played<K>[], winner: number, queue: Queue, input: Input, day: string, worn = false): [K, Result][] {
    const was = new Map(all.map(t => [t, this.rating(t.account, queue, input)])), means = [0, 1].map(team => { const l = all.filter(t => t.team === team); return l.length ? strength(l.map(t => was.get(t)!.rating)) : START })
    return all.map(t => {
      const old = was.get(t)!; if (worn && !t.left) return [t.key, { sr: old.sr, change: 0, note: 'again', parts: [], streak: old.streak, shield: old.shield, played: old.played, queue, input }]
      const won = !t.left && winner === t.team ? 1 : !t.left && winner > 1 ? 0.5 : 0, hope = 1 / (1 + 10 ** ((means[1 - t.team] - means[t.team]) / 400))
      // Whoever is left with a player short pays nothing for it, unless they brought that player along: else one spare account in a party would make every defeat free.
      const short = !t.left && all.some(o => o !== t && o.team === t.team && (o.left || o.away) && !(t.party && o.party === t.party)), rating = short && !won ? old.rating : Math.max(0, old.rating + STEP[queue](old.played + 1) * (won - hope)), played = old.played + 1
      const s = settle(old, { rating, hope, won, left: t.left, short, day, played, last: old.last })
      this.db.query('INSERT INTO rating (account, queue, input, rating, best, played, won, season_played, season_won, season_drawn, sr, top, streak, shield, reached, spared, paid) VALUES (?1, ?2, ?3, ?4, ?4, 1, ?5, 1, ?5, ?12, ?6, ?6, ?7, ?8, ?9, ?10, ?11) ON CONFLICT (account, queue, input) DO UPDATE SET rating = ?4, best = max(best, ?4), played = played + 1, won = won + ?5, season_played = season_played + 1, season_won = season_won + ?5, season_drawn = season_drawn + ?12, sr = ?6, top = CASE WHEN ?6 IS NULL THEN top ELSE max(ifnull(top, 0), ?6) END, streak = ?7, shield = ?8, reached = ?9, spared = ?10, paid = ?11')
        .run(t.account, queue, input, rating, won === 1 ? 1 : 0, s.to.sr, s.to.streak, s.to.shield, s.to.reached, s.to.spared, s.to.paid, won === 0.5 ? 1 : 0)
      return [t.key, { sr: s.to.sr, change: s.change, note: s.note, parts: s.parts, streak: s.to.streak, shield: s.to.shield, played, queue, input }]
    })
  }
  /** Somebody has left a match that was found or running. `mate` is one of their party: it costs them nothing the first time, and then what it costs whoever does it for the first time. */
  blame(account: number, at: number, mate = false) {
    const was = this.db.query<{ times: number; at: number }, [number]>('SELECT times, at FROM penalty WHERE account = ?').get(account), times = was && at - was.at < FORGIVEN ? was.times + 1 : 1
    this.db.query('INSERT OR REPLACE INTO penalty VALUES (?, ?, ?, ?)').run(account, times, at, at + (WAITS[Math.min(times, WAITS.length) - (mate ? 2 : 1)] ?? 0) * 60e3)
  }
  /** For how many seconds they still have to wait for that. */
  waits(account: number, at: number) { const p = this.db.query<{ until: number }, [number]>('SELECT until FROM penalty WHERE account = ?').get(account); return p ? Math.max(0, Math.ceil((p.until - at) / 1000)) : 0 }
}
