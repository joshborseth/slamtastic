/** The referee of the fight: plays whole matches with the original compiled rules (public/slam.wasm), eight players who shoot, stab, throw and come back, and writes down
 *  what was so after every step, so that the rules in Godot can play each of those steps and be held against it.
 *    bun tools/godot/fight_oracle.ts [steps of each match] [file] [seed]
 *  godot/tests/sim/test_fight_oracle.gd reads it. Without a file it goes to godot/tests/sim/fight.bin.gz. */
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { rulesNow } from '../../server/bots/grounds.ts'
import { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'

const steps = Number(process.argv[2] ?? 500), file = process.argv[3] ?? 'godot/tests/sim/fight.bin.gz', seed = Number(process.argv[4] ?? 5)
const MAP = 'foundry', NADES = 24, EVENTS = 128, GUNS = [0, 0, 1, 1, 2, 4], MODES = [L.M_ZONE, L.M_FUSE, L.M_TEAM, L.M_CTRL]
let die = seed * 7919 + 1
const rnd = () => (die = (die * 48271) % 2147483647) / 2147483647, between = (a: number, b: number) => a + (b - a) * rnd(), pick = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]

/** The fields of a record in the order in which Godot reads them, as places in the original's. */
const fields = (godot: string, here: Record<string, number>) => {
  const list = JSON.parse(readFileSync(new URL(`../../godot/sim/types/${godot}.gd`, import.meta.url), 'utf8').match(/const FIELDS: PackedStringArray = (\[.*?\])/)![1]) as string[]
  return list.map(k => { if (here[k] === undefined) throw new Error(`the original has no ${godot}.${k}`); return here[k] })
}
const OF = { m: fields('match', L.Match), p: fields('player', L.Player), q: fields('proj', L.Proj), c: fields('cmd', L.Cmd), e: fields('event', L.Event) }
/** One step: what kind of entry it is, how many events it had, everybody's commands, and how everything was afterwards. */
const WORDS = 2 + 8 * OF.c.length + OF.m.length + 8 * OF.p.length + NADES * OF.q.length

const core = Core.now(rulesNow()), map = wholeMap(MAP), w = core.world(map)
/** Godot has no Overload, so its map has neither the goals nor the core. The number of a place goes into the dice of who comes back where: both need the same list. */
const spots = core.spots({ ...map, spots: map.spots.filter(s => s.kind !== 4 && s.kind !== 5) })
const frames: Uint32Array[] = [], events: number[] = []

