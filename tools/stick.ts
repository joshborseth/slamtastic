/** How well a thumb keeps the sight on somebody, with and without the help: `bun tools/stick.ts [tries]`. There is no controller here: the thumb is made up. It sees everything
 *  0.15 s late, pushes the stick with a tremble that grows with how far it pushes, and both people step from side to side at random. The rules, the curve and the help are the real ones. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'

Object.assign(globalThis, { window: { addEventListener() {} } })
const { bend, padTurn } = await import('../client/input.ts'), { settings, defaults } = await import('../client/settings.ts'), { Rules } = await import('../client/match/rules.ts'), { V } = await import('../client/match/util.ts'), { floor } = await import('./feel.ts')
const G = L.Gun, DT = 1 / 60, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export type Try = { far: number; gun?: number; ads?: number; help?: boolean; seed?: number; moves?: number; walks?: number; idle?: boolean; steps?: number; hidden?: boolean }
export type Told = { /** Part of the time the sight is on the body. */ on: number; /** Seconds until it is there for the first time. */ first: number; /** The most the help turned in one step, and how far in all, in degrees. */ jerk: number; pulled: number; least: number }
export class Thumb {
  readonly rules; private eye = new V()
  constructor(core: Core, map = floor) { this.rules = new Rules(core, map) }
  go({ far, gun = 0, ads = 0, help = true, seed = 1, moves = 4.6, walks = 3, idle = false, steps = 420, hidden = false }: Try): Told {
    let dice = seed * 7919 + 13; const rnd = () => (dice = (dice * 48271) % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73
    const zoom = 1 + (this.rules.arsenal.of(gun)[G.zoom] - 1) * ads, near = 40 * (Math.PI / 180) * (1 + (settings.padAds / zoom - 1) * ads), body = { x: bell(), v: 0, to: moves, flip: 0 }, me = { x: 0, v: 0, to: walks, flip: 0 }
    let yaw = 0.26 * (rnd() < 0.5 ? 1 : -1), pitch = 0.03, sx = 0, sy = 0, tx = 0, ty = 0, on = 0, first = -1, jerk = 0, pulled = 0, least = 1; const past: [number, number][] = []
    for (let n = 0; n < steps; n++) {
      const was = [body.x, me.x]
      for (const [b, much] of [[body, moves], [me, walks]] as const) { if (n >= b.flip) { b.flip = n + 18 + rnd() * 45; b.to = b.x > 4 ? -much : b.x < -4 ? much : rnd() < 0.5 ? much : -much } b.v += (b.to - b.v) * 0.2; b.x += b.v * DT }
      const dx = body.x - me.x, wantYaw = Math.atan2(-dx, far), wantPitch = Math.atan2(1.2 - 1.66, far); past.push([turn(wantYaw - yaw), wantPitch - pitch])
      const [ey, ep] = past[Math.max(0, n - 9)], [by, bp] = past[Math.max(0, n - 13)], full = near * settings.padX, tall = near * settings.padY * 0.82
      // What the thumb wants: to close the gap in a sixth of a second, and to keep up with what goes by.
      const need = (e: number, b: number, most: number) => { const r = Math.min(1, Math.abs(e * 5 + (e - b) * 8) / most); let k = 0; while (k < 1 && bend(k) < r) k += 0.01; return k * Math.sign(e * 5 + (e - b) * 8) }
      const gx = need(-ey, -by, full), gy = need(-ep, -bp, tall)
      sx += (gx - sx) * 0.24; sy += (gy - sy) * 0.24; tx += -tx * 0.15 + bell() * (0.012 + Math.abs(sx) * 0.035); ty += -ty * 0.15 + bell() * (0.012 + Math.abs(sy) * 0.03)
      const x = idle ? 0 : Math.max(-1, Math.min(1, sx + tx)), y = idle ? 0 : Math.max(-1, Math.min(1, sy + ty)); let slow = 1, hy = 0, hp = 0
      if (help) {
        this.rules.foe(0, body.x, 0, -far, 1.8, body.x - was[0] - (me.x - was[1]), 0, 0, hidden)
        ;[slow, hy, hp] = this.rules.aim(1, this.eye.set(me.x, 1.66, 0), yaw, pitch, ads, zoom, idle ? 0 : Math.min(1, Math.hypot(x, y) * 1.4 + (walks ? 0.8 : 0)), DT)
        jerk = Math.max(jerk, Math.abs(hy)); pulled += Math.abs(hy) + Math.abs(hp); least = Math.min(least, slow)
      }
      const [ay, ap] = padTurn(x, y, ads, zoom, DT, slow); yaw = turn(yaw + ay + hy); pitch += ap + hp
      const hit = Math.abs(turn(wantYaw - yaw)) < Math.atan2(0.33, far) && Math.abs(wantPitch - pitch) < Math.atan2(0.5, far); if (hit && first < 0) first = n; if (first >= 0) on += +hit
    }
    const deg = 180 / Math.PI; return { on: first < 0 ? 0 : on / (steps - first), first: first < 0 ? steps * DT : first * DT, jerk: jerk * deg, pulled: pulled * deg, least }
  }
  /** Many tries, on average. */
  many(t: Try, n = 60) { const l = Array.from({ length: n }, (_, i) => this.go({ ...t, seed: i + 1 })), mean = (f: (x: Told) => number) => l.reduce((s, x) => s + f(x), 0) / n; return { on: mean(x => x.on), first: mean(x => x.first), jerk: Math.max(...l.map(x => x.jerk)), pulled: mean(x => x.pulled), least: Math.min(...l.map(x => x.least)) } }
}
if (import.meta.main) {
  Object.assign(settings, defaults); const t = new Thumb(await Core.load(await Bun.file(process.env.WASM ?? new URL('../public/slam.wasm', import.meta.url)).arrayBuffer())), n = +(process.argv[2] ?? 80), pc = (x: number) => `${Math.round(x * 100)} %`
  console.log('| on the body, without > with help | 3 m | 8 m | 15 m | 25 m | 35 m | 45 m |\n|---|---|---|---|---|---|---|')
  for (const [name, gun, ads] of [['Ripsaw, hip', 0, 0], ['Ripsaw, aimed', 0, 1], ['Verdict, aimed', 2, 1]] as const) console.log(`| ${name} | ` + [3, 8, 15, 25, 35, 45].map(far => { const a = t.many({ far, gun, ads, help: false }, n), b = t.many({ far, gun, ads }, n); return `${pc(a.on)} > ${pc(b.on)}` }).join(' | ') + ' |')
  console.log('\n| curve, at 15 m | on the body, hip | aimed | on it for the first time, hip | aimed |\n|---|---|---|---|---|')
  for (const c of [0, 1, 2]) { settings.curve = c; const h = t.many({ far: 15 }, n), a = t.many({ far: 15, ads: 1 }, n); console.log(`| ${['linear', 'standard', 'dynamic'][c]} | ${pc(h.on)} | ${pc(a.on)} | ${h.first.toFixed(2)} s | ${a.first.toFixed(2)} s |`) }
}
