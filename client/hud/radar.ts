/** The small map: the place from above, turning with the player, with friends, noise and what the match is about. The place is drawn once, before the match; from then on it is only turned. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import type { GameMap, Ground } from '../../shared/map.ts'
import { inset } from './body.ts'
import { ALARM, HOT, INK, NIGHT, OURS, THEIRS, WHITE, type Ink } from './ink.ts'
import { ease } from './say.ts'
import { toneOf } from './top.ts'
import type { Dot, Frame } from './types.ts'

/** Pixels of the plan for a metre, and how large the map is in ems. */
const K = 8, WIDE = 16.4, HIGH = 12
/** How high the ground is, or null where there is none. */
function height(g: Ground | undefined, x: number, z: number): number | null {
  if (!g) return 0
  const u = (x - g.x0) / g.step, v = (z - g.z0) / g.step, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return null
  const h = (a: number, b: number) => g.h[(j + b) * g.nx + i + a], s = u - i, t = v - j, y = (h(0, 0) * (1 - s) + h(1, 0) * s) * (1 - t) + (h(0, 1) * (1 - s) + h(1, 1) * s) * t
  return Number.isNaN(y) ? null : y
}
export class Radar {
  plan: THREE.CanvasTexture | null = null
  private map: GameMap | null = null; private far = 1

