/** Slamtastic's server: the page, accounts, and every match. `bun run start`. */
import { join, normalize } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { tidyLook, tidyText } from '../shared/look.ts'
import { tidyLoad } from '../shared/classes.ts'
import { isMode } from '../shared/modes.ts'
import { Sent } from '../shared/changes.ts'
import { PROTOCOL, readCommands, type Input, type Queue, type ToServer } from '../shared/net.ts'
import { Crew } from './bots/crew.ts'
import { Films } from './films.ts'
import { befriend, chat, follow, greet, tellMates } from './friends.ts'
import { easy, fold, Gate, mixed, place, Turns } from './guard.ts'
import { Hall } from './hall.ts'
import { find, leave } from './keep.ts'
import { madeFrom } from './made.ts'
import { decline, invite, part } from './mates.ts'
import { Oops } from './oops.ts'
import { Person, type Wire } from './person.ts'
import { Practice } from './practice.ts'
import { classesOf, Store, type Account } from './store.ts'
import { Thin } from './thin.ts'

const root = join(import.meta.dir, '..'), port = Number(process.env.PORT ?? 5190)
const store = new Store(process.env.SLAM_DB ?? join(root, 'data/slam.db'))
const wasm = await Bun.file(join(root, 'public/slam.wasm')).arrayBuffer(), compiled = await WebAssembly.compile(wasm), rules = Bun.hash(wasm).toString(36), made = await madeFrom(root), hall = new Hall(store, compiled), practice = new Practice(store.db, compiled), oops = new Oops(store.db)
/** Films lie beside the accounts. `SLAM_FILMS` puts them elsewhere, and `SLAM_FILMS_MB` says how much room there is for them. */
const films = (hall.films = new Films(process.env.SLAM_FILMS ?? (process.env.SLAM_DB === ':memory:' ? '' : join(root, 'data/films')), Number(process.env.SLAM_FILMS_MB ?? 2000) * 1e6))
/** The bots of private matches. What they know of the maps lies beside the accounts, too: it takes them seconds to find out. */
hall.crew = new Crew(wasm, process.env.SLAM_DB === ':memory:' ? '' : join(root, 'data/ground'))
/** A clock that nobody can turn back. */
const clock = () => performance.timeOrigin + performance.now()
hall.now = clock()
type Data = { person: Person | null; line: Wire | null; token: string | undefined; from: string; spent: number; since: number; heard: number; /** When we asked the line for a sign, if it has not come yet, and how long the last few took. */ asked: number; trips: number[] }

const json = (x: unknown, status = 200, cookies: string[] = []) => new Response(JSON.stringify(x), { status, headers: [['content-type', 'application/json'], ['cache-control', 'no-store'], ...cookies.map((c): [string, string] => ['set-cookie', c])] })
/** `slam` is who is logged in. `slam_known` shows that this computer has been in before. */
const cookie = (q: Request, name = 'slam') => new RegExp(`(?:^|;\\s*)${name}=([\\w-]+)`).exec(q.headers.get('cookie') ?? '')?.[1]
const bake = (q: Request, token: string, days: number, name = 'slam') => `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${q.headers.get('x-forwarded-proto') === 'https' ? '; Secure' : ''}`
const proxies = Number(process.env.PROXIES ?? 1), near = /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.|^::1$|^f[cd]/
/** This very machine: a proxy that says nothing, or tests. */
const HERE = /^(127\.|::1)/
/** Where somebody sits, to count what comes from there. Only a proxy, so a neighbour on a private address, is believed when it names somebody else. */
function origin(q: Request, s: Bun.Server<Data>) {
  const ip = s.requestIP(q)?.address.replace(/^::ffff:/, '') ?? '?'
  return place((proxies > 0 && near.test(ip) && q.headers.get('x-forwarded-for')?.split(',').at(-proxies)?.trim()) || ip)
}
/** From each place: tries to log in and lines opened in these ten minutes, and lines open now. */
const tries = new Map<string, number>(), calls = new Map<string, number>(), lines = new Map<string, number>()
const gate = new Gate(), turns = new Turns()
setInterval(() => { tries.clear(); calls.clear(); gate.clear() }, 600e3)
/** What each place has asked for in this minute, and answers that are good for a few seconds: matches run on this same thread. */
const asks = new Map<string, number>(), begun = new Map<string, number>(), answers = new Map<string, { at: number; is: unknown }>()
setInterval(() => { asks.clear(); answers.clear(); begun.clear() }, 60e3)
/** A match takes the thread of all others for some 12 ms when it begins, so one place can only begin so many in a minute. */
const BEGIN = 60
/** How many wrong codes of lobbies one place may try in ten minutes. */
const GUESSES = 60
/** Whether a place asks for more than any page does. A film counts for many, and one that has to be packed anew for a line without brotli for a lot. */
const nosy = (from: string, by = 1) => count(asks, from, by) > 600, NOSY = 'Too many requests. Wait a minute.'
function known<T>(key: string, f: () => T): T { const had = answers.get(key); if (had && hall.now - had.at < 5000) return had.is as T; const is = f(); answers.set(key, { at: hall.now, is }); return is }
const count = (m: Map<string, number>, who: string, by = 1) => { const n = (m.get(who) ?? 0) + by; if (n > 0) m.set(who, n); else m.delete(who); return n }