function play(mode: number) {
  const m = core.room(L.MatchWords), ps = core.room(8 * L.PlayerWords), past = core.room(512 * L.PoseWords), pr = core.room(NADES * L.ProjWords), cmd = core.room(L.CmdWords), keys = core.room(8), ev = core.room(EVENTS * L.EventWords), log = core.room(1), body = core.room(L.PoseWords)
  const P = (i: number, f: number) => i * L.PlayerWords + f, at = (i: number) => [ps.f[P(i, L.Player.x)], ps.f[P(i, L.Player.y)], ps.f[P(i, L.Player.z)]]
  const cmds = new Uint32Array(8 * OF.c.length)
  /** 0 begins a match, 1 is a step that was played, 2 is something the referee has changed by hand. */
  const write = (kind: number) => {
    const out = new Uint32Array(WORDS); let o = 0
    out[o++] = kind; out[o++] = kind === 1 ? log.u[0] : 0
    out.set(cmds, o); o += cmds.length
    for (const f of OF.m) out[o++] = m.u[f]
    for (let i = 0; i < 8; i++) for (const f of OF.p) out[o++] = ps.u[P(i, f)]
    for (let k = 0; k < NADES; k++) for (const f of OF.q) out[o++] = pr.u[k * L.ProjWords + f]
    frames.push(out)
    if (kind === 1) for (let n = 0; n < log.u[0]; n++) for (const f of OF.e) events.push(ev.u[n * L.EventWords + f])
  }
  m.u[L.Match.mode] = mode; m.u[L.Match.limit] = mode === L.M_TEAM ? 100 : mode === L.M_ZONE ? 250 : 6; m.f[L.Match.clock] = mode === L.M_TEAM || mode === L.M_ZONE ? 300 : 90; m.u[L.Match.seed] = 11 + mode
  const arm = (i: number) => {
    ps.u[P(i, L.Player.main)] = pick(GUNS); ps.u[P(i, L.Player.second)] = 4; ps.u[P(i, L.Player.lethal)] = L.FRAG; ps.u[P(i, L.Player.nades_of)] = 1
    ps.u[P(i, L.Player.tac)] = pick([L.STUN, L.STUN, L.SMOKE]); ps.u[P(i, L.Player.tacs_of)] = 1
  }
  for (let i = 0; i < 8; i++) { ps.u[P(i, L.Player.active)] = 1; ps.u[P(i, L.Player.team)] = i % 2; arm(i) }
  core.call.slam_start(m.at, 1, ps.at, 8, pr.at, NADES, spots.at, spots.count, w.at, w.count, ev.at, EVENTS, log.at, 1)
  if (m.f[L.Match.phase_t] > 0.5) m.f[L.Match.phase_t] = 0.5
  write(0)
  const does = Array.from({ length: 8 }, () => ({ until: 0, keys: 0, mx: 0, my: 1, high: 1.1, off: 0, back: 0, late: 0, foe: 0 }))
  const sees = (i: number, j: number) => {
    const [x, y, z] = at(i), h = ps.f[P(i, L.Player.height)]
    body.f.set([...at(j), ps.f[P(j, L.Player.height)], 0, 0])
    return core.call.slam_shows(w.at, w.count, x, y + h - L.EYE, z, body.at, 1) === 1
  }
  for (let t = 0; t < steps; t++) {
    if (t % 45 === 20) {
      // So that something happens: one of them stands in front of an enemy, with everything in their pockets and another gun.
      for (let tries = 0; tries < 60; tries++) {
        const i = Math.floor(rnd() * 8), j = (i + 1 + 2 * Math.floor(rnd() * 4)) % 8, [x, y, z] = at(i), yaw = between(0, 6.28), d = pick([1.4, 2.2, 5, 9, 18]), nx = Math.fround(x + Math.sin(yaw) * d), nz = Math.fround(z + Math.cos(yaw) * d), h = 1.8
        if (!ps.u[P(i, L.Player.alive)] || !ps.u[P(j, L.Player.alive)] || !core.call.slam_fits(w.at, w.count, nx, y + 0.01, nz, h)) continue
        const was = at(j); ps.f.set([nx, Math.fround(y + 0.01), nz], P(j, L.Player.x))
        if (!sees(i, j)) { ps.f.set(was, P(j, L.Player.x)); continue }
        for (const k of [i, j]) { arm(k); ps.u[P(k, L.Player.nades)] = 1; ps.u[P(k, L.Player.tacs)] = 1; ps.u[P(k, L.Player.ammo_a)] = pick([1, 2, 5, 5]); does[k].until = 0 }
        write(2); break
      }
    }
    log.u[0] = 0
    for (let i = 0; i < 8; i++) {
      const a = does[i], [x, y, z] = at(i), eye = y + ps.f[P(i, L.Player.height)] - L.EYE
      if (t >= a.until) {
        a.until = t + Math.floor(between(6, 50))
        const foes = [0, 1, 2, 3].map(k => (i + 1 + 2 * k) % 8).filter(j => ps.u[P(j, L.Player.alive)]).sort((p, q) => Math.hypot(at(p)[0] - x, at(p)[2] - z) - Math.hypot(at(q)[0] - x, at(q)[2] - z))
        a.foe = foes.find(j => sees(i, j)) ?? foes[0] ?? (i + 1) % 8
        a.keys = pick([L.FIRE | L.ADS, L.FIRE | L.ADS, L.FIRE, L.FIRE, L.FIRE | L.CROUCH, L.SPRINT, L.SPRINT | L.CROUCH, L.SPRINT | L.JUMP, L.MELEE, L.NADE, L.TAC, L.RELOAD, L.SWAP, L.USE, L.ADS, 0])
        a.mx = pick([0, 0, 1, -1]); a.my = pick([0, 1, 1, -1]); a.high = pick([0.35, 1.1, 1.1, 1.62]); a.off = pick([0, 0, 0.01, 0.04]); a.back = pick([0, 2.5, 7.3, 20, 40]); a.late = pick([0, 0, 0, 2, 6])
      }
      const [fx, fy, fz] = at(a.foe), flat = Math.max(Math.hypot(fx - x, fz - z), 0.01), tap = a.keys & (L.MELEE | L.NADE | L.TAC | L.RELOAD | L.SWAP)
      let k = a.keys
      // What is pressed and not held is down for a few steps, and a semi-automatic gun is fired by tapping.
      if (tap && a.until - t > 8 === false) k &= ~tap
      if (k & L.FIRE && t % 7 > 3) k &= ~L.FIRE
      const yaw = Math.atan2(x - fx, z - fz) + between(-a.off, a.off) - ps.f[P(i, L.Player.kick_y)], pitch = Math.atan2(fy + a.high * ps.f[P(a.foe, L.Player.height)] / 1.8 - eye, flat) + between(-a.off, a.off) - ps.f[P(i, L.Player.kick_p)]
      cmd.u[L.Cmd.seq] = t * 3 + i; cmd.u[L.Cmd.keys] = k; cmd.f[L.Cmd.mx] = a.mx; cmd.f[L.Cmd.my] = a.my; cmd.f[L.Cmd.yaw] = yaw; cmd.f[L.Cmd.pitch] = pitch
      cmd.f[L.Cmd.view] = m.u[L.Match.tick] - a.back; cmd.u[L.Cmd.guess] = t % 53 === 11 ? 1 : 0; cmd.u[L.Cmd.late] = a.late
      OF.c.forEach((f, n) => { cmds[i * OF.c.length + n] = cmd.u[f] })
      keys.u[i] = k
      core.call.slam_drive(m.at, 1, ps.at, 8, past.at, 512, pr.at, NADES, w.at, w.count, cmd.at, 1, i, ev.at, EVENTS, log.at, 1)
    }
    core.call.slam_tick(m.at, 1, ps.at, 8, past.at, 512, pr.at, NADES, keys.at, 8, spots.at, spots.count, w.at, w.count, ev.at, EVENTS, log.at, 1)
    write(1)
    if (m.u[L.Match.phase] === 3) break
  }
}

for (const mode of MODES) play(mode)
// Most of a step is as it was in the one before: only what has changed is anything but 0, and that packs well.
const all = new Uint32Array(frames.length * WORDS)
frames.forEach((f, n) => { for (let k = 0; k < WORDS; k++) all[n * WORDS + k] = f[k] ^ (n ? frames[n - 1][k] : 0) })
const kinds: Record<string, number> = {}
for (let n = 0; n < events.length; n += OF.e.length) { const name = Object.entries(L).find(([k, v]) => /^E_/.test(k) && v === events[n])![0]; kinds[name] = (kinds[name] ?? 0) + 1 }
const head = { map: MAP, frames: frames.length, words: WORDS, events: events.length / OF.e.length, kinds }
const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), Buffer.from(all.buffer), Buffer.from(new Uint32Array(events).buffer)]), { level: 9 })
writeFileSync(file, packed)
console.log(`${file}: ${Math.round(packed.length / 1024)} KB`, head)
