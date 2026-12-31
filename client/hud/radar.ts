/** The place from above: the small map in its corner, turning with the player or with north up, and the whole of it on demand. The plan is drawn once, before the match; from then on it is only turned. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { groundAt, type GameMap } from '../../shared/map.ts'
import { DARK, HOT, INK, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from './ink.ts'
import { ease, say } from './say.ts'
import { toneOf } from './top.ts'
import type { Dot, Frame, Place } from './types.ts'

/** Pixels of the plan for a metre, and how large the small map is in steps, and a metre on it. */
const K = 14, WIDE = 16.4, HIGH = 12, METRE = 0.34
const WALL = '#1a1d20', EDGE = '#f2f3f3', WATER = '#2387ab', DEEP = '#17688c'
/** The colour of the ground each place is known for, quiet enough for both sides to stand out on it: sand, snow, grass, brick. Then the same for low things and for roofs. */
const GROUND: Record<string, readonly [floor: string, low: string, roof: string]> = {
  medina: ['#b89a72', '#d3bd9c', '#7a5f42'], halden: ['#a9bccb', '#cfdce5', '#5c7284'], stormbreak: ['#8fa578', '#b6c6a3', '#8a5a3c'], drydock: ['#a59a86', '#c6bda9', '#6a5748'],
  foundry: ['#a08f86', '#c2b4ac', '#74503f'], lowtown: ['#7ba39b', '#a8c4be', '#3f6a66'], range: ['#93a880', '#b9c8aa', '#5d6f50'],
}, PLAIN = ['#8f989f', '#b0b8bd', '#5a646c'] as const
export class Radar {
  plan: THREE.CanvasTexture | null = null
  private map: GameMap | null = null
  /** Where a place of the world stands on the screen: its middle there and here, how far it is turned, and pixels for a metre. */
  private x = 0; private z = 0; private cx = 0; private cy = 0; private cos = 1; private sin = 0; private m = 1; private turn = 0; private box = { x: 0, y: 0, w: 0, h: 0 }

