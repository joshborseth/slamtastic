/** Writes the bomb of Search and Destroy as `godot/fx/things/bomb.glb`, from the browser game's own recipe (client/gfx/things/bomb.ts).
 *    bun tools/godot/fx_bomb.ts
 *  Every corner has a colour, and in its two uvs how much it is metal, how rough it is, and how much it glows. */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The recipe is tied to the page it is drawn on, of which there is none here: anything asked of it answers with itself.
const any = (): any => new Proxy(function () {} as any, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any()), set: () => true, apply: () => any(), construct: () => any() })
const G = globalThis as any
G.document = any(); G.window ??= G; G.Worker = class { postMessage() {} addEventListener() {} }; G.Path2D = class {}
const { Bomb } = await import('../../client/gfx/things/bomb.ts')

let found: THREE.BufferGeometry | undefined
new Bomb().traverse(o => { const g = (o as THREE.Mesh).geometry; if (g?.attributes.aStuff) found = g })
if (!found) throw new Error('the bomb has no body')
const g = mergeVertices(found, 1e-5), n = g.attributes.position.count, stuff = g.attributes.aStuff.array as Float32Array
const col = new Float32Array(n * 4).fill(1), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), c = g.attributes.color.array as Float32Array
for (let i = 0; i < n; i++) { col.set(c.subarray(i * 3, i * 3 + 3), i * 4); uv.set([stuff[i * 3], stuff[i * 3 + 1]], i * 2); uv1[i * 2] = stuff[i * 3 + 2] }

const bufs: Uint8Array[] = [], views: object[] = [], acc: object[] = []; let at = 0
const put = (a: Float32Array | Uint32Array, size: number, type: number, more: object = {}) => { views.push({ buffer: 0, byteOffset: at, byteLength: a.byteLength }); bufs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); at += a.byteLength; return acc.push({ bufferView: views.length - 1, componentType: type, count: a.length / size, type: size === 1 ? 'SCALAR' : `VEC${size}`, ...more }) - 1 }
g.computeBoundingBox(); const b = g.boundingBox!
const attributes = { POSITION: put(Float32Array.from(g.attributes.position.array), 3, 5126, { min: b.min.toArray(), max: b.max.toArray() }), NORMAL: put(Float32Array.from(g.attributes.normal.array), 3, 5126), COLOR_0: put(col, 4, 5126), TEXCOORD_0: put(uv, 2, 5126), TEXCOORD_1: put(uv1, 2, 5126) }
const indices = put(Uint32Array.from(g.index!.array), 1, 5125)
let js = JSON.stringify({ asset: { version: '2.0', generator: 'tools/godot/fx_bomb.ts' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Bomb', mesh: 0 }], meshes: [{ name: 'Bomb', primitives: [{ attributes, indices }] }], accessors: acc, bufferViews: views, buffers: [{ byteLength: at }] })
js = js.padEnd(Math.ceil(js.length / 4) * 4)
const head = new DataView(new ArrayBuffer(20)), mid = new DataView(new ArrayBuffer(8))
;[0x46546c67, 2, 28 + js.length + at, js.length, 0x4e4f534a].forEach((v, i) => head.setUint32(i * 4, v, true)); [at, 0x004e4942].forEach((v, i) => mid.setUint32(i * 4, v, true))
const out = resolve(import.meta.dir, '../../godot/fx/things/bomb.glb'); writeFileSync(out, Buffer.concat([new Uint8Array(head.buffer), Buffer.from(js), new Uint8Array(mid.buffer), ...bufs]))
console.log(out, n, 'corners,', g.index!.count / 3, 'triangles', b.min.toArray(), b.max.toArray())
process.exit(0)
