/** The bars and the plain words of the class page, against the rules themselves: every kit a gun can carry, and every part tried on it. */
import { expect, test } from 'bun:test'
import { cap, STATS } from '../client/ui/bars.ts'
import { Arsenal } from '../shared/arsenal.ts'
import { Core } from '../shared/core.ts'
import { kitsFor, partInfo, partOf, partsFor, SLOTS, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS } from '../shared/modes.ts'
import { packCommands, readCommands } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), G = L.Gun, guns = new Arsenal(Core.now(rules))
type Numbers = ArrayLike<number>
/** What each sentence promises about the numbers of the rules. Two of them no number can tell: the page itself keeps shots off the radar and shows the dot. */
const less = (...k: number[]) => (now: Numbers, was: Numbers) => k.every(i => now[i] < was[i] - 1e-6), more = (...k: number[]) => (now: Numbers, was: Numbers) => less(...k)(was, now)
const both = (a: ReturnType<typeof less>, b: ReturnType<typeof less>) => (now: Numbers, was: Numbers) => a(now, was) && b(now, was)
const MEANS: Record<string, ((now: Numbers, was: Numbers) => boolean) | null> = {
  'Quickest to aim.': less(G.ads), 'Faster to aim.': less(G.ads), 'Slower to aim.': more(G.ads), 'A little slower to aim.': (now, was) => now[G.ads] > was[G.ads] && now[G.ads] < was[G.ads] * 1.1,
  'Not as close.': less(G.zoom), 'A little closer.': (now, was) => now[G.zoom] > was[G.zoom] && now[G.zoom] < was[G.zoom] * 1.3, 'Two and a half times closer.': now => now[G.zoom] === 2.5,
  'Not as close, less exact far away.': both(less(G.zoom), more(G.aimed)), 'No scope. Not exact far away.': both(now => now[G.zoom] < 1.3, more(G.aimed)),
  'Shots stay off the enemy radar.': null, 'Less range.': less(G.range_a, G.range_b, G.far), 'More range.': more(G.range_a, G.range_b), 'Climbs less.': less(G.kick_p), 'Pulls more to the sides.': more(G.kick_y), 'Pulls less to the sides.': less(G.kick_y),
  'Kicks more.': more(G.kick_p, G.kick_y), 'Tighter from the hip.': less(G.hip), 'Enemies can see its dot.': null,
  'More rounds.': more(G.mag), 'Fewer rounds.': less(G.mag), 'Slower to reload.': more(G.reload), 'Faster to reload.': less(G.reload), 'Faster on your feet while aiming.': more(G.aim_by),
}
/** Which bars may move with each sentence, and which way. */
const SHOWS: Record<string, string> = {
  'Quickest to aim.': '+Aim speed', 'Faster to aim.': '+Aim speed', 'Slower to aim.': '-Aim speed', 'A little slower to aim.': '-Aim speed', 'Not as close.': '-Zoom', 'A little closer.': '+Zoom', 'Two and a half times closer.': '+Zoom',
  'Not as close, less exact far away.': '-Zoom -Hip fire', 'No scope. Not exact far away.': '-Zoom -Hip fire', 'Less range.': '-Range', 'More range.': '+Range', 'Climbs less.': '+Climb control', 'Pulls more to the sides.': '-Side control', 'Pulls less to the sides.': '+Side control',
  'Kicks more.': '-Climb control -Side control', 'Tighter from the hip.': '+Hip fire', 'More rounds.': '+Rounds', 'Fewer rounds.': '-Rounds', 'Slower to reload.': '-Reload', 'Faster to reload.': '+Reload', 'Faster on your feet while aiming.': '+Pace, aiming',
}
const moved = (now: Numbers, was: Numbers) => STATS.flatMap(s => { const d = Math.sign(Math.round((cap(s.size(now)) - cap(s.size(was))) * 500)); return d ? [`${d > 0 ? '+' : '-'}${s.name}`] : [] })

