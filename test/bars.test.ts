/** The bars and the plain words of the class page, against the rules themselves: every kit a gun can carry, and every part tried on it. */
import { expect, test } from 'bun:test'
import { armed } from '../shared/classes.ts'
import { cap, gap, GUN_LINES, gunLine, STATS } from '../client/ui/bars.ts'
import { KEEN, level } from '../client/sound/mix.ts'
import { Arsenal } from '../shared/arsenal.ts'
import { Core } from '../shared/core.ts'
import { PERKS } from '../shared/gear.ts'
import { kitsFor, partInfo, partsFor, SLOTS, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { wholeMap } from '../shared/maps/index.ts'
import { MAINS } from '../shared/modes.ts'
import { packCommands, readCommands } from '../shared/net.ts'
import { Sim } from '../shared/sim.ts'

const rules = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url)).arrayBuffer()), G = L.Gun, guns = new Arsenal(Core.now(rules))
type Numbers = ArrayLike<number>
/** What each sentence promises about the numbers of the rules. Two of them no number can tell, because the page itself sees to them: that shots stay off the radar (kits.test.ts), and that a laser shows its dot (laser.test.ts). */
const less = (...k: number[]) => (now: Numbers, was: Numbers) => k.every(i => now[i] < was[i] - 1e-6), more = (...k: number[]) => (now: Numbers, was: Numbers) => less(...k)(was, now)
const both = (a: ReturnType<typeof less>, b: ReturnType<typeof less>) => (now: Numbers, was: Numbers) => a(now, was) && b(now, was)
/** One hit on the body is enough up close, two are needed a little beyond so many metres, and nothing got better. */
const two = (far: number) => (now: Numbers, was: Numbers) => { const hurt = (d: number) => now[G.near] + (now[G.far] - now[G.near]) * Math.max(0, Math.min(1, (d - now[G.range_a]) / (now[G.range_b] - now[G.range_a]))); return hurt(5) >= 100 && (was[G.far] < 100 || hurt(far) >= 100) && hurt(far + 2) < 100 && now[G.range_a] < was[G.range_a] }
const MEANS: Record<string, ((now: Numbers, was: Numbers) => boolean) | null> = {
  'Fastest to aim.': less(G.ads), 'Faster to aim.': less(G.ads), 'Slower to aim.': more(G.ads), 'Slightly slower to aim.': (now, was) => now[G.ads] > was[G.ads] && now[G.ads] < was[G.ads] * 1.1,
  'Less zoom.': less(G.zoom), 'Slightly more zoom.': (now, was) => now[G.zoom] > was[G.zoom] && now[G.zoom] < was[G.zoom] * 1.3, '2.5x zoom.': (now, was) => now[G.zoom] === 2.5 && was[G.zoom] < 2.5,
  'Less zoom. Two body shots to kill beyond 30 m.': both(less(G.zoom), two(30)), 'Less zoom. Two body shots to kill beyond 20 m.': both(now => now[G.zoom] < 1.3, two(20)), 'Two body shots to kill beyond 40 m.': two(40),
  'Shots hidden on minimap.': null, 'Less range.': less(G.range_a, G.range_b, G.far), 'More range.': more(G.range_a, G.range_b), 'Less vertical recoil.': less(G.kick_p), 'More horizontal recoil.': more(G.kick_y), 'Less horizontal recoil.': less(G.kick_y),
  'More recoil.': more(G.kick_p, G.kick_y), 'Tighter hip fire.': less(G.hip), 'Enemies see the dot.': null,
  'More rounds.': more(G.mag), 'Fewer rounds.': less(G.mag), 'Slower reload.': more(G.reload), 'Faster reload.': less(G.reload), 'Faster to aim and strafe.': both(less(G.ads), more(G.aim_by)),
}
/** Which bars may move with each sentence, and which way. */
const SHOWS: Record<string, string> = {
  'Fastest to aim.': '+ADS speed', 'Faster to aim.': '+ADS speed', 'Slower to aim.': '-ADS speed', 'Slightly slower to aim.': '-ADS speed', 'Less zoom.': '-Zoom', 'Slightly more zoom.': '+Zoom', '2.5x zoom.': '+Zoom',
  'Less zoom. Two body shots to kill beyond 30 m.': '-Zoom -Range', 'Less zoom. Two body shots to kill beyond 20 m.': '-Zoom -Range', 'Two body shots to kill beyond 40 m.': '-Range', 'Less range.': '-Range', 'More range.': '+Range', 'Less vertical recoil.': '+Vertical recoil', 'More horizontal recoil.': '-Horizontal recoil', 'Less horizontal recoil.': '+Horizontal recoil',
  'More recoil.': '-Vertical recoil -Horizontal recoil', 'Tighter hip fire.': '+Hip fire', 'More rounds.': '+Magazine', 'Fewer rounds.': '-Magazine', 'Slower reload.': '-Reload', 'Faster reload.': '+Reload', 'Faster to aim and strafe.': '+ADS speed +ADS move speed',
}
const moved = (now: Numbers, was: Numbers) => STATS.flatMap(s => { const d = Math.sign(Math.round((cap(s.size(now)) - cap(s.size(was))) * 500)); return d ? [`${d > 0 ? '+' : '-'}${s.name}`] : [] })

