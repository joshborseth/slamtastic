/** The large board at the lanes: one's best at everything the Range has, the medal it was worth, what the next one asks for, and how it went over time. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { medalOf, MEDALS, markOf, shown, type Card } from '../../shared/practice/drill.ts'
import { CARDS } from '../../shared/practice/list.ts'
import { BOARD } from '../../shared/practice/yard.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { lit } from '../gfx/materials.ts'
import { bestOf, scoresOf } from '../scores.ts'
import { METALS } from '../ui/medal.ts'

const WIDE = 1536, TALL = 560, ROWS = 4, TOP = 88, ROW = (TALL - TOP - 10) / ROWS, HALF = WIDE / 2
const NAVY = 0x1d3350, STEEL = 0x6b7278
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new THREE.Color(color); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); g.deleteAttribute('uv'); return g }
export class Board {
  readonly ready: Promise<void>; readonly group = new THREE.Group()
  private canvas = document.createElement('canvas'); private picture: THREE.CanvasTexture; private frameOf; private pane; private shown = ''
  constructor() {
    this.canvas.width = WIDE; this.canvas.height = TALL; const t = (this.picture = new THREE.CanvasTexture(this.canvas)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    const { w, h, low, x, z, yaw } = BOARD, mid = low + h / 2, rim = 0.07
    // A frame of steel on two posts, with a hood that keeps the sun off it.
    const parts = [box(w, h, 0.12, 0, mid, -0.07, 0x15191c), box(w + rim * 2, rim, 0.2, 0, low - rim / 2, -0.05, NAVY), box(w + rim * 2, rim, 0.42, 0, low + h + rim / 2, 0.06, NAVY)]
    for (const s of [-1, 1]) parts.push(box(rim, h, 0.2, s * (w / 2 + rim / 2), mid, -0.05, NAVY), box(0.14, low + h, 0.14, s * w * 0.36, (low + h) / 2, -0.2, STEEL), box(0.44, 0.03, 0.44, s * w * 0.36, 0.015, -0.2, STEEL))
    this.frameOf = new THREE.Mesh(mergeGeometries(parts)!, lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }))); this.frameOf.castShadow = this.frameOf.receiveShadow = true
    this.pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, mid, 0.001), lit(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.95, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.1 })))
    this.group.add(this.frameOf, this.pane); this.group.position.set(x, 0, z); this.group.rotation.y = yaw; this.write(0)
    this.ready = Promise.all([document.fonts.load('800 italic 60px Slam'), document.fonts.load('600 38px Slam')]).then(() => { const gun = +this.shown.split(' ')[0]; this.shown = ''; this.write(gun) })
  }
  /** With the numbers of the gun in hand, where they belong to a gun. */
  write(gun: number) {
    const key = `${gun} ${CARDS.map(c => `${scoresOf(c, gun).at(-1)?.at ?? 0}`).join()}`; if (key === this.shown) return; this.shown = key
    const c = this.canvas.getContext('2d')!; c.fillStyle = '#0a0f13'; c.fillRect(0, 0, WIDE, TALL); c.fillStyle = '#ffe11a'; c.fillRect(0, 0, WIDE, 8)
    this.text('YOUR BEST', 36, 66, 'italic 800 56px Slam', '#f4f1ea'); this.text(`WITH THE ${GUN_NAMES[gun]}`.toUpperCase(), WIDE - 36, 64, '600 38px Slam', '#9fb0ba', 'right')
    CARDS.forEach((card, i) => this.row(card, gun, i < ROWS ? 0 : HALF, TOP + (i % ROWS) * ROW)); this.picture.needsUpdate = true
  }
  private text(s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', wide = 700) { const c = this.canvas.getContext('2d')!; c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y, wide) }
  private row(card: Card, gun: number, x: number, y: number) {
    const c = this.canvas.getContext('2d')!, best = bestOf(card, gun), medal = medalOf(card, best, gun), [face, rim] = METALS[medal]
    c.fillStyle = 'rgba(244,241,234,.06)'; c.fillRect(x + 20, y + 4, HALF - 40, ROW - 10)
    c.beginPath(); c.arc(x + 68, y + ROW / 2, 30, 0, 7); c.fillStyle = face; c.fill(); c.lineWidth = 7; c.strokeStyle = rim; c.stroke()
    this.text(card.name.toUpperCase(), x + 116, y + 54, '800 46px Slam', '#f4f1ea', 'left', 300)
    this.text(medal < 4 ? `${MEDALS[medal + 1]} ${shown(card, markOf(card, medal + 1, gun))}` : 'Platinum', x + 116, y + 94, '600 32px Slam', '#9fb0ba', 'left', 300)
    this.text(best === null ? '-' : shown(card, best), x + HALF - 38, y + 76, 'italic 800 66px Slam', best === null ? '#5b666d' : '#ffe11a', 'right', 220); this.line(card, scoresOf(card, gun).slice(-20).map(s => s.x), x + 412, y + 26, 92, ROW - 56)
  }
  /** The last twenty, the better the higher. */
  private line(card: Card, all: number[], x: number, y: number, w: number, h: number) {
    if (all.length < 2) return
    const c = this.canvas.getContext('2d')!, low = Math.min(...all), high = Math.max(...all), up = (v: number) => { const k = (v - low) / (high - low || 1); return y + h * (card.unit === '%' ? 1 - k : k) }
    c.beginPath(); all.forEach((v, i) => c.lineTo(x + (w * i) / (all.length - 1), up(v))); c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#3fd2ff'; c.stroke(); c.beginPath(); c.arc(x + w, up(all.at(-1)!), 8, 0, 7); c.fillStyle = '#f4f1ea'; c.fill()
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.frameOf, this.pane]) { m.geometry.dispose(); m.material.dispose() } this.picture.dispose() }
}
