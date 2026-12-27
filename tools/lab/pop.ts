/** How well a soldier stands out from what is behind them: /place.html?map=drydock&pop, then `await pop()`.
 *  Finds places by itself: from a spot of the map, 5, 15, 30 and 50 metres away, half of them in the sun and half in the shade, always the same ones. */
import * as THREE from 'three'
import { Core } from '../../shared/core.ts'
import { plain, type Look } from '../../shared/look.ts'
import type { GameMap } from '../../shared/map.ts'
import { Soldier } from '../../client/gfx/soldier.ts'
import type { View } from '../../client/gfx/view.ts'
import { Rules } from '../../client/match/rules.ts'

const V = THREE.Vector3, FAR = [5, 15, 30, 50], EACH = 4
/** What is hardest to see, and what players wear most. */
const WORN: Partial<Look>[] = [
  { cloth: '#4d5a3c', vest: '#4d5a3c', gear: '#5b5f45', camo: 1, head: 3, kit: 1 }, { cloth: '#8a7a57', vest: '#8a7a57', gear: '#8a7a57', camo: 3, head: 7, kit: 3, mask: 3 }, { cloth: '#3b4149', vest: '#3b4149', gear: '#22262a', camo: 2, head: 1, kit: 2, mask: 1 },
  { cloth: '#a59d8a', vest: '#a59d8a', gear: '#8a7a57', camo: 6, head: 5, kit: 0 }, { cloth: '#6b3a2e', vest: '#6b3a2e', gear: '#22262a', camo: 7, head: 8, kit: 1 }, { cloth: '#2f4d5f', vest: '#2f4d5f', gear: '#3b4149', camo: 5, head: 2, kit: 2, mask: 2 },
]
type Place = { far: number; sun: boolean; eye: number[]; at: number[]; yaw: number }
type Lab = [number, number, number]
const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, LIN = Array.from({ length: 256 }, (_, i) => lin(i))
const lab = (d: Uint8ClampedArray, i: number): Lab => {
  const r = LIN[d[i]], g = LIN[d[i + 1]], b = LIN[d[i + 2]], l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]
}
const apart = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100

