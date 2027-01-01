/** Step 7. Thins every part out for the distance and squeezes them all into public/soldiers/parts.bin.
 *  bun tools/soldiers/pack.ts <the "made" folder next to the scratch folder> */
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const made = process.argv[2], out = new URL('../../public/soldiers/parts.bin', import.meta.url).pathname, WIDE = 32
await MeshoptEncoder.ready; await MeshoptSimplifier.ready
type Part = { at: number; corners: number; tris: number; most?: number; /** How much further off it may be from afar than the rest: for what is made of many small things. */ loose?: number; [k: string]: unknown }
const head = await Bun.file(`${made}/parts.json`).json() as { parts: Record<string, Part> }, raw = await Bun.file(`${made}/parts.raw`).arrayBuffer()
/** What is left of the triangles from afar, and how many millimetres that may be off. */
const THIN = [[0.42, 0.006], [0.13, 0.02]]
/** These are sewn together from so many pieces that nothing would go if every seam had to stay. */
const seamed = (name: string) => /^(kit\d|head([1238]|1[01])|mask([2689]|10))$/.test(name), hard = (name: string) => /^(head([18]|11)|mask10)$/.test(name)
const files: Uint8Array[] = []
let at = 0, all = [0, 0, 0]
const put = (b: Uint8Array) => { files.push(b); const from = at; at += b.length; return [from, b.length] }
for (const [name, p] of Object.entries(head.parts)) {
  const corners = new Uint8Array(raw.slice(p.at, p.at + p.corners * WIDE)), view = new DataView(corners.buffer), tri = new Uint32Array(raw.slice(p.at + p.corners * WIDE, p.at + p.corners * WIDE + p.tris * 12))
  const place = new Float32Array(p.corners * 3), rest = new Float32Array(p.corners * 6)
  for (let i = 0; i < p.corners; i++) {
    for (let k = 0; k < 3; k++) { place[i * 3 + k] = view.getInt16(i * WIDE + k * 2, true) / 16000; rest[i * 6 + k] = view.getInt8(i * WIDE + 8 + k) / 127 }
    rest[i * 6 + 3] = view.getUint16(i * WIDE + 12, true) / 65535; rest[i * 6 + 4] = view.getUint16(i * WIDE + 14, true) / 65535; rest[i * 6 + 5] = view.getUint8(i * WIDE + 30) / 255
  }
  // Knitted things show the same half of a picture on both sides. The columns where the halves meet have to stay, or a strip there would show nothing but one line of it.
  const across = (i: number) => view.getUint16(i * WIDE + 12, true), knit = Array.from({ length: p.corners }, (_, i) => i).filter(i => view.getUint8(i * WIDE + 29) & 32), ends = knit.length ? [Math.min(...knit.map(across)), Math.max(...knit.map(across))] : []
  const held = knit.length ? new Uint8Array(p.corners) : null; for (const i of knit) if (ends.some(e => Math.abs(across(i) - e) < 40)) held![i] = 1
  const thin = (many: number, off: number, ...how: ('Prune' | 'Permissive')[]) => MeshoptSimplifier.simplifyWithAttributes(tri, place, 3, rest, 6, [0.25, 0.25, 0.25, 1.2, 1.2, 0.5], held, Math.floor(many) * 3, off, ['ErrorAbsolute', ...how])[0] as Uint32Array<ArrayBuffer>
  const near = Math.min(p.tris, p.most ?? p.tris), steps = [near < p.tris ? (hard(name) ? thin(near, 0.008, 'Prune', 'Permissive') : thin(near, 0.004)) : tri]
  for (const [part, off] of THIN) steps.push(thin(near * part, (hard(name) ? off * 2.5 : off) * (p.loose ?? 1), 'Prune', ...(seamed(name) ? ['Permissive' as const] : [])))
  // Corners in the order they are drawn squeeze best.
  const flat = new Uint32Array(steps.reduce((n, s) => n + s.length, 0)); let k = 0
  for (const s of steps) { flat.set(s, k); k += s.length }
  const [to, used] = MeshoptEncoder.reorderMesh(flat, true, true), sorted = new Uint8Array(used * WIDE)
  for (let i = 0; i < p.corners; i++) if (to[i] < used) sorted.set(corners.subarray(i * WIDE, i * WIDE + WIDE), to[i] * WIDE)
  const drawn = steps.map(s => { const o = new Uint32Array(s.map(v => to[v])); return o })
  const { at: _, tris: __, most: ___, loose: ____, ...more } = p
  head.parts[name] = { ...more, corners: used, data: put(MeshoptEncoder.encodeVertexBuffer(sorted, used, WIDE)), tris: drawn.map(s => s.length / 3), index: drawn.map(s => put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(s.buffer), s.length, 4))) } as never
  drawn.forEach((s, i) => { all[i] += s.length / 3 })
  console.log(name, used, drawn.map(s => s.length / 3).join(' '))
}
const words = new TextEncoder().encode(JSON.stringify(head)), file = new Uint8Array(4 + words.length + at)
new DataView(file.buffer).setUint32(0, words.length, true); file.set(words, 4)
let k = 4 + words.length
for (const f of files) { file.set(f, k); k += f.length }
await Bun.write(out, file)
console.log(all, (file.length / 1e6).toFixed(2), 'MB')