  /** Water, ground, what one can stand on and what stands in the way, in flat colours. */
  draw(map: GameMap) {
    this.map = map; const [FLOOR, LOW, ROOF] = GROUND[map.of ?? map.id] ?? PLAIN
    const [x0, z0, x1, z1] = map.bounds, sheet = () => { const c = document.createElement('canvas'); c.width = (x1 - x0) * K; c.height = (z1 - z0) * K; return c.getContext('2d', { willReadFrequently: true })! }, floor = sheet(), g = sheet(), foot = (x: number, z: number) => (map.ground ? groundAt(map.ground, x, z)?.y : 0)
    if (map.ground) {
      // The ground in half metres, then drawn larger, so its shore is round.
      const c = document.createElement('canvas'), s = c.getContext('2d')!, n = 2; c.width = (x1 - x0) * n; c.height = (z1 - z0) * n
      for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const h = foot(x0 + (i + 0.5) / n, z0 + (j + 0.5) / n); if (h === undefined) continue; s.fillStyle = map.water !== undefined && h < map.water ? (h < map.water - 1 ? DEEP : WATER) : FLOOR; s.fillRect(i, j, 1, 1) }
      floor.imageSmoothingQuality = 'high'; floor.drawImage(c, 0, 0, floor.canvas.width, floor.canvas.height)
    } else if (map.water !== undefined) { floor.fillStyle = WATER; floor.fillRect(0, 0, floor.canvas.width, floor.canvas.height) }
    const at = (p: CanvasRenderingContext2D, s: GameMap['solids'][number], grow: number) => {
      const w = (s.b[0] - s.a[0]) * K, d = (s.b[2] - s.a[2]) * K, mx = ((s.a[0] + s.b[0]) / 2 - x0) * K, mz = ((s.a[2] + s.b[2]) / 2 - z0) * K
      p.save(); p.translate(mx, mz); if (s.kind === 5) p.rotate(-(s.yaw ?? 0)); p.beginPath()
      if (s.kind === 6) p.arc(0, 0, w / 2 + grow, 0, 7); else p.rect(-w / 2 - grow, -d / 2 - grow, w + 2 * grow, d + 2 * grow)
      p.fill(); p.restore()
    }
    const walls: GameMap['solids'] = [], low: GameMap['solids'] = [], stages: GameMap['solids'] = []; floor.fillStyle = FLOOR
    for (const s of map.solids) {
      // What has no look of its own stands for a model: a truck, a furnace, a flight of steps. The narrow ones are only its corners.
      if (s.flags & (L.CLIP | L.SHOT) || ((s.mat === 'none' || s.made) && Math.min(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 0.6)) continue
      const y = Math.max(map.deck ?? -99, foot((s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2) ?? 0), top = s.b[1] - y, under = s.a[1] - y
      if (under > 1.6 || top < -0.5) continue
      // Wide and no higher than a chest: steps lead up to it, people walk there.
      if (top > 0.95 && top < 1.7 && Math.min(s.b[0] - s.a[0], s.b[2] - s.a[2]) > 2.5) stages.push(s)
      if (top > 0.95) walls.push(s); else if (top > 0.25) low.push(s); else if (!map.ground) at(floor, s, 0)
    }
    g.globalAlpha = 0.8; g.drawImage(floor.canvas, 0, 0); g.globalAlpha = 1
    // One bright line around everything that joins, then its dark middle. What is smaller than a step is only a low thing.
    const small = (s: GameMap['solids'][number]) => Math.min(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 0.75 && Math.max(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 1
    g.fillStyle = LOW; for (const s of low) at(g, s, 0)
    g.fillStyle = EDGE; for (const s of walls) if (!small(s)) at(g, s, 1.6)
    g.fillStyle = WALL; for (const s of walls) at(g, s, small(s) ? 0 : -1.2)
    g.fillStyle = ROOF; for (const s of [...walls.filter(s => s.kind > 0 && s.kind < 5), ...stages]) at(g, s, -1.2)
    // What stands on a stage is there again.
    if (stages.length) { g.fillStyle = WALL; for (const s of walls) if (!s.kind && !stages.includes(s) && stages.some(t => Math.abs(s.a[1] - t.b[1]) < 0.1 && s.a[0] < t.b[0] && s.b[0] > t.a[0] && s.a[2] < t.b[2] && s.b[2] > t.a[2])) at(g, s, 0) }
    this.plan?.dispose(); const t = (this.plan = new THREE.CanvasTexture(g.canvas)); t.flipY = false; t.premultiplyAlpha = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
  }
  private open(d: Ink, x: number, y: number, w: number, h: number, cx: number, cy: number, atX: number, atZ: number, turn: number, m: number, cut: number, ground: number) {
    const [x0, z0] = this.map!.bounds; this.x = atX; this.z = atZ; this.cx = cx; this.cy = cy; this.turn = turn; this.m = m; this.cos = Math.cos(turn) * m; this.sin = Math.sin(turn) * m; this.box = { x, y, w, h }
    d.plan(this.plan!, x, y, w, h, cx, cy, (atX - x0) * K, (atZ - z0) * K, turn, K / m, cut, ground)
  }
  private px(x: number, z: number) { return this.cx + (x - this.x) * this.cos - (z - this.z) * this.sin }
  private py(x: number, z: number) { return this.cy + (x - this.x) * this.sin + (z - this.z) * this.cos }

  /** The small map. With `turns` the player looks up and sees more of what lies ahead, else north is up. */
  frame(d: Ink, f: Frame, turns: boolean) {
    if (!this.map || !this.plan) return
    const { E } = d, x = Math.round(d.X), y = d.Y, w = Math.round(WIDE * E), h = Math.round(HIGH * E), t = Math.max(1, Math.round(0.11 * E))
    this.open(d, x, y, w, h, x + w / 2, y + h * (turns ? 0.6 : 0.5), f.me.x, f.me.z, turns ? f.me.yaw : 0, METRE * E, 1.1 * E, 0.74); d.within(true)
    for (const p of f.places) if (p.on) this.area(d, p)
    this.things(d, f, 1); d.within(false)
    // Places that count stay on the edge when they are farther away, by their number or letter.
    for (const p of f.places) if (p.on) { const [qx, qy] = this.near(d, p.x, p.z, 1.05); this.badge(d, p, qx, qy, 1) }
    for (const q of f.marks) if (!q.area) { const [qx, qy] = this.near(d, q.at.x, q.at.z, 1.05); d.sign(q.icon, qx, qy, 1.5 * E, toneOf(q.tone), 1, 1) }
    this.pings(d, f)
    if (turns) { const sn = Math.sin(f.me.yaw), cs = Math.cos(f.me.yaw), r = 1 / Math.max(Math.abs(sn) / (w / 2 - 0.7 * E), cs > 0 ? cs / (this.cy - y - 0.7 * E) : -cs / (y + h - this.cy - 0.7 * E)); d.text('tiny', 'N', this.cx + sn * r, this.cy - cs * r, SOFT, 1, 0.5, 0.9, 1) }
    // While one picks a class, the list of them stands here.
    if (f.place && !f.count && (f.alive || !f.spawn)) { const nw = d.wide('bold', f.place) + 1.5 * E; d.plate(x, y + h + t, nw, 1.7 * E, NIGHT, 0.74, 0, 0.3 * E); d.text('bold', f.place, x + 0.65 * E, y + h + t + 0.85 * E, INK) }
  }
  /** All of it, north up, as large as it fits into a box: every hill with its number and the way they are played, and what places are called. */
  whole(d: Ink, f: Frame, x: number, y: number, w: number, h: number) {
    if (!this.map || !this.plan) return
    const { E } = d, [x0, z0, x1, z1] = this.map.bounds, m = Math.min(w / (x1 - x0), h / (z1 - z0)); this.open(d, x, y, w, h, x + w / 2, y + h / 2, (x0 + x1) / 2, (z0 + z1) / 2, 0, m, 0, 0.9); d.within(true)
    const hills = f.hill ? f.places : []; for (const p of f.places) this.area(d, p)
    for (const [i, p] of hills.entries()) { const q = hills[(i + 1) % hills.length], ax = this.px(p.x, p.z), ay = this.py(p.x, p.z), dx = this.px(q.x, q.z) - ax, dy = this.py(q.x, q.z) - ay, l = Math.hypot(dx, dy), hot = p.on === 2, step = 0.9 * E; for (let s = 1.5 * E; s < l - 1.6 * E; s += step) d.line(ax + (dx * s) / l, ay + (dy * s) / l, ax + (dx * (s + step * 0.5)) / l, ay + (dy * (s + step * 0.5)) / l, hot ? 0.2 * E : 0.13 * E, hot ? HOT : WHITE, hot ? 1 : 0.5) }
    this.names(d, f.places); this.things(d, f, 1.25); for (const p of f.places) this.badge(d, p, this.px(p.x, p.z), this.py(p.x, p.z), 1.2)
    for (const q of f.marks) if (!q.area) d.sign(q.icon, this.px(q.at.x, q.at.z), this.py(q.at.x, q.at.z), 1.8 * E, toneOf(q.tone), 1, 1)
    this.pings(d, f); d.within(false)
  }

  /** What places are called: below the sign that stands there, and below the name of a place under or over this one. */
  private names(d: Ink, places: readonly Place[]) {
    const { E } = d, laid: [x: number, y: number, w: number][] = []
    for (const c of this.map!.calls ?? []) if (c.main) {
      const x = this.px(c.at[0], c.at[2]), w = d.wide('tiny', c.name); let y = this.py(c.at[0], c.at[2])
      for (const p of places) if (Math.abs(this.px(p.x, p.z) - x) < 3.2 * E && Math.abs(this.py(p.x, p.z) - y) < 1.5 * E) y = this.py(p.x, p.z) + 1.7 * E
      for (const [ax, ay, aw] of laid) if (Math.abs(ax - x) < (aw + w) / 2 && Math.abs(ay - y) < 1.05 * E) y = ay + 1.05 * E
      laid.push([x, y, w]); d.text('tiny', c.name, x, y, INK, 0.85, 0.5, 1, 1)
    }
  }

  /** Where something stands, or the nearest place on the edge. */
  private near(d: Ink, x: number, z: number, rim: number): [number, number] {
    const { box: b, cx, cy } = this, r = rim * d.E, px = this.px(x, z), py = this.py(x, z), far = Math.max(px > cx ? (px - cx) / (b.x + b.w - r - cx) : (cx - px) / (cx - b.x - r), py > cy ? (py - cy) / (b.y + b.h - r - cy) : (cy - py) / (cy - b.y - r))
    return far > 1 ? [cx + (px - cx) / far, cy + (py - cy) / far] : [px, py]
  }
  private area(d: Ink, p: Place) { const c = p.on === 1 ? HOT : toneOf(p.tone); d.quad(this.px(p.x, p.z), this.py(p.x, p.z), p.w * this.m, p.d * this.m, this.turn, c, p.on ? 1 : 0.6, p.on === 2 ? 0.34 : 0.1, Math.max(1, Math.round(0.12 * d.E))) }
  /** Its number or letter: on its colour while it counts, else in a frame. */
  private badge(d: Ink, p: Place, x: number, y: number, k: number) {
    const { E } = d, r = 0.68 * E * k, c = p.on === 1 ? HOT : toneOf(p.tone), full = p.on === 2; x = Math.round(x); y = Math.round(y); d.quad(x, y, r, r, 0, full ? c : DARK, full ? 1 : 0.85); if (!full) d.quad(x, y, r, r, 0, p.on ? c : SOFT, p.on ? 1 : 0.7, 0, Math.max(1, d.px))
    if (p.label) d.text('bold', p.label, x, y, full ? DARK : p.on ? c : INK, 1, 0.5, k, 0); else d.sign('goal', x, y, 1.05 * E * k, full ? DARK : c, 1, 0)
  }
  /** What moves and what happened. */
  private things(d: Ink, f: Frame, k: number) {
    const { E } = d
    if (f.home) { const x = this.px(f.home.x, f.home.z), y = this.py(f.home.x, f.home.z); d.sign('home', x, y, 1.35 * E * k, OURS, 0.8, 0.8) }
    for (const c of f.clouds) d.arc(this.px(c.x, c.z), this.py(c.x, c.z), 0, L.SMOKE_WIDE * this.m, 0, 4, 0xe6ebee, 0.72 * Math.min(1, c.left / 1.2), 0.35 * E)
    for (const p of f.dots) if (p.ours && !p.dead) d.cone(this.px(p.x, p.z), this.py(p.x, p.z), 2.6 * E * k, this.turn - p.yaw - Math.PI / 2, 0.62, OURS, 0.4)
    if (f.alive) d.cone(this.px(f.me.x, f.me.z), this.py(f.me.x, f.me.z), 4.4 * E * k, this.turn - f.me.yaw - Math.PI / 2, 0.62, INK, 0.4)
    for (const q of f.falls) { const x = this.px(q.x, q.z), y = this.py(q.x, q.z); this.cross(d, x, y, Math.max(0, 1 - q.age / 3) * 0.8); this.pulse(d, x, y, q.age) }
    for (const p of f.dots) if (p.ours || p.loud > 0) this.dot(d, p, this.px(p.x, p.z), this.py(p.x, p.z), k)
    if (f.alive) d.sign('dart', this.px(f.me.x, f.me.z), this.py(f.me.x, f.me.z), 1.05 * E * k, WHITE, 1, 1, this.turn - f.me.yaw)
  }
  private pings(d: Ink, f: Frame) {
    const { E } = d
    for (const q of f.pings) {
      const [x, y] = this.near(d, q.at.x, q.at.z, 1.05), a = Math.max(0, Math.min(1, (q.life - q.age) / 0.6)), c = q.danger ? THEIRS : OURS
      if (q.age < 1.2) { const beat = (q.age % 0.6) / 0.6, o = (0.45 + 1.55 * ease(beat)) * E; d.arc(x, y, o - 0.08 * E, o + 0.08 * E, 0, 4, c, (1 - beat) * (1 - q.age / 1.2) * a) }
      if (q.danger) { d.sign('diamond', x, y, 1.15 * E, c, a, 1); d.sign('fight', x, y, 0.58 * E, 0x1d0503, a, 0) } else d.sign('ping', x, y, 1.3 * E, c, a, 1)
    }
  }
  private cross(d: Ink, x: number, y: number, a: number, c = OURS) {
    const { E } = d, r = 0.25 * E; for (const [t, col, k] of [[0.24 * E, NIGHT, 0.7 * a], [0.11 * E, c, a]] as const) { d.line(x - r, y - r, x + r, y + r, t, col, k); d.line(x + r, y - r, x - r, y + r, t, col, k) }
  }
  /** Three rings over three seconds where one of ours fell. */
  private pulse(d: Ink, x: number, y: number, age: number) {
    if (age < 0 || age >= 3) return
    const { E } = d, beat = age % 1, fade = 1 - age / 3, o = (0.45 + 2.35 * ease(beat)) * E; d.arc(x, y, o - 0.1 * E, o + 0.1 * E, 0, 4, OURS, (1 - beat) * (0.35 + 0.65 * fade)); if (beat < 0.35) this.cross(d, x, y, (1 - beat / 0.35) * fade, WHITE)
  }
  private dot(d: Ink, p: Dot, x: number, y: number, k: number) {
    const { E } = d
    if (p.dead) { if (p.ours) { this.cross(d, x, y, 0.8); this.pulse(d, x, y, p.fell) } return }
    // A friend flashes white when shooting and in the colour of the enemy when hit, also while carrying.
    if (p.ours) {
      const shot = Math.max(0, 1 - p.shot / 0.45), hurt = Math.max(0, 1 - p.hurt / 0.65), c = hurt > shot ? THEIRS : WHITE, b = Math.max(shot, hurt), size = (0.9 + 0.3 * b) * E * k, turn = this.turn - p.yaw
      if (!p.carry) d.sign('dart', x, y, size, OURS, 1, 1, turn); if (b > 0) { const o = (0.65 + (1 - b) * 0.85) * E; if (!p.carry) d.sign('dart', x, y, size, c, b, 0, turn); d.arc(x, y, o - 0.08 * E, o + 0.08 * E, 0, 4, c, b) }
      return
    }
    // Whoever carries something has its sign on the map already.
    if (p.carry) return
    // Enemies who shoot without a suppressor are diamonds, so they never depend on the colour alone. An arrow says higher or lower than we are.
    const a = Math.min(1, p.loud * 1.6); d.sign('diamond', x, y, (0.92 + 0.6 * Math.max(0, p.loud - 0.8)) * E * k, THEIRS, a, 1); if (Math.abs(p.up) > 2) d.sign('down', x, y + (p.up > 0 ? -0.82 : 0.82) * E * k, 0.42 * E * k, WHITE, a, 1, p.up > 0 ? Math.PI : 0)
  }
}
/** Seconds until each hill of a rotation begins, from the one that is on. */
export const order = (at: number, many: number, left: number) => Array.from({ length: many }, (_, i) => ({ n: ((at - 1 + i) % many) + 1, wait: i ? left + (i - 1) * L.HILL : 0 })).map(x => ({ ...x, text: x.wait ? `${Math.floor(Math.ceil(x.wait) / 60)}:${say(100 + (Math.ceil(x.wait) % 60)).slice(1)}` : 'Now' }))
