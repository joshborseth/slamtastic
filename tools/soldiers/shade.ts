/** Step 8, after every pack. Works out how little light gets in between things on every part that is packed, which piece of kit is which, and where cloth and webbing are rubbed and dusty, and writes it into what is there.
 *  It asks nothing of the steps before it but public/soldiers itself, and can be run again at any time.
 *  bun tools/soldiers/shade.ts [folder of the soldiers] */
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const folder = process.argv[2] ?? new URL('../../public/soldiers', import.meta.url).pathname, path = `${folder}/parts.bin`, WIDE = 32
await MeshoptDecoder.ready; await MeshoptEncoder.ready
type Part = { corners: number; data: [number, number]; tris: number[]; index: [number, number][]; [k: string]: unknown }
const bytes = await Bun.file(path).arrayBuffer(), n = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))) as { parts: Record<string, Part> }, all = new Uint8Array(bytes, 4 + n)
const spare = await mkdtemp(`${homedir()}/.cache/slam-shade-`)
try {
  for (const [name, p] of Object.entries(head.parts)) {
    const raw = new Uint8Array(p.corners * WIDE), near = new Uint32Array(p.tris[0] * 3)
    MeshoptDecoder.decodeVertexBuffer(raw, p.corners, WIDE, all.subarray(p.data[0], p.data[0] + p.data[1])); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(near.buffer), near.length, 4, all.subarray(p.index[0][0], p.index[0][0] + p.index[0][1]))
    await Bun.write(`${spare}/${name}.corners`, raw); await Bun.write(`${spare}/${name}.near`, near)
  }
  await Bun.write(`${spare}/parts.json`, JSON.stringify(Object.fromEntries(Object.entries(head.parts).map(([k, p]) => [k, { back: p.back }]))))
  const done = Bun.spawnSync(['uv', 'run', '--with', 'numpy,scipy,pillow,trimesh,embreex', 'python3', '-I', new URL('shade.py', import.meta.url).pathname, spare, folder], { stdout: 'inherit', stderr: 'inherit' })
  if (done.exitCode) throw new Error('shade.py failed')
  const files: Uint8Array[] = []; let at = 0
  const put = (b: Uint8Array): [number, number] => { files.push(b); const from = at; at += b.length; return [from, b.length] }
  for (const [name, p] of Object.entries(head.parts)) {
    const raw = await Bun.file(`${spare}/${name}.corners`).bytes()
    // The triangles stay as they are, and so does the order of the corners.
    const lists = p.index.map(([from, size]) => all.slice(from, from + size))
    p.data = put(MeshoptEncoder.encodeVertexBuffer(raw, p.corners, WIDE)); p.index = lists.map(put)
  }
  const words = new TextEncoder().encode(JSON.stringify(head)), file = new Uint8Array(4 + words.length + at); let k = 4 + words.length
  new DataView(file.buffer).setUint32(0, words.length, true); file.set(words, 4); for (const f of files) { file.set(f, k); k += f.length }
  await Bun.write(path, file); console.log((file.length / 1e6).toFixed(2), 'MB')
} finally { await rm(spare, { recursive: true }) }