test('with every part on every kit, the sentences are true and the bars show just what they say', () => {
  let tried = 0
  for (const gun of MAINS) for (const kit of kitsFor(gun)) for (const slot of SLOTS.keys()) {
    for (const part of partsFor(gun, slot).slice(1)) {
      const now = guns.of(gun, withPart(kit, slot, part)), was = guns.of(gun, withPart(kit, slot, 0)), { name, gives, takes } = partInfo(gun, slot, part), at = `${name} on gun ${gun} with ${kit.toString(16)}`; tried++
      for (const says of [gives, takes]) { expect([at, says, says in MEANS]).toEqual([at, says, true]); expect([at, says, MEANS[says]?.(now, was) ?? true]).toEqual([at, says, true]) }
      // Fewer shells are also loaded sooner, one by one: the bar may say so by itself.
      const want = [gives, takes].flatMap(x => SHOWS[x]?.split(/ (?=[+-])/) ?? []), got = moved(now, was).filter(x => !(was[G.each] && x === '+Reload' && !want.includes(x)))
      expect([at, got.sort()]).toEqual([at, want.sort()])
    }
    // The words that compare: nothing comes up sooner than with a reflex, nothing is closer than with the scope.
    if (slot === 0) { const all = partsFor(gun, 0).map(p => guns.of(gun, withPart(kit, 0, p))); expect(Math.min(...all.map(x => x[G.ads]))).toBe(all[1][G.ads]) }
  }
  expect(tried).toBeGreaterThan(10000)
})
test('the line under the Verdict says how far one hit is enough, and every gun but the Breaker shoots where its sight points', () => {
  for (const gun of MAINS) for (const kit of kitsFor(gun)) {
    const g = guns.of(gun, kit), says = gunLine(gun, g), far = /Beyond (\d+) m/.exec(says)?.[1]; if (g[G.pellets] === 1) expect(g[G.aimed] * 57.3).toBeLessThan(0.14)
    if (gun !== 2 || !(kit & 0xff)) { expect(says).toBe(GUN_LINES[gun]); continue }
    expect([kit, Math.abs(+far! - g[G.range_a]) <= 0.5]).toEqual([kit, true])
  }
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
    sim.sit(0, 0, { ...armed(gun), kit, perks: 0 }, false); sim.sit(1, 1, armed(0), false); sim.start(L.M_ZONE, 1e6, 6000, 7); while (sim.get('phase') === 0) step(); for (let i = 0; i < 60; i++) step()
    const near = (name: string, is: number, off: number) => expect([...at, name, is, Math.abs(is - say(name, g)) <= off]).toEqual([...at, name, is, true])
    near('ADS speed', until(() => own('ads') >= 1, () => L.ADS) * 1000, 2100 * STEP)
    // The whole magazine: the time between the first shot and the last, then the way back to a full one.
    until(() => own('ammo_a') < g[G.mag], n => (n % 2 ? 0 : L.FIRE)); const left = own('ammo_a')
    const took = until(() => own('ammo_a') === 0, n => (g[G.auto] || n % 2 === 0 ? L.FIRE : 0)); expect(left).toBe(g[G.mag] - 1)
    const rate = (left / took) * 60; expect([...at, 'Fire rate', rate, Math.abs(rate / say('Fire rate', g) - 1) < 0.06]).toEqual([...at, 'Fire rate', rate, true])
    until(() => own('reload_t') > 0, () => L.RELOAD); near('Reload', until(() => own('reload_t') <= 0 && own('ammo_a') === g[G.mag], () => 0) + STEP, 0.05 + g[G.mag] * (g[G.each] ? 2 * STEP : 0) + 2 * STEP)
    if (!kit || kit >> 12 === 3) { const fast = (keys: number) => { for (let i = 0; i < 50; i++) step(keys, 1); const v = Math.hypot(own('vx'), own('vz')); for (let i = 0; i < 50; i++) step(); return v }; pace[`${at}`] = fast(0) / say('Move speed', g); pace[`${at} aiming`] = fast(L.ADS) / say('ADS move speed', g) }
  }
  const one = Object.values(pace)[0]; for (const [who, x] of Object.entries(pace)) expect([who, x, Math.abs(x / one - 1) < 0.02]).toEqual([who, x, true])
}, 30000)

