/** Lets test players play a match without a picture and keeps the film of it, as the server would: `SLAM_FILMS=<dir> bun tools/film.ts <map> <mode> [seconds, 0 for the whole match] [name]`.
 *  It says what the film weighs. A server started with the same `SLAM_FILMS` shows it at `/?film=<name>`. */
import { armed, READY } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { anyLook } from '../shared/look.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS, setupFor } from '../shared/modes.ts'
import { readSnapshot, type Who } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'
import { Films } from '../server/films.ts'
import { Brain } from '../server/bots/brain.ts'
import { groundOf } from '../server/bots/grounds.ts'

const map = process.argv[2] ?? 'drydock', mode = +(process.argv[3] ?? 0), seconds = +(process.argv[4] ?? 0), films = new Films(process.env.SLAM_FILMS ?? 'data/films'), names = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable']
const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), sim = new Sim(Core.now(rules), wholeMap(map)), ground = groundOf(rules, map), brains = names.map(n => new Brain(n, ground)), s = setupFor(mode, map)
const loads = names.map((_, i) => (i < 5 ? READY[i % READY.length] : armed(MAINS[i % MAINS.length]))), who: Who[] = names.map((name, seat) => ({ seat, team: seat & 1, name, look: anyLook(), gun: loads[seat].gun, kit: loads[seat].kit, pad: seat % 3 === 0, away: false, guest: false, sr: 1800 + seat * 340 }))
names.forEach((_, i) => sim.sit(i, i & 1, loads[i], false)); sim.start(mode, s.limit, s.minutes * 60, Math.random() * 2 ** 31, true)
const film = films.roll({ run: 1, map, mode, limit: s.limit, kind: 'ranked', pro: true, who, accounts: names.map((_, i) => i + 1) }); let over = false, steps = 0
while (!over && (!seconds || steps < seconds * 60)) {
  sim.tick(); steps++; film.add(sim); if (sim.events.some(e => e.kind === L.E_OVER)) over = true
  for (const [i, d] of sim.news()) sim.input(i, [brains[i].think(readSnapshot(d.buffer as ArrayBuffer), { mode, map, seat: i, warm: false })])
}
const id = film.end(sim.get('winner')); if (!id) throw new Error('Too short for a film.')
const weight = (await films.bytes(id))!.length, name = process.argv[5] ?? id; await films.end()
if (name !== id) { const { Database } = await import('bun:sqlite'), dir = process.env.SLAM_FILMS ?? 'data/films', db = new Database(`${dir}/films.db`); for (const t of ['films', 'seats', 'notes']) db.run(`DELETE FROM ${t} WHERE ${t === 'films' ? 'id' : 'film'} = ?`, [name]); db.run('UPDATE films SET id = ?, card = replace(card, ?, ?) WHERE id = ?', [name, id, name, id]); db.run('UPDATE seats SET film = ? WHERE film = ?', [name, id]); const { renameSync } = await import('node:fs'); renameSync(`${dir}/${id}.film`, `${dir}/${name}.film`); db.close() }
console.log(`${name}: ${map}, mode ${mode}, ${Math.round(steps / 60)} s, ${sim.get('score_a')} to ${sim.get('score_b')}, ${Math.round(weight / 1024)} KB`)
