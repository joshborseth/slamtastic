/** Writes a glb by hand: lists of numbers go in, a file comes out. */
export class Glb {
  json: any = { asset: { version: '2.0', generator: 'tools/godot/soldier' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] }
  private bin: Uint8Array[] = []; private size = 0
  add(a: Float32Array | Uint8Array | Uint16Array | Uint32Array, type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4', o: { normalized?: boolean; bounds?: boolean } = {}) {
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type], raw = new Uint8Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength)), pad = (4 - (raw.length % 4)) % 4
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: raw.length }); this.bin.push(raw, new Uint8Array(pad)); this.size += raw.length + pad
    const acc: any = { bufferView: this.json.bufferViews.length - 1, componentType: a instanceof Float32Array ? 5126 : a instanceof Uint8Array ? 5121 : a instanceof Uint16Array ? 5123 : 5125, count: a.length / n, type }
    if (o.normalized) acc.normalized = true
    if (o.bounds) { acc.min = Array(n).fill(Infinity); acc.max = Array(n).fill(-Infinity); a.forEach((v, i) => { acc.min[i % n] = Math.min(acc.min[i % n], v); acc.max[i % n] = Math.max(acc.max[i % n], v) }) }
    return this.json.accessors.push(acc) - 1
  }
  node(n: any) { return this.json.nodes.push(n) - 1 }
  async save(file: string) {
    this.json.buffers[0].byteLength = this.size
    const text = new TextEncoder().encode(JSON.stringify(this.json)), pad = (4 - (text.length % 4)) % 4, out = new Uint8Array(28 + text.length + pad + this.size), d = new DataView(out.buffer)
    d.setUint32(0, 0x46546c67, true); d.setUint32(4, 2, true); d.setUint32(8, out.length, true); d.setUint32(12, text.length + pad, true); d.setUint32(16, 0x4e4f534a, true)
    out.set(text, 20); out.fill(32, 20 + text.length, 20 + text.length + pad)
    let o = 20 + text.length + pad; d.setUint32(o, this.size, true); d.setUint32(o + 4, 0x004e4942, true); o += 8
    for (const b of this.bin) { out.set(b, o); o += b.length }
    await Bun.write(file, out)
  }
}
/** Only the corners these triangles use, in the order they come. */
export function used(index: ArrayLike<number>) {
  const map = new Map<number, number>(), from: number[] = [], out = new Uint32Array(index.length)
  for (let i = 0; i < index.length; i++) { let k = map.get(index[i]); if (k === undefined) { map.set(index[i], (k = from.length)); from.push(index[i]) } out[i] = k }
  return { from, index: from.length < 65536 ? new Uint16Array(out) : out }
}
