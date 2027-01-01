/** The referee: runs the original compiled rules (public/slam.wasm) and writes down what they answer, so that the rules in Godot can be held against them.
 *    bun tools/godot/oracle.ts world foundry        what rays meet and where bodies fit, into godot/tests/oracle/world_foundry.bin.gz
 *    bun tools/godot/oracle.ts world stormbreak     the same where there is ground and water; also writes that map next to it
 *    bun tools/godot/oracle.ts match hardpoint      a whole match of test players on Foundry, call by call, into ~/.cache/slamtastic-godot/oracle/match_hardpoint.bin.gz,
 *                                                   and a few telling seconds of it into godot/tests/oracle/. Also: search, control, team, and monkeys, who press whatever they like.
 *    bun tools/godot/oracle.ts client               what a page asks on its own: help for a stick, and its own throws on their way, into godot/tests/oracle/client.bin.gz
 *  The tests that read these are in godot/tests/oracle/. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { gzipSync } from 'node:zlib'
import { Brain } from '../../server/bots/brain.ts'
import { groundOf, rulesNow } from '../../server/bots/grounds.ts'
import { heard } from '../../server/bots/heard.ts'
import { Sights } from '../../server/bots/sights.ts'
import { Squad } from '../../server/bots/squad.ts'
import { tidyLoad } from '../../shared/classes.ts'
import { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { setupFor } from '../../shared/modes.ts'
import { NADES, type Command } from '../../shared/net.ts'
import { Sim } from '../../shared/sim.ts'
import { write } from './sim_map.ts'

const OUT = 'godot/tests/oracle'
/** Dice that always fall the same way. */
function dice(seed: number) { let at = seed * 7919 + 1; return () => (at = (at * 48271) % 2147483647) / 2147483647 }

/** Three lists of numbers after a line that says how many: the packed grid of the original, rays with what they met, and bodies with whether they fit. */
function world(id: string, many = 4000) {
  const map = wholeMap(id), core = Core.now(rulesNow()), w = core.world(map), hit = core.room(L.HitWords), rnd = dice(7), between = (a: number, b: number) => a + (b - a) * rnd()
  const [x0, z0, x1, z1] = map.bounds, top = map.ground ? Math.max(...map.ground.h) + 9 : 9, low = map.ground ? Math.min(...map.ground.h) : 0
  const rays: number[][] = [], bodies: number[][] = []
  const cast = (o: number[], d: number[], most: number, skip: number) => {
    const ray = [...o, ...d, most].map(Math.fround)
    core.call.slam_cast(w.at, w.count, ray[0], ray[1], ray[2], ray[3], ray[4], ray[5], ray[6], skip, hit.at, 1)
    rays.push([...ray, skip, ...hit.f.slice(0, 4), hit.u[L.Hit.brush], hit.u[L.Hit.hit]]); return hit.u[L.Hit.hit] ? hit.f[L.Hit.t] : most
  }
  const way = (flat: boolean) => { const yaw = between(0, Math.PI * 2), up = flat ? between(-0.25, 0.25) : between(-1, 1), c = Math.sqrt(1 - up * up); return [Math.cos(yaw) * c, up, Math.sin(yaw) * c] }
  const skips = [0, L.CLIP, L.THIN | L.CLIP, L.CLIP, L.SHOT]
  for (let n = 0; n < many; n++) {
    // From anywhere, also from outside and from within a wall, then from the eyes of somebody who stands there, and straight down and along an axis, where the numbers are at their worst.
    const k = n % 4, x = between(x0 - 6, x1 + 6), z = between(z0 - 6, z1 + 6), skip = skips[n % skips.length]
    if (k === 0) cast([x, between(low - 1, top), z], way(false), between(1, 120), skip)
    else {
      const from = between(low + 1, top), y = from - cast([x, from, z], [0, -1, 0], 60, L.CLIP)
      if (k === 1 || k === 2) cast([x, y + 1.66, z], way(true), 120, skip)
      else cast([x, y + between(0.1, 2), z], ([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const)[n % 5] as unknown as number[], 50, skip)
    }
  }
  for (let n = 0; n < many; n++) {
    const from = between(low + 0.5, top), x = Math.fround(between(x0 - 3, x1 + 3)), z = Math.fround(between(z0 - 3, z1 + 3)), h = Math.fround(n % 2 ? 1.8 : 1.12), down = (core.call.slam_cast(w.at, w.count, x, from, z, 0, -1, 0, 60, L.CLIP, hit.at, 1), hit.u[L.Hit.hit] ? hit.f[L.Hit.t] : from), y = Math.fround(from - down + (n % 3 ? 0.01 : between(-0.4, 1)))
    bodies.push([x, y, z, h, core.call.slam_fits(w.at, w.count, x, y, z, h)])
  }
  // Where each square's list begins, and where each part of it ends, as `World.near` and `cast` in core/world.blood read them.
  const a = w.u[0], b = w.u[1], c = w.u[2], cells = [...w.u.slice(a, b)], lists = [0, 1, 2, 4].map(k => cells.filter((_, i) => i % 5 === k))
  const words = (l: Iterable<number>, whole: boolean) => Buffer.from((whole ? Int32Array : Float32Array).from(l).buffer as ArrayBuffer)
  const head = { map: id, x0: w.f[5], z0: w.f[6], size: w.f[7], nx: w.u[8], nz: w.u[9], bottom: w.f[16], squares: lists[0].length, items: c - b, rays: rays.length, ray: rays[0].length, bodies: bodies.length, body: bodies[0].length }
  const all = Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), ...lists.map(l => words(l, true)), words(w.u.slice(b, c), true), words(rays.flat(), false), words(bodies.flat(), false)])
  mkdirSync(OUT, { recursive: true }); const file = `${OUT}/world_${id}.bin.gz`, packed = gzipSync(all, { level: 9 }); writeFileSync(file, packed)
  console.log(`${file}: ${rays.length} rays, ${bodies.length} bodies, ${Math.round(packed.length / 1024)} KB`, head)
  if (id !== 'foundry') write(map, `${OUT}/${id}.sim.json.gz`)
}

