/** The running server: pages, accounts, quick play, lobbies, ranked, and coming back after a dropped line. */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { connect, createServer, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { brotliDecompressSync } from 'node:zlib'
import { Net } from '../client/link.ts'
import { credits } from '../client/ui/credits.ts'
import { easy, Gate, place, Turns } from '../server/guard.ts'
import { madeFrom } from '../server/made.ts'
import { classesOf, Store } from '../server/store.ts'
import { armed, READY } from '../shared/classes.ts'
import * as L from '../shared/layout.ts'
import { plain } from '../shared/look.ts'
import { hourName, hoursOf, modeAfter, MODES, PLAY_MAPS, PLAY_MODES, setupFor, tidySetup } from '../shared/modes.ts'
import { Heard } from '../shared/changes.ts'
import { packCommands, PROTOCOL, readSnapshot, type Input, type Queue, type Snapshot, type ToClient, type ToServer } from '../shared/net.ts'

/** A port nobody has: on a taken one our server would end at once, and the tests would talk to somebody else's. */
const free = () => { const s = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } }), { port } = s; s.stop(true); return port }
const PORT = free(), HTTP = `http://127.0.0.1:${PORT}`
// A busy machine is slow, not broken.
setDefaultTimeout(60000)
let server: Bun.Subprocess
beforeAll(async () => {
  server = Bun.spawn(['bun', 'server/main.ts'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: `${PORT}`, SLAM_DB: ':memory:' }, stdout: 'ignore', stderr: 'inherit' })
  for (let i = 0; i < 1000 && server.exitCode === null; i++) { if (await fetch(`${HTTP}/api/me`).then(r => r.ok, () => false)) return; await Bun.sleep(50) }
  throw new Error('the server did not come up')
})
afterAll(() => server.kill())

class Guest {
  heard: ToClient[] = []; snaps = 0; last: Snapshot | null = null; closed = false; private lines = new Heard(); private ws: WebSocket; private wait: (() => void)[] = []
  /** `cookie` can be other headers as well. */
  constructor(readonly name: string, cookie: string | Record<string, string> = '', key?: string, gun = 0, kit = 0, port = PORT) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/play`, { headers: typeof cookie === 'string' ? (cookie ? { cookie } : {}) : cookie } as never); this.ws.binaryType = 'arraybuffer'
    this.ws.onopen = () => this.say({ t: 'hello', v: PROTOCOL, name, look: plain(), load: armed(gun, kit), pad: false, key })
    this.ws.onmessage = e => { if (typeof e.data === 'string') this.heard.push(JSON.parse(e.data)); else { this.last = readSnapshot(this.lines.read(new Uint8Array(e.data as ArrayBuffer))); this.snaps++ } for (const f of this.wait.splice(0)) f() }
    this.ws.onclose = () => { this.closed = true; for (const f of this.wait.splice(0)) f() }
  }
  say(m: ToServer) { this.ws.send(JSON.stringify(m)) }
  /** Takes this in hand and looks for a match. */
  rank(queue: Queue, input: Input) { this.say({ t: 'me', name: this.name, look: plain(), pad: input === 'pad' }); this.say({ t: 'ranked', queue }) }
  send(b: ArrayBuffer) { this.ws.send(b) }
  close() { this.ws.close() }
  async until<T extends ToClient['t']>(t: T, ok: (m: Extract<ToClient, { t: T }>) => boolean = () => true, ms = 25000) {
    for (const end = Date.now() + ms; Date.now() < end;) {
      const i = this.heard.findIndex(m => m.t === t && ok(m as never))
      if (i >= 0) return this.heard.splice(i, 1)[0] as Extract<ToClient, { t: T }>
      await Promise.race([new Promise<void>(r => this.wait.push(r)), Bun.sleep(100)])
    }
    throw new Error(`${this.name} never heard "${t}". Heard: ${this.heard.map(m => m.t).join()}`)
  }
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(HTTP + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const signUp = async (name: string) => { const r = await post('/api/signup', { name, password: 'long enough' }); expect(r.status).toBe(200); return r.headers.get('set-cookie')!.split(';')[0] }

/** Somebody whose computer went dark: the line stands, and nothing ever comes back. */
const dark = { since: 0, for: 0, quiet: null as Guest | null }
test('a line that goes dark is let go (it goes dark here, the last test looks)', async () => {
  const line = connect(PORT, '127.0.0.1'), hello = JSON.stringify({ t: 'hello', v: PROTOCOL, name: 'Dark' })
  line.write(`GET /play HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${btoa('0123456789abcdef')}\r\n\r\n`)
  await new Promise<void>(r => line.on('data', d => { if (`${d}`.includes('101')) line.write(Buffer.from([0x81, 0x80 | hello.length, 0, 0, 0, 0, ...Buffer.from(hello)])); if (`${d}`.includes('welcome')) r() }))
  dark.quiet = new Guest('Quiet'); await dark.quiet.until('welcome'); dark.since = Date.now(); line.on('close', () => (dark.for = Date.now() - dark.since))
})

test('serves its files and nothing beside them', async () => {
  const page = await fetch(HTTP); expect(page.status).toBe(200); expect(page.headers.get('content-security-policy')).toContain("script-src 'self'")
  const wasm = await fetch(`${HTTP}/slam.wasm`); expect(wasm.headers.get('content-type')).toBe('application/wasm')
  expect((await fetch(`${HTTP}/slam.wasm`, { headers: { 'if-none-match': wasm.headers.get('etag')! } })).status).toBe(304)
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver/main.ts', '/%2e%2e%2f%2e%2e%2fetc/passwd', '/data/slam.db', '/%', '/a%00b']) expect((await fetch(HTTP + p)).status).toBeGreaterThanOrEqual(400)
})

test('files: a new release only sends what changed, and big models come small', async () => {
  const get = (path: string, headers: Record<string, string>) => fetch(HTTP + path, { headers, decompress: false } as RequestInit), model = '/props/jacaranda.glb'
  for (const p of ['/slam.wasm', '/', '/main.js', model]) expect((await get(p, {})).headers.get('cache-control')).toBe('no-cache')
  // Asked for by what is in it, a file is kept for good. Asked for by what used to be in it, not.
  const hash = (await get(model, {})).headers.get('etag')!.slice(3, 10)
  expect((await get(`${model}?v=${hash}`, {})).headers.get('cache-control')).toContain('immutable'); expect((await get(`${model}?v=aaaaaaa`, {})).headers.get('cache-control')).toBe('no-cache')
  const whole = await (await get(model, { 'accept-encoding': 'identity' })).bytes(), br = await get(model, { 'accept-encoding': 'gzip, deflate, br, zstd' }), packed = await br.bytes()
  expect(br.headers.get('content-encoding')).toBe('br'); expect(br.headers.get('vary')).toBe('accept-encoding'); expect(packed.length).toBeLessThan(whole.length * 0.6)
  expect(Bun.hash(new Uint8Array(brotliDecompressSync(packed)))).toBe(Bun.hash(whole))
  expect((await get(model, { 'if-none-match': br.headers.get('etag')!, 'accept-encoding': 'br' })).status).toBe(304)
})

test('a page made from other rules, maps or messages is told to load itself again, one made from ours is let in', async () => {
  const root = new URL('..', import.meta.url).pathname, first = (made?: string, v = PROTOCOL) => new Promise<string>(done => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/play`); ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v, name: 'Page', look: plain(), load: armed(0), pad: false, made } satisfies ToServer)); ws.onmessage = e => { ws.close(); done((JSON.parse(e.data as string) as ToClient).t) } })
  expect(await Promise.all([first(await madeFrom(root)), first(), first('of yesterday'), first(undefined, PROTOCOL - 1)])).toEqual(['welcome', 'welcome', 'old', 'old'])
})

