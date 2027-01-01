/** The referee of the host: lets the original `Sim` (shared/sim.ts, on the compiled rules) play a match over lines of every kind, and writes down what came in, what it
 *  told each seat and what happened, so that `MatchHost` in Godot can be given the same and be held against it.
 *    bun tools/godot/match_oracle.ts [step count]     into godot/tests/match/host_<name>.bin.gz
 *  The test that reads these is godot/tests/match/test_host_oracle.gd. */
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { rulesNow } from '../../server/bots/grounds.ts'
import type { Load } from '../../shared/classes.ts'
import { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { packCommands, readCommands, readSnapshot, type Command } from '../../shared/net.ts'
import { Sim } from '../../shared/sim.ts'

const P = L.Player, GUNS = [0, 1, 2, 0, 1, 0, 1, 2]
const load = (gun: number): Load => ({ gun, kit: 0, second: L.SIDEARM, kit2: 0, perks: 0, lethal: 1, lethals: 1, tac: 1, tacs: 1, wild: 0 })
function dice(seed: number) { let at = seed * 7919 + 1; return () => (at = (at * 48271) % 2147483647) / 2147483647 }

/** What arrives in step n of what seat i has made: everything at once, in lumps of a few or of many, a little late and uneven, not for a second, not for three, some of it never, and nothing at all. */
type Line = (n: number, made: Command[], kept: Command[], rnd: () => number) => Command[]
const all = (k: Command[]) => k.splice(0)
const LINES: Line[] = [
  (_, m) => m,
  (n, m, k) => { k.push(...m); return n % 3 ? [] : all(k) },
  (n, m, k) => { k.push(...m); return n % 10 ? [] : all(k) },
  (_, m, k, rnd) => { k.push(...m); return k.length > 4 && rnd() < 0.5 ? k.splice(0, 1 + Math.floor(rnd() * 3)) : [] },
  (n, m, k) => { k.push(...m); return n % 400 > 330 ? [] : all(k) },
  (n, m, k) => { k.push(...m); return n > 500 && n < 700 ? [] : all(k) },
  (_, m, _k, rnd) => (rnd() < 0.1 ? [] : m),
  (n, m) => (n > 450 ? [] : m),
]

function play(name: string, mode: number, steps: number, seed: number) {
  // Without the places of Overload, which are not in Godot's map either: where somebody comes back also hangs on how many places there are before it.
  const whole = wholeMap('foundry'), map = { ...whole, spots: whole.spots.filter(s => s.kind !== 4 && s.kind !== 5) }, sim = new Sim(Core.now(rulesNow()), map), rnd = dice(seed), kept: Command[][] = GUNS.map(() => []), yaw = GUNS.map(() => 0), turn = GUNS.map(() => 0), keys = GUNS.map(() => 0)
  const inputs: number[] = [], told: number[] = [], places: number[] = [], events: number[] = [], calls: (string | number)[][] = []
  const call = (n: number, what: string, ...a: number[]) => {
    calls.push([n, what, ...a])
    if (what === 'sit') sim.sit(a[0], a[1], load(a[2]), !!a[3]); else if (what === 'stand') sim.stand(a[0]); else if (what === 'arm') sim.arm(a[0], load(a[1])); else if (what === 'line') sim.line(a[0], a[1])
    else if (what === 'start') sim.start(a[0], a[1], a[2], a[3], !!a[4]); else if (what === 'still') sim.still = !!a[0]; else if (what === 'hold') sim.hold()
  }
  for (const [i, gun] of GUNS.entries()) { call(0, 'sit', i, i & 1, gun, 0); call(0, 'line', i, i * 25) }
  call(0, 'start', mode, mode === L.M_FUSE ? 6 : mode === L.M_CTRL ? 3 : 250, 300, seed, mode === L.M_TEAM ? 1 : 0)
  for (let i = 0; i < 8; i++) yaw[i] = sim.player(i, 'yaw')
  for (let n = 1; n <= steps; n++) {
    if (n < 20) call(n, 'hold')
    if (n === 100) call(n, 'arm', 2, 0)
    if (n === 600) call(n, 'arm', 0, 1)
    if (n === 560) call(n, 'stand', 3)
    if (n === 640) { call(n, 'sit', 3, 1, 1, 1); call(n, 'line', 3, 90) }
    if (n === 800) call(n, 'still', 1)
    if (n === 860) call(n, 'still', 0)
    for (let i = 0; i < 8; i++) {
      // They run about and look around, and now and then shoot, throw, reload, jump and slide.
      if (rnd() < 0.03) turn[i] = (rnd() - 0.5) * 0.12
      if (rnd() < 0.06) { const k = rnd(); keys[i] = k < 0.3 ? L.SPRINT : k < 0.4 ? L.SPRINT | L.CROUCH : k < 0.5 ? L.SPRINT | L.JUMP : k < 0.75 ? L.ADS | L.FIRE : k < 0.85 ? L.FIRE : k < 0.9 ? L.NADE : k < 0.93 ? L.TAC : k < 0.96 ? L.RELOAD : k < 0.98 ? L.SWAP : L.MELEE }
      yaw[i] += turn[i]
      // Whoever shoots looks at the nearest of the others, or a little beside them.
      const at = (j: number, k: 'x' | 'z') => sim.player(j, k) - sim.player(i, k), foes = GUNS.flatMap((_, j) => (sim.player(j, 'team') !== sim.player(i, 'team') && sim.player(j, 'alive') ? [j] : [])).sort((a, b) => Math.hypot(at(a, 'x'), at(a, 'z')) - Math.hypot(at(b, 'x'), at(b, 'z')))
      if (keys[i] & (L.FIRE | L.NADE) && foes.length) yaw[i] = Math.atan2(-at(foes[0], 'x'), -at(foes[0], 'z')) + (rnd() - 0.5) * 0.06
      const down = !sim.player(i, 'alive') && n % 2 === 0
      const c = readCommands(packCommands([{ seq: n, keys: down ? L.IDLE : keys[i], mx: Math.sin(n * 0.02 + i) * 0.4, my: 1, yaw: yaw[i], pitch: keys[i] & L.FIRE ? -0.02 : Math.sin(n * 0.01 + i) * 0.1, view: Math.max(0, sim.get('tick') - 3 - i) }]))![0]
      if (n > 560 && n < 640 && i === 3) continue
      const come = LINES[i](n, [c], kept[i], rnd); for (const c of come) inputs.push(n, i, c.seq, c.keys, c.mx, c.my, c.yaw, c.pitch, c.view)
      sim.input(i, come)
    }
    sim.tick()
    for (const e of sim.events) events.push(n, e.kind, e.a, e.b, e.v)
    const s = Array.from({ length: 8 }, () => [-1, 0, 0]), at = n % 5 === 0
    for (const [i, d] of sim.news()) { const x = readSnapshot(d.buffer as ArrayBuffer); s[i] = [x.ack, x.queued, x.owed]; if (at) { const f = new Float32Array(x.own.buffer), me = [P.x, P.y, P.z, P.hp].map(k => f[k]); places.push(n, i, ...me, x.own[P.alive], x.own[P.ammo_a], x.own[P.nades], x.own[P.seq], sim.player(i, 'x'), sim.player(i, 'y'), sim.player(i, 'z')) } }
    told.push(...s.flat())
  }
  const words = (l: number[], kind: typeof Float32Array | typeof Int32Array) => Buffer.from(kind.from(l).buffer as ArrayBuffer)
  const head = { mode, steps, calls, inputs: inputs.length, told: told.length, places: places.length, events: events.length }
  const file = `godot/tests/match/host_${name}.bin.gz`, packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), words(inputs, Float32Array), words(told, Int32Array), words(places, Float32Array), words(events, Int32Array)]), { level: 9 })
  writeFileSync(file, packed)
  const count = new Map<number, number>(); for (let i = 1; i < events.length; i += 5) count.set(events[i], (count.get(events[i]) ?? 0) + 1)
  console.log(`${file}: ${steps} steps, ${Math.round(packed.length / 1024)} KB, events by kind`, Object.fromEntries(count))
}
const steps = Number(process.argv[2] ?? 1200)
play('hardpoint', L.M_ZONE, steps, 7); play('search', L.M_FUSE, steps, 11); play('deathmatch', L.M_TEAM, steps, 5); play('control', L.M_CTRL, steps, 3)
