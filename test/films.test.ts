/** Films are kept for those who played, for whoever has the name, and only as long as there is room. */
import { afterAll, expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Films } from '../server/films.ts'
import { READY } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import { Film, type FilmCard, type Note } from '../shared/film.ts'
import { plain } from '../shared/look.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Who } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), dir = mkdtempSync(join(import.meta.dir, '../.films-')); afterAll(() => rmSync(dir, { recursive: true }))
const who: Who[] = [0, 1].map(seat => ({ seat, team: seat, name: ['Marrow', 'Teller'][seat], look: plain(), gun: 0, kit: 0, pad: false, away: false, guest: false }))
/** Two stand about for a while. */
function shoot(films: Films, seconds = 21) {
  const sim = new Sim(Core.now(rules), wholeMap('foundry')); for (const w of who) sim.sit(w.seat, w.team, READY[0], false); sim.start(0, 250, 300, 5, true)
  const c = films.roll({ run: 1, map: 'foundry', mode: 0, limit: 250, kind: 'ranked', pro: true, who, accounts: [7, 8, null, null, null, null, null, null] }); for (let i = 0; i < seconds * 60; i++) { sim.tick(); c.add(sim) }
  return c.end(1)
}
const ask = async (f: Films, path: string, me: number | null, body?: object) => { const r = await f.api(new Request(`http://x${path}`, { headers: { 'accept-encoding': 'gzip' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }), path.split('?')[0], me); return [r.status, r] as const }

test('those who played find it, and whoever has the name can watch it', async () => {
  const f = new Films(join(dir, 'a')), id = shoot(f)!; expect(shoot(f, 5)).toBeNull()
  const [, r] = await ask(f, `/api/film?id=${id}`, null), film = new Film(new Uint8Array(await new Response(new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
  expect(film.steps).toBe(21 * 60); expect(film.head.winner).toBe(1); expect(film.who(0)[1].name).toBe('Teller')
  const mine = await (await ask(f, '/api/films', 8))[1].json() as FilmCard[]; expect(mine.length).toBe(1); expect(mine[0]).toMatchObject({ id, team: 1, map: 'foundry', seconds: 21 }); expect(mine[0].who.map(w => w.name)).toEqual(['Marrow', 'Teller'])
  expect(await (await ask(f, '/api/films', 9))[1].json()).toEqual([]); expect((await ask(f, '/api/film?id=nothing', 7))[0]).toBe(404)
  await f.end(); const again = new Films(join(dir, 'a')); expect(again.list(7).length).toBe(1); expect(await again.bytes(id)).not.toBeNull(); await again.end()
})
test('a thread that has gone silent holds up nobody: its film is given up and the next match gets a new thread', async () => {
  const f = new Films('', 2e9, 60), dead = { gone: false, postMessage() {}, terminate() { dead.gone = true } }, real = Reflect.get(f, 'writer') as () => Worker, said = console.error, heard: string[] = []; console.error = e => { heard.push(String(e)) }
  Reflect.set(f, 'writer', () => { Reflect.set(f, 'hand', dead); return dead }); const id = shoot(f)!; expect(await f.bytes(id)).toBeNull(); console.error = said; expect(heard.join()).toContain('silent'); expect(dead.gone).toBe(true)
  Reflect.set(f, 'silent', 30e3); Reflect.set(f, 'writer', real); expect(await f.bytes(shoot(f)!)).not.toBeNull(); await f.end()
})
test('whoever comes into a match late finds its film too, and whoever has left as well', async () => {
  const f = new Films(''), sim = new Sim(Core.now(rules), wholeMap('foundry')); for (const w of who) sim.sit(w.seat, w.team, READY[0], false); sim.start(0, 250, 300, 5, true)
  const c = f.roll({ run: 1, map: 'foundry', mode: 0, limit: 250, kind: 'private', pro: true, who: who.slice(0, 1), accounts: [7] }), late = who.map(w => (w.seat ? w : { ...w, name: 'Bishop' })), run = () => { for (let i = 0; i < 11 * 60; i++) { sim.tick(); c.add(sim) } }
  run(); c.cast(late, [9, 8, null]); run(); const id = c.end(0)!; await f.bytes(id); for (const [me, team] of [[7, 0], [8, 1], [9, 0]]) expect(f.list(me)).toMatchObject([{ id, team }]); await f.end()
})
test('notes stay on the side of whoever wrote them, and strange ones do no harm', async () => {
  const f = new Films(''), id = shoot(f)!, path = `/api/film/notes?id=${id}`, note: Note = { from: 3, till: 9, color: 0xffcc00, text: 'Rotate now', lines: [[1, 2, 3.5, 4]] }
  expect((await ask(f, path, 7, { notes: [note, null, { from: 'x', lines: [[1], 'no', [1, 2, 1e9, NaN]] }] }))[0]).toBe(200)
  const read = async (me: number | null) => (await (await ask(f, path, me))[1].json() as { notes: Note[] }).notes
  expect(await read(7)).toEqual([note, { from: 0, till: 0, color: 0, text: '', lines: [[1, 2, 500, -500]] }]); expect(await read(8)).toEqual([]); expect(await read(null)).toEqual([])
  expect((await ask(f, path, 9, { notes: [note] }))[0]).toBe(403)
  expect((await ask(f, path, 7, { notes: Array(40).fill({ ...note, lines: Array(40).fill(Array(400).fill(123.4)) }) }))[0]).toBe(413); await f.end()
})
test('a coach has the film of the match they watched, notes of their own, and hands them to one side', async () => {
  const f = new Films(''), sim = new Sim(Core.now(rules), wholeMap('foundry')); for (const w of who) sim.sit(w.seat, w.team, READY[0], false); sim.start(0, 250, 300, 5, true)
  const c = f.roll({ run: 1, map: 'foundry', mode: 0, limit: 250, kind: 'private', pro: true, who, accounts: [7, 8] }); for (let i = 0; i < 21 * 60; i++) { sim.tick(); c.add(sim) }
  const id = c.end(0, [9, 10, 8])!, path = `/api/film/notes?id=${id}`, note: Note = { from: 3, till: 9, color: 0xffcc00, text: 'Rotate now', lines: [] }, own: Note = { ...note, from: 1, text: 'Ours' }, read = async (me: number) => (await (await ask(f, path, me))[1].json() as { team: number; notes: Note[] })
  await f.bytes(id); expect(f.list(9)).toMatchObject([{ id, team: 2 }]); expect(f.list(8)).toMatchObject([{ id, team: 1 }])
  await ask(f, path, 8, { notes: [own] }); await ask(f, path, 9, { notes: [note] }); expect(await read(9)).toEqual({ team: 2, notes: [note] }); for (const other of [7, 10]) expect((await read(other)).notes).toEqual([])
  // Sent twice it stands there once, beside what the side has written itself. A player cannot send anything to the others.
  await ask(f, `${path}&to=1`, 9, { notes: [note] }); await ask(f, `${path}&to=1`, 9, { notes: [{ ...note, text: 'Rotate at 15' }] }); expect((await read(8)).notes).toEqual([own, { ...note, text: 'Rotate at 15', by: 9 }]); expect((await read(7)).notes).toEqual([])
  await ask(f, `${path}&to=1`, 7, { notes: [note] }); expect((await read(8)).notes.length).toBe(2); expect((await read(7)).notes).toEqual([note]); await f.end()
})
test('guests find the films their browser remembers', async () => {
  const f = new Films(''), a = shoot(f)!, b = shoot(f)!, list = async (ids: string, me: number | null) => ((await (await f.api(new Request(`http://x/api/films?ids=${ids}`), '/api/films', me)).json()) as { id: string }[]).map(x => x.id).sort()
  expect(await list('', null)).toEqual([]); expect(await list(`${a},nothing`, null)).toEqual([a]); expect(await list(b, 7)).toEqual([a, b].sort()); await f.end()
})
test('the oldest films make room', async () => {
  const f = new Films(join(dir, 'b'), 1), ids = [shoot(f)!]; await f.bytes(ids[0]); ids.push(shoot(f)!); await f.bytes(ids[1])
  expect(await f.bytes(ids[0])).toBeNull(); expect(await f.bytes(ids[1])).not.toBeNull(); expect(readdirSync(join(dir, 'b')).filter(n => n.endsWith('.film'))).toEqual([`${ids[1]}.film`]); expect(f.list(7).length).toBe(1); await f.end()
})