test('the numbers in the words of the perks are those of the rules', async () => {
  const says = (name: string) => PERKS.find(p => p.name === name)!.gives, core = (await Promise.all(['fight', 'move', 'modes'].map(f => Bun.file(new URL(`../core/${f}.blood`, import.meta.url)).text()))).join('\n')
  /** What the rules write behind the question for this perk. */
  const has = (perk: string) => Number(new RegExp(`has\\(PK_${perk}\\) \\{ ([\\d.]+)`).exec(core)?.[1]), part = (x: number) => `${Math.round(x * 100)}%`
  for (const gun of MAINS) {
    const plain = guns.of(gun, 0, 0).slice(), of = (perk: number, k: number) => 1 - guns.of(gun, 0, perk)[k] / plain[k], cone = (g: Numbers) => g[G.hip] + g[G.aimed]
    expect([gun, says('Fast Hands')]).toEqual([gun, `Switching guns takes ${part(of(L.PK_HANDS, G.raise))} less time, reloading ${part(of(L.PK_HANDS, G.reload))} less.`])
    expect([gun, says('Gung-Ho')]).toEqual([gun, `Ready to fire in ${part(of(L.PK_GUNG, G.out))} less time after a sprint.`])
    // A cloud of pellets is as wide as it is, whatever the hands do.
    if (plain[G.pellets] === 1) { const tighter = 1 - cone(guns.of(gun, 0, L.PK_STEADY)) / cone(plain); expect([gun, tighter > 0.23 && tighter < 0.3]).toEqual([gun, true]) }
  }
  expect(says('Toughness')).toBe(`Less flinch: hits move your aim ${part(1 - has('TOUGH'))} less.`); expect(says('Lightweight')).toContain(`Move ${part(has('LIGHT') - 1)} faster.`)
  const [, quick, plain] = /regen_t = if ps\[j\]\.has\(PK_QUICK\) \{ ([\d.]+) \} else \{ ([\d.]+) \}/.exec(core)!, sooner = /(half )?a second sooner/.exec(says('Quick Fix'))
  expect(sooner && (sooner[1] ? 0.5 : 1)).toBe(+plain - +quick)
  expect(says('Dead Silence')).toBe(`Enemies hear you run from ${level('silent', 'foe').far} m, not ${level('run', 'foe').far} m.`); expect(says('Awareness')).toContain(part(KEEN - 1))
})

test('beside a number stands by how much it has changed', () => {
  const stat = (name: string) => STATS.find(s => s.name === name)!, bare = Float32Array.from(guns.of(0, 0)), other = Float32Array.from(bare); other[G.ads] = bare[G.ads] + 0.025; other[G.reload] = bare[G.reload] - 0.2
  expect(gap(stat('ADS speed'), other, bare)).toBe('+25'); expect(gap(stat('Reload'), other, bare)).toBe('-0.2'); expect(gap(stat('Range'), other, bare)).toBe('')
})
