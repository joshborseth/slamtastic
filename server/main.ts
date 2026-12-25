/** Slamtastic's server: the page, accounts, and every match. `bun run start`. */
import { join, normalize } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { tidyLook, tidyText } from '../shared/look.ts'
import { tidyKit } from '../shared/kits.ts'
import { isMode, MAINS, mainOr } from '../shared/modes.ts'
import { Sent } from '../shared/changes.ts'
import { PROTOCOL, readCommands, type ToServer } from '../shared/net.ts'
import { Hall, Person, type Line } from './arena.ts'
import { easy, fold, Gate, place, Turns } from './guard.ts'
import { classesOf, Store, type Account } from './store.ts'

const root = join(import.meta.dir, '..'), port = Number(process.env.PORT ?? 5190)
const store = new Store(process.env.SLAM_DB ?? join(root, 'data/slam.db'))
const hall = new Hall(store, await WebAssembly.compile(await Bun.file(join(root, 'public/slam.wasm')).arrayBuffer()))
type Data = { person: Person | null; line: Line | null; token: string | undefined; from: string; spent: number; since: number; heard: number; /** When we asked the line for a sign, if it has not come yet, and how long the last few took. */ asked: number; trips: number[] }

const json = (x: unknown, status = 200, cookies: string[] = []) => new Response(JSON.stringify(x), { status, headers: [['content-type', 'application/json'], ['cache-control', 'no-store'], ...cookies.map((c): [string, string] => ['set-cookie', c])] })
/** `slam` is who is logged in. `slam_known` shows that this computer has been in before. */
const cookie = (q: Request, name = 'slam') => new RegExp(`(?:^|;\\s*)${name}=([\\w-]+)`).exec(q.headers.get('cookie') ?? '')?.[1]
const bake = (q: Request, token: string, days: number, name = 'slam') => `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${q.headers.get('x-forwarded-proto') === 'https' ? '; Secure' : ''}`
const proxies = Number(process.env.PROXIES ?? 1), near = /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.|^::1$|^f[cd]/
/** Where somebody sits, to count what comes from there. Only a proxy, so a neighbour on a private address, is believed when it names somebody else. */
function origin(q: Request, s: Bun.Server<Data>) {
  const ip = s.requestIP(q)?.address.replace(/^::ffff:/, '') ?? '?'
  return place((proxies > 0 && near.test(ip) && q.headers.get('x-forwarded-for')?.split(',').at(-proxies)?.trim()) || ip)
}
/** From each place: tries to log in and lines opened in these ten minutes, and lines open now. */
const tries = new Map<string, number>(), calls = new Map<string, number>(), lines = new Map<string, number>()
const gate = new Gate(), turns = new Turns()
setInterval(() => { tries.clear(); calls.clear(); gate.clear() }, 600e3)
const count = (m: Map<string, number>, who: string, by = 1) => { const n = (m.get(who) ?? 0) + by; if (n > 0) m.set(who, n); else m.delete(who); return n }

/** What the page may know about an account. `safe` is whether it has a recovery code; `code` is there only when it is new. */
const profile = (a: Account & { code?: string }) => ({ name: a.name, look: a.look ? JSON.parse(a.look) : null, camos: a.camos ? JSON.parse(a.camos) : null, classes: classesOf(a), safe: !!a.safe, ratings: store.ratings(a.id), code: a.code })
const LATER = 'Too many tries. Wait ten minutes.', LATER_HERE = 'Too many tries for this name. Wait ten minutes, or use your recovery code.', BUSY = 'Very many people are logging in right now. Try again in a moment.'
/** What is wrong with a new password, if anything is. */
const wrong = (password: string, name: string) => password.length < 8 ? 'Use a password with 8 characters or more.' : password.length > 200 ? 'That password is too long.' : easy(password, name) ? 'That password is too easy to guess. Pick another.' : ''
/** Lines that were opened by somebody who is not logged in any more start again, as guests. */
function cutOff(account: number) { for (const ws of open) if (ws.data.person?.account?.id === account && !store.who(ws.data.token)) try { ws.close(1000, 'Logged out') } catch {} }

