/**
 * What people do with the pages, and an hour of eight of them pressing whatever they are shown. Run by paper.test.ts in a process of its own, as it puts other things in the place of whole files.
 * By hand, for longer: TELL=1 SEED=7 PRESSES=20000 bun test ./test/paper/play.ts
 */
import { any, some } from './chance.ts'
import { buttons, click, come, cut, failed, finish, forgive, go, lineOf, login, logout, note, nothing, person, playing, reload, restart, type Page } from './people.ts'
import { slow } from './stand.ts'
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test'
import type { App } from '../../client/app.ts'
import type { El } from './document.ts'
import { GUN_NAMES } from '../../shared/arsenal.ts'
import { NO_GUN, SIDEARM } from '../../shared/layout.ts'
const { hold, settings } = await import('../../client/settings.ts'), { carried } = await import('../../client/ui/classcard.ts'), { climb } = await import('../../client/ui/climb.ts')
// On a full machine a test needs longer than the usual five seconds, and one that is given up spoils the next.
setDefaultTimeout(60000)

/** The first one's party, with everybody else in it. */
async function together(all: Page[]) { const [a, ...more] = all; a.app.gather(); await go(0.5); for (const g of more) g.app.join(a.app.lobby!.code); await go(0.5) }
/** The same, but as a private match that is under way. */
async function match(all: Page[]) { const [a, ...more] = all; a.app.host(); await go(0.5); for (const g of more) g.app.join(a.app.lobby!.code); await go(0.5); a.app.net.say({ t: 'start', now: true }); await go(20); expect(all.every(playing)).toBe(true) }
afterEach(nothing)

