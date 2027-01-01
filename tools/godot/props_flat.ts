/** What is painted and hangs in a map: bun tools/godot/props_flat.ts foundry
 *  Decals, signs, banners, awnings and strings of flags, and the cards of sparks, steam and smoke, laid out and painted by the browser game's own code in a browser without a window and without the graphics card.
 *  Writes godot/maps/<map>/props/flat.glb, paint.webp and cloth.webp, and copies the stains and the noise they are drawn with. Needs Playwright's headless chromium (or CHROME=/path) and uv. */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'

const id = process.argv[2] ?? 'foundry', out = `godot/maps/${id}/props`, root = `${import.meta.dir}/../..`
process.chdir(root); mkdirSync(out, { recursive: true })
function chrome() {
  if (process.env.CHROME) return process.env.CHROME
  const at = `${homedir()}/.cache/ms-playwright`, all = readdirSync(at).filter(d => d.startsWith('chromium_headless_shell-')).sort()
  return `${at}/${all.at(-1)}/chrome-headless-shell-linux64/chrome-headless-shell`
}
// Two files of the game are left out: the one that squeezes pictures on the graphics card, which here only keeps what was painted, and the one that asks a second thread.
const made = await Bun.build({
  entrypoints: ['tools/godot/props_flat.page.ts'], target: 'browser',
  plugins: [{
    name: 'no card', setup(b) {
      b.onResolve({ filter: /\/squeeze\.ts$/ }, () => ({ path: 'squeeze', namespace: 'stub' })); b.onResolve({ filter: /^\.\.\/helper\.ts$/ }, () => ({ path: 'helper', namespace: 'stub' }))
      b.onLoad({ filter: /^squeeze$/, namespace: 'stub' }, () => ({ loader: 'js', resolveDir: `${root}/client/gfx`, contents: `import * as THREE from 'three'\nexport const press = { take: () => new THREE.Texture(), painted(w, h, d) { window.painted.push({ w, h, d }); return new THREE.Texture() }, drop() {} }` }))
      b.onLoad({ filter: /^helper$/, namespace: 'stub' }, () => ({ loader: 'js', resolveDir: `${root}/client`, contents: `import { paintCloths } from '${process.cwd()}/client/helper/cloths.ts'\nexport const ask = (job, ...a) => paintCloths(...a, async () => {})` }))
    },
  }],
})
if (!made.success) { console.error(made.logs.join('\n')); process.exit(1) }
const js = await made.outputs[0].text(), raw: { name: string; w: number; h: number; d: Uint8Array }[] = []
type Part = { name: string; material: string; idx: number[]; lists: Record<string, number[]> }
let parts: Part[] = []
const html = `<!doctype html><style>${[600, 800].map(w => `@font-face { font-family: "Barlow Condensed"; font-weight: ${w}; src: url(/font) format("woff2") }`).join('')}</style><script type="module" src="/page.js"></script>`
const ended = Promise.withResolvers<void>()
const server = Bun.serve({
  port: 0, hostname: '127.0.0.1', maxRequestBodySize: 2 ** 28, async fetch(q) {
    const u = new URL(q.url)
    if (u.pathname === '/') return new Response(html, { headers: { 'content-type': 'text/html' } })
    if (u.pathname === '/page.js') return new Response(js, { headers: { 'content-type': 'text/javascript' } })
    if (u.pathname === '/font') return new Response(Bun.file('public/font/bc-800.woff2'))
    if (u.pathname === '/parts') parts = await q.json() as Part[]
    else if (u.pathname === '/picture') { const [name, w, h] = u.search.slice(1).split('&'); raw.push({ name, w: +w, h: +h, d: new Uint8Array(await q.arrayBuffer()) }) }
    else if (u.pathname === '/oops') ended.reject(new Error(await q.text()))
    else if (u.pathname === '/done') ended.resolve()
    else return new Response('', { status: 404 })
    return new Response('')
  },
})
const browser = Bun.spawn([chrome(), '--headless', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0', `http://127.0.0.1:${server.port}/#${id}`], { stdout: 'ignore', stderr: 'ignore' })
const late = setTimeout(() => ended.reject(new Error('The browser did not finish')), 100_000)
try { await ended.promise } finally { clearTimeout(late); browser.kill(); server.stop(true) }

// --- The shapes ---
const views: object[] = [], acc: object[] = [], bufs: Buffer[] = []; let at = 0
function put(a: Float32Array | Uint32Array | Uint8Array, type: string, n: number, kind: number, more: object = {}) {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4
  views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); bufs.push(b, Buffer.alloc(pad)); at += b.length + pad; acc.push({ bufferView: views.length - 1, componentType: kind, type, count: a.length / n, ...more }); return acc.length - 1
}
const WIDE = { POSITION: 3, NORMAL: 3, TANGENT: 4, COLOR_0: 4 } as Record<string, number>
const meshes = parts.map(p => ({ name: p.name, primitives: [{
  material: parts.indexOf(p), indices: put(Uint32Array.from(p.idx), 'SCALAR', 1, 5125),
  attributes: Object.fromEntries(Object.entries(p.lists).map(([k, l]) => {
    const n = WIDE[k] ?? 2, ends = k === 'POSITION' ? { min: [0, 1, 2].map(i => l.reduce((a, v, j) => j % 3 === i ? Math.min(a, v) : a, Infinity)), max: [0, 1, 2].map(i => l.reduce((a, v, j) => j % 3 === i ? Math.max(a, v) : a, -Infinity)) } : {}
    // The card of a place without room for a face has none: three.js lets such triangles be.
    return [k, k === 'COLOR_0' ? put(Uint8Array.from(l, v => Math.round(Math.min(1, v) * 255)), 'VEC4', 4, 5121, { normalized: true }) : put(Float32Array.from(l), `VEC${n}`, n, 5126, ends)]
  })),
}] }))
// The glb wants numbers as 32 bit floats in its list of ends too, or a strict reader complains.
const js2 = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'tools/godot/props_flat.ts' }, scene: 0, scenes: [{ nodes: parts.map((_, i) => i) }], nodes: parts.map((p, i) => ({ name: p.name, mesh: i })), meshes, materials: parts.map(p => ({ name: p.material })), accessors: acc, bufferViews: views, buffers: [{ byteLength: at }] }))
const text = Buffer.concat([js2, Buffer.alloc((4 - js2.length % 4) % 4, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8)
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4E4F534A, 16); mid.writeUInt32LE(at, 0); mid.writeUInt32LE(0x004E4942, 4)
writeFileSync(`${out}/flat.glb`, Buffer.concat([head, text, mid, ...bufs]))

// --- The pictures ---
const order = (path: string, importer: string, type: string, lines: string[]) => { if (!existsSync(`${path}.import`)) writeFileSync(`${path}.import`, `[remap]\n\nimporter="${importer}"\ntype="${type}"\n\n[deps]\n\nsource_file="res://${path.slice(6)}"\n\n[params]\n\n${lines.join('\n')}\n`) }
const squeezed = ['compress/mode=2', 'compress/high_quality=true', 'mipmaps/generate=true', 'detect_3d/compress_to=0']
for (const p of raw) {
  const tmp = `${out}/.${p.name}.raw`, to = `${out}/${p.name}.webp`; writeFileSync(tmp, p.d)
  const r = Bun.spawnSync(['uv', 'run', '--with', 'pillow', 'python3', '-c', `import os,sys\nfrom PIL import Image\nn,w,h,o=sys.argv[1:]\nImage.frombytes('RGBA',(int(w),int(h)),open(n,'rb').read()).save(o,quality=90,alpha_quality=95,method=6,exact=True)\nos.remove(n)`, tmp, `${p.w}`, `${p.h}`, to])
  if (!r.success) throw new Error(r.stderr.toString()); order(to, 'texture', 'CompressedTexture2D', squeezed)
}
for (const n of ['grime', 'clouds']) { copyFileSync(`public/tex/${n}.webp`, `${out}/${n}.webp`); order(`${out}/${n}.webp`, 'texture', 'CompressedTexture2D', n === 'clouds' ? ['compress/mode=0', 'mipmaps/generate=true', 'detect_3d/compress_to=0'] : squeezed) }
order(`${out}/flat.glb`, 'scene', 'PackedScene', ['nodes/root_type="Node3D"', 'meshes/light_baking=0', 'meshes/ensure_tangents=false', 'meshes/generate_lods=false', 'meshes/create_shadow_meshes=false', 'meshes/force_disable_compression=true', 'animation/import=false', 'import_script/path="res://props/import.gd"'])
console.log(parts.map(p => `${p.name} ${p.idx.length / 3}`).join(', '), '|', raw.map(p => `${p.name} ${p.w}x${p.h}`).join(', '), '|', readFileSync(`${out}/flat.glb`).length, 'bytes')
process.exit(0)
