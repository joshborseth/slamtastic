/** A page to look at soldiers and guns while working on them. Built by `bun tools/build.ts lab`, served at /lab.html. */
import * as THREE from 'three'
import { View } from '../../client/gfx/view.ts'
import { loadWorld } from '../../client/gfx/world.ts'
import { shared } from '../../client/gfx/materials.ts'
import { MAPS } from '../../shared/maps/index.ts'
import { Soldier } from '../../client/gfx/soldier.ts'
import { gun3D } from '../../client/gfx/guns.ts'
import { FOUGHT, NOBODY, OURS, THEIRS, Zone } from '../../client/gfx/things.ts'
import { Glints } from '../../client/gfx/glint.ts'
import { arsenal } from './arsenal.ts'
import { handsLab } from './hands.ts'
import { anyLook, plain } from '../../shared/look.ts'
const q = new URLSearchParams(location.search), view = new View(document.getElementById('view') as HTMLCanvasElement), w = window as any, map = MAPS[(q.get('map') ?? 'range') as 'range']
view.world(await loadWorld(map, view.renderer, view.scene, 4096, () => {}))
view.look.exposure = map.exposure; view.handsOn = false; view.setFov(60)
const men: Soldier[] = []
Object.assign(w, { THREE, view, men, anyLook, plain, gun3D, shot(x: number, y: number, z: number, yaw: number, pitch: number) { view.camera.position.set(x, y, z); view.camera.rotation.set(pitch, yaw, 0, 'YXZ') },
  async add(x: number, z: number, yaw: number, gun: number, seed: number | object, doing: object, frames = 60, kit = 0) {
    const m = new Soldier(typeof seed === 'number' ? (seed < 0 ? plain() : anyLook(seed)) : { ...plain(), ...seed })
    m.root.position.set(x, 0, z); m.root.rotation.y = yaw; Object.assign(m.doing, doing, { gun }); view.scene.add(m.root); men.push(m)
    await m.arm(gun, m.look, kit); await m.wear(m.look); for (let i = 0; i < frames; i++) m.update(1 / 60, view.camera.position)
    m.root.updateMatrixWorld()
  },
  /** The walls of light round the map's ground number `i`, on a flat floor: 0 nobody's, 1 ours, 2 theirs, 3 fought over. */
  zone(i = 0, who = 0) { const z = map.spots.filter(s => s.kind === 2)[i], m = new Zone(z.at, z.size, () => 1.6); for (let k = 0; k < 9; k++) m.tint([NOBODY, OURS, THEIRS, FOUGHT][who], 1); m.alone(); for (const p of men) m.near(p.root.position); view.scene.add(m.mesh); return () => m.mesh.removeFromParent() },
  /** Stars in scopes: `[x, y, z, how strong]` each. */
  glint(...list: number[][]) { const g = new Glints(); view.scene.add(g.mesh); for (const [x, y, z, k] of list) g.add(new THREE.Vector3(x, y, z), k) },
  clear() { for (const m of men.splice(0)) m.root.removeFromParent() } })
w.shot(0, 1.5, 9, 0, 0)
// `bare`: the light of the place without the place, and drawn only when asked. For looking at guns without a graphics card.
if (q.has('bare')) { view.scene.traverse(o => { if (!(o as THREE.Light).isLight) o.layers.set(9) }); view.scene.background = new THREE.Color(0x7d858c) }
if (q.has('guns')) w.arsenal = arsenal(view)
if (q.has('hands')) w.lab = handsLab(view)
let n = 0
const loop = (t: number) => { shared.time.value = t / 1000; w.each?.(t / 1000); if (w.live) for (const m of men) m.update(1 / 60, view.camera.position); if (!q.has('bare') || n < 3) view.draw(t / 1000); if (++n === 3) w.ready = true; requestAnimationFrame(loop) }
requestAnimationFrame(loop)
