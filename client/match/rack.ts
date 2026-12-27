/** What stands on the tables of the range: every gun on its stand, and the box that starts the drill. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Player } from '../../shared/layout.ts'
import { MAINS } from '../../shared/modes.ts'
import type { Game } from '../game.ts'
import { gun3D, GUN_NAMES, type Gun3D } from '../gfx/guns.ts'
import { fitKit, kitted } from '../gfx/kit3d.ts'
import { lit } from '../gfx/materials.ts'
import { kitFor, settings } from '../settings.ts'
import { shown } from '../../shared/practice/drill.ts'
import { cardOf } from '../../shared/practice/list.ts'
import { bestOf, lastDrill } from '../scores.ts'
import type { Alone } from './alone.ts'

/** The tables of the firing line: where their middles are, and how high they stand. */
const TABLES = [-9, 9] as const, TOP = 1.05, DEEP = 1.62, BOX = { x: -0.98, z: 1.62 } as const, GAP = 0.84
const at = new THREE.Vector3()
type Near = { kind: 'gun'; gun: number } | { kind: 'box' }
const DARK = 0x1b1e20, STEEL = 0x565b5f, YELLOW = 0xd9a316, RED = 0xc4200c

const solid = (g: THREE.BufferGeometry, color: number) => { const c = new THREE.Color(color), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => solid(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
export class Rack {
  readonly ready: Promise<void>
  private guns: { gun: Gun3D; id: number; x: number; z: number }[] = []; private parts: THREE.BufferGeometry[] = []; private metal; private screen; private canvas; private picture: THREE.CanvasTexture; private button: THREE.Mesh; private pushed = 0; private shown = ''; private group = new THREE.Group(); private gone = false
  constructor(private g: Game) {
    this.metal = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }))
    const stands: THREE.BufferGeometry[] = []
    const places = MAINS.map((id, i) => ({ id, x: TABLES[i < 4 ? 0 : 1] + ((i % 4) - 1.5) * GAP, z: DEEP }))
    for (const p of places) {
      stands.push(box(0.5, 0.014, 0.16, p.x, TOP + 0.007, p.z, DARK))
      // Two forks hold it, one under the hand guard and one under the stock.
      for (const s of [-0.17, 0.17]) { stands.push(box(0.018, 0.15, 0.03, p.x + s, TOP + 0.085, p.z, STEEL)); for (const d of [-0.03, 0.03]) stands.push(box(0.018, 0.05, 0.008, p.x + s, TOP + 0.175, p.z + d, RED)) }
    }
    // The box: a screen that leans back, a foot, and a button nobody can miss.
    const lean = new THREE.Matrix4().makeRotationX(-0.3).setPosition(BOX.x - 0.12, TOP + 0.29, BOX.z - 0.02)
    const tilted = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => box(w, h, d, x, y, z, c).applyMatrix4(lean)
    stands.push(tilted(0.7, 0.42, 0.05, 0, 0, -0.03, DARK), tilted(0.73, 0.03, 0.075, 0, 0.215, -0.02, STEEL), tilted(0.73, 0.03, 0.075, 0, -0.215, -0.02, STEEL), tilted(0.03, 0.46, 0.075, 0.36, 0, -0.02, STEEL), tilted(0.03, 0.46, 0.075, -0.36, 0, -0.02, STEEL), box(0.5, 0.03, 0.3, BOX.x - 0.12, TOP + 0.015, BOX.z - 0.04, DARK), box(0.08, 0.16, 0.05, BOX.x - 0.12, TOP + 0.09, BOX.z - 0.09, STEEL),
      box(0.2, 0.1, 0.2, BOX.x + 0.42, TOP + 0.05, BOX.z, YELLOW), solid(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24).translate(BOX.x + 0.42, TOP + 0.11, BOX.z), DARK))
    const all = mergeGeometries(stands)!; this.parts.push(all); const base = new THREE.Mesh(all, this.metal); base.castShadow = base.receiveShadow = true
    const cap = solid(mergeGeometries([new THREE.CylinderGeometry(0.058, 0.062, 0.035, 28).toNonIndexed(), new THREE.SphereGeometry(0.058, 24, 6, 0, 6.3, 0, 1.2).scale(1, 0.28, 1).translate(0, 0.012, 0).toNonIndexed()])!, RED); this.parts.push(cap)
    this.button = new THREE.Mesh(cap, this.metal); this.button.position.set(BOX.x + 0.42, TOP + 0.14, BOX.z); this.button.castShadow = true
    this.canvas = document.createElement('canvas'); this.canvas.width = 640; this.canvas.height = 384; this.picture = new THREE.CanvasTexture(this.canvas); this.picture.colorSpace = THREE.SRGBColorSpace; this.picture.anisotropy = 8
    const pane = new THREE.PlaneGeometry(0.67, 0.402); this.parts.push(pane); this.screen = new THREE.Mesh(pane, lit(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.25, emissive: 0xffffff, emissiveMap: this.picture, emissiveIntensity: 0.9 })))
    this.screen.applyMatrix4(lean); this.screen.translateZ(0.0)
    this.group.add(base, this.button, this.screen); g.group.add(this.group); this.write()
    this.ready = Promise.all([...places.map(async p => {
      const gun = await gun3D(p.id, { gun: settings.look.gun, gunCamo: settings.camos[p.id] ?? 0 })
      if (this.gone) { gun.dispose(); return }
      gun.root.rotation.y = -Math.PI / 2
      // Each hangs in the forks by the middle of its body.
      const b = new THREE.Box3().setFromObject(gun.root), mid = (b.min.x + b.max.x) / 2; gun.root.position.set(p.x - mid, TOP + 0.2, p.z); await fitKit(gun, kitFor(p.id)); if (this.gone) { gun.dispose(); return } this.group.add(gun.root); this.guns.push({ gun, ...p })
    }), Promise.all([document.fonts.load('800 italic 60px Slam'), document.fonts.load('600 38px Slam')]).then(() => { if (!this.gone) { this.shown = ''; this.write() } })]).then(() => {})
  }
  /** The stand of the gun in our hands is empty. */
  take(id: number) { this.pushed = 0; for (const s of this.guns) s.gun.root.visible = s.id !== id }
  /** What we look at from close by. */
  near(eye: THREE.Vector3, way: THREE.Vector3): Near | null {
    if (Math.abs(eye.z - DEEP) > 2.1) return null
    let best: Near | null = null, most = 0.9
    const look = (x: number, y: number, what: Near) => { at.set(x, y, DEEP).sub(eye); const far = at.length(); if (far > 2.3) return; const k = at.dot(way) / far; if (k > most) { most = k; best = what } }
    look(BOX.x - 0.12, TOP + 0.25, { kind: 'box' }); look(BOX.x + 0.42, TOP + 0.1, { kind: 'box' })
    for (const s of this.guns) if (s.gun.root.visible) look(s.x, TOP + 0.2, { kind: 'gun', gun: s.id })
    return best
  }
  private run: Alone['run'] = null
  frame(dt: number, run: Alone['run']) {
    if (!!run !== !!this.run) this.pushed = 1; this.run = run; this.pushed = Math.max(0, this.pushed - dt * 4); this.button.position.y = TOP + 0.14 - Math.sin(Math.min(1, this.pushed) * Math.PI) * 0.018
    const id = this.g.self.gun; for (const s of this.guns) { s.gun.root.visible = s.id !== id && s.id !== this.g.self.u[Player.main]; if (kitted(s.gun) !== kitFor(s.id)) void fitKit(s.gun, kitFor(s.id)) }
    this.write()
  }
  /** The screen: which drill it starts, and what there is to beat. */
  write() {
    const run = this.run, id = this.g.self?.gun ?? 0, card = run?.card ?? cardOf(lastDrill())!, best = bestOf(card, id), done = run ? Math.floor(run.drill.done) : 0, many = run?.drill.many ?? 1, key = `${!!run}${done}${id}${best}${card.id}`; if (key === this.shown) return; this.shown = key
    const c = this.canvas.getContext('2d')!, text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', wide = 600) => { c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y, wide) }
    c.fillStyle = '#0b1013'; c.fillRect(0, 0, 640, 384); c.fillStyle = '#ffe11a'; c.fillRect(0, 0, 640, 10); c.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 14; y < 384; y += 8) c.fillRect(0, y, 640, 2)
    text(card.name.toUpperCase(), 34, 104, 'italic 800 84px Slam', '#f4f1ea', 'left', 570)
    if (run) { text(`${done}`, 34, 290, 'italic 800 170px Slam', '#ffe11a'); text(`OF ${many}`, 606, 286, 'italic 800 84px Slam', '#9fb0ba', 'right') } else {
      text(best !== null ? 'BEST' : 'NO RESULT YET', 34, 176, '600 36px Slam', '#9fb0ba'); if (card.guns) text(GUN_NAMES[id].toUpperCase(), 606, 176, '600 36px Slam', '#9fb0ba', 'right')
      text(best !== null ? shown(card, best) : 'PRESS TO GO', 34, best !== null ? 300 : 278, `italic 800 ${best !== null ? 130 : 92}px Slam`, best !== null ? '#ffe11a' : '#f4f1ea', 'left', 570)
    }
    c.fillStyle = 'rgba(244,241,234,.16)'; c.fillRect(34, 338, 572, 14); if (run) { c.fillStyle = '#ffe11a'; c.fillRect(34, 338, 572 * Math.min(1, run.drill.done / many), 14) }
    this.picture.needsUpdate = true
  }
  dispose() { this.gone = true; this.group.removeFromParent(); for (const s of this.guns) s.gun.dispose(); for (const p of this.parts) p.dispose(); this.metal.dispose(); this.picture.dispose(); (this.screen.material as THREE.Material).dispose() }
}
