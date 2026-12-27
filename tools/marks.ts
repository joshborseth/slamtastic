/** What the medals of the aim drills ask for: hands of four skills do every drill with a gun, printed beside the marks of shared/practice/aim.ts.
 *  Bronze is for a new one on a good day, and the best mark is near what the best hand does. Tracking and the wall ask for less than that on purpose: these hands follow and pull steadier than real ones.
 *  `bun tools/marks.ts [gun]` takes five seconds; a dash means not done within two minutes, or not with this gun. Again when a gun or a slide has changed. */
import { armed } from '../shared/classes.ts'
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import { range } from '../shared/maps/range.ts'
import { Aim, HILL, KICK } from '../shared/practice/aim.ts'
import { Bench } from '../shared/practice/bench.ts'
import { markOf } from '../shared/practice/drill.ts'
import { CARDS } from '../shared/practice/list.ts'

const P = L.Player, RAD = Math.PI / 180, SEEDS = [3, 11, 29], gun = +(Bun.argv[2] ?? 0), load = armed(gun), core = await Core.load(await Bun.file('public/slam.wasm').arrayBuffer())
if (load.gun !== gun) throw Error('That is no main gun')
/** Seconds until a hand answers and to turn onto somebody, how much it trembles in degrees, how much of the kick it holds, how often it goes for the head. */
type Hand = { react: number; flick: number; shake: number; holds: number; heads: number }
const HANDS: Record<string, Hand> = {
  new: { react: 0.34, flick: 0.5, shake: 0.75, holds: 0.5, heads: 0.3 },
  plain: { react: 0.28, flick: 0.38, shake: 0.45, holds: 0.7, heads: 0.4 },
  good: { react: 0.22, flick: 0.28, shake: 0.28, holds: 0.84, heads: 0.55 },
  best: { react: 0.18, flick: 0.2, shake: 0.17, holds: 0.92, heads: 0.7 },
}
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), part = (x: number) => Math.min(1, Math.max(0, x)), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

/** One run through a drill. */
function run(card: (typeof CARDS)[number], h: Hand, seed: number) {
  const b = new Bench(core, range, load); let s = seed * 77 + 5, seq = 0
  const rnd = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647 || 1) / 2147483647, bell = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())
  const step = (keys: number, yaw: number, pitch: number, mx = 0, my = 0) => b.play({ seq: ++seq, mx, my, keys, view: b.now - 2.5, yaw: Math.fround(yaw), pitch: Math.fround(pitch) })
  for (let i = 0; i < 20; i++) step(0, 0, 0)
  const drill = card.make(b, seed); if (!(drill instanceof Aim)) throw Error(`${card.id} is no aim drill`)
  b.going = drill
  let yaw = 0, pitch = 0, who = 0, since = 0, high = 0.45, from = [0, 0], miss = 0, dx = 0, dy = 0; const past: [number, number][] = []
  for (let n = 0; n < 60 * 120 && !drill.over; n++) {
    const x = b.f(0, P.x), z = b.f(0, P.z), eye = b.f(0, P.y) + b.f(0, P.height) - L.EYE, up = b.f(0, P.kick_p) * h.holds, side = b.f(0, P.kick_y) * h.holds
    // The hand wanders about where it wants to be, and is drawn back.
    dx += (-dx * 4 + bell() * 21.6 * h.shake) / 60; dy += (-dy * 4 + bell() * 21.6 * h.shake) / 60; const ex = dx * RAD, ey = dy * RAD
    if (card.id === 'kick') { step(L.ADS | (drill.n > 20 ? L.FIRE : 0), -side + ex * 0.6, Math.atan2(KICK.high - eye, KICK.z - KICK.wall) - up + ey * 0.6); continue }
    const at = (q: number): [number, number] => { const ax = b.f(q, P.x) - x, az = b.f(q, P.z) - z; return [Math.atan2(-ax, -az), Math.atan2(b.f(q, P.y) + b.f(q, P.height) - high - eye, Math.hypot(ax, az))] }
    const off = (q: number) => Math.abs(turn(at(q)[0] - yaw)), there = [1, 2, 3, 4, 5, 6, 7].filter(q => b.u(q, P.alive)).sort((p, q) => off(p) - off(q))
    if (!there.includes(who)) { who = there[0] ?? 0; since = 0; from = [yaw, pitch]; past.length = 0; high = card.id === 'heads' || rnd() < h.heads * 0.5 ? 0.19 : 0.45; miss = bell() * 0.05 }
    since += 1 / 60; let fire = false
    if (who) {
      // It sees where somebody was a moment ago, and leads by most of that. The first turn lands a little beside, a second one mends it.
      const now = at(who), late = h.react * 60 * 0.45, last = past.push(now) - 1 - Math.round(late), then = past[Math.max(0, last)], before = past[Math.max(0, last - 1)]
      const goal = then[0] + (then[0] - before[0]) * late * 0.8, k = part((since - h.react) / h.flick), e = k * k * (3 - 2 * k), far = turn(goal - from[0]), mends = 1 - part((since - h.react - h.flick - 0.04) / 0.14)
      if (since >= h.react) { yaw = from[0] + far * e * (1 + miss * mends); pitch = from[1] + (then[1] - from[1]) * e }
      const on = Math.abs(turn(yaw + ex - now[0])) < 0.3 / Math.hypot(b.f(who, P.x) - x, b.f(who, P.z) - z)
      fire = k >= 1 && on && b.f(0, P.ads) > 0.9 && (!!b.arsenal.of(b.u(0, P.main))[L.Gun.auto] || n % 8 < 3)
    }
    // Over the near edge of the hill, strafing on the way when somebody is about.
    const hx = HILL.x - x, hz = HILL.z + HILL.hz - 1.4 - z, walks = card.id === 'hill' && Math.hypot(hx, hz) > 1.2
    if (walks && !who) { yaw = Math.atan2(-hx, 3 - hz); pitch = 0; step(L.SPRINT | (n % 40 < 4 ? L.JUMP : 0), yaw, 0, 0, 1) }
    else step(L.ADS | (fire ? L.FIRE : 0), yaw + ex - side, pitch + ey - up, walks && n % 200 < 60 ? 1 : 0, walks ? 1 : 0)
  }
  return { result: drill.result ?? NaN, accuracy: drill.accuracy }
}

for (const c of CARDS.filter(c => c.guns)) {
  const cells = Object.entries(HANDS).map(([name, h]) => { const r = SEEDS.map(s => run(c, h, s)); const x = mean(r.map(q => q.result)); return `${name} ${x ? `${x.toFixed(1)} (${(mean(r.map(q => q.accuracy)) * 100).toFixed(0)}%)` : '-'}`.padEnd(20) })
  console.log(c.id.padEnd(7), cells.join(' '), 'marks', [1, 2, 3, 4].map(m => markOf(c, m, gun)).join(' '))
}
