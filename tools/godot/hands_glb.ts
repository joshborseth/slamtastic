/** Writes small glb files: nodes with meshes from three.js shapes, and one skin if there is any. Everything in plain floats, as Godot wants it. */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { writeFileSync } from 'node:fs'

export type Node = { name: string; up?: number; at?: number[]; turn?: number[]; shape?: THREE.BufferGeometry; skinned?: boolean }
export type Skin = { joints: number[]; inverse: number[] }
/** What a corner has, by three's names: how the file calls it, and how many numbers. */
const KINDS: Record<string, [string, number]> = { position: ['POSITION', 3], normal: ['NORMAL', 3], tangent: ['TANGENT', 4], uv: ['TEXCOORD_0', 2], uv1: ['TEXCOORD_1', 2], color: ['COLOR_0', 4], skinIndex: ['JOINTS_0', 4], skinWeight: ['WEIGHTS_0', 4] }

/** A shape without triangles that are only a point, and without corners nobody uses. */
export function tidied(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.index) g = mergeVertices(g, 1e-6)
  const n = g.attributes.position.count, ix = g.index ? [...(g.index.array as Uint32Array)] : Array.from({ length: n }, (_, i) => i), to = new Int32Array(n).fill(-1), from: number[] = [], out: number[] = []
  for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]]; if (a === b || b === c || a === c) continue; for (const i of [a, b, c]) { if (to[i] < 0) to[i] = from.push(i) - 1; out.push(to[i]) } }
  const h = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    const size = a.itemSize, d = new Float32Array(from.length * size), b = a as THREE.BufferAttribute
    from.forEach((i, j) => { for (let k = 0; k < size; k++) d[j * size + k] = b.getComponent(i, k) })
    h.setAttribute(name, new THREE.BufferAttribute(d, size))
  }
  return h.setIndex(out)
}
export function glb(path: string, nodes: Node[], skin?: Skin) {
  const bufs: Uint8Array[] = [], views: object[] = [], acc: object[] = [], meshes: object[] = []; let at = 0
  const put = (a: Float32Array | Uint16Array | Uint32Array, size: number, type: number, target?: number, ends = false) => {
    views.push({ buffer: 0, byteOffset: at, byteLength: a.byteLength, ...(target ? { target } : {}) }); const pad = (4 - (a.byteLength % 4)) % 4; bufs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), new Uint8Array(pad)); at += a.byteLength + pad
    const c: Record<string, unknown> = { bufferView: views.length - 1, componentType: type, count: a.length / size, type: size === 16 ? 'MAT4' : size === 1 ? 'SCALAR' : `VEC${size}` }
    if (ends) { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; a.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v) }); c.min = lo; c.max = hi }
    return acc.push(c) - 1
  }
  const list = nodes.map(n => {
    const o: Record<string, unknown> = { name: n.name }; if (n.at) o.translation = n.at; if (n.turn) o.rotation = n.turn
    const kids = nodes.flatMap((k, i) => (k.up !== undefined && nodes[k.up] === n ? [i] : [])); if (kids.length) o.children = kids
    if (!n.shape) return o
    const g = tidied(n.shape), attributes: Record<string, number> = {}
    for (const [name, [called, size]] of Object.entries(KINDS)) {
      const a = g.attributes[name] as THREE.BufferAttribute | undefined; if (!a) continue
      let d = a.array as Float32Array; if (a.itemSize !== size) { d = new Float32Array(a.count * size).fill(1); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) d[i * size + k] = a.getComponent(i, k) }
      if (name === 'normal') for (let i = 0; i < d.length; i += 3) { const l = Math.hypot(d[i], d[i + 1], d[i + 2]) || 1; d[i] /= l; d[i + 1] /= l; d[i + 2] /= l }
      attributes[called] = name === 'skinIndex' ? put(Uint16Array.from(d), 4, 5123, 34962) : put(d, size, 5126, 34962, name === 'position')
    }
    o.mesh = meshes.push({ name: n.name, primitives: [{ attributes, indices: put(Uint32Array.from(g.index!.array), 1, 5125, 34963) }] }) - 1
    if (n.skinned) o.skin = 0
    return o
  })
  const skins = skin ? [{ joints: skin.joints, inverseBindMatrices: put(Float32Array.from(skin.inverse), 16, 5126) }] : undefined
  const js = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0', generator: 'tools/godot/hands.ts' }, scene: 0, scenes: [{ nodes: nodes.flatMap((n, i) => (n.up === undefined ? [i] : [])) }], nodes: list, meshes, ...(skins ? { skins } : {}), accessors: acc, bufferViews: views, buffers: [{ byteLength: at }] })), gap = (4 - (js.length % 4)) % 4, size = js.length + gap
  const out = new Uint8Array(28 + size + at), v = new DataView(out.buffer); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.length, true); v.setUint32(12, size, true); v.setUint32(16, 0x4e4f534a, true)
  out.set(js, 20); out.fill(32, 20 + js.length, 20 + size); v.setUint32(20 + size, at, true); v.setUint32(24 + size, 0x004e4942, true); let o = 28 + size; for (const b of bufs) { out.set(b, o); o += b.length }
  writeFileSync(path, out); return out.length
}
