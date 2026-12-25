/** The small map: the place from above, turning with the player, with friends, noise and what the match is about. */
import * as L from '../../shared/layout.ts'
import type { GameMap, Ground } from '../../shared/map.ts'
import { ICONS } from './icons.ts'
import type { Dot, Frame, Marker, Tone } from './types.ts'

const K = 8, W = 416, H = 304, OURS = '#4db8ff', THEIRS = '#ff4a33'
const TONE: Record<Tone, string> = { open: '#f4f1ea', ours: OURS, theirs: THEIRS, fight: '#ffb02e' }
/** How high the ground is, or null where there is none. */
function height(g: Ground | undefined, x: number, z: number): number | null {
  if (!g) return 0
  const u = (x - g.x0) / g.step, v = (z - g.z0) / g.step, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return null
  const h = (a: number, b: number) => g.h[(j + b) * g.nx + i + a], s = u - i, t = v - j, y = (h(0, 0) * (1 - s) + h(1, 0) * s) * (1 - t) + (h(0, 1) * (1 - s) + h(1, 1) * s) * t
  return Number.isNaN(y) ? null : y
}
export class Radar {
  private plan: HTMLCanvasElement | null = null; private map: GameMap | null = null; private g: CanvasRenderingContext2D; private far = 1; private signs = new Map<string, HTMLImageElement>(); private cones = new Map<string, CanvasGradient>(); private time = 0
  constructor(readonly canvas: HTMLCanvasElement) { canvas.width = W; canvas.height = H; this.g = canvas.getContext('2d')! }

