/** What broke in the pages of the players (client/oops.ts). The same thing in the same release on the same card is one row that counts. `bun tools/oops.ts` shows them. */
import type { Database } from 'bun:sqlite'
import type { Report } from '../client/oops.ts'

export type Broken = Report & { first: number; last: number; times: number }
/** So many kinds are kept. The ones not heard of for longest go first. */
const KEPT = 1000
const KINDS: readonly string[] = ['error', 'said', 'lost'] satisfies Report['kind'][]
const LONG = { what: 600, stack: 2000, build: 40, place: 60, gpu: 200, agent: 300 } as const

export class Oops {
  constructor(private db: Database, private most = KEPT) {
    db.run('CREATE TABLE IF NOT EXISTS oops (key TEXT PRIMARY KEY, kind TEXT NOT NULL, what TEXT NOT NULL, stack TEXT NOT NULL, build TEXT NOT NULL, place TEXT NOT NULL, gpu TEXT NOT NULL, agent TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, times INTEGER NOT NULL)')
  }
  /** Takes what a page says, which can be anything. True when nobody has told us of it before. */
  take(b: Record<string, unknown>, now: number) {
    if (typeof b.what !== 'string' || !b.what.trim() || !KINDS.includes(b.kind as string)) return false
    // It is shown in a shell: nothing in it may move the cursor or change colours.
    const text = (k: keyof typeof LONG) => (typeof b[k] === 'string' ? (b[k] as string).replace(/[^\P{C}\n]/gu, ' ').slice(0, LONG[k]) : ''), kind = b.kind as string
    const [what, stack, build, place, gpu, agent] = (['what', 'stack', 'build', 'place', 'gpu', 'agent'] as const).map(text)
    // Numbers differ from one time to the next: where somebody stood, how many bytes had come.
    const key = Bun.hash([kind, what.replace(/\d+/g, '#'), stack.split('\n').slice(0, 3).join(), build, gpu].join('\0')).toString(36)
    const { times } = this.db.query<{ times: number }, [string, string, string, string, string, string, string, string, number]>(`INSERT INTO oops VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, 1)
      ON CONFLICT (key) DO UPDATE SET times = times + 1, last = ?9, place = ?6 RETURNING times`).get(key, kind, what, stack, build, place, gpu, agent, Math.round(now))!
    if (times === 1) this.db.query('DELETE FROM oops WHERE key IN (SELECT key FROM oops ORDER BY last DESC, rowid DESC LIMIT -1 OFFSET ?)').run(this.most)
    return times === 1
  }
  /** The latest first. */
  list(many = 20) { return this.db.query<Broken, [number]>('SELECT kind, what, stack, build, place, gpu, agent, first, last, times FROM oops ORDER BY last DESC, rowid DESC LIMIT ?').all(many) }
}
