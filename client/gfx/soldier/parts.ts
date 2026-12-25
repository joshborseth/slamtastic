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
/** One mesh out of many, with three lists of triangles one behind the other: near, far, and very far. */
export function joined(list: readonly { name: string; change?: Change }[]) {
  const all = list.map(l => ({ ...l, p: piece(l.name) })), corners = all.reduce((n, l) => n + l.p.corners, 0)
  const raw = new Uint8Array(corners * CORNER), place = new Float32Array(corners * 3), gone = new Uint8Array(corners)
  const starts: number[] = [], index: number[] = [], ranges: [number, number][] = []
  let at = 0
  for (const { p, change } of all) {
    raw.set(p.raw, at * CORNER); place.set(p.place, at * 3); starts.push(at)
    if (change) for (let i = at; i < at + p.corners; i++) if (change(place, i, raw)) gone[i] = 1
    at += p.corners
  }
  for (let l = 0; l < FAR; l++) {
    const from = index.length
    all.forEach(({ p }, k) => { const t = p.lists[l], s = starts[k]; for (let i = 0; i < t.length; i += 3) { const a = t[i] + s, b = t[i + 1] + s, c = t[i + 2] + s; if (!(gone[a] && gone[b] && gone[c])) index.push(a, b, c) } })
    ranges.push([from, index.length - from])
  }
  const g = new THREE.BufferGeometry(), i8 = new Int8Array(raw.buffer), u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer)
  /** Every kind of number in its own list, taken out of the rows of 32 bytes. */
  const add = (name: string, out: Int8Array | Uint8Array | Uint16Array | Int16Array, from: typeof out, size: number, first: number, shared: boolean) => {
    const row = from.length / corners
    for (let i = 0; i < corners; i++) for (let k = 0; k < size; k++) out[i * size + k] = from[i * row + first + k]
    g.setAttribute(name, new THREE.BufferAttribute(out, size, shared))
  }
  g.setAttribute('position', new THREE.BufferAttribute(place, 3))
  add('normal', new Int8Array(corners * 4), i8, 4, 8, true); add('uv', new Uint16Array(corners * 2), u16, 2, 6, true); add('cuv', new Int16Array(corners * 2), i16, 2, 8, true)
  add('skinIndex', new Uint8Array(corners * 4), raw, 4, 20, false); add('skinWeight', new Uint8Array(corners * 4), raw, 4, 24, true); add('kind', new Uint8Array(corners * 4), raw, 4, 28, false)
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2)
  return { shape: g, ranges }
}
