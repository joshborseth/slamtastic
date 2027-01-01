/** Looks for throws worth knowing on a map: corners from which a hill or a site cannot be seen, and the way to look from there so that what is thrown ends on it, also when one stands and aims a little beside it.
 *  `bun tools/lineups.ts [map ...]` writes shared/practice/lineups.json. Run it again when a map has changed: half a minute each. */
import { Core } from '../shared/core.ts'
import * as L from '../shared/layout.ts'
import type { GameMap } from '../shared/map.ts'
import { MAPS } from '../shared/maps/index.ts'
import { NEAR, outside, Thrower, type Lineup } from '../shared/practice/lineups.ts'
import { Nav } from '../server/bots/nav.ts'

const FILE = new URL('../shared/practice/lineups.json', import.meta.url).pathname, EACH = 2, DEG = Math.PI / 180
/** How far each kind is thrown at least and at most. Tacticals go off after a second. */
const FAR: Record<number, [number, number]> = { [L.T_FRAG]: [13, 34], [L.T_SMOKE]: [9, 19] }
const module = await WebAssembly.compile(await Bun.file(new URL('../public/slam.wasm', import.meta.url).pathname).arrayBuffer())
const only = process.argv.slice(2), ids = Object.keys(MAPS).filter(id => id !== 'range' && !(MAPS as Record<string, { of?: string }>)[id].of && (!only.length || only.includes(id)))

/** Where one stands and how one looks: x, z, yaw, pitch. And what is tried besides: turned a little, a step off. */
type Aim = [number, number, number, number]
const BESIDE = [[0.7, 0, 0, 0], [-0.7, 0, 0, 0], [0, 0.7, 0, 0], [0, -0.7, 0, 0], [0, 0, 0.06, 0.06], [0, 0, -0.06, -0.06], [0.5, 0.5, 0, 0], [-0.5, -0.5, 0, 0]]
/** Many throws at once: they fly side by side, so the rules are asked once a step and not once a throw. */
class Volley {
  private own; private air; private ev; private log
  constructor(private core: Core, private w: Nav['w'], private most: number) { this.own = core.room(L.PlayerWords); this.air = core.room(most * L.ProjWords); this.ev = core.room(L.EventWords * 256); this.log = core.room(1) }
  throw(kind: number, y: number, list: Aim[]) {
    const { own: { f, u }, air, ev, log, w, core: { call } } = this, n = list.length, P = L.Player, Q = L.Proj; if (n > this.most) throw new Error('too many'); air.u.fill(0); u.fill(0); f[P.y] = y; f[P.height] = 1.8; u[P.alive] = 1; u[P.lethal] = L.FRAG; u[P.tac] = L.SMOKE
    for (const [x, z, yaw, pitch] of list) { f[P.x] = x; f[P.z] = z; f[P.yaw] = yaw; f[P.pitch] = pitch; log.u[0] = 0; call.slam_throw(this.own.at, 1, kind === L.T_FRAG ? 3 : 6, L.FUSE, air.at, n, ev.at, 256, log.at, 1) }
    for (let k = 0; k < 170; k++) { log.u[0] = 0; call.slam_roll(air.at, n, w.at, w.count, ev.at, 256, log.at, 1) }
    return list.map((_, k) => [air.f[k * L.ProjWords + Q.x], air.f[k * L.ProjWords + Q.y], air.f[k * L.ProjWords + Q.z]])
  }
}
/** Above 1 when it goes off in the area, more towards its middle, else how far it missed. */
const worth = (s: GameMap['spots'][number], mid: readonly number[], kind: number, p: readonly number[]) => { const off = outside(s, p); return off > 1.2 ? -off : 1 + 1 / (1 + Math.hypot(p[0] - mid[0], p[2] - mid[2]) / NEAR[kind]) }