/** The places of a map: where the eye is, and where somebody stands in full view of it. */
export function places(rules: Rules, map: GameMap) {
  const none = new V(), sun = new V(...map.sun).normalize(), cast = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), l = d.length(); return rules.cast(a, d.divideScalar(l), l, none) >= l }
  let seed = 7; const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647, out: Place[] = [], left = new Map(FAR.flatMap(f => [[`${f}true`, EACH / 2], [`${f}false`, EACH / 2]])), eye = new V(), at = new V()
  for (let tries = 0; tries < 60000 && [...left.values()].some(Boolean); tries++) {
    const s = map.spots[Math.floor(dice() * map.spots.length)], far = FAR[tries % 4], a = dice() * 6.283
    eye.set(s.at[0] + (dice() - 0.5) * 6, s.at[1] + 1.65, s.at[2] + (dice() - 0.5) * 6)
    if (rules.cast(eye, new V(0, -1, 0), 2.4, none) > 2.4 || rules.cast(eye, new V(Math.sin(a), 0, Math.cos(a)), 1.5, none) < 1.5) continue
    at.set(eye.x + Math.sin(a) * far, eye.y + 2, eye.z + Math.cos(a) * far)
    const [x0, z0, x1, z1] = map.bounds; if (at.x < x0 || at.x > x1 || at.z < z0 || at.z > z1) continue
    const drop = rules.cast(at, new V(0, -1, 0), 9, none); if (drop > 9 || drop < 1.9) continue
    at.y -= drop; if (map.water !== undefined && at.y < map.water + 0.05) continue
    const spots = [[0, 1.7], [0, 0.4], [0.3, 1.2], [-0.3, 1.2]].map(([x, y]) => new V(at.x + Math.cos(a) * x, at.y + y, at.z - Math.sin(a) * x)); if (!spots.every(p => cast(eye, p))) continue
    const chest = at.clone().setY(at.y + 1.3), lit = cast(chest, chest.clone().addScaledVector(sun, 60)), key = `${far}${lit}`; if (!left.get(key) || out.some(p => Math.hypot(p.at[0] - at.x, p.at[2] - at.z) < 4)) continue
    left.set(key, left.get(key)! - 1); out.push({ far, sun: lit, eye: eye.toArray(), at: at.toArray(), yaw: a + [0, 0.6, -0.5, 2.6][out.length % 4] })
  }
  return out.sort((a, b) => a.far - b.far || +a.sun - +b.sun)
}
export async function popping(view: View, map: GameMap) {
  const rules = new Rules(await Core.load(await (await fetch('/slam.wasm')).arrayBuffer()), map)
  const W = view.renderer.domElement.width, H = view.renderer.domElement.height, page = new OffscreenCanvas(W, H), g = page.getContext('2d', { willReadFrequently: true })!, flat = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), white = new THREE.MeshBasicMaterial({ color: new THREE.Color(200, 0, 200), fog: false, toneMapped: false })
  const men: Soldier[] = []
  const shoot = (x: number, y: number, w: number, h: number) => { for (let i = 0; i < 3; i++) { view.cut = true; view.draw(5) } g.drawImage(view.renderer.domElement, 0, 0); return g.getImageData(x, y, w, h) }
  /** One soldier on every place, as foe and as friend. `zoom` is a sight's. Answers a list of numbers and one sheet of cut-outs: foe, friend. */
  return async (cell = 220, cols = 8, zoom = 1, only: number[] = []) => {
    view.setFov(90, zoom)
    while (men.length < WORN.length) { const m = new Soldier({ ...plain(), face: men.length, ...WORN[men.length] }); men.push(m); await m.arm(men.length % 7); await m.wear(m.look) }
    const all = places(rules, map).map((p, i) => ({ ...p, i })).filter(p => !only.length || only.includes(p.i)), sheet = new OffscreenCanvas(cell * cols, cell * 2 * Math.ceil(all.length / cols)), s = sheet.getContext('2d')!, rows = []; s.font = '13px sans-serif'
    for (const [n, p] of all.entries()) {
      const m = men[p.i % men.length], cam = view.camera; cam.position.fromArray(p.eye); cam.lookAt(p.at[0], p.at[1] + 1.1, p.at[2]); cam.updateMatrixWorld(true)
      m.root.position.fromArray(p.at); m.root.rotation.y = p.yaw; for (let i = 0; i < 40; i++) m.update(1 / 60, cam.position); m.root.updateMatrixWorld(true)
      const size = Math.max(cell, Math.min(H, (2.6 / (2 * p.far * Math.tan((cam.fov * Math.PI) / 360))) * H)) | 0, x = Math.max(0, (W - size) >> 1), y = Math.max(0, (H - size) >> 1), bare = shoot(x, y, size, size)
      view.scene.add(m.root)
      const kept: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []; m.root.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh) { kept.push([q, q.material]); q.material = white } })
      const r = view.renderer, px = new Float32Array(size * size * 4); r.setRenderTarget(flat); r.clear(); r.render(view.scene, cam); r.readRenderTargetPixels(flat, x, H - y - size, size, size, px); r.setRenderTarget(null); for (const [q, own] of kept) q.material = own
      const on = new Uint8Array(size * size); let many = 0; for (let v = 0; v < size; v++) for (let u = 0; u < size; u++) if (px[((size - 1 - v) * size + u) * 4] > 60) { on[v * size + u] = 1; many++ }
      const pics = [1, 0].map(side => { m.join(side); return shoot(x, y, size, size) }); m.root.removeFromParent()
      const row = { n: p.i, far: p.far, sun: p.sun, look: p.i % men.length, many, ...measure(on, size, bare, pics) }; rows.push(row)
      for (const k of [0, 1]) {
        const c = new OffscreenCanvas(size, size); c.getContext('2d')!.putImageData(pics[k], 0, 0); const X = (n % cols) * cell, Y = Math.floor(n / cols) * cell * 2 + k * cell
        s.drawImage(c, X, Y, cell - 2, cell - 2); s.fillStyle = '#000a'; s.fillRect(X, Y, 112, 16); s.fillStyle = '#fff'; s.fillText(k ? `apart ${row.sides.toFixed(0)}` : `${p.i}: ${p.far} m ${p.sun ? 'sun' : 'shade'} ${row.pop.toFixed(0)}`, X + 3, Y + 12)
      }
    }
    const blob = await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), url = await new Promise<string>(ok => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(blob) })
    return { rows, url }
  }
}
/** `pop`: how far the soldier's colour is from what lies behind and around them. `rim`: the same along the outline, spot by spot, the weakest third of it. `light`: only light and dark. `sides`: friend from foe. All in hundredths of OKLab, where 2 is just seen. */
function measure(on: Uint8Array, size: number, bare: ImageData, [foe, friend]: ImageData[]) {
  const mean = (d: ImageData, keep: (i: number) => boolean) => { const t: Lab = [0, 0, 0]; let n = 0; for (let i = 0; i < on.length; i++) if (keep(i)) { const c = lab(d.data, i * 4); t[0] += c[0]; t[1] += c[1]; t[2] += c[2]; n++ } return t.map(v => v / Math.max(1, n)) as Lab }
  // A ring as wide as an eighth of the soldier.
  let top = size, low = 0; for (let i = 0; i < on.length; i++) if (on[i]) { const y = Math.floor(i / size); top = Math.min(top, y); low = Math.max(low, y) }
  const wide = Math.max(3, Math.round((low - top) / 8)), ring = new Uint8Array(on)
  for (let k = 0; k < wide; k++) { const was = ring.slice(); for (let i = size; i < on.length - size; i++) if (!was[i] && (was[i - 1] || was[i + 1] || was[i - size] || was[i + size])) ring[i] = 1 }
  const me = mean(foe, i => !!on[i]), back = mean(bare, i => !!ring[i]), pal = mean(friend, i => !!on[i]), edge: number[] = [], reach = Math.max(1, Math.round((low - top) / 60))
  for (let y = reach + 1; y < size - reach - 1; y++) for (let x = reach + 1; x < size - reach - 1; x++) {
    const i = y * size + x; if (!on[i]) continue
    for (const d of [1, -1, size, -size]) if (!on[i + d]) { const inside = i - d * (reach - 1), out = i + d * (reach + 1); if (on[inside] && !on[out]) edge.push(apart(lab(foe.data, inside * 4), lab(foe.data, out * 4))) }
  }
  edge.sort((a, b) => a - b); const weak = edge.slice(0, Math.max(1, Math.floor(edge.length / 3)))
  return { pop: apart(me, back), light: (me[0] - back[0]) * 100, rim: weak.reduce((a, b) => a + b, 0) / weak.length, sides: apart(me, pal) }
}