async function api(q: Request, path: string, from: string): Promise<Response> {
  const token = cookie(q)
  if (q.method === 'GET') {
    const me = store.who(token)
    if (path === '/api/me') return json(me ? profile(me) : null)
    if (path === '/api/career') return me ? json(store.career(me.id)) : json({ error: 'Log in first.' }, 401)
    if (path === '/api/board') { const s = new URL(q.url).searchParams; return json(store.board(s.get('queue') ?? 'duel', s.get('input') ?? 'pad')) }
    return json({ error: 'Not found' }, 404)
  }
  if (q.method !== 'POST' || !q.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Not allowed' }, 405)
  const raw = await q.json().catch(() => null), b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, me = store.who(token)
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 201) : ''), pass = text(b.password)
  /** Out on this computer, in every window. */
  const leave = () => { if (token) store.close(token); if (me) cutOff(me.id) }
  /** Logged in on this computer from now on. */
  const enter = (a: Account & { code?: string }) => { leave(); return json(profile(a), 200, [bake(q, store.open(a.id), 56), bake(q, store.mark(a.name), 365, 'slam_known')]) }
  if (path === '/api/signup' || path === '/api/login' || path === '/api/recover') {
    const name = tidyText(b.name, 16), code = text(b.code), mark = cookie(q, 'slam_known'), known = path === '/api/login' && mark && mark === store.mark(name) ? mark : ''
    // A right code or a computer that has been in before has a count of its own: strangers behind the same address cannot use it up.
    const sure = known || (path === '/api/recover' && store.fits(name, code) ? `code ${fold(name)}` : '')
    if (count(tries, sure || from) > 25) return json({ error: LATER }, 429)
    if (turns.full && !sure) return json({ error: BUSY }, 503)
    if (path === '/api/login') {
      const right = gate.enter(from, name, known)
      if (!right) return json({ error: LATER_HERE }, 429)
      const a = pass.length > 200 ? null : await turns.take(() => store.logIn(name, pass), !!known)
      if (!a) return json({ error: 'Wrong name or password.' }, 401)
      right(); return enter(a)
    }
    if (name.length < 2) return json({ error: 'Pick a name with 2 letters or more.' }, 400)
    const no = wrong(pass, name); if (no) return json({ error: no }, 400)
    // Codes cannot be guessed, so they are only counted by place: this way in stays open whatever strangers do to the name.
    if (path === '/api/recover') { const a = sure ? await turns.take(() => store.recover(name, code, pass), true) : null; if (!a) return json({ error: 'That name and code do not fit together. A code works once.' }, 401); cutOff(a.id); return enter(a) }
    const a = await turns.take(() => store.signUp(name, pass))
    if (!a) return json({ error: 'That name is taken.' }, 409)
    if (b.look) store.keep(a, b)
    return enter(a)
  }
  if (path === '/api/logout') { if (me && b.all === true) store.closeAll(me.id); leave(); return json({}, 200, [bake(q, '', 0)]) }
  // Who sits at a computer that was left logged in still needs the password to take the account.
  if (path === '/api/password' || path === '/api/code') {
    if (!me || !token) return json({ error: 'Log in first.' }, 401)
    const next = text(b.next), no = path === '/api/password' ? wrong(next, me.name) : ''; if (no) return json({ error: no }, 400)
    const right = gate.enter(from, me.name, `in ${me.id}`); if (!right) return json({ error: LATER }, 429)
    if (path === '/api/code') { if (!(await turns.take(() => store.logIn(me.name, pass), true))) return json({ error: 'That is not your password.' }, 401); right(); return json({ code: store.renew(me.id) }) }
    if (!(await turns.take(() => store.setPassword(me.id, pass, next, token), true))) return json({ error: 'That is not your old password.' }, 401)
    right(); cutOff(me.id); return json({}, 200, [bake(q, store.mark(me.name), 365, 'slam_known')])
  }
  if (path === '/api/keep') { if (!me) return json({ error: 'Log in first.' }, 401); store.keep(me, b); return json({}) }
  return json({ error: 'Not found' }, 404)
}

