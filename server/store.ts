/** Accounts and saved soldiers, in one SQLite file with the ladder and the history. */
import { Database } from 'bun:sqlite'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { inHand, tidyClasses } from '../shared/classes.ts'
import { tidyCamos, tidyLook } from '../shared/look.ts'
import { Friends } from './friends.ts'
import { bareCode, fold, newCode } from './guard.ts'
import { History } from './history.ts'
import { Ladder } from './ladder.ts'
import { Mates } from './mates.ts'

/** `safe` is 1 when there is a recovery code. Accounts from before there were codes have none until they ask for one. */
export type Account = { id: number; name: string; look: string | null; gun: number; camos: string | null; classes: string | null; safe: number }
const WEEKS_8 = 56 * 86400e3
const SLOW = { algorithm: 'argon2id', memoryCost: 19456, timeCost: 2 } as const
const MINE = 'id, name, look, gun, camos, classes, code IS NOT NULL AS safe'

/** Accounts from before there were classes have only a gun, and new ones have nothing yet. */
export const classesOf = (a: Account) => (a.classes ? tidyClasses(JSON.parse(a.classes)) : a.look ? tidyClasses(null, a.gun) : null)

export class Store {
  readonly db: Database; readonly ladder: Ladder; readonly history: History; readonly mates: Mates; readonly friends: Friends
  /** Checked when nobody has the name, so that takes just as long and names cannot be guessed by the clock. */
  private nobody = Bun.password.hash('nobody', SLOW)
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
    this.db = new Database(file, { create: true, strict: true })
    this.db.run('PRAGMA journal_mode = WAL'); this.db.run('PRAGMA foreign_keys = ON'); this.db.run('PRAGMA busy_timeout = 2000')
    // Matches run on this same thread and must not wait for the disk. Only a power cut can take the last few seconds.
    this.db.run('PRAGMA synchronous = NORMAL')
    this.db.run(`CREATE TABLE IF NOT EXISTS account (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, pass TEXT NOT NULL, look TEXT, gun INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)`)
    this.db.run(`CREATE TABLE IF NOT EXISTS session (token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE, until INTEGER NOT NULL)`)
    const has = this.db.query<{ name: string }, []>('PRAGMA table_info(account)').all().map(c => c.name)
    for (const c of ['camos', 'classes', 'code', 'fold']) if (!has.includes(c)) this.db.run(`ALTER TABLE account ADD COLUMN ${c} TEXT`)
    // SQLite only knows that A is a. Where two old accounts differ in nothing but an Ä, the second goes by its exact name.
    this.db.run('CREATE UNIQUE INDEX IF NOT EXISTS account_fold ON account (fold)')
    for (const a of this.db.query<{ id: number; name: string }, []>('SELECT id, name FROM account WHERE fold IS NULL ORDER BY id').all()) this.db.query('UPDATE OR IGNORE account SET fold = ? WHERE id = ?').run(fold(a.name), a.id)
    // A file from an older server is copied once, as it was, before anything in it changes shape. That happens as a whole or not at all.
    const old = this.db.query<{ name: string }, []>('PRAGMA table_info(rating)').all().map(c => c.name); if (file !== ':memory:' && old.length && !old.includes('season_played') && !existsSync(`${file}.before`)) this.db.query('VACUUM INTO ?').run(`${file}.before`)
    ;[this.ladder, this.history] = this.once(() => { const ladder = new Ladder(this.db); return [ladder, new History(this.db, ladder)] as const }); this.mates = new Mates(this.db); this.friends = new Friends(this.db)
  }
  private hash(token: string) { return new Bun.CryptoHasher('sha256').update(token).digest('hex') }
  private named(name: string) { return this.db.query<Account & { pass: string; code: string | null }, [string, string]>(`SELECT ${MINE}, pass, code FROM account WHERE name = ?1 OR fold = ?2 ORDER BY name = ?1 DESC LIMIT 1`).get(name, fold(name)) }
  /** `code` is the only time anybody sees it: what is kept is a hash. */
  async signUp(name: string, password: string): Promise<(Account & { code: string }) | null> {
    const pass = await Bun.password.hash(password, SLOW), code = newCode()
    try { return { ...this.db.query<Account, [string, string, string, string, number]>('INSERT INTO account (name, fold, pass, code, made) VALUES (?, ?, ?, ?, ?) RETURNING ' + MINE).get(name, fold(name), pass, this.hash(bareCode(code)), Date.now())!, code } } catch (e) { if (String(e).includes('UNIQUE')) return null; throw e }
  }
  async logIn(name: string, password: string): Promise<Account | null> {
    const a = this.named(name), ok = await Bun.password.verify(password, a?.pass ?? await this.nobody)
    // It may have been changed while we were busy, and then the old one opens nothing any more.
    if (!a || !ok || this.named(name)?.pass !== a.pass) return null
    const { pass: _, code: __, ...mine } = a
    return mine
  }
  /** A new password for somebody who knows the old one. Everywhere but behind `token` they are logged out. */
  async setPassword(account: number, old: string, password: string, token: string) {
    const was = this.db.query<{ pass: string }, [number]>('SELECT pass FROM account WHERE id = ?').get(account)?.pass
    if (!was || !(await Bun.password.verify(old, was))) return false
    const pass = await Bun.password.hash(password, SLOW)
    if (!this.db.query('UPDATE account SET pass = ? WHERE id = ? AND pass = ?').run(pass, account, was).changes) return false
    this.db.query('DELETE FROM session WHERE account = ? AND token != ?').run(account, this.hash(token))
    return true
  }
  /** A new recovery code. The one before is worth nothing from now on. */
  renew(account: number) { const code = newCode(); this.db.query('UPDATE account SET code = ? WHERE id = ?').run(this.hash(bareCode(code)), account); return code }
  /** Whether the code is the one of this account. */
  fits(name: string, code: string) { const a = this.named(name); return !!a && a.code === this.hash(bareCode(code)) }
  /** Back in with the recovery code: a new password, a new code, and everybody who was logged in is out. */
  async recover(name: string, code: string, password: string): Promise<(Account & { code: string }) | null> {
    if (!this.fits(name, code)) return null
    const pass = await Bun.password.hash(password, SLOW)
    // Somebody else may have used it while we were busy: a code is good once.
    if (!this.fits(name, code)) return null
    const { pass: _, ...a } = this.named(name)!
    return this.once(() => { this.db.query('UPDATE account SET pass = ? WHERE id = ?').run(pass, a.id); this.closeAll(a.id); return { ...a, code: this.renew(a.id) } })
  }
  /** What a computer keeps to show that it has been in before. It changes with the password. */
  mark(name: string) { const a = this.named(name); return a ? this.hash(`known ${a.pass}`) : '' }
  open(account: number) {
    this.db.query('DELETE FROM session WHERE until < ?').run(Date.now())
    const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')
    this.db.query('INSERT INTO session VALUES (?, ?, ?)').run(this.hash(token), account, Date.now() + WEEKS_8)
    return token
  }
  closeAll(account: number) { this.db.query('DELETE FROM session WHERE account = ?').run(account) }
  close(token: string) { this.db.query('DELETE FROM session WHERE token = ?').run(this.hash(token)) }
  who(token: string | undefined): Account | null {
    return token ? this.db.query<Account, [string, number]>('SELECT ' + MINE + ' FROM session s JOIN account a ON a.id = s.account WHERE s.token = ? AND s.until > ?').get(this.hash(token), Date.now()) : null
  }
  /** Keeps the soldier and the classes a page sends. One from before there were classes leaves them as they are. */
  keep(a: Account, b: Record<string, unknown>) {
    const c = (b.classes === undefined && classesOf(a)) || tidyClasses(b.classes, b.gun)
    Object.assign(a, { look: JSON.stringify(tidyLook(b.look)), gun: inHand(c.list[c.at]).gun, camos: JSON.stringify(tidyCamos(b.camos)), classes: JSON.stringify(c) })
    this.db.query('UPDATE account SET look = ?, gun = ?, camos = ?, classes = ? WHERE id = ?').run(a.look, a.gun, a.camos, a.classes, a.id)
  }
  /** Everything `f` writes, or nothing. */
  once<T>(f: () => T) { return this.db.transaction(f)() }
  account(id: number) { return this.db.query<Account, [number]>(`SELECT ${MINE} FROM account WHERE id = ?`).get(id) }
  /** Whose name this is, however it is written, or null. */
  find(name: string) { return this.named(name)?.id ?? null }
  /** Something the server wants to find again when it starts the next time. What is taken is gone. */
  leaveNote(key: string, value: string) { this.db.query('INSERT OR REPLACE INTO meta VALUES (?, ?)').run(key, value) }
  takeNote(key: string) { return this.db.query<{ value: string }, [string]>('DELETE FROM meta WHERE key = ? RETURNING value').get(key)?.value ?? null }
  end() { this.db.close() }
}