test('odd requests are turned away, not stumbled over', async () => {
  const raw = (path: string, body: string) => fetch(HTTP + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then(r => r.status)
  for (const b of ['null', '5', '[]', '{"name":{"toString":1},"password":[]}', '{']) expect(await raw('/api/login', b)).toBe(401)
  for (const origin of ['null', 'https://elsewhere.example', 'nonsense']) expect((await fetch(`${HTTP}/play`, { headers: { origin } })).status).toBe(403)
  expect((await fetch(`${HTTP}/play`, { headers: { origin: HTTP } })).status).toBe(426)
})

test('tries to log in are counted by who the proxy says it is, not by who they say they are', async () => {
  let n = 0; while (n < 40 && (await post('/api/login', { name: `Sable ${n}`, password: 'guess guess' }, { 'x-forwarded-for': `10.9.8.${n}, 203.0.113.7` })).status !== 429) n++
  expect(n).toBe(25)
  expect((await post('/api/login', { name: 'x', password: 'guess guess' }, { 'x-forwarded-for': '203.0.113.8' })).status).toBe(401)
})

test('nothing the page asks for by name is missing', async () => {
  const text = (await Promise.all(['/', '/style.css', '/hud.css'].map(p => fetch(HTTP + p).then(r => r.text())))).join('\n'), named = [...text.matchAll(/(?:href="|src="|url\()(\/[\w./-]+)/g)].map(m => m[1])
  const maps = [...PLAY_MAPS.flatMap(hoursOf), 'range'].flatMap(m => [`/ui/map/${m}.webp`, `/ui/map/${m}-s.webp`, `/maps/${m}.light`]), licences = credits.flatMap(p => p.groups.map(g => g.licenceUrl)).filter(u => u.startsWith('/'))
  expect(named.length).toBeGreaterThan(10); expect(licences).toEqual(['/font/OFL.txt'])
  const asked = [...new Set([...named, ...maps, ...licences, '/favicon.ico'])], status = await Promise.all(asked.map(p => fetch(HTTP + p).then(r => r.status)))
  expect(asked.filter((_, i) => status[i] !== 200)).toEqual([])
})

test('accounts: sign up once, log in, log out', async () => {
  const cookie = await signUp('Sable'), me = await (await fetch(`${HTTP}/api/me`, { headers: { cookie } })).json()
  expect(me.name).toBe('Sable')
  expect((await post('/api/signup', { name: 'sable', password: 'long enough' })).status).toBe(409)
  expect((await post('/api/signup', { name: 'Shorty', password: 'short' })).status).toBe(400)
  expect((await post('/api/login', { name: 'Sable', password: 'wrong wrong' })).status).toBe(401)
  expect((await post('/api/login', { name: 'nobody here', password: 'wrong wrong' })).status).toBe(401)
  expect((await post('/api/login', { name: 'Sable', password: 'long enough' })).status).toBe(200)
  await post('/api/logout', {}, { cookie })
  expect(await (await fetch(`${HTTP}/api/me`, { headers: { cookie } })).json()).toBeNull()
})

/** Somebody at a computer of their own, with its cookies. */
function computer(ip: string) {
  const jar = new Map<string, string>()
  return async (path: string, body?: unknown) => {
    const headers = { 'x-forwarded-for': ip, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }
    const r = body === undefined ? await fetch(`${HTTP}/api/${path}`, { headers }) : await post(`/api/${path}`, body, headers)
    for (const c of r.headers.getSetCookie()) { const [, k, v] = /^(\w+)=([^;]*)/.exec(c)!; if (v) jar.set(k, v); else jar.delete(k) }
    return { status: r.status, body: await r.json() }
  }
}
const at = (ip: string, name: string, path = 'login', password = 'long enough') => { const go = computer(ip); return go(path, { name, password }).then(r => { expect(r.status).toBe(200); return Object.assign(go, { got: r.body }) }) }

test('accounts: a new password needs the old one and ends every other session', async () => {
  const here = await at('203.0.113.10', 'Heron', 'signup'), there = await at('203.0.113.11', 'Heron')
  const { cookie } = { cookie: await post('/api/login', { name: 'Heron', password: 'long enough' }, { 'x-forwarded-for': '203.0.113.12' }).then(r => r.headers.getSetCookie()[0].split(';')[0]) }
  const line = new Guest('Heron', cookie); expect((await line.until('welcome')).account).toBe(true)
  expect((await here('password', { password: 'not it at all', next: 'much longer now' })).status).toBe(401)
  expect((await here('password', { password: 'long enough', next: 'short' })).status).toBe(400)
  expect((await computer('203.0.113.13')('password', { password: 'long enough', next: 'much longer now' })).status).toBe(401)
  expect((await there('me')).body.name).toBe('Heron')
  expect((await here('password', { password: 'long enough', next: 'much longer now' })).status).toBe(200)
  expect((await here('me')).body.name).toBe('Heron'); expect((await there('me')).body).toBeNull()
  await Bun.sleep(100); expect(line.closed).toBe(true)
  expect((await there('login', { name: 'Heron', password: 'long enough' })).status).toBe(401)
  await at('203.0.113.11', 'Heron', 'login', 'much longer now')
})

test('accounts: log out here, or everywhere', async () => {
  const a = await at('203.0.113.20', 'Plover', 'signup'), b = await at('203.0.113.21', 'Plover'), c = await at('203.0.113.22', 'Plover')
  await a('logout', {}); expect((await a('me')).body).toBeNull(); expect((await b('me')).body.name).toBe('Plover')
  await b('logout', { all: true }); expect((await b('me')).body).toBeNull(); expect((await c('me')).body).toBeNull()
})

test('accounts: the recovery code opens the account once, brings a new one, and ends every session', async () => {
  const a = await at('203.0.113.30', 'Curlew', 'signup'), first = a.got.code as string, b = computer('203.0.113.31')
  expect(first).toMatch(/^([2-9A-HJ-NP-Z]{4}-){3}[2-9A-HJ-NP-Z]{4}$/); expect(a.got.safe).toBe(true); expect((await a('me')).body.code).toBeUndefined()
  const back = (code: unknown, password = 'found my way') => b('recover', { name: 'curlew', code, password })
  for (const wrong of ['', null, 'ABCD-EFGH-JKLM-NPQR', first.slice(0, -1)]) expect((await back(wrong)).status).toBe(401)
  expect((await back(first, 'password1')).status).toBe(400)
  const both = await Promise.all([back(first.toLowerCase().replaceAll('-', ' ')), back(first)]), won = both.filter(r => r.status === 200)
  expect(won.length).toBe(1); expect((await a('me')).body).toBeNull(); expect((await b('me')).body.name).toBe('Curlew')
  const second = won[0].body.code; expect(second).not.toBe(first); expect((await back(first)).status).toBe(401)
  // A new one while logged in, for the password. The one before is worth nothing then.
  expect((await b('code', { password: 'long enough' })).status).toBe(401)
  const third = (await b('code', { password: 'found my way' })).body.code; expect((await back(second)).status).toBe(401); expect((await back(third)).status).toBe(200)
})

test('accounts: strangers run out of guesses, and the owner does not', async () => {
  const own = await at('203.0.113.40', 'Dunlin', 'signup'), code = own.got.code
  const stranger = computer('203.0.113.41'); let n = 0
  while (n < 25 && (await stranger('login', { name: 'DUNLIN', password: `guess ${n} guess` })).status === 401) n++
  expect(n).toBe(8)
  // One place alone shuts out only itself, even with the right password.
  expect((await stranger('login', { name: 'Dunlin', password: 'long enough' })).status).toBe(429); await at('203.0.113.42', 'Dunlin')
  for (let i = 0; i < 48; i++) await computer(`203.0.113.${100 + i % 8}`)('login', { name: 'Dunlin', password: `guess ${i} guess` })
  // Many together close the name for new computers, but not for one that has been in before, nor for the code.
  expect((await computer('203.0.113.43')('login', { name: 'Dunlin', password: 'long enough' })).status).toBe(429)
  await own('logout', {}); expect((await own('login', { name: 'Dunlin', password: 'long enough' })).status).toBe(200)
  expect((await computer('203.0.113.44')('recover', { name: 'Dunlin', code, password: 'found my way' })).status).toBe(200)
})

test('accounts: a log-in that was under way while the password changed opens nothing', async () => {
  const s = new Store(':memory:'), a = (await s.signUp('Knot', 'long enough'))!, mine = s.open(a.id)
  const late = s.logIn('Knot', 'long enough'); s['db'].query('UPDATE account SET pass = ? WHERE id = ?').run(await Bun.password.hash('much longer now', { algorithm: 'bcrypt', cost: 4 }), a.id)
  expect(await late).toBeNull(); expect(s.who(mine)).not.toBeNull(); s.end()
})

test('accounts: a neighbour behind the same address cannot use up the tries of a computer that has been in, nor of the code', async () => {
  const own = await at('203.0.113.60', 'Whimbrel', 'signup'), next = computer('203.0.113.60'); let n = 0
  while (n < 40 && (await next('login', { name: `Bittern ${n}`, password: 'guess guess' })).status === 401) n++
  expect(n).toBe(24); expect((await own('login', { name: 'Whimbrel', password: 'long enough' })).status).toBe(200)
  expect((await next('recover', { name: 'Whimbrel', code: 'ABCD-EFGH-JKLM-NPQR', password: 'found my way' })).status).toBe(429)
  expect((await next('recover', { name: 'Whimbrel', code: own.got.code, password: 'found my way' })).status).toBe(200)
})

test('accounts: whoever logs out, or logs in as somebody else, is out in every window of that browser', async () => {
  const jar = (r: Response) => r.headers.getSetCookie().map(c => c.split(';')[0]).join('; '), from = { 'x-forwarded-for': '203.0.113.70' }
  const one = jar(await post('/api/signup', { name: 'Avocet', password: 'long enough' }, from)), a = new Guest('Avocet', one); expect((await a.until('welcome')).account).toBe(true)
  const two = jar(await post('/api/signup', { name: 'Ruff', password: 'long enough' }, { ...from, cookie: one })); await Bun.sleep(100); expect(a.closed).toBe(true)
  const b = new Guest('Ruff', two), guest = new Guest('Visitor'); expect((await b.until('welcome')).account).toBe(true); await guest.until('welcome')
  await post('/api/logout', {}, { cookie: two }); await Bun.sleep(100); expect(b.closed).toBe(true); expect(guest.closed).toBe(false); guest.close()
})

test('accounts: ÖRN and örn are one name, and one count', async () => {
  await at('203.0.113.80', 'Örn', 'signup'); await at('203.0.113.81', 'örn'); await at('203.0.113.81', 'Öｒn')
  expect((await computer('203.0.113.82')('signup', { name: 'örN', password: 'long enough' })).status).toBe(409)
  const g = new Gate(); for (let i = 0; i < 8; i++) g.enter('home', 'Örn'); expect(g.enter('home', 'öｒn')).toBeNull()
})

test('an address is counted as the home it stands for', () => {
  for (const [ip, is] of [['203.0.113.7', '203.0.113.7'], ['::ffff:203.0.113.7', '203.0.113.7'], ['203.0.113.7:51234', '203.0.113.7'], ['2001:db8::1:2:3:4', '2001:db8:0:0'], ['2001:db8::9:2:3:4', '2001:db8:0:0'], ['[2001:db8:1:22ff::5]:443', '2001:db8:1:2200'], ['2001:db8:1:2201:a:b:c:d', '2001:db8:1:2200'], ['::1', '0:0:0:0'], ['?', '?'], [':::::', '0:0:0:0'], ['x::y::z:1:2:3:4:5:6:7:8:9', '0:0:0:0']]) expect([ip, place(ip)]).toEqual([ip, is])
})

test('passwords are looked at a few at a time, and whoever has shown something goes first', async () => {
  const t = new Turns(2, 3), done: number[] = []; let now = 0, most = 0
  const go = (n: number, first = false) => t.take(async () => { most = Math.max(most, ++now); await Bun.sleep(5); now--; done.push(n); if (n === 1) throw new Error('no') }, first).catch(() => {})
  const all = [go(0), go(1), go(2), go(3)]; expect(t.full).toBe(false); all.push(go(4)); expect(t.full).toBe(true); all.push(go(5, true))
  await Promise.all(all); expect(most).toBe(2); expect(done.indexOf(5)).toBeLessThan(done.indexOf(3)); expect(t.full).toBe(false); await go(6); expect(done.length).toBe(7)
})

test('tries come back after ten minutes, and a right one costs nothing', () => {
  const g = new Gate(); for (let i = 0; i < 50; i++) g.enter('home', 'Knot')!()
  for (let i = 0; i < 8; i++) expect(g.enter('home', 'Knot')).not.toBeNull()
  expect(g.enter('home', 'knot')).toBeNull(); expect(g.enter('work', 'Knot')).not.toBeNull(); expect(g.enter('home', 'Knot', 'mark')).not.toBeNull()
  g.clear(); expect(g.enter('home', 'Knot')).not.toBeNull()
})

test('the passwords everybody tries first are refused', () => {
  for (const p of ['password', 'Password1!', 'p@ssw0rd', '12345678', '1234567890', '87654321', 'qwertyuiop', 'aaaaaaaa', 'abcabcabc', 'dragon2024', 'Slamtastic1', 'curlew123', 'iloveyou', '1q2w3e4r', 'qwer1234', 'abc123456', '123qweasd', '1qazxsw2', 'zaq1xsw2', 'hellohello', 'january1995', 'password2024!']) expect([p, easy(p, 'Curlew')]).toEqual([p, true])
  for (const p of ['long enough', 'found my way', 'tide 4 the harbour', 'k8#vQz!2pw', 'dragons ate my boots', 'Sea 4#harbour', 'mike and 1995']) expect([p, easy(p, 'Curlew')]).toEqual([p, false])
})

test('accounts from before there were codes go on working, and can get one', async () => {
  const file = `${tmpdir()}/slam-old-${process.pid}.db`, old = new Database(file)
  old.run('CREATE TABLE account (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, pass TEXT NOT NULL, look TEXT, gun INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)')
  old.query('INSERT INTO account (name, pass, made) VALUES (?, ?, 0)').run('Godwit', await Bun.password.hash('password')); old.close()
  const s = new Store(file)
  try {
    const a = await s.logIn('godwit', 'password'); expect(a).toMatchObject({ name: 'Godwit', safe: 0 }); expect(s.who(s.open(a!.id))!.name).toBe('Godwit')
    expect(await s.recover('Godwit', '', 'found my way')).toBeNull()
    const code = s.renew(a!.id); expect(await s.logIn('Godwit', 'password')).toMatchObject({ safe: 1 }); expect(await s.recover('Godwit', code, 'found my way')).toMatchObject({ name: 'Godwit' })
    expect(await s.logIn('Godwit', 'password')).toBeNull()
  } finally { s.end(); for (const x of ['', '-wal', '-shm']) rmSync(file + x, { force: true }) }
})

test('accounts: the five classes are kept and come back on any computer, and strange ones are put right', async () => {
  const here = await at('198.51.100.7', 'Five Plates', 'signup'), kept = { at: 2, list: READY.map((c, i) => ({ ...c, name: `Mine ${i}` })) }
  expect(here.got.classes).toBeNull()
  await here('keep', { look: plain(), gun: 0, camos: [], classes: kept }); expect((await here('me')).body.classes).toEqual(kept)
  expect((await at('198.51.100.8', 'Five Plates')).got.classes).toEqual(kept)
  // A page from before there were classes cannot wipe them.
  await here('keep', { look: plain(), gun: 1, camos: [] }); expect((await here('me')).body.classes).toEqual(kept)
  await here('keep', { look: plain(), gun: 1, camos: [], classes: { at: 77, list: [{ gun: 4, kit: 1e9, name: ['x'] }] } })
  expect((await here('me')).body.classes).toEqual({ at: 0, list: [{ name: '', ...armed(0) }, ...READY.slice(1)] })
  const fresh = await post('/api/signup', { name: 'Dotterel', password: 'long enough', look: plain(), gun: 2, camos: [], classes: kept }, { 'x-forwarded-for': '198.51.100.9' }); expect((await fresh.json()).classes).toEqual(kept)
})
test('accounts from before there were classes keep their gun, first and in hand', async () => {
  const file = `${tmpdir()}/slam-guns-${process.pid}.db`, old = new Database(file)
  old.run('CREATE TABLE account (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, pass TEXT NOT NULL, look TEXT, gun INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)')
  const pass = await Bun.password.hash('password'), add = old.query('INSERT INTO account (name, pass, look, gun, made) VALUES (?, ?, ?, ?, 0)')
  add.run('Marksman', pass, JSON.stringify(plain()), 3); add.run('Nobody yet', pass, null, 0); old.close()
  const s = new Store(file)
  try {
    const a = (await s.logIn('Marksman', 'password'))!, c = classesOf(a)!
    expect([c.at, c.list[0], c.list.length]).toEqual([0, { name: '', ...armed(3) }, 5]); expect(classesOf((await s.logIn('Nobody yet', 'password'))!)).toBeNull()
    s.keep(a, { look: plain(), gun: 3, camos: [], classes: { ...c, at: 4 } }); const again = (await s.logIn('Marksman', 'password'))!
    expect(classesOf(again)).toEqual({ ...c, at: 4 }); expect(again.gun).toBe(c.list[4].gun)
  } finally { s.end(); for (const x of ['', '-wal', '-shm']) rmSync(file + x, { force: true }) }
})

test('quick play: warms up alone, starts when somebody comes, and eight at once share one match', async () => {
  const a = new Guest('Ada'); await a.until('welcome'); a.say({ t: 'quick', mode: 0 })
  expect((await a.until('match')).warm).toBe(true)
  const more = Array.from({ length: 7 }, (_, i) => new Guest(`G${i}`))
  await Promise.all(more.map(g => g.until('welcome'))); for (const g of more) g.say({ t: 'quick', mode: 0 })
  const live = await a.until('match', m => !m.warm); expect(live.mode).toBe(0)
  const who = await a.until('who', m => m.who.length === 8)
  expect(who.who.filter(w => w.team === 0).length).toBe(4)
  await Bun.sleep(500); expect(more.every(g => g.snaps > 15 && g.last!.seen.length === 8)).toBe(true)
  for (const g of [a, ...more]) g.close()
})

test('quick play: Team Deathmatch is a mode like the others, a number that is none is any of them', async () => {
  const a = new Guest('Tess'), b = new Guest('Tor'); await a.until('welcome'); await b.until('welcome')
  a.say({ t: 'quick', mode: 4 }); await a.until('match'); b.say({ t: 'quick', mode: 4 })
  const m = await b.until('match'); expect(m.mode).toBe(4); expect(m.kind).toBe('casual'); expect(m.warm).toBe(false)
  for (const g of [a, b]) g.close()
  for (const mode of [3, 6, -1, 1.5]) { const c = new Guest('Odd'); await c.until('welcome'); c.say({ t: 'quick', mode }); expect(PLAY_MODES).toContain((await c.until('match')).mode); c.close() }
})

test('a private Team Deathmatch goes to the score its host wants', async () => {
  const host = new Guest('Count'), pal = new Guest('Pal'); await host.until('welcome'); await pal.until('welcome'); host.say({ t: 'host' })
  pal.say({ t: 'join', code: (await host.until('lobby')).lobby.code }); await host.until('lobby', x => x.lobby.people.length === 2)
  host.say({ t: 'setup', setup: { mode: 4, map: 'drydock' } }); expect((await host.until('lobby', x => x.lobby.setup.mode === 4)).lobby.setup).toMatchObject({ limit: 50, minutes: 10 })
  host.say({ t: 'setup', setup: { limit: 25, minutes: 5 } }); host.say({ t: 'setup', setup: { mode: 3 } }); await host.until('lobby', x => x.lobby.setup.limit === 25)
  host.say({ t: 'start' }); expect(await host.until('match')).toMatchObject({ mode: 4, limit: 25 })
  for (const end = Date.now() + 20000; !host.last && Date.now() < end;) await Bun.sleep(50)
  expect(host.last!.match[L.Match.limit]).toBe(25); expect(host.last!.match[L.Match.mode]).toBe(4)
  for (const g of [host, pal]) g.close()
})

test('quick play goes round all its modes and comes back to the first', () => {
  const seen = [0]; for (let m = modeAfter(0); m !== 0 && seen.length < 9; m = modeAfter(m)) seen.push(m)
  expect(seen.sort()).toEqual([...PLAY_MODES].sort()); expect(seen).not.toContain(L.M_RANGE); expect(PLAY_MODES.every(m => MODES[m].limit > 0)).toBe(true)
})

test('where somebody plays next is told ahead, so their page can have the map by then', async () => {
  const g = new Guest('Early'), soon = async () => { g.say({ t: 'ping', at: 1 }); return (await g.until('pong')).soon }
  await g.until('welcome'); const quick = await soon(); g.say({ t: 'quick', mode: -1 }); expect((await g.until('match')).map).toBe(quick); g.say({ t: 'leave' }); await g.until('home')
  // A mode of its own that nobody plays yet: a new match, and that is played at the place drawn for it.
  g.say({ t: 'host' }); g.say({ t: 'setup', setup: { map: 'foundry', mode: 2 } }); await g.until('lobby', l => l.lobby.setup.map === 'foundry')
  const own = await soon(); expect(own).toStartWith('foundry'); g.say({ t: 'start' }); expect((await g.until('match')).map).toBe(own); g.close()
})

test('a dropped line comes back to the same seat', async () => {
  const a = new Guest('Ben'), b = new Guest('Cleo'); await a.until('welcome'); await b.until('welcome')
  a.say({ t: 'quick', mode: 2 }); await a.until('match'); b.say({ t: 'quick', mode: 2 })
  const m = await a.until('match', x => !x.warm); a.close(); await b.until('who', x => x.who.some(w => w.away))
  const again = new Guest('Ben', '', m.key), back = await again.until('match'); expect(back.seat).toBe(m.seat); await b.until('who', x => x.who.every(w => !w.away))
  again.close(); b.close()
})

test('a page on a line that goes dark says so within a second or so, and is back in its seat of the same match a few seconds later', async () => {
  // Everything the page says and hears goes through here, until a line goes dark: then it stands, and nothing gets through.
  const dark = new Set<Socket>(), all: Socket[] = [], way = createServer(a => { const b = connect(PORT, '127.0.0.1'); all.push(a); a.on('data', d => { if (!dark.has(a)) b.write(d) }); b.on('data', d => { if (!dark.has(a)) a.write(d) }); for (const x of [a, b]) x.on('error', () => {}) })
  await new Promise<void>(r => way.listen(0, '127.0.0.1', r)); Object.assign(globalThis, { location: { protocol: 'http:', host: `127.0.0.1:${(way.address() as { port: number }).port}` } })
  const net = new Net(), told: ToClient[] = [], news: number[] = [], states: [number, boolean][] = []; let since = 0
  net.onMessage = m => told.push(m); net.onSnapshot = s => news.push(s.tick); net.onState = () => { if (since) states.push([performance.now() - since, net.stuck]) }
  const until = async (ok: () => boolean) => { for (const end = Date.now() + 25000; !ok(); await Bun.sleep(10)) if (Date.now() > end) throw new Error('never') }, match = () => told.filter(m => m.t === 'match')
  net.pad = true; net.open(); net.say({ t: 'quick', mode: 1 }); await until(() => news.length > 60); expect(net.stuck).toBe(false)
  const last = news.at(-1)!; since = performance.now(); for (const a of all) dark.add(a)
  await until(() => net.stuck); expect(performance.now() - since).toBeWithin(700, 2500)
  await until(() => !net.stuck && news.at(-1)! > last + 60); expect(performance.now() - since).toBeLessThan(8000)
  expect(match().length).toBeGreaterThan(1); expect(match().at(-1)!.run).toBe(match()[0].run); expect(match().at(-1)!.seat).toBe(match()[0].seat)
  // And they are still somebody with a pad: ranked looks at that.
  expect(match().at(-1)!.who.find(w => w.seat === match()[0].seat)!.pad).toBe(true)
  expect(states.some(s => s[1])).toBe(true); net.onState = () => {}; net.say({ t: 'leave' }); await until(() => told.at(-1)!.t === 'home'); way.close()
})

test('a private lobby: code, sides, settings, only the host starts', async () => {
  const host = new Guest('Host'); await host.until('welcome'); host.say({ t: 'host' }); const code = (await host.until('lobby')).lobby.code
  const b = new Guest('Pal'); await b.until('welcome'); b.say({ t: 'join', code: code.toLowerCase() }); expect((await b.until('lobby')).lobby.people.length).toBe(2)
  b.say({ t: 'setup', setup: { mode: 2 } }); b.say({ t: 'start' }); host.say({ t: 'setup', setup: { mode: 1, limit: 3, map: 'foundry' } })
  const l = await b.until('lobby', x => x.lobby.setup.mode === 1); expect(l.lobby.setup.limit).toBe(3); expect(l.lobby.setup.map).toBe('foundry')
  expect(l.lobby.setup.hour).toBe('')
  host.say({ t: 'setup', setup: { hour: 'drydock_storm' } }); host.say({ t: 'setup', setup: { hour: 'foundry_night' } }); b.say({ t: 'setup', setup: { hour: '' } })
  await b.until('lobby', x => x.lobby.setup.hour === 'foundry_night')
  host.say({ t: 'start' }); const m = await b.until('match'); expect(m.map).toBe('foundry_night'); expect(m.kind).toBe('private'); expect(m.mode).toBe(1)
  const c = new Guest('Late'); await c.until('welcome'); c.say({ t: 'join', code: 'ZZZZZ' }); expect((await c.until('home')).why).toBeTruthy()
  c.say({ t: 'join', code }); expect((await c.until('match')).kind).toBe('private')
  for (const g of [host, b, c]) g.close()
})

/** Two people with accounts who are found, and vote. */
const drafted = async (a: Guest, b: Guest, input: 'pad' | 'mouse') => {
  for (const g of [a, b]) g.rank('duel', input)
  const { draft } = await a.until('draft'); await b.until('draft'); for (const g of [a, b]) g.say({ t: 'ban', map: 0 }); return draft
}
test('ranked: needs an account, keeps inputs apart, lets both sides ban a map, and leaving costs time', async () => {
  const guest = new Guest('Nobody'); await guest.until('welcome'); guest.rank('duel', 'pad'); expect((await guest.until('home')).why).toContain('account')
  const [ca, cb, cc] = [await signUp('Rook'), await signUp('Quill'), await signUp('Pike')], a = new Guest('Rook', ca), b = new Guest('Quill', cb), c = new Guest('Pike', cc)
  for (const g of [a, b, c]) await g.until('welcome')
  a.rank('duel', 'pad'); c.rank('duel', 'mouse'); expect(await a.until('queue')).toMatchObject({ waiting: 1, size: 2 }); await Bun.sleep(1500)
  expect(a.heard.some(m => m.t === 'draft')).toBe(false); c.say({ t: 'ping', at: 1 }); expect((await c.until('pong')).queues).toEqual({ duel: { pad: 1, mouse: 1 }, squad: { pad: 0, mouse: 0 } })
  const d = await drafted(a, b, 'pad'); expect(d.people.map(p => p.name).sort()).toEqual(['Quill', 'Rook']); const m = await a.until('match'); expect(m).toMatchObject({ kind: 'ranked', queue: 'duel', input: 'pad', mode: d.mode }); expect(d.maps.slice(1)).toContain(m.map.split('_')[0])
  // Nobody sees what the other side carries.
  expect(m.who.map(w => !!w.load)).toEqual(m.who.map(w => w.name === 'Rook'))
  b.say({ t: 'leave' }); await a.until('queue', x => x.waited > 5); expect((await a.until('say')).why).toContain('Quill left')
  const me = async (cookie: string) => (await fetch(`${HTTP}/api/me`, { headers: { cookie } })).json(); expect((await me(cb)).wait).toBeWithin(100, 121); expect(await me(ca)).toMatchObject({ wait: 0, season: { n: 1, ends: null } })
  b.rank('duel', 'pad'); expect((await b.until('home', x => !!x.wait)).why).toContain('closed for you')
  for (const g of [guest, a, b, c]) g.close()
})

test('ranked: a page that was loaded again gets its seat back, and a login ends the one before', async () => {
  const [ca, cb] = [await signUp('Moss'), await signUp('Fern')], a = new Guest('Moss', ca), b = new Guest('Fern', cb); await a.until('welcome'); await b.until('welcome'); await drafted(a, b, 'mouse')
  const m = await a.until('match'); expect(m.input).toBe('mouse'); a.close(); await b.until('who', x => x.who.some(w => w.away))
  const again = new Guest('Moss', ca), back = await again.until('match'); expect(back.seat).toBe(m.seat); expect(back.kind).toBe('ranked')
  again.close(); b.close()
  await post('/api/login', { name: 'Fern', password: 'long enough' }, { cookie: cb })
  expect(await (await fetch(`${HTTP}/api/me`, { headers: { cookie: cb } })).json()).toBeNull()
})

test('two windows of one account: only one of them plays ranked, and neither throws the other out', async () => {
  const cookie = await signUp('Double'), a = new Guest('Double', cookie), b = new Guest('Double', cookie); await a.until('welcome'); await b.until('welcome')
  a.rank('squad', 'pad'); await a.until('queue'); b.rank('duel', 'pad'); expect((await b.until('home')).why).toContain('already playing ranked')
  b.say({ t: 'quick', mode: 0 }); await b.until('match'); expect(a.closed || b.closed).toBe(false); for (const g of [a, b]) g.close()
})

test('the record can be asked for by name and by number', async () => {
  const cookie = await signUp('Linnet'), get = async (path: string, me = '') => { const r = await fetch(`${HTTP}/api/${path}`, { headers: { cookie: me } }); return { status: r.status, body: await r.json() } }
  expect((await get('player?name=linnet')).body).toMatchObject({ name: 'Linnet', season: { n: 1 }, played: [], split: [], record: { matches: 0 } }); expect((await get('player?name=nobody at all')).status).toBe(404); expect((await get('career')).status).toBe(401); expect((await get('career', cookie)).body.name).toBe('Linnet')
  for (const id of ['', '0', '-1', '1e99', 'x', '7']) expect((await get(`match?id=${id}`)).status).toBe(404); expect((await get('board?queue=squad&input=mouse')).body).toEqual({ all: 0, rows: [] })
})

test('a page that comes back is told where it stands', async () => {
  const a = new Guest('Ivy'), key = (await a.until('welcome')).key; a.say({ t: 'host' }); await a.until('lobby'); a.close(); await Bun.sleep(100)
  const b = new Guest('Ivy', '', key); await b.until('lobby'); b.close()
  // As after a new start of the server: nobody knows the key any more.
  const c = new Guest('Ivy', '', 'gone'); await c.until('welcome'); await c.until('home'); c.close()
})

test('floods are cut off, and one place cannot take every line', async () => {
  const flood = async (f: (g: Guest) => void) => { const g = new Guest('Flood'); await g.until('welcome'); f(g); for (let i = 0; i < 100 && !g.closed; i++) await Bun.sleep(20); const c = g.closed; g.close(); return c }
  const move = packCommands([{ seq: 1, keys: 0, mx: 0, my: 0, yaw: 0, pitch: 0, view: 0 }])
  expect(await flood(g => { for (let i = 0; i < 2000; i++) g.send(move) })).toBe(true)
  expect(await flood(g => { for (let i = 0; i < 20; i++) g.say({ t: 'quick', mode: 0 }) })).toBe(true)
  // Five seconds of play, all at once, as after a hiccup of the line.
  expect(await flood(g => { for (let i = 0; i < 300; i++) g.send(move) })).toBe(false)
  const many = Array.from({ length: 40 }, () => new Guest('Many', { 'x-forwarded-for': '198.51.100.4' })), other = new Guest('Other', { 'x-forwarded-for': '198.51.100.5' })
  await other.until('welcome'); await Bun.sleep(300); expect(many.filter(g => g.closed).length).toBe(8)
  for (const g of [...many, other]) g.close()
})

/** Waits until one of them is told this. Whose try is the one too many is chance. */
async function anybody(crowd: Guest[], why: string) { const told = () => crowd.some(g => g.heard.some(x => x.t === 'say' && x.why.includes(why))); for (let n = 0; n < 400 && !told(); n++) await Bun.sleep(50); expect(told()).toBe(true) }
test('one place cannot begin matches or ask for films without end, and a long letter without its length is not read', async () => {
  const from = { 'x-forwarded-for': '198.51.100.9' }, crowd = Array.from({ length: 8 }, (_, i) => new Guest(`Starter${i}`, from)); for (const g of crowd) await g.until('welcome')
  // Twice as many as one place may, or a slow machine frees new places while it works through them.
  for (const g of crowd) for (let i = 0; i < 15; i++) g.say({ t: 'quick', mode: 0 })
  await anybody(crowd, 'Too many matches'); const other = new Guest('Elsewhere', { 'x-forwarded-for': '198.51.100.10' }); await other.until('welcome'); other.say({ t: 'quick', mode: 1 }); await other.until('match'); for (const g of [...crowd, other]) g.close()
  // Once more from another place, if the minute that is counted ended among them.
  const film = (n: number, encoding: string) => fetch(`${HTTP}/api/film?id=none`, { headers: { 'x-forwarded-for': `198.51.100.${20 + n}`, 'accept-encoding': encoding } }).then(r => r.status)
  let had = 0, more = 0; for (let n = 0; n < 2 && (more !== 429 || had > 32); n++) { had = (await Promise.all(Array.from({ length: 40 }, () => film(n, 'gzip')))).filter(s => s === 404).length; more = await film(n, 'br') }
  expect(had).toBeWithin(20, 32); expect(more).toBe(429); expect((await fetch(`${HTTP}/api/film?id=none`, { headers: { 'x-forwarded-for': '198.51.100.11' } })).status).toBe(404)
  const letter = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(`{"name":"${'x'.repeat(30000)}"}`)); c.close() } }); expect((await fetch(`${HTTP}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: letter })).status).toBe(413)
})

test('the code of a lobby cannot be found by trying', async () => {
  const from = { 'x-forwarded-for': '198.51.100.12' }, host = new Guest('Hidden'); await host.until('welcome'); host.say({ t: 'host' }); const { code } = (await host.until('lobby')).lobby, crowd = Array.from({ length: 5 }, (_, i) => new Guest(`Guess${i}`, from)); for (const g of crowd) await g.until('welcome')
  for (const g of crowd) for (let i = 0; i < 14; i++) g.say({ t: 'join', code: `ZZZZ${i}` }); await anybody(crowd, 'wrong codes')
  crowd[0].heard.length = 0; crowd[0].say({ t: 'join', code }); await crowd[0].until('say', x => x.why.includes('wrong codes')); expect(crowd[0].heard.some(m => m.t === 'lobby')).toBe(false)
  const friend = new Guest('Friend', { 'x-forwarded-for': '198.51.100.13' }); await friend.until('welcome'); friend.say({ t: 'join', code: code.toLowerCase() }); await friend.until('lobby'); for (const g of [host, friend, ...crowd]) g.close()
})

test('a guest who takes the name of an account is shown as a guest', async () => {
  const cookie = await signUp('Halloran'), own = new Guest('x', cookie), guest = new Guest('HALLORAN'), like = new Guest('H\u0430lloran'), free = new Guest('Hallorane')
  expect([(await own.until('welcome')).name, (await guest.until('welcome')).name, (await like.until('welcome')).name, (await free.until('welcome')).name]).toEqual(['Halloran', 'HALLORAN (guest)', 'H\u0430lloran (guest)', 'Hallorane'])
  expect((await post('/api/signup', { name: 'H\u0430lloran', password: 'tide 4 the harbour' })).status).toBe(400); for (const g of [own, guest, like, free]) g.close()
})

test('team pings over the wire reach teammates only and never the other side', async () => {
  const host = new Guest('PingA'), mate = new Guest('PingB'), foe = new Guest('PingC')
  for (const g of [host, mate, foe]) await g.until('welcome')
  host.say({ t: 'host' }); const code = (await host.until('lobby')).lobby.code
  mate.say({ t: 'join', code }); foe.say({ t: 'join', code })
  await host.until('lobby', x => x.lobby.people.length === 3)
  // Put host and mate on team 0, foe on team 1.
  mate.say({ t: 'side', team: 0 }); foe.say({ t: 'side', team: 1 })
  await host.until('lobby', x => x.lobby.people.filter(p => p.team === 0).length === 2 && x.lobby.people.filter(p => p.team === 1).length === 1)
  host.say({ t: 'setup', setup: { mode: 0, map: 'drydock' } }); host.say({ t: 'start' })
  for (const g of [host, mate, foe]) await g.until('match')
  for (const end = Date.now() + 10000; !host.last && Date.now() < end;) await Bun.sleep(30)
  // Look down at the ground so the ray is guaranteed to hit solid ground.
  host.say({ t: 'mark', yaw: 0, pitch: -0.6, danger: false })
  const gotA = await host.until('mark'), gotB = await mate.until('mark')
  expect(gotA.by).toBe(gotB.by); expect(gotA.danger).toBe(false)
  await Bun.sleep(150); expect(foe.heard.some(m => m.t === 'mark')).toBe(false)
  for (const g of [host, mate, foe]) g.close()
})

test('noise does not bring it down', async () => {
  const g = new Guest('Loud'); await g.until('welcome'); g.say({ t: 'quick', mode: 0 }); await g.until('match')
  g.send(new Uint8Array([9, 9, 9]).buffer); g.send(new Uint8Array([1, 200]).buffer); g.send(packCommands([{ seq: 4e9, keys: 65535, mx: 9, my: -9, yaw: 1e4, pitch: 99, view: 1e9 }]))
  for (const m of [{ t: 'join' }, { t: 'setup', setup: null }, { t: 'class' }, { t: 'class', load: 'x' }, { t: 'class', load: { gun: 'x', kit: 1e99, perks: -1, nade: null } }, { t: 'side', team: 7 }, { t: 'move', id: 'x', team: 0 }, { t: 'kick' }, { t: 'swap' }, { t: 'veto', pick: {} }, { t: 'ban', map: '__proto__' }, { t: 'pause', on: 1 }, { t: 'stop' }, { t: 'back' }, { t: 'room' }, { t: 'ready', on: null }, { t: 'ranked', queue: 'constructor', input: 'pad' }, { t: 'me', name: 5, look: 'no', pad: 1 }, { t: 'mark', yaw: 'x', pitch: NaN }, { t: '?' }, null, 7]) (g as unknown as { say(m: unknown): void }).say(m)
  await Bun.sleep(300); expect((await fetch(`${HTTP}/api/me`)).status).toBe(200)
  const after = new Guest('After'); await after.until('welcome'); after.say({ t: 'quick', mode: 0 }); await after.until('match'); g.close(); after.close()
})

test('prototype names do not bypass the message limit, and object values never cause a 500 or 1011', async () => {
  const raw = (g: Guest, m: unknown) => (g as unknown as { say(x: unknown): void }).say(m)
  const flood = new Guest('Proto'); await flood.until('welcome')
  for (const t of ['toString', 'constructor', 'valueOf', '__proto__']) raw(flood, { t })
  for (let i = 0; i < 200; i++) raw(flood, { t: 'ping', at: i })
  for (let i = 0; i < 100 && !flood.closed; i++) await Bun.sleep(20)
  expect(flood.closed).toBe(true)

  const bad = { toString: null, valueOf: null }, g = new Guest('Poison'); await g.until('welcome')
  for (const m of [{ t: 'join', code: bad }, { t: 'ping', at: bad }, { t: 'me', name: bad, look: { face: bad, cloth: bad, hat: bad }, pad: false }]) raw(g, m)
  const pong = await g.until('pong'); expect(pong.at).toBe(0); expect(g.closed).toBe(false); g.close()

  // Same-tick join and leave churn leaves the server clean.
  for (let i = 0; i < 8; i++) {
    const c = new Guest(`Churn${i}`); await c.until('welcome')
    c.say({ t: 'quick', mode: i % 3 }); c.say({ t: 'leave' }); c.say({ t: 'host' }); c.say({ t: 'start' }); c.say({ t: 'leave' }); c.close()
  }

  const up = await post('/api/signup', { name: 'Poisoner', password: 'tide 4 the harbour', look: { face: bad, cloth: bad, hat: bad }, camos: [bad] }, { 'x-forwarded-for': '198.51.100.77' })
  expect(up.status).toBe(200)
  const keep = await post('/api/keep', { look: { cloth: bad, face: bad }, camos: [bad] }, { cookie: up.headers.get('set-cookie')!.split(';')[0], 'x-forwarded-for': '198.51.100.77' })
  expect(keep.status).toBe(200)
})

test('the hour of a private match: any by default, one the map has, and it does not outlive the map', async () => {
  const s = setupFor(0, 'drydock'); expect(s.hour).toBe('')
  for (const map of PLAY_MAPS) { const names = hoursOf(map).map(hourName); expect(names.length).toBe(map === 'crosswind' ? 1 : 2); expect(new Set(names).size).toBe(names.length) }
  const storm = tidySetup(s, { hour: 'drydock_storm' }); expect(storm.hour).toBe('drydock_storm')
  expect(tidySetup(storm, { mode: 1 }).hour).toBe('drydock_storm'); expect(tidySetup(storm, { map: 'foundry' }).hour).toBe(''); expect(tidySetup(storm, { hour: '' }).hour).toBe('')
  for (const hour of ['foundry_night', 'range', '__proto__', 7, null]) expect(tidySetup(storm, { hour } as never).hour).toBe('drydock_storm')
  // Chosen, it is that hour every time. Left to chance, both come up.
  const play = async (hour: string) => {
    const host = new Guest('Hourly'); await host.until('welcome'); host.say({ t: 'host' }); host.say({ t: 'setup', setup: { map: 'stormbreak', hour } }); await host.until('lobby', x => x.lobby.setup.map === 'stormbreak' && x.lobby.setup.hour === hour)
    host.say({ t: 'start' }); const { map } = await host.until('match'); host.say({ t: 'leave' }); host.close(); return map
  }
  for (const hour of hoursOf('stormbreak')) for (let i = 0; i < 4; i++) expect(await play(hour)).toBe(hour)
  const seen = new Set<string>(); for (let i = 0; i < 40 && seen.size < 2; i++) seen.add(await play('')); expect([...seen].sort()).toEqual([...hoursOf('stormbreak')].sort())
})

test('a match goes on after a new start of the server, with everybody in their seats', async () => {
  const dir = mkdtempSync(`${tmpdir()}/slam-again-`), port = free(), up = async () => {
    const s = Bun.spawn(['bun', 'server/main.ts'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: `${port}`, SLAM_DB: `${dir}/slam.db`, SLAM_FILMS: `${dir}/films` }, stdout: 'ignore', stderr: 'inherit' })
    for (let i = 0; i < 1000; i++) { if (await fetch(`http://127.0.0.1:${port}/api/me`).then(r => r.ok, () => false)) return s; await Bun.sleep(50) } throw new Error('the server did not come up')
  }
  let on = await up()
  try {
    const a = new Guest('Ada', '', undefined, 0, 0, port), b = new Guest('Bo', '', undefined, 0, 0, port), ka = (await a.until('welcome')).key, kb = (await b.until('welcome')).key; a.say({ t: 'host' }); b.say({ t: 'join', code: (await a.until('lobby')).lobby.code }); await b.until('lobby'); a.say({ t: 'start' })
    const ma = await a.until('match'), mb = await b.until('match'); for (const end = Date.now() + 20000; a.snaps < 60 && Date.now() < end;) await Bun.sleep(50); const { tick } = a.last!
    on.kill('SIGTERM'); expect(await on.exited).toBe(0); expect(a.heard.some(m => m.t === 'home')).toBe(false); on = await up()
    const c = new Guest('Ada', '', ka, 0, 0, port), again = await c.until('match'); expect(again).toMatchObject({ run: ma.run, seat: ma.seat, map: ma.map, mode: ma.mode }); expect((await c.until('pause')).pause).toMatchObject({ on: true, by: '' })
    const d = new Guest('Bo', '', kb, 0, 0, port); expect((await d.until('match')).seat).toBe(mb.seat); await c.until('who', x => x.who.every(w => !w.away)); await Bun.sleep(300); expect(c.last!.tick).toBeGreaterThanOrEqual(tick); for (const g of [c, d]) g.close()
  } finally { on.kill(); await on.exited; rmSync(dir, { recursive: true, force: true }) }
})