test('with every part on every kit, the sentences are true and the bars show just what they say', () => {
  let tried = 0
  for (const gun of MAINS) for (const kit of kitsFor(gun)) for (const slot of SLOTS.keys()) {
    if (partOf(kit, slot)) continue
    const was = guns.of(gun, kit)
    for (const part of partsFor(gun, slot).slice(1)) {
      const now = guns.of(gun, withPart(kit, slot, part)), { name, gives, takes } = partInfo(gun, slot, part), at = `${name} on gun ${gun} with ${kit.toString(16)}`; tried++
      for (const says of [gives, takes]) { expect([at, says, says in MEANS]).toEqual([at, says, true]); expect([at, says, MEANS[says]?.(now, was) ?? true]).toEqual([at, says, true]) }
      // Fewer shells are also loaded sooner, one by one: the bar may say so by itself.
      const want = [gives, takes].flatMap(x => SHOWS[x]?.split(/ (?=[+-])/) ?? []), got = moved(now, was).filter(x => !(was[G.each] && x === '+Reload' && !want.includes(x)))
      expect([at, got.sort()]).toEqual([at, want.sort()])
    }
    // The words that compare: nothing comes up sooner than with a reflex, nothing is closer than with the scope.
    if (slot === 0) { const all = partsFor(gun, 0).map(p => guns.of(gun, withPart(kit, 0, p))); expect(Math.min(...all.map(x => x[G.ads]))).toBe(all[1][G.ads]) }
  }
  expect(tried).toBeGreaterThan(3000)
})
test('a bar that moves says another number beside it, and none sticks out', () => {
  for (const gun of MAINS) for (const kit of kitsFor(gun)) {
    const was = guns.of(gun, kit); for (const s of STATS) { const x = s.size(was); expect(x).toBeGreaterThan(0.03); if (s.name !== 'Damage') expect(x).toBeLessThan(1.002) }
    for (const slot of SLOTS.keys()) for (const part of partsFor(gun, slot)) { const now = guns.of(gun, withPart(kit, slot, part)), on = moved(now, was); for (const s of STATS) expect([gun, kit, slot, part, s.name, s.say(now) !== s.say(was)]).toEqual([gun, kit, slot, part, s.name, on.some(x => x.slice(1) === s.name)]) }
  }
})
test('a match keeps to the numbers beside the bars', () => {
  const say = (name: string, g: Numbers) => parseFloat(STATS.find(s => s.name === name)!.say(g)), STEP = 1 / 60, map = wholeMap('foundry'), pace: Record<string, number> = {}
  for (const gun of MAINS) for (const kit of [0, ...SLOTS.flatMap((_, slot) => partsFor(gun, slot).slice(1).map(p => withPart(0, slot, p)))]) {
    const g = guns.of(gun, kit), at = [gun, kit.toString(16)], sim = new Sim(Core.now(rules), map); let seq = 0
    const step = (keys = 0, my = 0) => { sim.input(0, readCommands(packCommands([{ seq: ++seq, keys, mx: 0, my, yaw: 0, pitch: 0, view: sim.get('tick') }]))!); sim.tick() }, own = (k: keyof typeof L.Player) => sim.player(0, k)
    const until = (yes: () => boolean, keys: (n: number) => number) => { let n = 0; while (!yes() && n < 2000) step(keys(n++)); return n * STEP }
    sim.sit(0, 0, gun, false, kit); sim.sit(1, 1, 0, false); sim.start(L.M_ZONE, 1e6, 6000, 7); while (sim.get('phase') === 0) step(); for (let i = 0; i < 60; i++) step()
    const near = (name: string, is: number, off: number) => expect([...at, name, is, Math.abs(is - say(name, g)) <= off]).toEqual([...at, name, is, true])
    near('Aim speed', until(() => own('ads') >= 1, () => L.ADS), 2.1 * STEP)
    // The whole magazine: the time between the first shot and the last, then the way back to a full one.
    until(() => own('ammo_a') < g[G.mag], n => (n % 2 ? 0 : L.FIRE)); const left = own('ammo_a')
    const took = until(() => own('ammo_a') === 0, n => (g[G.auto] || n % 2 === 0 ? L.FIRE : 0)); expect(left).toBe(g[G.mag] - 1)
    const rate = (left / took) * 60; expect([...at, 'Rate', rate, Math.abs(rate / say('Rate', g) - 1) < 0.06]).toEqual([...at, 'Rate', rate, true])
    until(() => own('reload_t') > 0, () => L.RELOAD); near('Reload', until(() => own('reload_t') <= 0 && own('ammo_a') === g[G.mag], () => 0) + STEP, 0.05 + g[G.mag] * (g[G.each] ? 2 * STEP : 0) + 2 * STEP)
    if (!kit || kit >> 12 === 3) { const fast = (keys: number) => { for (let i = 0; i < 50; i++) step(keys, 1); const v = Math.hypot(own('vx'), own('vz')); for (let i = 0; i < 50; i++) step(); return v }; pace[`${at}`] = fast(0) / say('Pace', g); pace[`${at} aiming`] = fast(L.ADS) / say('Pace, aiming', g) }
  }
  const one = Object.values(pace)[0]; for (const [who, x] of Object.entries(pace)) expect([who, x, Math.abs(x / one - 1) < 0.02]).toEqual([who, x, true])
}, 30000)
