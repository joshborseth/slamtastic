/** The guns on their own: `/lab.html?guns`. Each stands close to the eye, as in the hand or turned to show a side. */
import * as THREE from 'three'
import type { View } from '../../client/gfx/view.ts'
import { gun3D, knife3D, type Gun3D, type PartName } from '../../client/gfx/guns.ts'
import { LENS } from '../../client/gfx/hands.ts'
import { fitKit } from '../../client/gfx/kit3d.ts'
import { equipment, type Kind } from '../../client/gfx/things.ts'

type Pose = 'hip' | 'aim' | 'left' | 'right' | 'top' | 'front' | 'back' | 'under'
const TURN: Record<Exclude<Pose, 'hip' | 'aim'>, [number, number]> = { left: [Math.PI / 2, 0], right: [-Math.PI / 2, 0], top: [Math.PI / 2, 1.2], front: [2.6, 0.25], back: [0.6, 0.3], under: [Math.PI / 2, -1.1] }
const HIP = [0.112, -0.162, -0.3], SIZE = [0.95, 0.75, 1.3, 1.2, 0.32, 0.95, 1.15, 0.9, 0.85, 0.45, 0.24]

const GEAR: Kind[] = ['frag', 'semtex', 'stun', 'smoke', 'stim']

export function arsenal(view: View) {
  const hold = new THREE.Group()
  view.scene.add(hold); view.handsOn = true
  let gun: Gun3D | null = null
  /** id 9 is the knife, from 10 on comes what is thrown. `far` pulls the camera back, `x` and `y` move the gun on the screen. */
  async function show(id: number, pose: Pose, camo = 0, color = '#3b4149', o: { far?: number; x?: number; y?: number; set?: [PartName, number][]; detail?: number; spin?: [number, number]; kit?: number } = {}) {
    view.handsOn = true; const look = { gun: color, gunCamo: camo }, nade = id > 9 ? equipment(GEAR[id - 10], 1) : null; await nade?.ready
    const got = nade ? { root: nade } : id === 9 ? await knife3D(look, 1) : await gun3D(id, look, 1, o.detail ?? 0)
    gun = id > 8 ? null : (got as Gun3D); if (gun) await fitKit(gun, o.kit ?? 0, 1)
    hold.clear(); hold.add(got.root); got.root.position.set(0, 0, 0); got.root.rotation.set(0, 0, 0)
    for (const [p, k] of o.set ?? []) gun?.set(p, k)
    const c = view.camera
    c.updateMatrixWorld(); hold.position.copy(c.position); hold.quaternion.copy(c.quaternion)
    if (pose === 'hip') { got.root.position.set(HIP[0], HIP[1], HIP[2] + (o.far ?? 0)); got.root.rotation.z = -0.05 }
    else if (pose === 'aim' && gun) got.root.position.set(-gun.at.eye.x, -gun.at.eye.y, -(o.far ?? 0.2) - gun.at.eye.z)
    else {
      const [y, x] = o.spin ?? TURN[pose as 'left'], box = new THREE.Box3().setFromObject(got.root), mid = box.getCenter(new THREE.Vector3()).sub(hold.position).applyQuaternion(hold.quaternion.clone().invert())
      const turn = new THREE.Euler(x, 0, 0).clone(), q = new THREE.Quaternion().setFromEuler(turn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y))
      got.root.quaternion.copy(q); got.root.position.copy(mid.applyQuaternion(q).negate()).add(new THREE.Vector3(o.x ?? 0, o.y ?? 0, -(o.far ?? SIZE[id] ?? 0.24)))
    }
    hold.updateMatrixWorld(true)
    return `${got.root.children.length} parts, ${count(got.root)} triangles`
  }
  /** Many at once, each from its left: `[id, camo, colour]` in rows of `cols`. `wide` is the width of one place in metres, `far` the distance. */
  async function wall(list: [number, number, string?, number?][], cols: number, far: number, wide: number, tall: number, o: { detail?: number; turn?: number } = {}) {
    hold.clear(); gun = null
    const c = view.camera; c.updateMatrixWorld(); hold.position.copy(c.position); hold.quaternion.copy(c.quaternion)
    const got = await Promise.all(list.map(async ([id, camo, color, kit]) => { const g = await gun3D(id, { gun: color ?? '#3b4149', gunCamo: camo }, 1, o.detail ?? 0); await fitKit(g, kit ?? 0, 1); return g }))
    got.forEach((g, i) => {
      const mid = new THREE.Box3().setFromObject(g.root).getCenter(new THREE.Vector3()), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.turn ?? Math.PI / 2), rows = Math.ceil(list.length / cols)
      g.root.quaternion.copy(q); g.root.position.copy(mid.applyQuaternion(q).negate()).add(new THREE.Vector3(((i % cols) - (cols - 1) / 2) * wide, ((rows - 1) / 2 - Math.floor(i / cols)) * tall, -far)); hold.add(g.root)
    })
    hold.updateMatrixWorld(true)
  }
  /** A page of guns, each drawn on its own: `{ id, pose, kit, camo, label }` and what else `show` takes. */
  type Cell = { id: number; pose: Pose; camo?: number; color?: string; label?: string; zoom?: number } & NonNullable<Parameters<typeof show>[4]>
  async function sheet(cells: Cell[], cols: number, ratio = 9 / 16, wide = innerWidth, tall = innerHeight) {
    const page = document.querySelector<HTMLCanvasElement>('#sheet') ?? document.createElement('canvas'), pen = page.getContext('2d')!, w = Math.floor(wide / cols), h = Math.floor(w * ratio), c = view.renderer.domElement
    page.id = 'sheet'; page.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; page.width = wide; page.height = tall; document.body.append(page)
    for (const [i, o] of cells.entries()) {
      await show(o.id, o.pose, o.camo, o.color ?? '#5b6470', o); view.near.fov = LENS[o.pose === 'aim' ? 1 : 0]; view.near.updateProjectionMatrix(); view.draw(i)
      const k = o.zoom ?? 1, sw = c.width / k, sh = Math.min(c.height / k, sw * ratio), x = (i % cols) * w, y = Math.floor(i / cols) * h; pen.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, x, y, w, h)
      pen.fillStyle = '#fff'; pen.font = '11px monospace'; pen.fillText(o.label ?? `${o.id} ${o.pose} ${(o.kit ?? 0).toString(16)}`, x + 5, y + 12)
    }
  }
  return { show, wall, sheet, hold, get gun() { return gun } }
}
function count(o: THREE.Object3D) { let n = 0; o.traverse(x => { const g = (x as THREE.Mesh).geometry; if (g) n += (g.index?.count ?? g.attributes.position.count) / 3 }); return n }