// ---- Whole matches ----

const BIG = `${homedir()}/.cache/slamtastic-godot/oracle`
/** The whole state as one row of words: the match, the players, what flies, and where everybody was in the last steps. */
const SIZES = { match: L.MatchWords, player: L.PlayerWords * 8, proj: L.ProjWords * NADES, pose: L.PoseWords * 8 * L.PAST }, STATE = SIZES.match + SIZES.player + SIZES.proj + SIZES.pose
/** What is written down: a new beginning with nothing known, and the calls of the rules. `PREDICT` is asked now and then on a copy of somebody, as their own page would. */
const NEW = 0, DRIVE = 1, TICK = 2, START = 3, JOIN = 4, PREDICT = 5
/** So many steps go into one piece, which can be read without those before it. */
const PIECE = 90
class Writer {
  private b = Buffer.alloc(1 << 20); n = 0
  private room(k: number) { if (this.n + k > this.b.length) { const b = Buffer.alloc(this.b.length * 2); this.b.copy(b); this.b = b } }
  u8(v: number) { this.room(1); this.n = this.b.writeUInt8(v, this.n) }
  u16(v: number) { this.room(2); this.n = this.b.writeUInt16LE(v, this.n) }
  u32(v: number) { this.room(4); this.n = this.b.writeUInt32LE(v >>> 0, this.n) }
  done() { return Buffer.from(this.b.subarray(0, this.n)) }
}
/** Sits between a match and its rules. For each call it writes what the host has changed since the last one, what it asks, what is different afterwards, and what happened. */
class Scribe {
  readonly pieces: { bytes: Buffer; told: Set<string> }[] = []
  private out = new Writer(); private told = new Set<string>(); private known = new Uint32Array(STATE); private at: number[] = []; private steps = 0
  calls = 0
  constructor(private core: Core) {
    const was = core.call, asked = { ...was }; (core as unknown as { call: typeof was }).call = asked
    asked.slam_drive = (...a) => { this.at = [a[0], a[2], a[6], a[4]]; const [cmd, who] = [a[10], a[12]]; this.before(DRIVE, who, a[15]); this.words(cmd, L.CmdWords).forEach(v => this.out.u32(v)); this.ahead(a, who); const r = was.slam_drive(...a); this.after(a[13], a[15]); return r }
    asked.slam_tick = (...a) => { this.at = [a[0], a[2], a[6], a[4]]; this.before(TICK, 0, a[16]); this.words(a[8], 8).forEach(v => this.out.u32(v)); this.earlier(a[14]); const r = was.slam_tick(...a); this.after(a[14], a[16]); if (++this.steps % PIECE === 0) this.cut(); return r }
    asked.slam_start = (...a) => { this.at = [a[0], a[2], a[4]]; this.before(START, 0, a[12]); const r = was.slam_start(...a); this.after(a[10], a[12]); return r }
    asked.slam_join = (...a) => { this.at = [a[0], a[2]]; this.before(JOIN, a[8], a[11]); const r = was.slam_join(...a); this.after(a[9], a[11]); return r }
    this.ask = was; this.own = core.room(L.PlayerWords); this.them = core.room(L.PoseWords * 8); this.ev = core.room(L.EventWords * 128); this.log = core.room(1); this.out.u8(NEW)
  }
  private ask: Core['call']; private own; private them; private ev; private log
  private words(at: number, n: number) { return new Uint32Array(this.core.mem.buffer, at, n) }
  /** Everything that is not as we know it. Calls that are not given all of it leave the rest alone. */
  private changes() {
    const l: [number, number][] = []; let o = 0
    for (const [i, n] of Object.values(SIZES).entries()) { if (this.at[i]) { const w = this.words(this.at[i], n); for (let k = 0; k < n; k++) if (w[k] !== this.known[o + k]) { l.push([o + k, w[k]]); this.known[o + k] = w[k] } } o += n }
    this.out.u16(l.length); for (const [i, v] of l) { this.out.u16(i); this.out.u32(v) }
  }
  private before(kind: number, who: number, log: number) { this.calls++; this.from = this.words(log, 1)[0]; this.out.u8(kind); this.out.u8(who); this.changes() }
  private happened(ev: number, from: number, log: number) { const n = this.words(log, 1)[0], e = this.words(ev, n * L.EventWords); this.out.u8(n - from); for (let i = from * L.EventWords; i < e.length; i++) this.out.u32(e[i]); return { n, e } }
  /** How much the host has heard already when it calls. */
  private from = 0
  private after(ev: number, log: number) {
    this.changes(); const { n, e } = this.happened(ev, this.from, log)
    for (let i = this.from; i < n; i++) { const o = i * L.EventWords, k = e[o]; this.told.add(`${k}`); if ([L.E_KILL, L.E_SCORE, L.E_CANCEL, L.E_POP, L.E_ROUND].includes(k as 3)) this.told.add(`${k}:${e[o + 3]}`) }
  }
  /** What the moves of this step have told: the match reads that as well. */
  private earlier(ev: number) { const e = this.words(ev, this.from * L.EventWords); this.out.u8(this.from); e.forEach(v => this.out.u32(v)) }
  private asked = 0
  /** Goes before a drive, in its own record after the words of the command: 1 and what the page of that player would come to by the same command, or 0. */
  private ahead(a: number[], who: number) {
    if (++this.asked % 7) { this.out.u8(0); return }
    const { core, own, them, ev, log } = this, still = [1, 0, 2, 1][this.words(a[0], L.MatchWords)[L.Match.phase]]; own.u.set(this.words(a[2] + who * L.PlayerWords * 4, L.PlayerWords))
    const ps = new Float32Array(core.mem.buffer, a[2], L.PlayerWords * 8), alive = this.words(a[2], L.PlayerWords * 8)
    for (let j = 0; j < 8; j++) { const o = j * L.PlayerWords, on = j !== who && alive[o + L.Player.alive] && alive[o + L.Player.active] && alive[o + L.Player.team] !== alive[who * L.PlayerWords + L.Player.team]; them.f.set(on ? [ps[o], ps[o + 1], ps[o + 2], ps[o + L.Player.height], 0, 0] : [0, 0, 0, 0, 0, 0], j * L.PoseWords) }
    const before = own.u.slice(); log.u[0] = 0
    this.ask.slam_predict(own.at, 1, a[8], a[9], a[10], 1, who, still, them.at, 8, ev.at, 128, log.at, 1)
    this.out.u8(1); this.out.u8(still); for (const v of them.u.slice()) this.out.u32(v)
    const l = [...own.u].flatMap((v, k) => (v !== before[k] ? [[k, v]] : [])); this.out.u16(l.length); for (const [k, v] of l) { this.out.u16(k); this.out.u32(v) }
    this.happened(ev.at, 0, log.at)
  }
  /** Ends a piece. */
  cut() { this.pieces.push({ bytes: this.out.done(), told: this.told }); this.out = new Writer(); this.told = new Set(); this.known.fill(0); this.out.u8(NEW) }
}

