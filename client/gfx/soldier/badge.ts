/** What is sewn on: the player's patch, their side's emblem, and a strip with their tag. */
import * as THREE from 'three'
import type { Look } from '../../../shared/look.ts'
import { sides } from '../../settings.ts'
import { EMBLEMS, paint, patchId } from '../../ui/emblems.ts'

const W = 512, H = 256
export class Badge {
  readonly texture: THREE.CanvasTexture
  private g: CanvasRenderingContext2D; private key = ''
  constructor() {
    const c = document.createElement('canvas'); c.width = W; c.height = H
    this.g = c.getContext('2d')!; this.texture = new THREE.CanvasTexture(c)
    this.texture.flipY = false; this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4
  }
  /** `ours` is the blue side. Where each picture goes is known to tools/soldiers/kits.py as well. */
  draw(look: Look, ours: boolean) {
    const hue = sides()[ours ? 0 : 1], key = `${look.patch} ${look.tag} ${ours} ${hue} ${look.gear}`
    if (key === this.key) return
    this.key = key
    const g = this.g, id = patchId(look.patch), [a] = EMBLEMS[id].colours, side = ours ? 'vanguard' : 'redline'
    const field = (x: number, y: number, w: number, h: number, ground: string, edge: string, line: number) => {
      g.fillStyle = edge; g.fillRect(x, y, w, h); g.fillStyle = ground; g.fillRect(x + line, y + line, w - line * 2, h - line * 2)
      // Stitches along the hem.
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath()
      for (let i = 0; i < w + h; i += 5) { g.moveTo(x + i, y); g.lineTo(x + i - line, y + line); g.moveTo(x + i - h, y + h); g.lineTo(x + i - h - line, y + h - line) }
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.stroke(); g.restore()
    }
    field(0, 0, 256, 256, '#14171b', a, 12); paint(g, id, 26, 26, 204)
    field(256, 0, 192, 192, ours ? '#081a33' : '#2b0a05', hue, 9); paint(g, side, 278, 22, 148)
    field(256, 192, 256, 64, '#15181c', '#3a3f45', 4)
    const text = (look.tag || EMBLEMS[side].name).toUpperCase()
    g.fillStyle = ours ? '#bfe0ff' : '#ffd0bd'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${look.tag ? 46 : 38}px Slam, "Arial Narrow", sans-serif`; g.fillText(text, 384, 226, 232)
    this.texture.needsUpdate = true
  }
}
