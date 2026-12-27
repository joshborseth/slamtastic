/** Keeps the film of every ranked and private match, as long as there is room for it, and hands it to whoever has its name. The names cannot be guessed, so a link is as good as an invitation. */
import { Database } from 'bun:sqlite'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliDecompress, gzip } from 'node:zlib'
import { NOTES_MOST, tidyNotes, type FilmCard, type Note } from '../shared/film.ts'
import * as L from '../shared/layout.ts'
import { readSnapshot, TICK, type Who } from '../shared/net.ts'
import type { Sim } from '../shared/sim.ts'
import type { Camera, Shoot } from './arena.ts'
import type { Packed, Reel } from './filming.ts'

/** Shorter than this is no match, in steps. */
const SHORT = 20 * 60, LISTED = 60, SECOND = 60
/** The side of those who watched a match. */
const WATCHED = 2
const whole = promisify<Uint8Array, Buffer>(brotliDecompress), zip = promisify<Uint8Array, Buffer>(gzip)
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export class Films {
  private db: Database
  /** Films of a server that keeps nothing on the disk. */
  private held = new Map<string, Uint8Array>()
  /** What is still being packed, so that whoever asks at once waits for it. */
  private packing = new Map<string, Promise<void>>()
  /** The thread that writes them, from the first film on, and who waits for one of it. */
  private hand: Worker | null = null; private waiting = new Map<string, { done(b: Uint8Array): void; lost(e: Error): void }>()
  /** When it last said something. */
  private heard = 0
  /** `dir` is where they lie, or '' to keep them only as long as the server runs, `most` how many bytes there is room for, and `silent` how long the thread may say nothing while somebody waits. */
  constructor(private dir: string, private most = 2e9, private silent = 30e3) {
    if (dir) mkdirSync(dir, { recursive: true })
    this.db = new Database(dir ? join(dir, 'films.db') : ':memory:', { create: true, strict: true })
    this.db.run('PRAGMA journal_mode = WAL'); this.db.run('PRAGMA synchronous = NORMAL')
    this.db.run('CREATE TABLE IF NOT EXISTS films (id TEXT PRIMARY KEY, at INTEGER NOT NULL, size INTEGER NOT NULL, card TEXT NOT NULL)')
    this.db.run('CREATE TABLE IF NOT EXISTS seats (film TEXT NOT NULL, account INTEGER NOT NULL, team INTEGER NOT NULL, PRIMARY KEY (account, film))')
    this.db.run('CREATE TABLE IF NOT EXISTS notes (film TEXT NOT NULL, team INTEGER NOT NULL, notes TEXT NOT NULL, PRIMARY KEY (film, team))')
  }
  /** How many bytes all of them take. */
  get size() { return this.db.query<{ n: number }, []>('SELECT coalesce(sum(size), 0) AS n FROM films').get()!.n }

  private writer() {
    if (this.hand) return this.hand
    const w = (this.hand = new Worker(new URL('./filming.ts', import.meta.url).href, { ref: false }))
    w.onmessage = ({ data: { id, bytes, error } }: MessageEvent<Packed>) => { this.heard = Date.now(); const l = this.waiting.get(id); this.waiting.delete(id); if (bytes) l?.done(bytes); else l?.lost(new Error(error)) }
    w.onerror = e => this.lose(w, e.message)
    return w
  }
  /** What it was writing is lost. The next match gets a new one. */
  private lose(w: Worker, why: string) { if (this.hand === w) this.hand = null; w.terminate(); for (const l of this.waiting.values()) l.lost(new Error(why)); this.waiting.clear() }
  /** Whoever wants a film, and the server when it goes, wait for the thread, so it must not be silent for ever. */
  private watch(id: string, w: Worker) { setTimeout(() => { if (!this.waiting.has(id)) return; if (Date.now() - this.heard < this.silent) this.watch(id, w); else this.lose(w, 'The thread that writes films has gone silent') }, this.silent).unref() }
  /** The camera runs. */
  roll(s: Shoot): Camera {
    const w = this.writer(), id = Buffer.from(crypto.getRandomValues(new Uint8Array(9))).toString('base64url'), teams = new Map<number, number>()
    const names: string[] = [], tell = (r: Omit<Reel, 'id'>) => w.postMessage({ id, ...r } satisfies Reel), cast = (who: Who[], accounts: readonly (number | null)[]) => { for (const x of who) { names[x.seat] = x.name; const a = accounts[x.seat]; if (a != null) teams.set(a, x.team) } tell({ steps, cast: who }); steps = [] }
    let steps: Uint8Array[] = [], last: Uint8Array | null = null, n = 0; cast(s.who, s.accounts)
    return {
      cast,
      add: (sim: Sim) => { steps.push((last = sim.view())); if (!(++n % SECOND)) { tell({ steps }); steps = [] } },
      end: (winner, watched = []) => {
        for (const a of watched) if (!teams.has(a)) teams.set(a, WATCHED)
        if (n < SHORT || !last || this.hand !== w) { tell({ end: null }); return null }
        const { match, seen } = readSnapshot(last.buffer as ArrayBuffer), at = Date.now(), score: [number, number] = [match[L.Match.score_a], match[L.Match.score_b]], { run, map, mode, limit, kind, pro, teams: sides, front } = s
        const card: FilmCard = { id, at, map, mode, kind, pro, score, winner, seconds: Math.round(n * TICK), teams: sides, front, who: seen.map(x => ({ name: names[x.seat] ?? '', team: x.team, kills: x.kills, deaths: x.deaths })) }
        const bytes = new Promise<Uint8Array>((done, lost) => this.waiting.set(id, { done, lost })); this.watch(id, w); tell({ steps, end: { run, map, mode, limit, kind, pro, at, score, winner, teams: sides, front } })
        this.packing.set(id, bytes.then(b => this.keep(card, b, teams)).catch(e => console.error(e)).finally(() => this.packing.delete(id)))
        return id
      },
    }
  }
  private async keep(card: FilmCard, b: Uint8Array, teams: Map<number, number>) {
    if (this.dir) await Bun.write(join(this.dir, `${card.id}.film`), b); else this.held.set(card.id, b)
    this.db.transaction(() => { this.db.run('INSERT INTO films VALUES (?, ?, ?, ?)', [card.id, card.at, b.length, JSON.stringify(card)]); for (const [a, team] of teams) this.db.run('INSERT INTO seats VALUES (?, ?, ?)', [card.id, a, team]) })()
    // The oldest make room.
    for (let over = this.size - this.most; over > 0;) { const old = this.db.query<{ id: string; size: number }, []>('SELECT id, size FROM films ORDER BY at LIMIT 1').get(); if (!old || old.id === card.id) break; over -= old.size; this.drop(old.id) }
  }
  private drop(id: string) { this.held.delete(id); if (this.dir) rmSync(join(this.dir, `${id}.film`), { force: true }); for (const t of ['films', 'seats', 'notes']) this.db.run(`DELETE FROM ${t} WHERE ${t === 'films' ? 'id' : 'film'} = ?`, [id]) }

  /** The matches somebody played or watched, the last one first. */
  list(account: number): FilmCard[] { return this.db.query<{ card: string; team: number }, [number, number]>('SELECT card, team FROM seats JOIN films ON films.id = seats.film WHERE account = ? ORDER BY at DESC LIMIT ?').all(account, LISTED).map(r => ({ ...(JSON.parse(r.card) as FilmCard), team: r.team })) }
  card(id: string): FilmCard | null { const r = this.db.query<{ card: string }, [string]>('SELECT card FROM films WHERE id = ?').get(id); return r && (JSON.parse(r.card) as FilmCard) }
  private side(id: string, account: number) { return this.db.query<{ team: number }, [string, number]>('SELECT team FROM seats WHERE film = ? AND account = ?').get(id, account)?.team ?? -1 }
  async bytes(id: string): Promise<Uint8Array | null> { await this.packing.get(id); if (!this.card(id)) return null; try { return this.dir ? await Bun.file(join(this.dir, `${id}.film`)).bytes() : this.held.get(id) ?? null } catch { return null } }

  /** Everything below /api/film. `me` is the account of whoever asks. */
  async api(q: Request, path: string, me: number | null): Promise<Response> {
    const id = new URL(q.url).searchParams.get('id') ?? ''
    if (path === '/api/films') {
      // `ids` are films the browser remembers: guests have no list here. The last one may still be packed.
      const ids = new Set(new URL(q.url).searchParams.get('ids')?.split(',').slice(0, LISTED)); await Promise.all([...ids].map(id => this.packing.get(id)))
      const l = me === null ? [] : this.list(me); for (const f of l) ids.delete(f.id)
      return json([...l, ...[...ids].flatMap(id => this.card(id) ?? [])].sort((a, b) => b.at - a.at))
    }
    if (path === '/api/film') {
      const b = await this.bytes(id); if (!b) return json({ error: 'This film is no longer available.' }, 404)
      const br = q.headers.get('accept-encoding')?.includes('br')
      return new Response((br ? b : await zip(await whole(b))) as Uint8Array<ArrayBuffer>, { headers: { 'content-type': 'application/octet-stream', 'content-encoding': br ? 'br' : 'gzip', vary: 'accept-encoding', 'cache-control': 'private, max-age=31536000, immutable' } })
    }
    // Notes are for those who played on the same side. Whoever watched has their own, and hands them to a side with `to`.
    if (path === '/api/film/notes') {
      await this.packing.get(id); const team = me === null ? -1 : this.side(id, me), read = (of: number) => JSON.parse(this.db.query<{ notes: string }, [string, number]>('SELECT notes FROM notes WHERE film = ? AND team = ?').get(id, of)?.notes ?? '[]') as Note[], own = team === WATCHED ? -me! : team
      if (q.method === 'GET') return json({ team, notes: team < 0 ? [] : read(own) })
      if (team < 0) return json({ error: 'Only those who played or watched this match can add notes.' }, 403)
      const sent = tidyNotes((await q.json().catch(() => null) as { notes?: unknown } | null)?.notes), to = team === WATCHED ? ['0', '1'].indexOf(new URL(q.url).searchParams.get('to') ?? '') : -1
      // Handed over once more, they take the place of what the same person handed over before.
      const text = JSON.stringify(to < 0 ? sent : [...read(to).filter(n => n.by !== me), ...sent.map(n => ({ ...n, by: me! }))].sort((a, b) => a.from - b.from)); if (text.length > NOTES_MOST) return json({ error: 'This film has no room for more notes.' }, 413)
      this.db.run('INSERT INTO notes VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET notes = excluded.notes', [id, to < 0 ? own : to, text]); return json({})
    }
    return json({ error: 'Not found' }, 404)
  }
  /** Before the server goes: what is being packed is finished. */
  async end() { await Promise.all(this.packing.values()); this.hand?.terminate(); this.hand = null; this.db.close() }
}
