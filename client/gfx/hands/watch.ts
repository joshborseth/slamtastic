/** The computer on the left wrist: a small live screen with what a soldier wants to know. Drawn again only when something on it changes. */
import * as THREE from 'three'

/** `ammo` is -1 when nobody told us. */
export type Readout = { ammo: number; mag: number; hp: number; clock: number; yaw: number }
const W = 148, H = 204, INK = '#ffb454', DIM = '#6b4a22', COLD = '#7fe3ff', HOT = '#ff4a32'
export class Watch {
  private canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }); private pen = this.canvas.getContext('2d')!
  readonly texture = new THREE.CanvasTexture(this.canvas); private key = ''; private wait = 0
  constructor() { this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.flipY = false; this.texture.anisotropy = 4; this.draw({ ammo: 0, mag: 0, hp: 100, clock: 0, yaw: 0 }) }
  show(dt: number, r: Readout) {
    this.wait -= dt; if (this.wait > 0) return
    const key = `${r.ammo} ${Math.ceil(r.hp)} ${Math.floor(r.clock)} ${Math.round(r.yaw * 12)}`; if (key === this.key) return
    this.key = key; this.wait = 0.08; this.draw(r)
  }
  private draw(r: Readout) {
    const g = this.pen, text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') => { g.font = `700 ${size}px "Barlow Condensed", sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y) }
    g.fillStyle = '#030405'; g.fillRect(0, 0, W, H)
    text(`${Math.floor(r.clock / 60)}:${String(Math.floor(r.clock % 60)).padStart(2, '0')}`, 12, 30, 26, COLD); g.fillStyle = COLD; for (let i = 0; i < 4; i++) g.fillRect(108 + i * 8, 26 - i * 5, 5, 4 + i * 5)
    // Which way we look: ticks that slide by.
    g.fillStyle = DIM; for (let i = -6; i <= 6; i++) { const a = r.yaw * 6 + i, x = W / 2 + (i + Math.round(r.yaw * 6) - r.yaw * 6) * 12; if (x > 10 && x < W - 10) g.fillRect(x - 1, 42, 2, Math.round(a) % 3 ? 6 : 11) }
    g.fillStyle = INK; g.beginPath(); g.moveTo(W / 2, 54); g.lineTo(W / 2 - 5, 61); g.lineTo(W / 2 + 5, 61); g.fill()
    text(r.ammo < 0 ? '--' : String(r.ammo), W / 2, 134, 82, r.ammo >= 0 && r.ammo <= r.mag * 0.2 ? HOT : INK, 'center'); const n = 16, on = r.mag ? Math.ceil((r.ammo / r.mag) * n) : 0
    for (let i = 0; i < n; i++) { g.fillStyle = i < on ? INK : DIM; g.fillRect(12 + i * 7.85, 146, 5, 10) }
    // The heart.
    const low = r.hp < 38; g.strokeStyle = low ? HOT : COLD; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(12, 182)
    for (const [x, y] of [[34, 182], [40, 172], [47, 194], [54, 164], [61, 188], [66, 182], [88, 182]]) g.lineTo(x, y)
    g.stroke(); text(String(Math.max(0, Math.ceil(r.hp))), 136, 191, 28, low ? HOT : COLD, 'right')
    this.texture.needsUpdate = true
  }
  dispose() { this.texture.dispose() }
}