  /** The place from above, drawn once: water, ground, what one can stand on and what stands in the way. */
  draw(map: GameMap) {
    this.map = map
    const [x0, z0, x1, z1] = map.bounds, c = (this.plan = document.createElement('canvas')), g = c.getContext('2d')!; c.width = (x1 - x0) * K; c.height = (z1 - z0) * K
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
  }
  private sign(n: Marker['icon'], tone: Tone) {
    const key = n + tone; let i = this.signs.get(key)
    if (!i) { i = new Image(); i.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 28 28" width="56" height="56" style="color:${TONE[tone]}"><g stroke="#0a0e13" stroke-width="3" paint-order="stroke">${ICONS[n]}</g></svg>`)}`; this.signs.set(key, i) }
    return i
  }
  frame(f: Frame, dt: number) {
    const g = this.g, map = this.map; if (!map) return
    this.time += dt; this.far += ((f.sprint > 0.5 || f.burning ? 0.84 : 1) - this.far) * (1 - Math.exp(-dt * 3))
    const k = 8.6 * this.far, [x0, z0] = map.bounds, cx = W / 2, cy = H * 0.6, cos = Math.cos(f.me.yaw), sin = Math.sin(f.me.yaw)
    const put = (x: number, z: number) => { const dx = (x - f.me.x) * k, dz = (z - f.me.z) * k; return [cx + dx * cos - dz * sin, cy + dx * sin + dz * cos] as const }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H)
    g.save(); g.translate(cx, cy); g.rotate(f.me.yaw); g.scale(k / K, k / K); g.translate(-(f.me.x - x0) * K, -(f.me.z - z0) * K); if (this.plan) g.drawImage(this.plan, 0, 0); g.restore()
    for (const z of map.zips ?? []) { const [ax, ay] = put(z.a[0], z.a[2]), [bx, by] = put(z.b[0], z.b[2]); g.strokeStyle = 'rgba(255,225,26,.75)'; g.lineWidth = 2.4; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]) }
    const cone = (x: number, y: number, a: number, colour: string, far: number) => {
      let s = this.cones.get(colour); if (!s) { s = g.createRadialGradient(0, 0, 4, 0, 0, far); s.addColorStop(0, colour); s.addColorStop(1, 'rgba(0,0,0,0)'); this.cones.set(colour, s) }
      g.translate(x, y); g.fillStyle = s; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, far, a - 0.62, a + 0.62); g.fill(); g.translate(-x, -y)
    }
    for (const d of f.dots) if (d.ours && !d.dead) { const [x, y] = put(d.x, d.z); cone(x, y, f.me.yaw - d.yaw - Math.PI / 2, 'rgba(77,184,255,.42)', 74) }
    cone(cx, cy, -Math.PI / 2, 'rgba(244,241,234,.4)', 130)
    // Places, held at the edge when they are farther away.
    for (const m of f.marks) {
      let [x, y] = put(m.at.x, m.at.z); const far = Math.max(Math.abs(x - cx) / (W / 2 - 26), (y < cy ? cy - y : y - cy) / (y < cy ? cy - 26 : H - cy - 26)); if (far > 1) { x = cx + (x - cx) / far; y = cy + (y - cy) / far }
      if (m.letter) { g.font = '800 34px Slam'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = '#0a0e13'; g.strokeText(m.letter, x, y + 1); g.fillStyle = TONE[m.tone]; g.fillText(m.letter, x, y + 1) } else { const i = this.sign(m.icon, m.tone); if (i.complete) g.drawImage(i, x - 21, y - 21, 42, 42) }
    }
    for (const d of f.dots) if (d.ours || d.loud > 0) this.dot(d, ...put(d.x, d.z), f.me.yaw)
    g.fillStyle = '#fff'; g.strokeStyle = '#0a0e13'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy - 15); g.lineTo(cx + 11, cy + 11); g.lineTo(cx, cy + 5); g.lineTo(cx - 11, cy + 11); g.closePath(); g.stroke(); g.fill()
    // Which way is north.
    const a = f.me.yaw, r = 1 / Math.max(Math.abs(Math.sin(a)) / (W / 2 - 15), Math.cos(a) > 0 ? Math.cos(a) / (cy - 15) : -Math.cos(a) / (H - cy - 15)), nx = cx + Math.sin(a) * r, ny = cy - Math.cos(a) * r
    g.font = '800 20px Slam'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeText('N', nx, ny); g.fillStyle = '#ffe11a'; g.fillText('N', nx, ny)
  }
  private dot(d: Dot, x: number, y: number, yaw: number) {
    const g = this.g; if (x < -12 || y < -12 || x > W + 12 || y > H + 12) return
    g.save(); g.translate(x, y); g.strokeStyle = '#0a0e13'; g.lineWidth = 4
    if (d.dead) { if (d.ours) { g.globalAlpha = 0.7; g.lineWidth = 7; const cross = () => { g.beginPath(); g.moveTo(-6, -6); g.lineTo(6, 6); g.moveTo(6, -6); g.lineTo(-6, 6); g.stroke() }; cross(); g.lineWidth = 3; g.strokeStyle = OURS; cross() } }
    else if (d.ours) { g.rotate(yaw - d.yaw); g.fillStyle = OURS; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.stroke(); g.fill() }
    else {
      // Enemies are diamonds, so they never depend on the colour alone. The ring is the noise they made.
      g.globalAlpha = Math.min(1, d.loud * 1.6); g.strokeStyle = THEIRS; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 10 + (1 - d.loud) * 26, 0, 7); g.globalAlpha *= d.loud; g.stroke(); g.globalAlpha = Math.min(1, d.loud * 1.6)
      g.strokeStyle = '#0a0e13'; g.lineWidth = 4; g.fillStyle = THEIRS; g.beginPath(); g.moveTo(0, -11); g.lineTo(9.5, 0); g.lineTo(0, 11); g.lineTo(-9.5, 0); g.closePath(); g.stroke(); g.fill()
      // Higher or lower than we are.
      if (Math.abs(d.up) > 2) { g.fillStyle = '#fff'; g.beginPath(); const s = d.up > 0 ? -1 : 1; g.moveTo(0, 22 * s); g.lineTo(6, 15 * s); g.lineTo(-6, 15 * s); g.fill() }
    }
    g.restore()
  }
}