const KINDS: Record<string, number> = { hardpoint: L.M_ZONE, search: L.M_FUSE, control: L.M_CTRL, team: L.M_TEAM, monkeys: L.M_TEAM }
/** What the port has: two Ripsaws, a Hornet and a Verdict on each side, a Sidekick beside them, one frag and one stun. */
const armed = (gun: number) => ({ ...tidyLoad({ gun, second: L.SIDEARM }), gun, kit: 0, second: L.SIDEARM, kit2: 0, perks: 0, lethal: L.FRAG, lethals: 1, tac: L.STUN, tacs: 1, wild: 0 })

function record(name: string, steps: number, small: number) {
  const mode = KINDS[name], rules = rulesNow(), ground = groundOf(rules, 'foundry'), rnd = dice(11 + mode), set = setupFor(mode, 'foundry'); Math.random = rnd; ground.forget()
  // Without the places of Overload, as in Godot, so that the number of a place is the same on both sides.
  const map = { ...ground.map, spots: ground.map.spots.filter(s => ![4, 5, 7].includes(s.kind)) }, core = Core.now(rules), scribe = new Scribe(core), sim = new Sim(core, map)
  const sights = new Sights(ground), team = (i: number) => i & 1, squads = [0, 1].map(() => new Squad(ground, sights, 0.7)), brains = Array.from({ length: 8 }, (_, i) => new Brain(`${i}`, ground, 0.5 + 0.06 * i, squads[team(i)]))
  const load = (i: number) => armed([0, 1, 2, 0][i >> 1]), wild = name === 'monkeys', mad = Array.from({ length: 8 }, () => ({ keys: 0, mx: 0, my: 1, yaw: 0, turn: 0, pitch: 0, until: 0 }))
  for (let i = 0; i < 8; i++) sim.sit(i, team(i), load(i), false)
  sim.start(mode, wild ? 500 : set.limit, set.minutes * 60, 4711 + mode, wild)
  const seq = Array(8).fill(0), line: Command[][] = Array.from({ length: 8 }, () => []); let over = -1, n = 0
  for (; n < steps && (over < 0 || n < over + 200); n++) {
    // Somebody leaves and comes back in the middle of it.
    if (n === 1500) sim.stand(6); if (n === 1620) { sim.sit(6, team(6), load(6), true) }
    for (const [seat, now] of heard(sim.record(), sim.events)) {
      if (!sim.seats[seat]) continue
      let c: Command
      if (wild) {
        const m = mad[seat]; if (n >= m.until) { Object.assign(m, { until: n + 2 + Math.floor(rnd() * 30), keys: [L.JUMP, L.CROUCH, L.FIRE, L.ADS, L.RELOAD, L.SWAP, L.MELEE, L.NADE, L.TAC].reduce((k, b) => (rnd() < 0.16 ? k | b : k), rnd() < 0.6 ? L.SPRINT : 0), mx: [0, 0, 1, -1, rnd()][Math.floor(rnd() * 5)], my: [1, 1, 1, 0, -1][Math.floor(rnd() * 5)], turn: (rnd() - 0.5) * 0.15, pitch: (rnd() - 0.5) * (rnd() < 0.2 ? 2.8 : 0.4) }) }
        m.yaw += m.turn; c = { seq: 0, keys: m.keys, mx: m.mx, my: m.my, yaw: m.yaw, pitch: m.pitch, view: sim.get('tick') - 4 }
      } else c = brains[seat].think(now, { mode, map: 'foundry', seat, warm: false })
      line[seat].push({ ...c, seq: Math.max(seq[seat] + 1, c.seq) }); seq[seat] = line[seat].at(-1)!.seq
      // One of them has a line on which everything comes in lumps, and now and then nothing for a while.
      if (seat !== 5 || (n % 9 === 0 && n % 600 > 40)) sim.input(seat, line[seat].splice(0))
    }
    sim.tick(); if (over < 0 && sim.events.some(e => e.kind === L.E_OVER)) over = n
  }
  scribe.cut()
  const fields = (o: Record<string, number>, floats: readonly number[]) => Object.entries(o).map(([k, i]) => (floats.includes(i) ? k : `${k}:i`))
  const spots = (sim as unknown as { spots: { f: Float32Array; u: Uint32Array; count: number } }).spots
  const head = { name, mode, match: fields(L.Match, L.MatchFloats), player: fields(L.Player, L.PlayerFloats), proj: fields(L.Proj, L.ProjFloats), pose: fields(L.Pose, L.PoseFloats), cmd: fields(L.Cmd, L.CmdFloats), event: fields(L.Event, L.EventFloats),
    spots: Array.from({ length: spots.count }, (_, i) => { const o = i * L.SpotWords; return [...spots.u.slice(o, o + 2), ...spots.f.slice(o + 2, o + 9)] }) }
  const save = (file: string, l: typeof scribe.pieces) => { const b = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({ ...head, pieces: l.map(p => p.bytes.length) }) + '\n'), ...l.map(p => p.bytes)]), { level: 9 }); writeFileSync(file, b); return `${file}: ${l.length} pieces of ${PIECE} steps, ${Math.round(b.length / 1024)} KB` }
  mkdirSync(BIG, { recursive: true }); mkdirSync(OUT, { recursive: true })
  // The short one: the beginning, and then always the piece that shows most of what has not been seen yet.
  const all = scribe.pieces, seen = new Set<string>(), pick = new Set<number>([0]); for (const t of all[0].told) seen.add(t)
  while (pick.size < small) { let best = -1, most = -1; all.forEach((p, i) => { if (pick.has(i)) return; const news = [...p.told].filter(t => !seen.has(t)).length * 100 + p.told.size; if (news > most) { most = news; best = i } }); if (best < 0) break; pick.add(best); for (const t of all[best].told) seen.add(t) }
  console.log(save(`${BIG}/match_${name}.bin.gz`, all)); console.log(save(`${OUT}/match_${name}.bin.gz`, [...pick].sort((a, b) => a - b).map(i => all[i])))
  console.log(`${name}: ${n} steps, ${scribe.calls} calls, score ${sim.get('score_a')} to ${sim.get('score_b')}, over ${over >= 0}, seen: ${[...new Set(all.flatMap(p => [...p.told]))].join(' ')}; in the short one ${seen.size}`)
}

