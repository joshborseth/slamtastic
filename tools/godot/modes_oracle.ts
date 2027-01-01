/** The referee for whole steps: what the original compiled rules (public/slam.wasm) make of the steps that godot/tests/sim/steps_ask.gd has written down.
 *    for m in hardpoint search control team bots; do godot --headless --path godot --script res://tests/sim/steps_ask.gd -- $m /abs/path/$m.bin & done; wait
 *    bun tools/godot/modes_oracle.ts /abs/path/{hardpoint,search,control,team,bots}.bin        into godot/tests/sim/steps.bin.gz, which godot/tests/sim/test_steps_oracle.gd reads
 *  Each step is eight times `slam_drive` and one `slam_tick` from the state in the file, then `slam_predict`, `slam_assist` and `slam_burst` for one seat of it. */
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { rulesNow } from '../../server/bots/grounds.ts'
import { Core, type Room } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'

const SEATS = 8, NADES = 24, EVENTS = 128, OUT = 'godot/tests/sim/steps.bin.gz'
type Head = Record<'player' | 'match' | 'proj' | 'cmd' | 'event', string[]> & { count: number }
const files = process.argv.slice(2).map(f => { const all = readFileSync(f), line = all.indexOf(10); return { head: JSON.parse(all.subarray(0, line).toString()) as Head, rest: all.subarray(line + 1) } })
const head: Head = { ...files[0].head, count: files.reduce((n, f) => n + f.head.count, 0) }
const asked = new Uint32Array(new Uint8Array(Buffer.concat(files.map(f => f.rest))).buffer), size = asked.length / head.count
if (!Number.isInteger(size)) throw new Error('the file is cut off')

const core = Core.now(rulesNow()), w = core.world(wholeMap('foundry')), room = (words: number) => core.room(words)
const m = room(L.MatchWords), ps = room(L.PlayerWords * SEATS), one = room(L.PlayerWords), past = room(L.PoseWords * L.PAST * SEATS), them = room(L.PoseWords * SEATS), pr = room(L.ProjWords * NADES)
const cmd = room(L.CmdWords), keys = room(SEATS), ev = room(L.EventWords * EVENTS), log = room(1), bodies = room(64), help = room(3)
// The places in the order the Godot game has them: the rules throw dice by that order, and the goals, the core and the targets are not among them there.
const places = JSON.parse(readFileSync('godot/maps/foundry/foundry.sim.json', 'utf8')).spots as { kind: number; team: number; at: number[]; yaw: number; size: number[] }[], spots = room(places.length * L.SpotWords)
places.forEach((s, i) => { spots.u.set([s.kind, s.team], i * L.SpotWords); spots.f.set([...s.at, s.yaw, ...s.size], i * L.SpotWords + 2) })

const words: Record<string, Record<string, number>> = { player: L.Player, match: L.Match, proj: L.Proj, cmd: L.Cmd, event: L.Event }
const places_of = Object.fromEntries(Object.keys(words).map(k => [k, head[k as 'player'].map(f => { const at = words[k][f]; if (at === undefined) throw new Error(`the original has no ${k}.${f}`); return at })]))
const out: number[] = []
let at = 0
const read = (r: Room, kind: string, many: number, each: number) => { r.u.fill(0); for (let i = 0; i < many; i++) for (const k of places_of[kind]) r.u[i * each + k] = asked[at++] }
const tell = (r: Room, kind: string, many: number, each: number) => { for (let i = 0; i < many; i++) for (const k of places_of[kind]) out.push(r.u[i * each + k]) }
const told = () => { out.push(log.u[0]); tell(ev, 'event', log.u[0], L.EventWords); log.u[0] = 0 }

for (let n = 0; n < head.count; n++) {
  const from = at
  read(m, 'match', 1, L.MatchWords); read(ps, 'player', SEATS, L.PlayerWords); read(pr, 'proj', NADES, L.ProjWords)
  const cmds = at; at += SEATS * head.cmd.length
  const i = asked[at++], x = new Float32Array(asked.slice(at, at + 8).buffer); at += 8
  bodies.u.set(asked.subarray(at, at + 64)); at += 64
  const kind = asked[at++], burst = new Float32Array(asked.slice(at, at + 3).buffer); at += 3
  if (at - from !== size) throw new Error('the records have changed')
  for (const a of asked.subarray(from, at)) out.push(a)

  const P = L.Player, me = ps.u.slice(i * L.PlayerWords, (i + 1) * L.PlayerWords), phase = m.u[L.Match.phase], still = phase === 1 ? 0 : phase === 2 ? 2 : 1
  // The rules write the ring themselves. A tick of a match that is over changes nothing else, so the newest row comes from one, and every other row is that row.
  const was = m.u.slice(), fell = ps.u.slice(); m.u[L.Match.phase] = 3; m.u[L.Match.tick]--
  core.call.slam_tick(m.at, 1, ps.at, SEATS, past.at, L.PAST * SEATS, pr.at, NADES, keys.at, SEATS, spots.at, places.length, w.at, w.count, ev.at, EVENTS, log.at, 1)
  m.u.set(was); ps.u.set(fell); log.u[0] = 0
  const wide = L.PoseWords * SEATS, row = past.f.slice((was[L.Match.tick] % L.PAST) * wide, (was[L.Match.tick] % L.PAST + 1) * wide)
  for (let k = 0; k < L.PAST; k++) past.f.set(row, k * wide)
  for (let j = 0; j < SEATS; j++) { const o = j * L.PlayerWords, foe = ps.u[o + P.alive] === 1 && ps.u[o + P.team] !== me[P.team]; for (let k = 0; k < L.PoseWords; k++) them.f[j * L.PoseWords + k] = foe ? row[j * L.PoseWords + k] : 0 }
  const command = (j: number) => { head.cmd.forEach((_, k) => { cmd.u[places_of.cmd[k]] = asked[cmds + j * head.cmd.length + k] }) }

  for (let j = 0; j < SEATS; j++) { command(j); keys.u[j] = cmd.u[L.Cmd.keys]; core.call.slam_drive(m.at, 1, ps.at, SEATS, past.at, L.PAST * SEATS, pr.at, NADES, w.at, w.count, cmd.at, 1, j, ev.at, EVENTS, log.at, 1) }
  core.call.slam_tick(m.at, 1, ps.at, SEATS, past.at, L.PAST * SEATS, pr.at, NADES, keys.at, SEATS, spots.at, places.length, w.at, w.count, ev.at, EVENTS, log.at, 1)
  told(); tell(m, 'match', 1, L.MatchWords); tell(ps, 'player', SEATS, L.PlayerWords); tell(pr, 'proj', NADES, L.ProjWords)

  one.u.set(me); command(i)
  core.call.slam_predict(one.at, 1, w.at, w.count, cmd.at, 1, i, still, them.at, SEATS, ev.at, EVENTS, log.at, 1)
  told(); tell(one, 'player', 1, L.PlayerWords)

  one.u.set(me)
  core.call.slam_assist(w.at, w.count, one.at, 1, x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], bodies.at, 64, help.at, 3); out.push(...help.u)
  const long = core.call.slam_burst(one.at, 1, w.at, w.count, kind, burst[0], burst[1], burst[2])
  out.push(new Uint32Array(Float32Array.of(long).buffer)[0]); tell(one, 'player', 1, L.PlayerWords)
}
const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), Buffer.from(Uint32Array.from(out).buffer as ArrayBuffer)]), { level: 9 })
writeFileSync(OUT, packed)
console.log(`${OUT}: ${head.count} steps, ${Math.round(packed.length / 1024)} KB`)