test('a search that the server refuses leaves no loading screen behind', async () => {
  const all = await come(5), [a] = all; await together(all); a.app.quick(-1); expect(a.app.load.up).toBe(true); await go(2); expect(a.app.load.up).toBe(false)
})
test('a search goes on while somebody is in the Range, and ends on the page when it ends on the server', async () => {
  const [a] = await come(1); a.app.queueUp('duel'); await go(1); a.app.range(); await go(12); expect(a.app.game!.kind).toBe('range')
  a.app.quit(); expect(a.app.queue).not.toBeNull(); await go(3); expect(person(a)!.wait).not.toBeNull()
  a.app.range(); await go(12); cut(a, 30); await go(40); expect(person(a)!.wait).toBeNull(); expect(a.app.queue).toBeNull()
})
test('the page of everybody in a party says in which queue they would be and why, and the search follows what they hold', async () => {
  const all = await come(3), [a, b, c] = all, crowd = (g: Page) => g.app.ui.querySelector('.crowd')!.textContent, said = (g: Page) => { const l = g.heard.filter(t => t.startsWith('"')).map(t => t.slice(1, -1)); g.heard.length = 0; return l }
  for (const g of all) g.app.input.take('pad'); await together(all); expect(crowd(a)).toContain('Controller'); for (const g of all) said(g)
  b.app.input.take('mouse'); await go(0.5); expect(all.map(crowd)).toEqual(['Mouse queue: P1 plays with a mouse', 'Mouse queue: you play with a mouse', 'Mouse queue: P1 plays with a mouse']); expect(said(a)).toContain('Mouse queue: P1 plays with a mouse.')
  a.app.queueUp('squad'); await go(1); expect(all.map(g => g.app.queue!.input)).toEqual(['mouse', 'mouse', 'mouse']); await go(20); for (const g of all) said(g)
  // Their line is down while they change hands: the new one knows it.
  cut(b, 2); await go(0.5); b.app.input.take('pad'); await go(6); expect(all.map(g => g.app.queue!.input)).toEqual(['pad', 'pad', 'pad']); expect(performance.now() - a.app.queue!.since).toBeLessThan(6000); expect(said(c)).toContain('Controller queue: all of you play with a controller. The search starts again.')
  b.app.input.take('mouse'); await go(0.5); expect(crowd(c)).toBe('Mouse queue: P1 plays with a mouse'); b.app.part(); await go(1); expect([a, c].map(g => g.app.queue)).toEqual([null, null]); expect(crowd(a)).toContain('Controller')
  // Whoever comes back while the others search is not with them, and changes nothing about their queue.
  b.app.join(a.app.lobby!.code); await go(1); cut(b, 3); await go(1); a.app.queueUp('squad'); await go(4); expect([a, b, c].map(g => person(g)?.wait?.input)).toEqual(['pad', undefined, 'pad']); a.app.fresh(); expect(crowd(a)).toContain('Controller'); a.app.unqueue(); b.app.part(); await go(1)
  // Somebody with a mouse joins.
  for (const g of all) said(g); b.app.join(a.app.lobby!.code); await go(1); expect(crowd(a)).toBe('Mouse queue: P1 plays with a mouse'); expect(said(c)).toContain('Mouse queue: P1 plays with a mouse.')
})
test('whoever is on the way into the Range when a match begins sees that one come', async () => {
  for (const after of [1, 3, 4, 5, 6]) {
    const all = await come(2), [a, b] = all; await together(all); a.app.host(); await go(0.5); b.app.range(); await go(after); a.app.net.say({ t: 'start', now: true }); let seen = 0
    for (let i = 0; i < 300 && !playing(b) || b.app.coming; i++) { await go(0.1); if (b.app.coming === 'match') { seen++; expect(b.app.load.up).toBe(true) } }
    expect(seen).toBeGreaterThan(9); expect(b.app.input.playing).toBe(true)
  }
})
test('the settings send nobody from a match into the Range', async () => {
  const all = await come(2), [a] = all, offers = () => { const found: string[] = []; for (let i = 0, n = 1; i < n; i++) { const tabs = a.app.ui.querySelector('.tabs')!.children; n = tabs.length; tabs[i].click(); found.push(...buttons(a.app.ui).map(b => b.textContent).filter(t => t.includes('Range'))) } return found }
  a.app.show('settings'); expect(offers()).not.toEqual([]); a.app.show('home')
  await match(all); a.app.input.onMenu(); click(a, 'Settings'); expect(a.app.at).toBe('settings'); expect(offers()).toEqual([])
})
test('over a match a page is on the screen before something on it is marked, and whoever presses a key meanwhile does not wait for that', async () => {
  const all = await come(2), [a] = all, { app } = a, now = () => document.activeElement as unknown as El, marked = () => (app.ui.contains(now()) ? now().dataset.key ?? '' : null), pad = (b: string) => (app as unknown as { pad(b: string, again: boolean): void }).pad(b, false)
  app.show('settings'); expect(marked()).not.toBeNull(); app.show('home'); await match(all); app.input.onMenu(); expect(app.at).toBe('pause'); expect(marked()).toBeNull(); await go(0.1); const first = marked(); expect(first).not.toBeNull()
  // The page is drawn again before that, and what was marked on it stays marked.
  app.show('settings'); await go(0.1); app.ui.querySelectorAll('button')[2].focus(); const own = marked();  expect(own).toBeTruthy(); app.fresh(); expect(marked()).toBeNull(); app.fresh(); await go(0.1); expect(marked()).toBe(own)
  // A press on the stick right after the button: there is something marked for it to go on from.
  app.back(); expect(marked()).toBeNull(); pad('x'); expect(marked()).not.toBeNull()
  // Marked by hand in time: that stays.
  app.show('settings'); app.ui.querySelectorAll('button')[3].focus(); const mine = marked(); await go(0.1); expect(marked()).toBe(mine)
})
test('whoever leaves a private match by choice is out of it, and not told that they were gone', async () => {
  const all = await come(3), [, b] = all; await match(all); b.app.quit(); await go(5); expect(b.heard.filter(t => t.includes('gone'))).toEqual([]); expect(b.app.lobby).toBeNull(); expect(b.app.at).toBe('home')
})
test('whoever leaves a lobby just as something changes in it does not come back to it, and is not told that they were gone', async () => {
  const all = await come(3), [a, b] = all; a.app.host(); await go(0.5); for (const g of all.slice(1)) g.app.join(a.app.lobby!.code); await go(1); b.heard.length = 0
  a.app.net.say({ t: 'setup', setup: { limit: 100 } }); b.app.part(); const seen = new Set<string>(); for (let i = 0; i < 40; i++) { await go(0.05); seen.add(b.app.at) }
  expect([...seen]).toEqual(['home']); expect(b.heard.filter(t => t.startsWith('"'))).toEqual([]); expect(b.app.lobby).toBeNull()
  // The next lobby is another matter, also when the line went down before anybody heard that they were leaving.
  b.app.join(a.app.lobby!.code); await go(1); expect(b.app.at).toBe('lobby'); cut(b, 2); b.app.part(); await go(6); expect(b.app.lobby?.code).toBe(person(b)!.lobby?.code)
})
test('whoever is sent out of a party in the middle of another match knows it at once', async () => {
  const all = await come(2), [a, b] = all; await together(all); a.app.quick(-1); await go(20); expect(all.every(playing)).toBe(true); a.app.quit(); await go(1); expect(b.app.lobby?.people.length).toBe(2)
  a.app.net.say({ t: 'kick', id: person(b)!.id }); await go(1); expect(b.app.lobby).toBeNull(); expect(playing(b)).toBe(true)
})
test('whoever logs out while their party searches has left it, and was not gone', async () => {
  const all = await come(2), [a, b] = all; await together(all); a.app.queueUp('squad'); await go(1); expect(b.app.queue).not.toBeNull(); b.heard.length = 0; logout(b); await go(3)
  expect(b.heard.filter(t => t.startsWith('"'))).toEqual(['"Logged out."']); expect(b.app.queue).toBeNull(); expect(b.app.lobby).toBeNull()
  // A party that does not search keeps them, as a guest.
  const more = await come(2), [c, d] = more; await together(more); logout(d); await go(3); expect(d.app.lobby?.code).toBe(c.app.lobby!.code)
})
test('two quick presses in a veto settle one turn, also where the next one is of the same captain', async () => {
  const all = await come(2), [a, b] = all; a.app.host(); await go(0.5); b.app.join(a.app.lobby!.code); await go(1); b.app.net.say({ t: 'side', team: 1 }); a.app.net.say({ t: 'setup', setup: { best: 5, veto: true } }); a.app.net.say({ t: 'start', now: true }); await go(1)
  const press = (g: Page) => g.app.ui.querySelectorAll('.bans button').find(c => !c.disabled)?.click(), turns = a.app.veto!.turns.length
  for (let at = a.app.veto!.at; at < turns; at = a.app.veto!.at) {
    const t = a.app.veto!.turns[at], g = all[t.team], only = a.app.veto!.turns[at + 1]?.team === 2 ? 2 : 1
    press(g); await go(0.15); press(g); await go(0.2); expect(a.app.veto!.at).toBe(at + only); await go(1)
  }
})
test('whoever joins a lobby while its captains ban maps knows that lobby, and what its match leaves out', async () => {
  const [a, b, c] = await come(3); a.app.host(); await go(0.5); b.app.join(a.app.lobby!.code); await go(1); b.app.net.say({ t: 'side', team: 1 }); a.app.net.say({ t: 'setup', setup: { best: 3, veto: true, out: { guns: 511, lethals: 0, tacs: 0 } } }); a.app.net.say({ t: 'start', now: true }); await go(1); expect(b.app.at).toBe('veto')
  c.app.join(a.app.lobby!.code); await go(1); expect(c.app.at).toBe('veto'); expect(c.app.lobby?.people.length).toBe(3); for (let i = 0; i < 40 && !playing(c); i++) await go(10); expect(carried(c.app as never)[0].gun).toBe(NO_GUN)
})

