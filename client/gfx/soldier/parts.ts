/** The pieces soldiers are put together from: opens the file made by tools/soldiers and joins what somebody wears into one mesh. */
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { file } from '../../file.ts'

export type Part = { corners: number; data: [number, number]; tris: number[]; index: [number, number][]; skin?: number[]; cap?: string; [k: string]: unknown }
export type Head = { parts: Record<string, Part> }
export type Piece = Part & { raw: Uint8Array; place: Float32Array; lists: Uint32Array[] }
export const CORNER = 32, FAR = 3
let head: Head, all: Uint8Array
const open = new Map<string, Piece>()
export const parts = (async () => {
  const [bytes] = await Promise.all([file('/soldiers/parts.bin', Infinity), MeshoptDecoder.ready])
  const n = new DataView(bytes).getUint32(0, true)
  head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))); all = new Uint8Array(bytes, 4 + n)
  return head
})()

/** Whether nobody has worn it yet: opening it is a piece of work of its own. */
export const fresh = (name: string) => !open.has(name)
export function piece(name: string) {
  let p = open.get(name)
  if (p) return p
  const o = head.parts[name], raw = new Uint8Array(o.corners * CORNER), place = new Float32Array(o.corners * 3)
  MeshoptDecoder.decodeVertexBuffer(raw, o.corners, CORNER, all.subarray(o.data[0], o.data[0] + o.data[1]))
  const at = new Int16Array(raw.buffer)
  for (let i = 0; i < o.corners; i++) for (let k = 0; k < 3; k++) place[i * 3 + k] = at[i * 16 + k] / 16000
  const lists = o.index.map(([from, size], l) => { const t = new Uint32Array(o.tris[l] * 3); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(t.buffer), t.length, 4, all.subarray(from, from + size)); return t })
  open.set(name, (p = { ...o, raw, place, lists }))
  return p
}

/** Moves a corner, or says the triangles that touch it are not wanted. */
export type Change = (at: Float32Array, i: number, raw: Uint8Array) => boolean | void
/** One mesh out of many, with three lists of triangles one behind the other: near, far, and very far. In steps: all of it at once is too much for one picture of a match. */
export function* joined(list: readonly { name: string; change?: Change }[]): Generator<void, { shape: THREE.BufferGeometry; ranges: [number, number][] }> {
  const all = list.map(l => ({ ...l, p: piece(l.name) })), corners = all.reduce((n, l) => n + l.p.corners, 0)
  const raw = new Uint8Array(corners * CORNER), place = new Float32Array(corners * 3), gone = new Uint8Array(corners)
  const starts: number[] = [], index = new Uint32Array(all.reduce((n, l) => n + l.p.lists.reduce((m, t) => m + t.length, 0), 0)), ranges: [number, number][] = []
  let at = 0, end = 0
  for (const { p, change } of all) {
    raw.set(p.raw, at * CORNER); place.set(p.place, at * 3); starts.push(at)
    if (change) { yield; for (let i = at; i < at + p.corners; i++) if (change(place, i, raw)) gone[i] = 1 }
    at += p.corners
  }
  for (let l = 0; l < FAR; l++) {
    const from = end; yield
    all.forEach(({ p }, k) => { const t = p.lists[l], s = starts[k]; for (let i = 0; i < t.length; i += 3) { const a = t[i] + s, b = t[i + 1] + s, c = t[i + 2] + s; if (!(gone[a] && gone[b] && gone[c])) { index[end++] = a; index[end++] = b; index[end++] = c } } })
    ranges.push([from, end - from])
  }
  const g = new THREE.BufferGeometry(), rows = new Uint32Array(raw.buffer)
  /** Every kind of number in its own list. In a row of 32 bytes each of them is one word of four, whatever is written in it. */
  const add = (name: string, word: number, as: (b: ArrayBuffer) => THREE.TypedArray, size: number, shared: boolean) => {
    const out = new Uint32Array(corners); for (let i = 0, k = word; i < corners; i++, k += CORNER / 4) out[i] = rows[k]
    g.setAttribute(name, new THREE.BufferAttribute(as(out.buffer), size, shared))
  }
  const i8 = (b: ArrayBuffer) => new Int8Array(b), u8 = (b: ArrayBuffer) => new Uint8Array(b)
  g.setAttribute('position', new THREE.BufferAttribute(place, 3))
  yield; add('normal', 2, i8, 4, true); add('uv', 3, b => new Uint16Array(b), 2, true); add('cuv', 4, b => new Int16Array(b), 2, true)
  yield; add('skinIndex', 5, u8, 4, false); add('skinWeight', 6, u8, 4, true); add('kind', 7, u8, 4, false)
  g.setIndex(new THREE.BufferAttribute(index.slice(0, end), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2)
  return { shape: g, ranges }
}