/** What the page may know about an account. `safe` is whether it has a recovery code; `code` is there only when it is new. */
const profile = (a: Account & { code?: string }) => ({ name: a.name, look: a.look ? JSON.parse(a.look) : null, camos: a.camos ? JSON.parse(a.camos) : null, classes: classesOf(a), safe: !!a.safe, ratings: store.ladder.ratings(a.id, hall.today()), season: { n: store.ladder.season, ends: store.ladder.ends }, wait: store.ladder.waits(a.id, hall.date()), code: a.code })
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
    const s = new URL(q.url).searchParams
    if (path === '/api/career') return me ? json(store.history.profile(me.id, true, hall.today())) : json({ error: 'Log in first.' }, 401)
    if (path === '/api/player') { const id = store.find(tidyText(s.get('name'), 16)), p = id === null ? null : known(`profile ${id}`, () => store.history.profile(id, false, hall.today())); return p ? json(p) : json({ error: 'No player has that name.' }, 404) }
    if (path === '/api/match') { const id = Number(s.get('id')), g = Number.isSafeInteger(id) ? store.history.game(id, me?.id ?? null) : null; return g ? json(g) : json({ error: 'That match could not be found.' }, 404) }
    if (path === '/api/find') return me ? json(store.friends.find(tidyText(s.get('name'), 16), me.id)) : json({ error: 'Log in first.' }, 401)
    if (path === '/api/recent') return me ? json(store.friends.recent(me.id)) : json({ error: 'Log in first.' }, 401)
    if (path === '/api/board') { const queue: Queue = s.get('queue') === 'squad' ? 'squad' : 'duel', input: Input = s.get('input') === 'mouse' ? 'mouse' : 'pad'; if (s.has('friends')) return me ? json(store.ladder.board(queue, input, [me.id, ...store.friends.of(me.id)])) : json({ error: 'Log in first.' }, 401)
      return json(known(`board ${queue} ${input}`, () => store.ladder.board(queue, input))) }
    if (path === '/api/runs') { const b = practice.board(s.get('card') ?? '', Number(s.get('gun')) || 0, s.get('input') ?? '', me?.id ?? null); return b ? json(b) : json({ error: 'Not found' }, 404) }
    if (path === '/api/first') return json(practice.first(s.get('card') ?? '', s.get('input') ?? ''))
    return json({ error: 'Not found' }, 404)
  }
  if (q.method !== 'POST' || !q.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Not allowed' }, 405)
  // Only a run in the Range is long: it has every move in it.
  const long = path !== '/api/run' && 16384, sent = long && Number(q.headers.get('content-length')) > long ? null : await q.text().catch(() => '')
  if (sent === null || (long && sent.length > long)) return json({ error: 'That is too long.' }, 413)
  let raw: unknown = null; try { raw = JSON.parse(sent) } catch {}
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, me = store.who(token)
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
    if (path === '/api/signup' && mixed(name)) return json({ error: 'Use letters of one alphabet only.' }, 400)
    const no = wrong(pass, name); if (no) return json({ error: no }, 400)
    // Codes cannot be guessed, so they are only counted by place: this way in stays open whatever strangers do to the name.
    if (path === '/api/recover') { const a = sure ? await turns.take(() => store.recover(name, code, pass), true) : null; if (!a) return json({ error: 'That code does not belong to that name. A code works only once.' }, 401); cutOff(a.id); return enter(a) }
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
  // Something broke in a page. The first time it also goes where the server writes everything else.
  if (path === '/api/oops') { if (count(tries, `oops ${from}`) <= 30 && oops.take(b, Date.now())) console.error(`A page broke: ${text(b.what).replace(/[^\P{C}]/gu, ' ')}`); return json({}) }
  if (path === '/api/run') {
    if (!me) return json({ error: 'Log in first.' }, 401)
    if (count(tries, `run ${me.id}`) > 200) return json({ error: 'Too many runs. Wait ten minutes.' }, 429)
    const r = await practice.take(me.id, b); return r === 'busy' ? json({ error: 'The leaderboard is busy. This run was not saved.' }, 503) : r ? json(r) : json({ error: 'This run could not be confirmed, so it does not count.' }, 400)
  }
  if (path === '/api/keep') { if (!me) return json({ error: 'Log in first.' }, 401); store.keep(me, b); return json({}) }
  return json({ error: 'Not found' }, 404)
}