test('a page that is loaded again while its party searches or bans maps still shows the party', async () => {
  const all = await come(2), [a, b] = all; await together(all); a.app.queueUp('squad'); await go(1); expect(b.app.queue).not.toBeNull()
  reload(b); await go(2); expect(b.app.queue).not.toBeNull(); expect(b.app.lobby?.people.length).toBe(2)
  // Nobody's page turns because their line was lost for a moment, and what has changed meanwhile is on it.
  b.app.show('ranked'); cut(b, 3); person(a)!.lobby!.setup.minutes = 1; await go(8); expect(b.app.at).toBe('ranked'); expect(b.app.queue).not.toBeNull(); expect(b.app.lobby?.setup.minutes).toBe(1)
  // Also while the captains ban maps.
  a.app.unqueue(); await go(1); a.app.host(); await go(1); a.app.net.say({ t: 'side', team: 0 }); b.app.net.say({ t: 'side', team: 1 }); a.app.net.say({ t: 'setup', setup: { best: 3, veto: true } }); a.app.net.say({ t: 'start', now: true }); await go(1); expect(b.app.at).toBe('veto')
  reload(b); await go(2); expect(b.app.at).toBe('veto'); expect(b.app.lobby?.people.length).toBe(2)
})
test('whoever comes into a private match later, comes back to it or takes it over knows what it leaves out and who leads it', async () => {
  const all = await come(3), [a, b, c] = all, mine = (g: Page) => carried(g.app as never)[0].gun; await match([a, b]); a.app.quit(); await go(1); a.app.host(); await go(1); a.app.net.say({ t: 'setup', setup: { out: { guns: 511, lethals: 0, tacs: 0 } } }); await go(1)
  b.app.quit(); await go(1); for (const g of [b, c]) { g.app.join(a.app.lobby!.code); await go(1); if (g === b) a.app.net.say({ t: 'start', now: true }); await go(20) }
  const ends = (g: Page) => { g.app.input.onMenu(); const is = buttons(g.app.ui).some(e => e.textContent.includes('End the match')); g.app.play(); return is }
  expect([a, b, c].map(mine)).toEqual([NO_GUN, NO_GUN, NO_GUN]); expect([a, b, c].map(ends)).toEqual([true, false, false])
  reload(a); await go(20); expect(mine(a)).toBe(NO_GUN); expect(ends(a)).toBe(true)
  a.app.quit(); await go(2); expect(ends(b)).toBe(true); expect(ends(c)).toBe(false)
})
test('a guest with a party who logs in and goes on with a search from another window is shown out of that party', async () => {
  const [a, b] = await come(2, true); b.app.gather(); await go(1); expect(b.app.lobby).not.toBeNull(); a.app.queueUp('duel'); await go(1)
  cut(a, 10); await go(0.5); login(b, a.account); await go(2); expect(b.app.queue).not.toBeNull(); expect(b.app.lobby).toBeNull()
})
test('whoever goes on in another window while the first has no line is not thrown out by it when it is back', async () => {
  const [a, b, c] = await come(3); a.app.queueUp('duel'); await go(1); cut(a, 6); await go(1); login(b, a.account); await go(1); expect(b.app.queue).not.toBeNull(); const { person: p } = lineOf(b)!; b.heard.length = 0
  await go(20); expect(b.heard).not.toContain('welcome'); expect(person(b)).toBe(p); expect(a.app.queue).toBeNull(); expect(a.heard).toContain('"You went on in another window."')
  // Also in the match, however often the first one comes and goes.
  c.app.queueUp('duel'); await go(60); expect(playing(b)).toBe(true); cut(a, 3); await go(20); expect(playing(b)).toBe(true); expect(playing(a)).toBe(false); expect(b.heard).not.toContain('welcome')
})
test('a line that is lost just after the search leaves the loading screen of the match that was found', async () => {
  const [a] = await come(1), was = slow.map; slow.map = 9000
  try { a.app.quick(-1); await go(1); expect(a.app.coming).toBe('match'); cut(a, 6); while (a.app.coming) { expect(a.app.load.up).toBe(true); await go(0.1) } expect(playing(a)).toBe(true) } finally { slow.map = was }
})
test('a class without a main gun has the camo of its pistol to choose', async () => {
  const [a] = await come(1), was = settings.classes; hold({ at: 0, list: was.list.map(c => ({ ...c, gun: NO_GUN, second: SIDEARM })) }); expect(settings.gun).toBe(SIDEARM)
  try { a.app.show('classes'); click(a, 'In hand'); click(a, 'Camo'); expect(a.app.ui.textContent).toContain(`Personalize ${GUN_NAMES[SIDEARM]}`) } finally { hold(was) }
})
test('a new division is not given away while the number still counts toward it', async () => {
  const [a] = await come(1), shown = (sr: number, change: number) => { const c = climb(a.app as unknown as App, { sr, change, note: '', parts: [{ note: '', change }], streak: 1, shield: 3, played: 40, queue: 'squad', input: 'mouse' }, +(change > 0)); return { said: (t: number) => { c.frame(t); return c.root.textContent }, free: () => [...c.root.querySelectorAll('li')].at(-1)!.classList.contains('on') } }
  const up = shown(2149, 59); for (let t = 0; t < 1.9; t += 0.05) { const s = up.said(t).replace(/Your next.*/, ''); expect(s).toContain('Steel III'); expect(s).not.toContain('Cobalt II'); expect(up.free()).toBe(false) }
  expect(up.said(2.1)).toContain('Cobalt I'); expect(up.said(2.1)).toContain('451 to Cobalt II'); expect(up.free()).toBe(true); a.app.cover?.()
  const down = shown(2080, -30); expect(down.said(1.6)).toContain('Cobalt I'); expect(down.said(1.6)).not.toContain('Steel'); expect(down.said(2.1)).toContain('20 to Cobalt I')
})