  /** The place from above, drawn once: water, ground, what one can stand on and what stands in the way. */
  draw(map: GameMap) {
    this.map = map
    const [x0, z0, x1, z1] = map.bounds, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = (x1 - x0) * K; c.height = (z1 - z0) * K
    if (map.ground) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const h = height(map.ground, x + 0.5, z + 0.5); if (h === null) continue
      const deep = map.water !== undefined && h < map.water
      g.fillStyle = deep ? `rgba(58,132,170,${h < map.water! - 1 ? 0.5 : 0.36})` : `rgba(196,190,170,${(0.16 + Math.min(0.2, Math.max(0, h) * 0.03)).toFixed(3)})`; g.fillRect((x - x0) * K, (z - z0) * K, K + 0.5, K + 0.5)
    }
    const at = (s: GameMap['solids'][number], grow: number) => {
      const w = (s.b[0] - s.a[0]) * K, d = (s.b[2] - s.a[2]) * K, mx = ((s.a[0] + s.b[0]) / 2 - x0) * K, mz = ((s.a[2] + s.b[2]) / 2 - z0) * K
      g.save(); g.translate(mx, mz); if (s.kind === 5) g.rotate(-(s.yaw ?? 0)); g.beginPath()
      if (s.kind === 6) g.arc(0, 0, w / 2 + grow, 0, 7); else g.rect(-w / 2 - grow, -d / 2 - grow, w + 2 * grow, d + 2 * grow)
      g.fill(); g.restore()
    }
    const walls: GameMap['solids'] = [], low: GameMap['solids'] = []
    for (const s of map.solids) {
      if (s.mat === 'none' || s.made || s.flags & (L.CLIP | L.SHOT)) continue
      const y = height(map.ground, (s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2) ?? 0, top = s.b[1] - y, foot = s.a[1] - y
      if (foot > 1.6 || top < -0.5) continue
      if (top > 0.95) walls.push(s); else if (top > 0.25) low.push(s); else if (!map.ground) { g.fillStyle = 'rgba(200,206,210,.17)'; at(s, 0) }
    }
    g.fillStyle = 'rgba(212,218,222,.34)'; for (const s of low) at(s, 0)
    // One bright line around everything that joins, then its dark middle.
    g.fillStyle = 'rgba(232,238,242,.92)'; for (const s of walls) at(s, 1.2)
    g.fillStyle = 'rgba(70,82,92,1)'; for (const s of walls) at(s, -0.7)
    g.fillStyle = 'rgba(200,210,216,.5)'; for (const s of walls) if (s.kind > 0 && s.kind < 5) at(s, -0.7)
    this.plan?.dispose(); const t = (this.plan = new THREE.CanvasTexture(c)); t.flipY = false; t.premultiplyAlpha = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
  }
  frame(d: Ink, f: Frame, dt: number) {
    const map = this.map; if (!map || !this.plan) return
    this.far += ((f.sprint > 0.5 || f.burning ? 0.84 : 1) - this.far) * (1 - Math.exp(-dt * 3))
    // `m` is how many pixels a metre takes.
    const { E } = d, x0 = Math.round(inset(d)), y0 = Math.round(d.H * 0.022), w = Math.round(WIDE * E), h = Math.round(HIGH * E), cx = x0 + w / 2, cy = y0 + h * 0.6, m = 0.34 * E * this.far, yaw = f.me.yaw, cos = Math.cos(yaw) * m, sin = Math.sin(yaw) * m, left = x0 + 1.05 * E, right = x0 + w - 1.05 * E, top = y0 + 1.05 * E, low = y0 + h - 1.05 * E
    d.plan(this.plan, x0, y0, w, h, cx, cy, (f.me.x - map.bounds[0]) * K, (f.me.z - map.bounds[1]) * K, yaw, K / m, 1.1 * E, 0.62); d.within(true)
    for (const z of map.zips ?? []) { const ax = (z.a[0] - f.me.x) * cos - (z.a[2] - f.me.z) * sin, ay = (z.a[0] - f.me.x) * sin + (z.a[2] - f.me.z) * cos, bx = (z.b[0] - f.me.x) * cos - (z.b[2] - f.me.z) * sin, by = (z.b[0] - f.me.x) * sin + (z.b[2] - f.me.z) * cos; d.line(cx + ax, cy + ay, cx + bx, cy + by, 0.09 * E, HOT, 0.6) }
    for (const p of f.dots) if (p.ours && !p.dead) { const dx = p.x - f.me.x, dz = p.z - f.me.z; d.cone(cx + dx * cos - dz * sin, cy + dx * sin + dz * cos, 2.9 * E, yaw - p.yaw - Math.PI / 2, 0.62, OURS, 0.42) }
    d.cone(cx, cy, 5 * E, -Math.PI / 2, 0.62, INK, 0.36)
    // Places, held at the edge when they are farther away.
    for (const q of f.marks) {
      const dx = q.at.x - f.me.x, dz = q.at.z - f.me.z; let x = cx + dx * cos - dz * sin, y = cy + dx * sin + dz * cos; const far = Math.max(Math.abs(x - cx) / (right - cx), y < cy ? (cy - y) / (cy - top) : (y - cy) / (low - cy)); if (far > 1) { x = cx + (x - cx) / far; y = cy + (y - cy) / far }
      if (q.letter) d.text('lead', q.letter, x, y, toneOf(q.tone), 1, 0.5, 0.85, 1); else d.sign(q.icon, x, y, 1.55 * E, toneOf(q.tone), 1, 1)
    }
    for (const p of f.dots) if (p.ours || p.loud > 0) { const dx = p.x - f.me.x, dz = p.z - f.me.z; this.dot(d, p, cx + dx * cos - dz * sin, cy + dx * sin + dz * cos, yaw, x0, y0, w, h) }
    d.sign('dart', cx, cy, 1.05 * E, WHITE, 1, 1); d.within(false)
    // Which way is north, and four corners.
    const sn = Math.sin(yaw), cs = Math.cos(yaw), r = 1 / Math.max(Math.abs(sn) / (w / 2 - 0.7 * E), cs > 0 ? cs / (cy - y0 - 0.7 * E) : -cs / (y0 + h - cy - 0.7 * E)); d.text('tiny', 'N', cx + sn * r, cy - cs * r, HOT, 1, 0.5, 1, 1)
    const l = 1.4 * E, t = Math.max(1, Math.round(0.11 * E)); d.slab(x0, y0, l, t, INK, 0.7); d.slab(x0, y0, t, l, INK, 0.7); d.slab(x0 + w - l, y0 + h - t, l, t, INK, 0.7); d.slab(x0 + w - t, y0 + h - l, t, l, INK, 0.7)
  }
  private dot(d: Ink, p: Dot, x: number, y: number, yaw: number, x0: number, y0: number, w: number, h: number) {
    const { E } = d, r = 0.45 * E; if (x < x0 - r || y < y0 - r || x > x0 + w + r || y > y0 + h + r) return
    if (p.dead) { if (p.ours) { if (p.fell < 1.3) { const k = p.fell / 1.3, o = (0.5 + 2.6 * ease(k)) * E; d.arc(x, y, o - 0.1 * E, o + 0.1 * E, 0, 4, ALARM, 1 - k) } d.line(x - 0.26 * E, y - 0.26 * E, x + 0.26 * E, y + 0.26 * E, 0.24 * E, NIGHT, 0.7); d.line(x + 0.26 * E, y - 0.26 * E, x - 0.26 * E, y + 0.26 * E, 0.24 * E, NIGHT, 0.7); d.line(x - 0.24 * E, y - 0.24 * E, x + 0.24 * E, y + 0.24 * E, 0.11 * E, OURS, 0.8); d.line(x + 0.24 * E, y - 0.24 * E, x - 0.24 * E, y + 0.24 * E, 0.11 * E, OURS, 0.8) } return }
    // Whoever carries something already has its sign on the map. A friend blinks white with every shot and red when hit.
    if (p.carry) return
    if (p.ours) {
      const shot = Math.max(0, 1 - p.shot / 0.35), hurt = Math.max(0, 1 - p.hurt / 0.6), c = hurt > shot ? ALARM : WHITE, k = Math.max(shot, hurt); d.sign('dart', x, y, (0.86 + 0.3 * k) * E, OURS, 1, 1, yaw - p.yaw)
      if (k > 0) { const o = (0.65 + (1 - k) * 0.75) * E; d.sign('dart', x, y, (0.86 + 0.3 * k) * E, c, k, 0, yaw - p.yaw); d.arc(x, y, o - 0.07 * E, o + 0.07 * E, 0, 4, c, k) } return
    }
    // Enemies are diamonds, so they never depend on the colour alone. The ring is the noise they made.
    const a = Math.min(1, p.loud * 1.6), o = (0.4 + (1 - p.loud) * 1.05) * E; d.arc(x, y, o - 0.05 * E, o + 0.05 * E, 0, 4, THEIRS, a * p.loud); d.sign('diamond', x, y, 0.96 * E, THEIRS, a, 1)
    // Higher or lower than we are.
    if (Math.abs(p.up) > 2) d.sign('down', x, y + (p.up > 0 ? -0.8 : 0.8) * E, 0.42 * E, WHITE, a, 1, p.up > 0 ? Math.PI : 0)
  }
}