function search(id: string) {
  const core = Core.now(module), map = MAPS[id as keyof typeof MAPS], nav = new Nav(core, map), t = new Thrower(core, map), volley = new Volley(core, nav.w, 200), out: Lineup[] = [], began = performance.now()
  /** Pushes a body one way until something stops it. How far it got, or -1 when nothing did. */
  const push = (x: number, y: number, z: number, dx: number, dz: number) => { for (let d = 0; d < 0.62; d += 0.02) if (!t.fits(x + dx * (d + 0.02), y + 0.05, z + dz * (d + 0.02))) return d; return -1 }
  const corners: [number, number, number][] = []
  for (let n = 0; n < nav.spots.length / 3; n++) {
    if (!nav.reached(n)) continue
    const [x, y, z] = nav.spots.subarray(n * 3)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = push(x, y, z, sx, 0); if (a < 0) continue
      const b = push(x + sx * a, y, z, 0, sz); if (b < 0) continue
      const cx = x + sx * a, cz = z + sz * b; if (push(cx, y, cz, sx, 0) > 0.03 || !t.fits(cx, y + 0.03, cz) || corners.some(c => Math.hypot(c[0] - cx, c[2] - cz) < 0.5 && Math.abs(c[1] - y) < 1)) continue
      corners.push([cx, y, cz])
    }
  }
  map.spots.forEach((s, spot) => {
    if (s.kind !== 2 && s.kind !== 3) return
    const mid: [number, number, number] = [s.at[0], s.at[1] + 1.1, s.at[2]]
    for (const kind of [L.T_FRAG, L.T_SMOKE]) {
      const [least, most] = FAR[kind], good: { l: Lineup; worth: number }[] = []
      for (const [x, y, z] of corners) {
        const far = Math.hypot(x - mid[0], z - mid[2]); if (far < least || far > most || Math.abs(y - mid[1]) > 9) continue
        if (nav.see([x, y + 1.66, z], mid)) continue
        const to = Math.atan2(-(mid[0] - x), -(mid[2] - z))
        // First roughly, then finely around the best, then again a little beside it: a throw that needs luck teaches nothing.
        let best = -99, by = 0, bp = 0
        const among = (list: Aim[]) => { for (const [k, p] of volley.throw(kind, y, list).entries()) { const v = worth(s, mid, kind, p); if (v > best) { best = v; by = list[k][2]; bp = list[k][3] } } }
        const rough: Aim[] = []; for (let a = -24; a <= 24; a += 4) for (let e = -2; e <= 58; e += 5) rough.push([x, z, to + a * DEG, e * DEG]); among(rough); if (best < -4) continue
        for (const step of [2, 1]) { const fine: Aim[] = []; for (let a = -2; a <= 2; a++) for (let e = -2; e <= 2; e++) fine.push([x, z, by + a * step * DEG, bp + e * step * DEG]); among(fine) }
        if (best < 1) continue
        const sure = volley.throw(kind, y, BESIDE.map(([a, e, dx, dz]) => [x + dx, z + dz, by + a * DEG, bp + e * DEG])).filter(p => worth(s, mid, kind, p) > 0).length; if (sure < 7) continue
        // What is looked at should be something: a wall near the crosshair is easier to find again than the sky.
        const c = Math.cos(bp), aim = nav.cast(x, y + 1.66, z, -Math.sin(by) * c, Math.sin(bp), -Math.cos(by) * c, 90), mark = aim < 80 ? 0.5 : 0
        good.push({ l: { spot, did: kind === L.T_FRAG ? 3 : 6, kind, at: [round(x), round(y), round(z)], yaw: round(by, 4), pitch: round(bp, 4) }, worth: best + mark + sure * 0.1 + Math.min(1, far / most) * 0.5 })
      }
      good.sort((a, b) => b.worth - a.worth); const kept: Lineup[] = []
      for (const g of good) { if (kept.length >= EACH) break; if (out.concat(kept).every(k => k.spot !== spot || Math.hypot(k.at[0] - g.l.at[0], k.at[2] - g.l.at[2]) > 7)) kept.push(g.l) }
      out.push(...kept)
    }
  })
  const each = map.spots.flatMap((s, i) => (s.kind === 2 || s.kind === 3 ? [`${out.filter(l => l.spot === i).length}`] : []))
  console.log(`${id}: ${out.length} throws from ${corners.length} corners, for each place ${each.join(' ')}, ${((performance.now() - began) / 1000).toFixed(0)} s`); return out
}
const round = (v: number, n = 3) => Math.round(v * 10 ** n) / 10 ** n
const all = JSON.parse(await Bun.file(FILE).text()) as Record<string, Lineup[]>
for (const id of ids) all[id] = search(id)
await Bun.write(FILE, `{\n${Object.keys(all).sort().map(id => ` ${JSON.stringify(id)}: [\n${all[id].map(l => `  ${JSON.stringify(l)}`).join(',\n')}\n ]`).join(',\n')}\n}\n`)