/** Somebody does something: mostly presses what they see. */
function act(g: Page, all: Page[]) {
  const { app: a } = g, key = (code: string) => { g.did.push(code); a.key({ code, preventDefault() {}, target: null }) }, n = some(20), does = (what: string, f: () => void) => { g.did.push(what); f() }
  if (some(45) === 0) return does('line lost', () => cut(g, any([0, 0, 0, 8, 25, 40, 130]), any([0, 2000, 9000])))
  if (some(60) === 0) return does('loads the page again', () => reload(g))
  if (playing(g) && some(16) === 0) does('match ends', () => finish(g))
  // What a match holds them to they do not change.
  if (some(16) === 0 && !a.input.only) return does('changes hands', () => { a.input.take(a.input.using === 'pad' ? 'mouse' : 'pad') })
  if (a.input.playing) { if (n < 8) does('menu', () => a.input.onMenu()); return }
  if (a.load.up) { if (n < 6) key('Escape'); return }
  if (some(60) === 0 && !a.game) { if (g.account) return does('logs out', () => logout(g)); const { account } = any(all); if (account) return does(`logs in as ${account.name}`, () => login(g, account)) }
  if (n === 0) return key('Escape'); if (n === 1) return key(any(['KeyQ', 'KeyE', 'KeyJ', 'KeyX']))
  const { lobby } = a, front = !a.game && (a.screen === 'home' || a.screen === 'ranked')
  if (n === 2 && !a.game) { const code = any(all).app.lobby?.code; if (code) return does(`joins ${code}`, () => a.join(code)) }
  if (n === 3 && front) return does('hosts', () => a.host()); if (n === 4 && front) return does('ranked', () => a.queueUp(some(3) ? 'duel' : 'squad'))
  if (n === 8 && !a.game) { const { account } = any(all); if (account) return does(`something about ${account.name}`, () => a.net.say(any([{ t: 'friend', name: account.name, what: any(['add', 'add', 'add', 'drop', 'block', 'unblock']) }, { t: 'follow', name: account.name }, { t: 'invite', name: account.name }, { t: 'decline', name: account.name }, { t: 'doors', open: some(2) === 0 }, { t: 'chat', text: 'hello' }]))) }
  if (lobby && a.screen === 'lobby') {
    if (n === 5 && lobby.host) return does('starts', () => { a.net.say({ t: 'setup', setup: any([{ best: 1, veto: false, check: false, minutes: 1 }, { best: 3, veto: true }, { best: 3 }, { check: true }, { watch: 15 }, { watch: 0 }]) }); a.net.say({ t: 'start', now: some(2) === 0 }) })
    if (n === 6) return a.net.say({ t: 'side', team: some(3) }); if (n === 7) return a.net.say({ t: 'ready' })
  }
  // Accounts, copies and downloads go past the line.
  const b = any(buttons(a.ui)), what = b && (b.dataset.key ?? b.textContent).slice(0, 26); if (b && !/log|account|send|delete|copy|full/i.test(what)) does(`${a.screen}: ${what}`, () => b.click())
}
test('whatever eight people press, and however their lines and the server fail, every page shows where its person is', async () => {
  const all = await come(8, true), presses = +(process.env.PRESSES ?? 700)
  for (let i = 1; i <= presses; i++) {
    const g = any(all); try { act(g, all) } catch (e) { failed(`after '${g.did.at(-1)}'`)(e) }
    await go(some(30) ? 0.2 + some(14) * 0.05 : 20); if (some(120) === 0) forgive(); if (some(150) === 0) await restart(some(2) === 0); else if (i % 25 === 0) note()
  }
}, 3600e3)