/** The path asked for, or null when it makes no sense. */
function pathOf(q: Request) { try { const p = decodeURIComponent(new URL(q.url).pathname); return p.includes('\0') ? null : p } catch { return null } }
type Small = Uint8Array<ArrayBuffer>
const small = {
  br: (b: Uint8Array) => promisify<Uint8Array, object, Small>(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
  gzip: (b: Uint8Array) => promisify<Uint8Array, object, Small>(gzip)(b, { level: 6 }),
}
/** What we know of each file: a tag made from what is in it, so a new release only sends what changed, and its small forms, made once and beside the matches. */
const files = new Map<string, { stamp: string; tag: string; br?: Promise<Small>; gzip?: Promise<Small> }>()
async function file(q: Request, path: string) {
  // A page without its own icon, such as a licence opened from the credits, makes the browser ask for the old name.
  const clean = normalize(path === '/' ? '/index.html' : path === '/favicon.ico' ? '/icon.svg' : path)
  for (const dir of ['dist', 'public']) {
    const name = join(root, dir, clean), f = Bun.file(name)
    if (!(await f.exists())) continue
    const stamp = `${f.size} ${f.lastModified}`
    let known = files.get(name)
    if (known?.stamp !== stamp) files.set(name, (known = { stamp, tag: `W/"${Bun.hash(await f.bytes()).toString(36)}"` }))
    // Rules, maps and models only fit the page they were made with. So a page asks for them by what is in them, and may keep what it gets for good. Whatever is asked for by its name alone is kept too, but the browser asks each time whether it still holds.
    const v = /[?&]v=(\w{7})/.exec(q.url)?.[1], headers: Record<string, string> = { etag: known.tag, 'cache-control': v && known.tag.startsWith(`W/"${v}`) ? 'public, max-age=31536000, immutable' : 'no-cache', 'content-type': clean.endsWith('.glb') ? 'model/gltf-binary' : f.type, 'x-content-type-options': 'nosniff', 'cross-origin-opener-policy': 'same-origin' }
    if (clean.endsWith('.html')) headers['content-security-policy'] = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'self'"
    if (q.headers.get('if-none-match')?.includes(known.tag.slice(2))) return new Response(null, { status: 304, headers })
    // Pictures, sound and baked light are as small as they get.
    if (!/\.(js|css|html|svg|map|glb|wasm|hdr|bin)$/.test(clean)) return new Response(f, { headers })
    headers.vary = 'accept-encoding'
    const how = (['br', 'gzip'] as const).find(k => q.headers.get('accept-encoding')?.includes(k))
    if (!how) return new Response(f, { headers })
    return new Response(await (known[how] ??= f.bytes().then(small[how])), { headers: { ...headers, 'content-encoding': how } })
  }
  return new Response('Not found', { status: 404 })
}

const server = Bun.serve<Data>({
  port, hostname: process.env.HOST ?? '0.0.0.0', maxRequestBodySize: 16384,
  // Longer than any proxy keeps a quiet line to us, or it would send a request into one we are just closing.
  idleTimeout: 240,
  async fetch(q, s) {
    const path = pathOf(q)
    if (path === null) return new Response('Not found', { status: 404 })
    const from = origin(q, s)
    if (path === '/play') {
      const page = q.headers.get('origin')
      if (page && page.split('//')[1] !== (q.headers.get('x-forwarded-host') ?? q.headers.get('host'))) return new Response('Not from here', { status: 403 })
      if (((lines.get(from) ?? 0) >= 32 || count(calls, from) > 400) && !/^(127\.|::1)/.test(from)) return new Response('Too many players from one place', { status: 429 })
      return s.upgrade(q, { data: { person: null, line: null, token: cookie(q), from, spent: 0, since: Date.now(), heard: Date.now(), asked: 0, trips: [] } }) ? undefined : new Response('This is where matches connect.', { status: 426 })
    }
    if (path.startsWith('/api/')) return api(q, path, from)
    return file(q, path)
  },
  error(e) { console.error(e); return json({ error: 'Something broke on our side.' }, 500) },
  websocket: {
    maxPayloadLength: 8192, sendPings: false, perMessageDeflate: false, backpressureLimit: 1 << 20, closeOnBackpressureLimit: true,
    open(ws) { count(lines, ws.data.from); open.add(ws) },
    // The browser answers a ping by itself, so a page cannot say its line is slower than it is. The slowest of the last few counts, because lines waver.
    pong(ws) { const d = ws.data; d.heard = Date.now(); if (!d.asked) return; d.trips.push(performance.now() - d.asked); d.asked = 0; if (d.trips.length > 4) d.trips.shift(); if (d.person) hall.line(d.person, Math.max(...d.trips)) },
    // Whatever one client sends, everybody else plays on.
    message(ws, raw) { try { hear(ws, raw) } catch (e) { console.error(e); ws.close(1011, 'Something broke on our side') } },
    // A page that came back already has a new line. Only the loss of the current one counts.
    close(ws) { const { person: p, line, from } = ws.data; count(lines, from, -1); open.delete(ws); if (p && p.line === line) hall.dropped(p) },
  },
})
// A line that died without a word still takes what we send, for minutes. Browsers answer a ping by themselves, so silence means nobody is there.
const open = new Set<Bun.ServerWebSocket<Data>>()
setInterval(() => { const now = Date.now(); for (const ws of open) try { if (now - ws.data.heard > 10e3) ws.terminate(); else { ws.data.asked ||= performance.now(); ws.ping() } } catch {} }, 3000)
/** What messages cost. A player sends about 300 commands in five seconds, and a few words. Those that start a match cost the most. */
const BUDGET = 1200, DEAR = new Map<string, number>([['quick', 100], ['ranked', 100], ['host', 100], ['join', 50], ['start', 100]])
function hear(ws: Bun.ServerWebSocket<Data>, raw: string | Buffer<ArrayBuffer>) {
  const d = ws.data, p = d.person, now = Date.now(), text = typeof raw === 'string'
  if (now - d.since > 5000) { d.since = now; d.spent = 0 }
  d.heard = now
  if ((d.spent += text ? 10 : 1) > BUDGET) return ws.close(1008, 'Too chatty')
  if (!text) { const list = p && readCommands(raw); if (list) hall.input(p, list); return }
  let m: ToServer
  try { m = JSON.parse(raw) } catch { return ws.close(1007, 'Not JSON') }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return
  if (m.t === 'hello') {
    if (p) return
    if (m.v !== PROTOCOL) return void ws.send(JSON.stringify({ t: 'old' }))
    const account = store.who(d.token), who = hall.back(m.key, account) ?? new Person(null)
    who.account = account; dress(who, m); who.gun = mainOr(m.gun); who.kit = tidyKit(m.gun, m.kit)
    const old = who.line, sent = new Sent()
    d.person = who; who.gone = 0; hall.people.set(who.key, who)
    d.line = who.line = {
      send: x => { try { ws.send(typeof x === 'string' ? x : sent.pack(x)) } catch {} },
      full: () => { try { return ws.getBufferedAmount() > 24 * 1024 } catch { return true } },
      close: () => { try { ws.close() } catch {} },
    }
    old?.close()
    who.tell({ t: 'welcome', key: who.key, name: who.name, account: !!account })
    if (who.arena) who.arena.again(who); else if (who.lobby) who.lobby.spread(); else if (who.wait) hall.tellQueue(who.wait.queue, who.wait.input)
    // They were somewhere, but not any more: the match went on without them, or we started again.
    else if (m.key) who.tell({ t: 'home' })
    return
  }
  if (!p) return
  if ((d.spent += DEAR.get(m.t) ?? 0) > BUDGET) return ws.close(1008, 'Too chatty')
  switch (m.t) {
    case 'quick': return hall.quick(p, isMode(m.mode) ? m.mode : -1)
    case 'ranked': if ((m.queue === 'duel' || m.queue === 'squad') && (m.input === 'pad' || m.input === 'mouse')) hall.rank(p, m.queue, m.input); return
    case 'leave': hall.free(p); return p.tell({ t: 'home' })
    case 'host': return hall.host(p)
    case 'join': return hall.join(p, typeof m.code === 'string' ? m.code.slice(0, 8) : '')
    case 'setup': return hall.set(p, m.setup)
    case 'side': return hall.side(p, m.team)
    case 'start': return hall.start(p)
    case 'gun': if (MAINS.includes(m.gun)) { p.gun = m.gun; p.kit = tidyKit(m.gun, m.kit); p.arena?.sim.gun(p.seat, p.gun, p.kit); p.arena?.tellWho(); p.lobby?.spread() } return
    case 'ready': return p.arena?.done(p)
    case 'me': dress(p, m); p.arena?.tellWho(); p.lobby?.spread(); return
    case 'mark': if (Number.isFinite(m.yaw) && Number.isFinite(m.pitch)) p.arena?.mark(p, m.yaw, m.pitch, m.danger === true); return
    case 'ping': return p.tell({ t: 'pong', at: typeof m.at === 'number' && Number.isFinite(m.at) ? m.at : 0, online: hall.online, modes: hall.modes, soon: hall.soon(p) })
  }
}
function dress(p: Person, m: { name: string; look: unknown; pad: boolean }) {
  p.name = p.account?.name ?? (tidyText(m.name, 16) || `Recruit ${1000 + (p.id % 9000)}`); p.look = tidyLook(m.look); p.pad = m.pad === true
}

// Sixty steps a second, kept against the clock so they never drift.
const STEP = 1000 / 60
let due = performance.now()
function loop() {
  const now = performance.now()
  if (now - due > 250) due = now - STEP
  while (now >= due) { due += STEP; try { hall.step(Date.now()) } catch (e) { console.error(e) } }
  setTimeout(loop, Math.max(0, due - performance.now() - 0.5))
}
loop()
console.log(`Slamtastic is up on http://localhost:${server.port}`)
// Matches end with the server, and an unfinished one changes nobody's rating. Everybody hears why.
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => {
  for (const p of hall.people.values()) p.tell({ t: 'home', why: 'The server is starting again. Give it a moment.' })
  void server.stop(true); store.end(); process.exit(0)
})