/** Where the game lies, behind a proxy that shares one address with other things: '' or a path such as '/slamtastic'. Whatever is asked for under it is served as if from the root, and so is what is asked for without it. */
const BASE = (process.env.SLAM_BASE ?? '').replace(/\/$/, '')
/** The path asked for, without `BASE`, or null when it makes no sense. */
function pathOf(q: Request) { try { let p = decodeURIComponent(new URL(q.url).pathname); if (BASE && (p === BASE || p.startsWith(`${BASE}/`))) p = p.slice(BASE.length) || '/'; return p.includes('\0') ? null : p } catch { return null } }
/** The page and its styles name files from the root, so under `BASE` they have to say where that is. */
const based = async (f: Bun.BunFile, html: boolean) => { const t = await f.text(); return html ? t.replace('<head>', `<head>\n  <meta name="slam-base" content="${BASE}">`).replace(/(href|src)="\//g, `$1="${BASE}/`) : t.replace(/url\(\//g, `url(${BASE}/`) }
type Small = Uint8Array<ArrayBuffer>
const small = {
  br: (b: Uint8Array) => promisify<Uint8Array, object, Small>(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
  gzip: (b: Uint8Array) => promisify<Uint8Array, object, Small>(gzip)(b, { level: 6 }),
}
/** What we know of each file: a tag made from what is in it, so a new release only sends what changed, and its small forms, made once and beside the matches. */
const thin = new Thin(process.env.SLAM_DB === ':memory:' ? '' : join(root, 'data/thin'), 600_000), files = new Map<string, { stamp: string; tag: string; br?: Promise<Small>; gzip?: Promise<Small> }>()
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
    if (BASE && /\.(html|css)$/.test(clean)) return new Response(await based(f, clean.endsWith('.html')), { headers })
    // Pictures and sound are as small as they get.
    if (!/\.(js|css|html|svg|map|glb|wasm|hdr|bin|light)$/.test(clean)) return new Response(f, { headers })
    headers.vary = 'accept-encoding'
    const how = (['br', 'gzip'] as const).find(k => q.headers.get('accept-encoding')?.includes(k)), best = how === 'br' && !/\.(map|html)$/.test(clean) && await thin.of(name, clean, known.tag.slice(3, -1))
    if (best) return new Response(best, { headers: { ...headers, 'content-encoding': 'br' } })
    if (!how || clean.endsWith('.light')) return new Response(f, { headers })
    return new Response(await (known[how] ??= f.bytes().then(small[how])), { headers: { ...headers, 'content-encoding': how } })
  }
  return new Response('Not found', { status: 404 })
}

const server = Bun.serve<Data>({
  port, hostname: process.env.HOST ?? '0.0.0.0', maxRequestBodySize: 262144,
  // Longer than any proxy keeps a quiet line to us, or it would send a request into one we are just closing.
  idleTimeout: 240,
  async fetch(q, s) {
    const path = pathOf(q)
    if (path === null) return new Response('Not found', { status: 404 })
    const from = origin(q, s)
    if (path === '/play') {
      const page = q.headers.get('origin')
      if (page && page.split('//')[1] !== (q.headers.get('x-forwarded-host') ?? q.headers.get('host'))) return new Response('Not from here', { status: 403 })
      if (((lines.get(from) ?? 0) >= 32 || count(calls, from) > 400) && !HERE.test(from)) return new Response('Too many players from one place', { status: 429 })
      return s.upgrade(q, { data: { person: null, line: null, token: cookie(q), from, spent: 0, since: clock(), heard: clock(), asked: 0, trips: [] } }) ? undefined : new Response('This is where matches connect.', { status: 426 })
    }
    if (path.startsWith('/api/') && nosy(from, path !== '/api/film' ? 1 : q.headers.get('accept-encoding')?.includes('br') ? 5 : 20)) return json({ error: NOSY }, 429)
    if (path.startsWith('/api/film')) return films.api(q, path, store.who(cookie(q))?.id ?? null)
    if (path.startsWith('/api/')) return api(q, path, from)
    return file(q, path)
  },
  error(e) { console.error(e); return json({ error: 'Server error. Try again.' }, 500) },
  websocket: {
    maxPayloadLength: 8192, sendPings: false, perMessageDeflate: false, backpressureLimit: 1 << 20, closeOnBackpressureLimit: true,
    open(ws) { count(lines, ws.data.from); open.add(ws) },
    // The browser answers a ping by itself, so a page cannot say its line is slower than it is. The slowest of the last few counts, because lines waver.
    pong(ws) { const d = ws.data; d.heard = clock(); if (!d.asked) return; d.trips.push(performance.now() - d.asked); d.asked = 0; if (d.trips.length > 4) d.trips.shift(); if (d.person) hall.line(d.person, Math.max(...d.trips)) },
    // Whatever one client sends, everybody else plays on.
    message(ws, raw) { try { hear(ws, raw) } catch (e) { console.error(e); ws.close(1011, 'Something broke on our side') } },
    // A page that came back already has a new line. Only the loss of the current one counts.
    close(ws) { const { person: p, line, from } = ws.data; count(lines, from, -1); open.delete(ws); if (p && p.line === line) hall.dropped(p) },
  },
})
// A line that died without a word still takes what we send, for minutes. Browsers answer a ping by themselves, so silence means nobody is there.
const open = new Set<Bun.ServerWebSocket<Data>>()
setInterval(() => { const now = clock(); for (const ws of open) try { if (now - ws.data.heard > 10e3) ws.terminate(); else { ws.data.asked ||= performance.now(); ws.ping() } } catch {} }, 3000)
/** What messages cost. A player sends about 300 commands in five seconds, and a few words. Those that start a match cost the most, then those that are told to everybody around. */
const BUDGET = 1200, DEAR = new Map<string, number>([['quick', 100], ['ranked', 100], ['host', 100], ['join', 50], ['start', 100], ['stop', 100], ['leave', 30], ['back', 50], ['me', 30], ['class', 30], ['setup', 20], ['room', 20], ['ready', 15], ['ban', 15], ['kick', 20], ['side', 20], ['move', 20], ['swap', 20], ['bot', 20], ['bots', 60], ['pause', 30], ['mates', 40], ['invite', 100], ['part', 50], ['friend', 60], ['follow', 100], ['decline', 40], ['doors', 20], ['chat', 60]])
/** How often in ten minutes an account may ask, drop and block others. */
const TIES = 60
function hear(ws: Bun.ServerWebSocket<Data>, raw: string | Buffer<ArrayBuffer>) {
  const d = ws.data, p = d.person, now = clock(), text = typeof raw === 'string'
  if (now - d.since > 5000) { d.since = now; d.spent = 0 }
  d.heard = now
  if ((d.spent += text ? 10 : 1) > BUDGET) return ws.close(1008, 'Too chatty')
  if (!text) { const list = p && readCommands(raw); if (list) hall.input(p, list); return }
  let m: ToServer
  try { m = JSON.parse(raw) } catch { return ws.close(1007, 'Not JSON') }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return
  if (m.t === 'hello') {
    if (p) return
    if (m.v !== PROTOCOL || (m.made && m.made !== made)) return void ws.send(JSON.stringify({ t: 'old' }))
    // Whoever only loads the page again, or comes back on a new line, has not been away.
    const account = store.who(d.token), fresh = !!account && ![...hall.people.values()].some(o => o.account?.id === account.id), who = hall.back(m.key, account) ?? new Person(null)
    who.account = account; dress(who, m); who.load = tidyLoad(m.load)
    const old = who.line, sent = new Sent()
    d.person = who
    d.line = who.line = {
      send: x => { try { ws.send(typeof x === 'string' ? x : sent.pack(x)) } catch {} },
      full: () => { try { return ws.getBufferedAmount() > 24 * 1024 } catch { return true } },
      close: () => { try { ws.close() } catch {} },
    }
    old?.close()
    who.tell({ t: 'welcome', key: who.key, name: who.name, account: !!account })
    // Whoever was somewhere before, but is not any more, hears that: the match went on without them.
    if (!hall.arrived(who) && m.key) who.tell({ t: 'home', why: hall.elsewhere(who) ? 'You went on in another window.' : undefined })
    if (fresh) greet(hall, who)
    return
  }
  if (!p) return
  if ((d.spent += DEAR.get(m.t) ?? 0) > BUDGET) return ws.close(1008, 'Too chatty')
  if ((m.t === 'quick' || m.t === 'start') && count(begun, d.from) > BEGIN && !HERE.test(d.from)) return p.tell({ t: 'say', why: 'Too many matches began from where you are. Wait a minute.' })
  switch (m.t) {
    case 'quick': return hall.quick(p, isMode(m.mode) ? m.mode : -1)
    case 'ranked': if (m.queue === 'duel' || m.queue === 'squad') hall.rank(p, m.queue); return
    case 'leave': return hall.leave(p, m.party === true)
    case 'ban': return hall.ban(p, m.map)
    case 'host': return hall.host(p)
    case 'room': return hall.room(p, m.on === true)
    case 'join': {
      // Codes are short, so nobody may try them all. Whoever has guessed too often does not hear about a right one either.
      const code = typeof m.code === 'string' ? m.code.slice(0, 8) : '', key = `code ${d.from}`
      if (!hall.lobbies.has(code.toUpperCase())) count(tries, key); if ((tries.get(key) ?? 0) > GUESSES && !HERE.test(d.from)) return p.tell({ t: 'say', why: 'Too many wrong codes. Wait ten minutes.' })
      return hall.join(p, code)
    }
    case 'setup': return hall.set(p, m.setup)
    case 'side': return hall.side(p, m.team)
    case 'start': return hall.start(p, m.now === true)
    case 'stop': return hall.stop(p)
    case 'swap': return hall.swap(p)
    case 'move': return hall.move(p, m.id, m.team)
    case 'kick': return hall.kick(p, m.id)
    case 'bot': return hall.bot(p, m.team)
    case 'bots': return hall.bots(p, m.on === true)
    case 'captain': return hall.captain(p, m.id)
    case 'veto': return hall.veto(p, m.pick, m.at)
    case 'pause': return hall.pause(p, m.on === true)
    case 'back': return hall.comeBack(p)
    case 'mates': return tellMates(hall, p)
    case 'invite': return invite(hall, p, `${m.name}`)
    case 'part': return part(hall, p, `${m.name}`)
    case 'decline': return decline(hall, p, `${m.name}`)
    case 'follow': return follow(hall, p, `${m.name}`)
    case 'friend': return p.account && count(tries, `tie ${p.account.id}`) > TIES ? p.tell({ t: 'say', why: 'Too many changes to your friends. Wait ten minutes.' }) : befriend(hall, p, tidyText(m.name, 16), m.what)
    case 'doors': return hall.doors(p, m.open === true)
    case 'chat': return chat(hall, p, m.text)
    case 'class': p.load = tidyLoad(m.load); p.arena?.arm(p); p.lobby?.spread(); p.draft?.spread(); return
    case 'ready': return hall.ready(p, m.on !== false)
    case 'me': dress(p, m); return hall.dressed(p)
    case 'mark': if (p.playing && Number.isFinite(m.yaw) && Number.isFinite(m.pitch)) p.arena!.mark(p, m.yaw, m.pitch, m.danger === true, hall.now, m.call); return
    case 'ping': return p.tell({ t: 'pong', at: typeof m.at === 'number' && Number.isFinite(m.at) ? m.at : 0, online: hall.online, modes: hall.modes, queues: hall.queues, soon: hall.soon(p) })
  }
}
function dress(p: Person, m: { name: string; look: unknown; pad: boolean }) {
  // Nobody passes for somebody with an account: a guest who has their name, or something that looks like one, is shown as a guest.
  const said = tidyText(m.name, 16), taken = !p.account && said && (mixed(said) || store.find(said) !== null)
  p.name = p.account?.name ?? (taken ? `${[...said].slice(0, 8).join('').trim()} (guest)` : said || `Recruit ${1000 + (p.id % 9000)}`); p.look = tidyLook(m.look); p.pad = m.pad === true
}

// Sixty steps a second, kept against the clock so they never drift.
const STEP = 1000 / 60
let due = performance.now()
function loop() {
  const now = performance.now()
  if (now - due > 250) due = now - STEP
  while (now >= due) { due += STEP; try { hall.step(clock()) } catch (e) { console.error(e) } }
  setTimeout(loop, Math.max(0, due - performance.now() - 0.5))
}
loop()
console.log(`Slamtastic is up on http://localhost:${server.port}`)
// Matches outlive the server: they are written down as it stops, and every few seconds in case it cannot, and go on when it is back. A page finds its seat by itself.
const lasting = process.env.SLAM_DB !== ':memory:', forms = new Map<string, string>()
const save = () => leave(hall, rules, forms)
if (lasting) {
  try { const n = find(hall, rules); if (n) console.log(`Going on with ${n} ${n === 1 ? 'match' : 'matches'}`) } catch (e) { console.error(e) }
  // The more there is to write down the less often: it holds up every match for that moment.
  const again = () => { const t = performance.now(); try { save() } catch (e) { console.error(e) } setTimeout(again, Math.max(15e3, (performance.now() - t) * 1500)) }
  setTimeout(again, 15e3)
}
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => {
  let kept = false; try { kept = lasting && save() } catch (e) { console.error(e) }
  // Without a place to write to they end here, and an unfinished one changes nobody's rating. Everybody hears why.
  if (!kept) for (const p of hall.people.values()) p.tell({ t: 'home', why: 'The server is restarting. Wait a moment.' })
  void server.stop(true); store.end(); void films.end().finally(() => process.exit(0))
})
