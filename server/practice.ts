/** The boards of the Range. Nobody is believed: whoever sends a run sends every move of it, and it is played again here under the rules. What comes of that is what counts. */
import type { Database } from 'bun:sqlite'
import { catless, inHand, tidyLoad } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { range } from '../shared/maps/range.ts'
import { Bench } from '../shared/practice/bench.ts'
import { better, type Card } from '../shared/practice/drill.ts'
import { cardOf, keyOf } from '../shared/practice/list.ts'
import { LONGEST, Player, unpack, type Tape } from '../shared/practice/tape.ts'
import type { PracticeBoard, PracticeRun } from '../shared/record.ts'

/** So many wait at most, so long one turn takes, and so long the matches of the server have the thread to themselves in between, in ms. */
const LINE = 12, TURN = 2, REST = 4
const ROWS = 100, INPUTS = ['pad', 'mouse'] as const
type Input = (typeof INPUTS)[number]
const inputOf = (x: unknown): Input => (x === 'pad' ? 'pad' : 'mouse')
/** Whether fewer is better. */
const up = (c: Card) => (c.unit === '%' ? 'DESC' : 'ASC')

/** What somebody sent as a run, or nothing when it cannot be one. */
export function tapeFrom(b: Record<string, unknown>): { card: Card; tape: Tape } | null {
  const card = typeof b.card === 'string' ? cardOf(b.card) : undefined, whole = (x: unknown, most: number) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= most
  if (!card || !whole(b.seed, 2e9) || !whole(b.tick, 1e9) || typeof b.moves !== 'string' || b.moves.length > LONGEST * 28) return null
  const moves = unpack(new Uint8Array(Buffer.from(b.moves, 'base64'))); return moves && { card, tape: { card: card.id, load: catless(tidyLoad(b.load)), seed: b.seed as number, tick: b.tick as number, moves } }
}

export class Practice {
  private bench: Bench | null = null; private last: Promise<unknown> = Promise.resolve(); private waiting = new Set<number>()
  constructor(private db: Database, private rules: WebAssembly.Module) {
    db.run('CREATE TABLE IF NOT EXISTS run (account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, card TEXT NOT NULL, input TEXT NOT NULL, x REAL NOT NULL, at INTEGER NOT NULL, tape BLOB, PRIMARY KEY (card, input, account))')
    db.run('CREATE INDEX IF NOT EXISTS run_order ON run (card, input, x)')
  }
  /** Plays a run again, a little at a time, and says what came of it. */
  private async again(card: Card, tape: Tape) {
    const p = new Player((this.bench ??= new Bench(Core.now(this.rules), range, tape.load)), tape, card)
    for (let more = true; more; ) { const till = performance.now() + TURN; do more = p.go(20); while (more && performance.now() < till); if (more) await Bun.sleep(REST) }
    return p.drill.result
  }
  /** Takes a run in. Answers what it was worth, or null when it does not come to anything, or a word when there is no room for it now. */
  async take(account: number, b: Record<string, unknown>): Promise<PracticeRun | null | 'busy'> {
    const got = tapeFrom(b); if (!got) return null
    if (this.waiting.has(account) || this.waiting.size >= LINE) return 'busy'
    this.waiting.add(account); const turn = this.last.then(() => this.again(got.card, got.tape)); this.last = turn.catch(() => {})
    try {
      const x = await turn; if (x === null) return null
      const key = keyOf(got.card, inHand(got.tape.load).gun), input = inputOf(b.input), was = this.of(account, key, input)
      if (better(got.card, x, was)) this.db.query('INSERT INTO run (account, card, input, x, at, tape) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO UPDATE SET x = ?4, at = ?5, tape = ?6').run(account, key, input, x, Date.now(), got.card.guns ? null : Buffer.from(JSON.stringify({ load: got.tape.load, seed: got.tape.seed, tick: got.tape.tick, moves: b.moves })))
      return { x, best: better(got.card, x, was) ? x : was!, place: this.place(got.card, key, input, account)! }
    } finally { this.waiting.delete(account) }
  }
  private of(account: number, key: string, input: Input) { return this.db.query<{ x: number }, [string, string, number]>('SELECT x FROM run WHERE card = ? AND input = ? AND account = ?').get(key, input, account)?.x ?? null }
  private place(c: Card, key: string, input: Input, account: number) {
    const x = this.of(account, key, input); if (x === null) return null
    return 1 + this.db.query<{ n: number }, [string, string, number]>(`SELECT count(*) AS n FROM run WHERE card = ? AND input = ? AND x ${c.unit === '%' ? '>' : '<'} ?`).get(key, input, x)!.n
  }
  /** The best of everybody, and where whoever asks stands. */
  board(id: string, gun: number, by: string, me: number | null): PracticeBoard | null {
    const c = cardOf(id), input = inputOf(by); if (!c) return null
    const key = keyOf(c, gun), rows = this.db.query<{ name: string; x: number }, [string, string, number]>(`SELECT name, x FROM run JOIN account ON account.id = run.account WHERE card = ? AND input = ? ORDER BY x ${up(c)}, at LIMIT ?`).all(key, input, ROWS)
    return { rows, mine: me === null ? null : { x: this.of(me, key, input), place: this.place(c, key, input, me) } }
  }
  /** The run at the top of a race, to run against. */
  first(id: string, by: string) {
    const c = cardOf(id); if (!c || c.guns) return null
    const r = this.db.query<{ name: string; x: number; tape: Uint8Array | null }, [string, string]>(`SELECT name, x, tape FROM run JOIN account ON account.id = run.account WHERE card = ? AND input = ? ORDER BY x ${up(c)}, at LIMIT 1`).get(c.id, inputOf(by))
    return r?.tape ? { name: r.name, x: r.x, tape: JSON.parse(Buffer.from(r.tape).toString()) as unknown } : null
  }
}