// ---- What only a client asks ----

/** Rows of 32-bit numbers after a line that says how many there are of each kind. */
function client() {
  const map = wholeMap('foundry'), core = Core.now(rulesNow()), w = core.world(map), rnd = dice(23), between = (a: number, b: number) => a + (b - a) * rnd(), hit = core.room(L.HitWords)
  const me = core.room(L.PlayerWords), them = core.room(24), out = core.room(3), pr = core.room(L.ProjWords * 4), ev = core.room(L.EventWords * 32), log = core.room(1), P = L.Player, Q = L.Proj
  const stand = (): [number, number, number] => { for (;;) { const x = between(-32, 32), z = between(-19, 19); core.call.slam_cast(w.at, w.count, x, 4, z, 0, -1, 0, 10, L.CLIP, hit.at, 1); const y = 4 - hit.f[L.Hit.t] + 0.01; if (hit.u[L.Hit.hit] && core.call.slam_fits(w.at, w.count, x, y, z, 1.8)) return [Math.fround(x), Math.fround(y), Math.fround(z)] } }
  const helps: number[][] = [], throws: number[][] = [], rolls: number[][] = []
  while (helps.length < 1500) {
    const [x, y, z] = stand(), eye = Math.fround(y + 1.66), list: number[] = []
    for (let j = 0; j < 3; j++) { const a = between(0, 6.283), d = between(1, 50), q = j ? [x + Math.cos(a) * d, y, z + Math.sin(a) * d] : stand(); list.push(q[0], q[1], q[2], between(1.12, 1.8), between(-0.1, 0.1), between(-0.05, 0.05), between(-0.1, 0.1), rnd() < 0.1 ? -1 : rnd() < 0.3 ? between(0, 9) : 0) }
    const dx = list[0] - x, dz = list[2] - z, yaw = Math.atan2(-dx, -dz) + between(-0.06, 0.06), pitch = Math.atan2(list[1] + 1.2 - eye, Math.hypot(dx, dz)) + between(-0.04, 0.04)
    me.u.fill(0); me.f[P.loose] = rnd() < 0.3 ? rnd() : 0; me.f[P.ads] = rnd() < 0.5 ? 1 : rnd(); me.f[P.stun_t] = rnd() < 0.05 ? 1 : 0; them.f.set(list)
    const ask = [x, eye, z, yaw, pitch, rnd() < 0.5 ? 1 : between(1, 4.2), rnd(), between(0.002, 0.03)].map(Math.fround)
    core.call.slam_assist(w.at, w.count, me.at, 1, ...ask, them.at, 24, out.at, 3)
    // Most looks at somebody at random end at a wall: of those a few are enough.
    if (out.f[0] === 1 && rnd() < 0.9) continue
    helps.push([me.f[P.loose], me.f[P.ads], me.f[P.stun_t], ...ask, ...them.f, ...out.f.slice(0, 3)])
  }
  for (let n = 0; n < 80; n++) {
    const [x, y, z] = stand(), did = n % 2 ? 3 : 6, cook = Math.fround(between(0.3, L.FUSE))
    me.u.fill(0); me.f.set([x, y, z, between(-5, 5), 0, between(-5, 5), between(0, 6.283), between(-0.6, 1)], 0); me.f[P.height] = 1.8; me.f[P.hp] = 100; me.u[P.alive] = 1; me.u[P.lethal] = L.FRAG; me.u[P.tac] = rnd() < 0.3 ? L.SMOKE : L.STUN
    const mine = me.f.slice(0, 8), kind = me.u[P.tac]; pr.u.fill(0); log.u[0] = 0
    core.call.slam_throw(me.at, 1, did, cook, pr.at, 4, ev.at, 32, log.at, 1)
    const thing = () => [pr.u[Q.on], ...pr.f.slice(Q.t, Q.vz + 1), pr.u[Q.kind]]
    throws.push([...mine, kind, did, cook, rolls.length, ...thing()])
    for (let k = 0; k < 160 && pr.u[Q.on] && pr.f[Q.t] > 0; k++) { log.u[0] = 0; core.call.slam_roll(pr.at, 4, w.at, w.count, ev.at, 32, log.at, 1); const told = log.u[0] ? ev.u[L.Event.v] : -1, now = thing()
      // And what it would do to whoever threw it, if it went off here.
      const was = me.u.slice(), long = core.call.slam_burst(me.at, 1, w.at, w.count, pr.u[Q.kind], pr.f[Q.x], pr.f[Q.y], pr.f[Q.z]); rolls.push([...now, told, long, me.f[P.vx], me.f[P.vy], me.f[P.vz], me.f[P.stun_t]]); me.u.set(was) }
  }
  const kinds = { helps, throws, rolls }, head = Object.fromEntries(Object.entries(kinds).map(([k, l]) => [k, [l.length, l[0].length]])), file = `${OUT}/client.bin.gz`
  const b = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), ...Object.values(kinds).map(l => Buffer.from(Float32Array.from(l.flat()).buffer as ArrayBuffer))]), { level: 9 })
  writeFileSync(file, b); console.log(`${file}: ${Math.round(b.length / 1024)} KB`, head)
}

if (import.meta.main) {
  const [what, ...rest] = process.argv.slice(2)
  if (what === 'world') for (const id of rest.length ? rest : ['foundry', 'stormbreak']) world(id)
  else if (what === 'match' && rest[0] in KINDS) record(rest[0], Number(rest[1] ?? (rest[0] === 'monkeys' ? 9000 : 40000)), 4)
  else if (what === 'client') client()
  else { console.error(`bun tools/godot/oracle.ts world [map ...]\nbun tools/godot/oracle.ts match ${Object.keys(KINDS).join('|')} [steps]\nbun tools/godot/oracle.ts client`); process.exit(1) }
}
