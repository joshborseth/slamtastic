/** The place from above with everybody on it: small in its corner, or laid over the camera that looks straight down. */
import type * as THREE from 'three'
import * as L from '../../../shared/layout.ts'
import { DARK, HOT, INK, NIGHT, SOFT, THEIRS, WHITE, type Ink } from '../../hud/ink.ts'
import { V } from '../../match/util.ts'
import type { Kill } from '../stats.ts'
import { sideColour } from './bar.ts'
import { meets, type Box } from './tags.ts'
import type { Player, Shown } from './types.ts'

const M = L.Match, at = new V(), KIND: Record<number, number> = { [L.M_ZONE]: 2, [L.M_FUSE]: 3, [L.M_DUNK]: 4, [L.M_CTRL]: 9 }
/** From a place in metres to one in pixels, and how many of those a metre is. */
type Way = { x: (x: number, y: number, z: number) => number; y: (x: number, y: number, z: number) => number; m: number }
export class Chart {
  /** In the corner, all of it, north up. */
  small(d: Ink, s: Shown, plan: THREE.Texture, fallen: readonly Kill[]) {
    const { E } = d, [x0, z0, x1, z1] = s.map.bounds, w = Math.round(17 * E), h = Math.round(Math.min(15 * E, (w * (z1 - z0)) / (x1 - x0))), m = Math.min(w / (x1 - x0), h / (z1 - z0)), x = d.X, y = d.Y, cx = x + w / 2, cy = y + h / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, k = (plan.image as HTMLCanvasElement).width / (x1 - x0)
    d.plan(plan, x, y, w, h, cx, cy, (mx - x0) * k, (mz - z0) * k, 0, k / m, 0, 0.82); d.within(true)
    this.all(d, s, { x: X => cx + (X - mx) * m, y: (_, __, Z) => cy + (Z - mz) * m, m }, fallen, 0.92, false); d.within(false)
  }
  /** Over the picture of the camera above. */
  large(d: Ink, s: Shown, fallen: readonly Kill[]) {
    const { E } = d, cam = s.camera, high = Math.tan((cam.fov * Math.PI) / 360) * cam.position.y * 2, m = d.H / high, to = (x: number, y: number, z: number) => at.set(x, y, z).project(cam), way: Way = { x: (x, y, z) => (to(x, y, z).x * 0.5 + 0.5) * d.W, y: (x, y, z) => (0.5 - to(x, y, z).y * 0.5) * d.H, m }
    const dots = this.all(d, s, way, fallen, 1.5, true), taken: Box[] = [...dots.values()].map(([x, y]) => [x - 0.8 * E, y - 0.8 * E, 1.6 * E, 1.6 * E])
    for (const p of s.players) if (p.up) {
      // Below, above, or beside, wherever nobody stands.
      const [px, py] = dots.get(p.seat)!, w = Math.max(3.6 * E, d.wide('bold', p.name) + 0.9 * E), side = w / 2 + 1.2 * E, [ox, oy] = [[0, 1.85 * E], [0, -1.95 * E], [side, 0], [-side, 0], [side, 1.6 * E], [-side, 1.6 * E]].find(([a, b]) => !meets(taken, [px + a - w / 2, py + b - 0.75 * E, w, 1.75 * E])) ?? [0, 1.85 * E], x = px + ox, y = py + oy; taken.push([x - w / 2, y - 0.75 * E, w, 1.75 * E]); d.slab(x - w / 2, y - 0.75 * E, w, 1.5 * E, NIGHT, 0.7); d.slab(x - w / 2, y + 0.75 * E, (w * p.hp) / 100, 0.22 * E, sideColour(p.team)); d.text('bold', p.name, x, y, p.seat === s.seat ? HOT : WHITE, 1, 0.5)
    }
    return way
  }
  /** Where to draw everybody: where they are, but never one right on top of another. */
  private apart(s: Shown, w: Way, r: number) {
    const l = s.players.filter(p => p.up).map(p => ({ p, at: [w.x(p.x, p.y, p.z), w.y(p.x, p.y, p.z)] as [number, number] }))
    for (let n = 0; n < 4; n++) for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) { let x = b.at[0] - a.at[0], y = b.at[1] - a.at[1], far = Math.hypot(x, y); if (far >= r) continue; if (far < 0.5) { x = 1; y = 0; far = 1 } const k = ((r - Math.min(far, r)) / far) * 0.5; a.at[0] -= x * k; a.at[1] -= y * k; b.at[0] += x * k; b.at[1] += y * k }
    return new Map(l.map(q => [q.p.seat, q.at]))
  }
  private all(d: Ink, s: Shown, w: Way, fallen: readonly Kill[], k: number, large: boolean) {
    const { E } = d, m = s.at.match, f = new Float32Array(m.buffer, m.byteOffset, m.length), about = s.map.spots.filter(q => q.kind === KIND[s.mode]), line = Math.max(1, Math.round(0.12 * E))
    about.forEach((q, i) => {
      const [x, y, z] = q.at, on = s.mode !== L.M_ZONE || m[M.zone] === i, next = s.mode === L.M_ZONE && (m[M.zone] + 1) % about.length === i, team = s.mode === L.M_ZONE ? m[M.zone_team] : s.mode === L.M_CTRL ? (f[i ? M.cap_b : M.cap_a] >= 1 ? m[M.attack] : m[i ? M.at_b : M.at_a]) : s.mode === L.M_DUNK ? q.team ^ s.front : 3, c = team === 2 ? HOT : team < 2 ? sideColour(team) : INK
      if (!on && !next && !large) return
      const px = w.x(x, y, z), py = w.y(x, y, z); d.quad(px, py, q.size[0] * w.m, q.size[2] * w.m, 0, c, on ? 1 : 0.5, on ? 0.3 : 0.05, line)
      const word = s.mode === L.M_ZONE ? `${i + 1}` : s.mode === L.M_DUNK ? '' : 'AB'[i]; if (word) d.text('bold', word, px, py, on ? WHITE : SOFT, on ? 1 : 0.8, 0.5, k * 1.1)
    })
    for (const n of s.at.nades) { if (s.coach && n.kind !== L.T_CLOUD) continue; const x = w.x(n.x, n.y, n.z), y = w.y(n.x, n.y, n.z); if (n.kind === L.T_CLOUD) d.arc(x, y, 0, L.SMOKE_WIDE * w.m, 0, 4, 0xe6ebee, 0.7 * Math.min(1, n.left / 1.2), 0.35 * E); else if (n.kind !== L.T_CORE) { d.arc(x, y, 0, 0.3 * E * k, 0, 4, HOT, 1); d.arc(x, y, 0.42 * E * k, 0.52 * E * k, 0, 4, HOT, 0.7) } }
    // Where everybody came from in the last seconds.
    for (const p of s.players) { const t = s.trails[p.seat] ?? [], many = t.length / 2; if (p.up) for (let i = 1; i < many; i++) { const a = (i - 1) * 2, dx = t[a + 2] - t[a], dz = t[a + 3] - t[a + 1]; if (dx * dx + dz * dz < 36) d.line(w.x(t[a], p.y, t[a + 1]), w.y(t[a], p.y, t[a + 1]), w.x(t[a + 2], p.y, t[a + 3]), w.y(t[a + 2], p.y, t[a + 3]), line * (large ? 1.6 : 1), sideColour(p.team), (0.75 * i) / many) } }
    for (const q of fallen) { const x = w.x(q.x, 0, q.z), y = w.y(q.x, 0, q.z), a = Math.max(0, 1 - (s.tick - q.tick) / 300), r = 0.34 * E * k, c = sideColour(s.of(q.to)?.team ?? 2); for (const [t, col, al] of [[0.3 * E, NIGHT, 0.6 * a], [0.16 * E, c, a]] as const) { d.line(x - r, y - r, x + r, y + r, t * k, col, al); d.line(x + r, y - r, x - r, y + r, t * k, col, al) } }
    for (const q of s.heard) d.sign('diamond', w.x(q.x, q.y, q.z), w.y(q.x, q.y, q.z), 1.1 * E * k, THEIRS, Math.min(1, q.loud * 1.6))
    const t = m[M.thing]; if (s.mode === L.M_DUNK ? t !== 1 : s.mode === L.M_FUSE && t !== 1 && (!s.coach || t === 3 || m[M.attack] === 0)) { const x = w.x(f[M.thing_x], f[M.thing_y], f[M.thing_z]), y = w.y(f[M.thing_x], f[M.thing_y], f[M.thing_z]); d.sign(s.mode === L.M_FUSE ? 'bomb' : 'core', x, y, 1.5 * E * k, HOT) }
    const dots = this.apart(s, w, 1.15 * E * k); for (const p of [...s.players].sort((a, b) => +(a.seat === s.seat) - +(b.seat === s.seat))) { const q = dots.get(p.seat); if (q) this.dot(d, p, q[0], q[1], k, p.seat === s.seat) }
    return dots
  }
  /** Somebody as a number, with a beak that says which way they look. */
  private dot(d: Ink, p: Player, x: number, y: number, k: number, me: boolean) {
    const { E } = d, c = sideColour(p.team), r = 0.56 * E * k, turn = -p.yaw; d.cone(x, y, 2.7 * E * k, turn - Math.PI / 2, 0.55, c, 0.42)
    d.sign('down', x + Math.sin(turn) * r * 1.35, y - Math.cos(turn) * r * 1.35, 0.75 * E * k, me ? WHITE : c, 1, 0.8, turn + Math.PI); if (me) d.arc(x, y, 0, r + 0.2 * E * k, 0, 4, WHITE, 1); d.arc(x, y, 0, r, 0, 4, p.carry ? HOT : c, 1); d.text('bold', `${p.key}`, x, y, p.carry ? DARK : WHITE, 1, 0.5, 0.86 * k, 0)
  }
}
