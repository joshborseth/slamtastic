/** Reads the shapes tools/props.py wrote, and their pictures in small. */
import { $ } from 'bun'

export type Look = { map?: string; color?: number[]; alpha?: boolean; double?: boolean }
export type Part = { name: string; look: Look; pos: Float32Array; nor: Float32Array; uv?: Float32Array; uv2?: Float32Array; paint?: Float32Array; idx: ArrayLike<number> }

/** All parts of the near shape of a prop, or of the far one if that is asked for and there. */
export async function shape(root: string, name: string, far = false): Promise<Part[]> {
  const b = await Bun.file(`${root}public/props/${name}.glb`).arrayBuffer(), n = new DataView(b).getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), start = 28 + n
  const read = (i: number): { a: ArrayLike<number>; wide: number } => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type as 'VEC2'], at = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType as 5120], size = T.BYTES_PER_ELEMENT, stride = (v.byteStride ?? size * wide) / size
    const raw = new T(b, at, stride * (a.count - 1) + wide), k = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType as 5120] : 1
    if (stride === wide && k === 1) return { a: raw, wide }
    const out = new Float32Array(a.count * wide)
    for (let j = 0; j < a.count; j++) for (let c = 0; c < wide; c++) out[j * wide + c] = raw[j * stride + c] / k
    return { a: out, wide }
  }
  const nodes = doc.nodes.filter((o: { mesh?: number }) => o.mesh !== undefined), want = nodes.filter((o: { name: string }) => o.name.startsWith('far') === far), out: Part[] = []
  for (const o of want.length ? want : nodes) {
    const [tx, ty, tz] = o.translation ?? [0, 0, 0], s = o.scale?.[0] ?? 1
    for (const p of doc.meshes[o.mesh].primitives) {
      const q = p.attributes, pos = Float32Array.from(read(q.POSITION).a), m = doc.materials[p.material] ?? { name: '', extras: {} }, f = (k: string) => (q[k] === undefined ? undefined : Float32Array.from(read(q[k]).a))
      for (let i = 0; i < pos.length; i += 3) { pos[i] = pos[i] * s + tx; pos[i + 1] = pos[i + 1] * s + ty; pos[i + 2] = pos[i + 2] * s + tz }
      out.push({ name: m.name, look: m.extras ?? {}, pos, nor: f('NORMAL')!, uv: f('TEXCOORD_0'), uv2: f('TEXCOORD_1'), paint: f('_PAINT'), idx: read(p.indices).a })
    }
  }
  return out
}

/** The same pictures `size` texels wide, four bytes a texel, one after the other. */
export async function pictures(root: string, names: string[], size: number) {
  if (!names.length) return new Uint8Array(0)
  const code = `import sys\nfrom PIL import Image\nfor n in sys.argv[2:]:\n    sys.stdout.buffer.write(Image.open(n).convert('RGBA').resize((int(sys.argv[1]),) * 2, Image.BOX).tobytes())`
  return new Uint8Array(await $`uv run --quiet --with pillow python3 -c ${code} ${size} ${names.map(n => `${root}public/props/t/${n}.webp`)}`.quiet().arrayBuffer())
}