test('the dark line is gone after ten seconds or a little more, a quiet one is not', async () => {
  while (!dark.for && Date.now() - dark.since < 20000) await Bun.sleep(100)
  expect(dark.for).toBeGreaterThan(9000); expect(dark.quiet!.closed).toBe(false); dark.quiet!.close()
})

test('friends are found by name, asked, seen and heard of over the line, and on a leaderboard of their own', async () => {
  const join = async (name: string) => { const r = await post('/api/signup', { name, password: 'long enough' }, { 'x-forwarded-for': '198.51.100.77' }); expect(r.status).toBe(200); return r.headers.get('set-cookie')!.split(';')[0] }
  const ada = await join('Friend Ada'), brix = await join('Friend Brix'), get = async (path: string, cookie = '') => { const r = await fetch(HTTP + path, { headers: { cookie } }); return { status: r.status, body: await r.json() as never as { name: string }[] } }
  for (const path of ['/api/find?name=friend', '/api/recent', '/api/board?queue=duel&input=pad&friends=1']) expect((await get(path)).status).toBe(401)
  expect((await get('/api/find?name=friend%20b', ada)).body).toEqual([{ name: 'Friend Brix', patch: plain().patch, tag: '', sr: null }] as never); expect((await get('/api/find?name=', ada)).body).toEqual([]); expect((await get('/api/recent', ada)).body).toEqual([])
  const a = new Guest('x', ada); await a.until('welcome'); let b = new Guest('y', brix); await b.until('welcome')
  a.say({ t: 'friend', name: 'friend brix', what: 'add' }); expect(await b.until('friend')).toEqual({ t: 'friend', name: 'Friend Ada', what: 'asks' }); b.say({ t: 'friend', name: 'Friend Ada', what: 'add' }); expect(await a.until('friend')).toEqual({ t: 'friend', name: 'Friend Brix', what: 'yes' })
  expect((await a.until('mates', m => !!m.circle.friends.length)).circle.friends[0]).toMatchObject({ name: 'Friend Brix', at: 'free' }); expect((await get('/api/board?queue=duel&input=pad&friends=1', ada)).status).toBe(200)
  // Gone, and here again.
  b.close(); await Bun.sleep(300); a.heard.length = 0; a.say({ t: 'mates' }); expect((await a.until('mates')).circle.friends[0]).toMatchObject({ at: 'away', seen: expect.any(Number) })
  // Into a party without a code, and what is said there.
  a.say({ t: 'host' }); const { lobby } = await a.until('lobby'); expect(lobby.doors).toBe(true); b = new Guest('y', brix); await b.until('welcome'); b.say({ t: 'join', code: lobby.code }); await b.until('lobby'); b.say({ t: 'chat', text: ' hello  there ' }); expect(await a.until('chat')).toEqual({ t: 'chat', by: 'Friend Brix', text: 'hello there' })
  // Whatever is sent instead of a name or a text does no harm.
  for (const m of [{ t: 'friend' }, { t: 'friend', name: {}, what: 'add' }, { t: 'friend', name: 'Friend Ada', what: 'marry' }, { t: 'follow' }, { t: 'decline', name: 7 }, { t: 'doors', open: 'x' }, { t: 'chat', text: [] }]) b.say(m as never)
  b.say({ t: 'chat', text: 'still here' }); await a.until('chat', m => m.text === 'still here'); a.close(); b.close()
})

test('a stop says so, closes everything and ends well', async () => {
  const g = new Guest('Last'); await g.until('welcome'); g.say({ t: 'quick', mode: 0 }); await g.until('match')
  server.kill('SIGTERM'); expect((await g.until('home')).why).toContain('restarting'); expect(await server.exited).toBe(0)
})
