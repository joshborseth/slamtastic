/**
 * Bakes the light that has bounced around in every map: a light map for whatever stands still, and probes for whatever moves.
 * `bun tools/bake.ts [map | all] [rays] [prop ...]`: 256 rays a texel if not said, 32 is enough for a look.
 * With names of props only their patches are lit anew and the rest of the file stays: for a new shape as large as the old one, with a patch of the same size (`light` in shared/props).
 */
import { $ } from 'bun'
import { mkdirSync, rmSync } from 'node:fs'
import { cpus } from 'node:os'
import { packLight, unpackLight } from '../shared/light.ts'
import { PLACES } from '../shared/maps/index.ts'
import { about, buildMap, LIGHT_MARK, LIGHT_WIDTH, linear, MATERIALS, probeGrid, propKey, type Patch } from '../shared/mesh.ts'
import { skyTurn, type GameMap, type Prop, type V3 } from '../shared/map.ts'
import { PROPS } from '../shared/props.ts'
import { radiance } from '../shared/radiance.ts'
import { pictures, shape, type Part } from './bake/shapes.ts'

const root = new URL('..', import.meta.url).pathname
const PIC = 128

/** Reads a Radiance file into a small grid of colours. The sun is cut off: it shines on its own. */
async function readSky(name: string) {
  const W = 128, H = 64, out = new Float32Array(W * H * 3), n = new Float32Array(W * H)
  let w = 0, h = 0
  radiance(new Uint8Array(await Bun.file(`${root}public/sky/${name}.hdr`).arrayBuffer()), (wide, high) => { w = wide; h = high }, (y, row) => {
    for (let x = 0; x < w; x++) {
      const e = 2 ** (row[3 * w + x] - 136), t = ((y * H) / h | 0) * W + ((x * W) / w | 0)
      for (let c = 0; c < 3; c++) out[t * 3 + c] += Math.min(row[c * w + x] * e, 6)
      n[t]++
    }
  })
  for (let t = 0; t < W * H; t++) for (let c = 0; c < 3; c++) out[t * 3 + c] /= n[t]
  return { W, H, data: out }
}

/** The same turn, tilt and size the page gives a prop: first z, then x, then y, as three.js counts them for 'YXZ'. */
function placed(p: Prop) {
  const [tx, tz] = p.tilt ?? [0, 0], cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz), k = [0, 1, 2].map(i => p.size * (p.stretch?.[i] ?? 1))
  const m = [cy * cz + sy * sx * sz, sy * sx * cz - cy * sz, sy * cx, cx * sz, cx * cz, -sx, cy * sx * sz - sy * cz, sy * sz + cy * sx * cz, cy * cx]
  const turn = (x: number, y: number, z: number): V3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]
  return {
    at: (x: number, y: number, z: number): V3 => { const q = turn(x * k[0], y * k[1], z * k[2]); return [q[0] + p.at[0], q[1] + p.at[1], q[2] + p.at[2]] },
    dir: (x: number, y: number, z: number): V3 => { const q = turn(x / k[0], y / k[1], z / k[2]), l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l] },
  }
}

const shine = (a: V3) => (a[0] === a[1] && a[0] > 0.35 ? 1.45 : 1)

/** Everything that stops light, 27 numbers a triangle: three corners, their UVs, their colours, a picture and an owner. */
class Scene {
  data = new Float32Array(1 << 20); ints = new Int32Array(this.data.buffer); count = 0; pics: { name: string; leaf: boolean }[] = []
  private known = new Map<string, number>()
  picture(name: string, leaf: boolean) {
    const k = `${name}${leaf}`
    if (!this.known.has(k)) { this.known.set(k, this.pics.length); this.pics.push({ name, leaf }) }
    return this.known.get(k)!
  }
  tri(p: V3[], c: V3[], uv: number[] | null, pic: number, owner: number) {
    if ((this.count + 1) * 26 > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; this.ints = new Int32Array(d.buffer) }
    let i = this.count++ * 26
    for (const v of p) { this.data.set(v, i); i += 3 }
    if (uv) this.data.set(uv, i)
    i += 6
    for (const v of c) { this.data.set(v, i); i += 3 }
    this.ints[i] = pic; this.ints[i + 1] = owner
  }
}

async function bake(id: string, map: GameMap, rays: number, only: string[]) {
  const t0 = performance.now(), mesh = buildMap(map), grid = probeGrid(map), scene = new Scene(), sky = await readSky(map.sky), area = LIGHT_WIDTH * mesh.height
  const WHITE: V3 = [1, 1, 1]
  for (const [name, g] of mesh.groups) {
    const { albedo, emit } = about(name), k = shine(albedo), at = (i: number): V3 => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], c = (i: number): V3 => emit ? emit.map((v, n) => v * g.col[i * 3 + n]) as V3 : [0, 1, 2].map(n => g.col[i * 3 + n] * albedo[n] * k) as V3
    for (let i = 0; i < g.idx.length; i += 3) { const t = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]; scene.tri(t.map(at), t.map(c), null, emit ? -2 : -1, -1) }
  }
  const { ground } = map
  if (ground) {
    const g = ground, kinds = g.layers.map(l => about(l).albedo), at = (j: number): V3 => [g.x0 + (j % g.nx) * g.step, g.h[j], g.z0 + Math.floor(j / g.nx) * g.step]
    const color = (j: number): V3 => [0, 1, 2].map(c => kinds.reduce((s, a, l) => s + (a[c] * g.mix[j * 4 + l]) / 255, 0)) as V3
    for (let k = 0; k < g.nz - 1; k++) for (let i = 0; i < g.nx - 1; i++) { const a = k * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1; for (const t of [[a, c, b], [b, c, d]]) scene.tri(t.map(at), t.map(color), null, -1, -1) }
  }
  const shapes = new Map<string, Part[]>()
  for (const p of map.props) if (!shapes.has(p.name)) shapes.set(p.name, await shape(root, p.name, (PROPS[p.name]?.tris[0] ?? 0) > 30000))
  map.props.forEach((p, owner) => {
    if (p.move && p.move.kind !== 'bob' && p.move.kind !== 'swing') return
    const { at } = placed(p), tint = linear(p.tint ?? 0xffffff)
    for (const s of shapes.get(p.name)!) {
      const own = MATERIALS[/^(?:@|tex:)(\w+)$/.exec(s.name)?.[1] ?? ''], pic = !own && s.look.map ? scene.picture(s.look.map, !!s.look.alpha) : -1
      // Small lamps on props have a light of their own in the map's list. Hit by a few rays only, they would sparkle.
      const emit = p.baked || s.name !== '@lamp' ? own?.emit : undefined
      const flat = (own ? own.albedo.map(v => v * shine(own.albedo)) : (s.look.color ?? WHITE)) as V3
      const corner = (j: number) => at(s.pos[j * 3], s.pos[j * 3 + 1], s.pos[j * 3 + 2])
      const color = (j: number): V3 => {
        const a = s.paint ? s.paint[j * 4 + 3] : 1
        return [0, 1, 2].map(c => (emit ?? flat)[c] * (s.paint ? s.paint[j * 4 + c] : 1) * (1 + (tint[c] - 1) * a)) as V3
      }
      for (let i = 0; i < s.idx.length; i += 3) {
        const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]]
        scene.tri(t.map(corner), t.map(color), s.uv ? t.flatMap(j => [s.uv![j * 2], s.uv![j * 2 + 1]]) : null, emit ? -2 : pic, owner)
      }
    }
  })

  // Awnings, sails and banners shade what is below them.
  for (const c of map.cloths ?? []) {
    if (c.kind === 'flags') continue
    const a = linear(c.color), b = linear(c.second ?? 0xe8dcc0), k = c.kind === 'awning' ? 0.45 : 0.15, tone = [0, 1, 2].map(i => a[i] * (1 - k) + b[i] * k) as V3, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), lean = c.lean ?? c.h * 0.28
    const [tl, tr, br, bl] = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(([u, v]): V3 => { const x = u * c.w, z = c.kind === 'awning' ? (v - 0.5) * c.h : c.kind === 'sail' ? 0.1 : 0.02, y = c.kind === 'awning' ? -v * lean : -v * c.h; return [c.at[0] + x * cy + z * sy, c.at[1] + y, c.at[2] + z * cy - x * sy] })
    scene.tri([tl, bl, br], [tone, tone, tone], null, -1, -1); scene.tri([tl, br, tr], [tone, tone, tone], null, -1, -1)
  }

  // Where light is measured: the middle of every texel that lies on something, and which way it faces.
  const spots = new Float32Array(area * 24), texels = new Int32Array(area * 4); let many = 0
  const spot = (t: number, p: V3, n: V3, off = 0.012) => { spots.set([p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off, n[0], n[1], n[2]], many * 6); texels[many++] = t }
  const patches = only.length ? mesh.patches.filter(p => p.kind === 'prop' && only.includes(map.props[p.prop].name)) : mesh.patches
  for (const p of patches) lay(p, map, shapes, spot)

  // A probe at every point of the grid, then one for each prop that has no patch.
  const cells = grid.n[0] * grid.n[1] * grid.n[2], points = only.length ? 0 : cells + map.props.length, probes = new Float32Array((cells + map.props.length) * 7), owners = new Int32Array(probes.buffer)
  for (let i = 0; i < cells; i++) {
    const x = i % grid.n[0], y = Math.floor(i / grid.n[0]) % grid.n[1], z = Math.floor(i / grid.n[0] / grid.n[1])
    probes.set([grid.o[0] + x * grid.step[0], grid.o[1] + y * grid.step[1], grid.o[2] + z * grid.step[2], 0.1, 0.1, 0.1], i * 7); owners[i * 7 + 6] = -1
  }
  map.props.forEach((p, i) => {
    const s = PROPS[p.name], q = placed(p), half = s ? s.max.map((v, c) => ((v - s.min[c]) / 2) * p.size * (p.stretch?.[c] ?? 1) * 0.8) : [0.2, 0.2, 0.2], mid = s ? q.at((s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2 + (s.max[1] - s.min[1]) * 0.1, (s.min[2] + s.max[2]) / 2) : p.at
    const wide = Math.min(half[0], half[2])
    probes.set([...mid, wide, half[1] * 0.8, wide], (cells + i) * 7); owners[(cells + i) * 7 + 6] = i
  })

  const small = await pictures(root, scene.pics.map(p => p.name), PIC), sl = Math.hypot(...map.sun)
  const head = new Int32Array([1, scene.count, scene.pics.length, small.length / 4, map.lights.length, many, points, patches.length, sky.W, sky.H, rays, Math.max(200, rays * 3), LIGHT_WIDTH, mesh.height, 0, 0])
  // Closed rooms never go black: whatever the eye will be set to, a little light in the colour of the sky is left.
  const up = [0, 1, 2].map(c => { let s = 0; for (let i = c; i < sky.data.length / 2; i += 3) s += sky.data[i]; return s }), top = Math.max(...up)
  const set = new Float32Array([...map.sun.map(v => v / sl), ...map.sunColor, map.skyPower, skyTurn(map), map.water ?? -1e3, ...up.map(v => (0.05 / map.exposure) * (0.5 + (0.5 * v) / top))])
  const pics = new Int32Array(scene.pics.flatMap((p, i) => [PIC, PIC, p.leaf ? 1 : 0, i * PIC * PIC * 4])), lamps = new Float32Array(map.lights.flatMap(l => [...l.at, ...l.color, l.reach]))
  const tmp = `${process.env.HOME}/.cache/slamtastic-bake`, name = `${id}-${process.pid}`, bin = `${tmp}/trace-${process.pid}`
  mkdirSync(tmp, { recursive: true })
  await $`${process.env.CC || 'clang'} -O3 -march=native -ffast-math -o ${bin} ${root}tools/bake/trace.c -lm -lpthread`
  await Bun.write(`${tmp}/${name}.in`, new Blob([head, set, scene.data.subarray(0, scene.count * 26), pics, small, lamps, spots.subarray(0, many * 6), texels.subarray(0, many), probes.subarray(0, points * 7), new Int32Array(patches.flatMap(p => [p.x, p.y, p.w, p.h])), sky.data]))
  const t1 = performance.now()
  await $`${bin} ${tmp}/${name}.in ${tmp}/${name}.out ${Math.max(2, cpus().length - 2)}`
  const t2 = performance.now(), got = new Float32Array(await Bun.file(`${tmp}/${name}.out`).arrayBuffer())
  for (const f of [`${tmp}/${name}.in`, `${tmp}/${name}.out`, bin]) rmSync(f, { force: true })

  const packed = new Uint32Array(area), lean = new Uint8Array(area * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 127.5 + 127.5)))
  for (let t = 0; t < area; t++) {
    const i = t * 7
    packed[t] = rgb9e5(got[i], got[i + 1], got[i + 2])
    lean[t * 4] = byte(got[i + 3]); lean[t * 4 + 1] = byte(got[i + 4]); lean[t * 4 + 2] = byte(got[i + 5]); lean[t * 4 + 3] = Math.round(Math.min(1, got[i + 6]) * 255)
  }
  if (only.length) {
    const file = `${root}public/maps/${id}.light`, old = unpackLight(Bun.gunzipSync(await Bun.file(file).arrayBuffer()))!, head = new Uint32Array(old.buffer, 0, 8)
    if (head[1] !== mesh.key || head[2] !== LIGHT_WIDTH || head[3] !== mesh.height) throw new Error(`${id}: the patches lie elsewhere than in the file, it needs a whole bake`)
    const light = new Uint32Array(old.buffer, 32, area), way = new Uint32Array(old.buffer, 32 + area * 4, area), ways = new Uint32Array(lean.buffer)
    // With the ring of texels around each patch.
    for (const p of patches) for (let y = Math.max(0, p.y - 1); y < Math.min(mesh.height, p.y + p.h + 1); y++) for (let x = Math.max(0, p.x - 1); x < Math.min(LIGHT_WIDTH, p.x + p.w + 1); x++) { const t = y * LIGHT_WIDTH + x; light[t] = packed[t]; way[t] = ways[t] }
    await Bun.write(file, Bun.gzipSync(packLight(old), { level: 9 }))
    return console.log(`${id}: ${patches.length} patches of ${only.join(', ')}, ${many} texels, ${((performance.now() - t0) / 1000).toFixed(1)} s in all`)
  }
  const grids = got.subarray(area * 7), all = grids.slice(0, cells * 12)
  // Points of the grid that lie inside something take after their neighbours.
  for (let turn = 0; turn < 12; turn++) {
    const was = all.slice(); let left = 0
    for (let i = 0; i < cells; i++) {
      if (was[i * 12] >= 0) continue
      const c = [i % grid.n[0], Math.floor(i / grid.n[0]) % grid.n[1], Math.floor(i / grid.n[0] / grid.n[1])], s = new Float32Array(12); let n = 0
      for (const [ax, d] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
        const q = [...c]; q[ax] += d
        const j = (q[2] * grid.n[1] + q[1]) * grid.n[0] + q[0]
        if (q[ax] < 0 || q[ax] >= grid.n[ax] || was[j * 12] < 0) continue
        n++; for (let k = 0; k < 12; k++) s[k] += was[j * 12 + k]
      }
      if (n) for (let k = 0; k < 12; k++) all[i * 12 + k] = s[k] / n; else left++
    }
    if (!left) break
  }
  for (let i = 0; i < all.length; i += 12) if (all[i] < 0) all.fill(0, i, i + 12)
  // Last, how much of the sky each prop sees.
  const own = (cells + map.props.length) * 12
  const start = new Uint32Array([LIGHT_MARK, mesh.key, LIGHT_WIDTH, mesh.height, ...grid.n, map.props.length])
  const bytes = Bun.gzipSync(packLight(new Uint8Array(await new Blob([start, packed, lean, all, grids.slice(cells * 12, own), grids.slice(own + cells), Uint32Array.from(map.props, propKey)]).arrayBuffer())), { level: 9 })
  await Bun.write(`${root}public/maps/${id}.light`, bytes)
  console.log(`${id}: ${scene.count} triangles, ${many} texels in ${LIGHT_WIDTH}x${mesh.height}, ${Math.round(bytes.length / 1024)} KB, traced in ${((t2 - t1) / 1000).toFixed(1)} s, ${((performance.now() - t0) / 1000).toFixed(1)} s in all`)
}

/** Gives every texel of a patch its place in the world. */
function lay(p: Patch, map: GameMap, shapes: Map<string, Part[]>, spot: (t: number, at: V3, n: V3, off?: number) => void) {
  const id = (x: number, y: number) => (p.y + y) * LIGHT_WIDTH + p.x + x
  if (p.kind === 'flat') {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const fx = Math.min(p.w - 1.12, Math.max(0.12, x)), fy = Math.min(p.h - 1.12, Math.max(0.12, y))
      spot(id(x, y), [0, 1, 2].map(c => p.o[c] + p.du[c] * fx + p.dv[c] * fy) as V3, p.n)
    }
  } else if (p.kind === 'round') {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const a = (x / (p.w - 1)) * Math.PI * 2, n: V3 = [Math.sin(a), 0, Math.cos(a)]
      spot(id(x, y), [p.mid[0] + n[0] * p.r, p.mid[1] + (Math.min(p.h - 1.12, Math.max(0.12, y)) / (p.h - 1)) * p.tall, p.mid[2] + n[2] * p.r], n)
    }
  } else if (p.kind === 'ground') {
    const g = p.ground, h = (i: number, k: number) => g.h[Math.max(0, Math.min(g.nz - 1, k)) * g.nx + Math.max(0, Math.min(g.nx - 1, i))]
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const fx = Math.min(g.nx - 1.001, (x / (p.w - 1)) * (g.nx - 1)), fz = Math.min(g.nz - 1.001, (y / (p.h - 1)) * (g.nz - 1)), i = Math.floor(fx), k = Math.floor(fz), a = fx - i, b = fz - k
      const high = a + b < 1 ? h(i, k) + (h(i + 1, k) - h(i, k)) * a + (h(i, k + 1) - h(i, k)) * b : h(i + 1, k + 1) + (h(i, k + 1) - h(i + 1, k + 1)) * (1 - a) + (h(i + 1, k) - h(i + 1, k + 1)) * (1 - b)
      // Smooth slopes, as the page draws them.
      const slope = (d: (i: number, k: number) => number) => (d(i, k) * (1 - a) + d(i + 1, k) * a) * (1 - b) + (d(i, k + 1) * (1 - a) + d(i + 1, k + 1) * a) * b
      const dx = slope((i, k) => (h(i + 1, k) - h(i - 1, k)) / 2 / g.step), dz = slope((i, k) => (h(i, k + 1) - h(i, k - 1)) / 2 / g.step), l = Math.hypot(dx, 1, dz)
      spot(id(x, y), [g.x0 + fx * g.step, high, g.z0 + fz * g.step], [-dx / l, 1 / l, -dz / l], 0.03)
    }
  } else {
    const q = map.props[p.prop], t = placed(q), near = new Float32Array(p.w * p.h).fill(1e9), found: { at: V3; n: V3 }[][] = Array.from({ length: p.w * p.h }, () => [])
    for (const s of shapes.get(q.name)!) {
      if (!s.uv2) continue
      for (let i = 0; i < s.idx.length; i += 3) {
        const v = [s.idx[i], s.idx[i + 1], s.idx[i + 2]], [ax, ay, bx, by, cx, cy] = v.flatMap(j => [s.uv2![j * 2] * (p.w - 1), s.uv2![j * 2 + 1] * (p.h - 1)]), det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if (Math.abs(det) < 1e-7) continue
        for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.75)); y <= Math.min(p.h - 1, Math.ceil(Math.max(ay, by, cy) + 0.75)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.75)); x <= Math.min(p.w - 1, Math.ceil(Math.max(ax, bx, cx) + 0.75)); x++) {
          let u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det
          // Texels just off the rim take the nearest point on the triangle, so its edge is lit too.
          u = Math.max(0, u); w = Math.max(0, w); if (u + w > 1) { const k = 1 / (u + w); u *= k; w *= k }
          const k = y * p.w + x
          let d = Math.hypot(ax + (bx - ax) * u + (cx - ax) * w - x, ay + (by - ay) * u + (cy - ay) * w - y)
          if (d < 1e-6) d = 0
          if (d > 0.75 || d > near[k] || (d === near[k] && d > 0)) continue
          const mix = (a: Float32Array): V3 => [0, 1, 2].map(c => a[v[0] * 3 + c] * (1 - u - w) + a[v[1] * 3 + c] * u + a[v[2] * 3 + c] * w) as V3
          const at = t.at(...mix(s.pos)), n = t.dir(...mix(s.nor)), list = found[k]
          if (d < near[k]) { near[k] = d; list.length = 0 }
          // Several faces may share a texel, some of them out of sight. All are measured, and the brightest counts.
          // Of those that lie right on top of each other only the outermost: a spot on the others would be inside it.
          const twin = list.find(o => Math.hypot(o.at[0] - at[0], o.at[1] - at[1], o.at[2] - at[2]) < 0.04 && o.n[0] * n[0] + o.n[1] * n[1] + o.n[2] * n[2] > 0.5)
          if (!twin) { if (list.length < 6) list.push({ at, n }) } else if ((at[0] - twin.at[0]) * n[0] + (at[1] - twin.at[1]) * n[1] + (at[2] - twin.at[2]) * n[2] > 1e-4) Object.assign(twin, { at, n })
        }
      }
    }
    found.forEach((list, k) => { for (const o of list) spot(id(k % p.w, Math.floor(k / p.w)), o.at, o.n, 0.02) })
  }
}

function rgb9e5(r: number, g: number, b: number) {
  const m = Math.max(r, g, b, 1e-6)
  const e = Math.max(-16, Math.floor(Math.log2(m))) + 1 + 15
  const d = 2 ** (e - 24), q = (v: number) => Math.min(511, Math.round(v / d))
  return ((e << 27) | (q(b) << 18) | (q(g) << 9) | q(r)) >>> 0
}

const pick = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : Object.keys(PLACES), rays = Number(process.argv[3] ?? 256), only = process.argv.slice(4)
// Places that are not in the game live next to the page that shows them.
for (const id of pick) await bake(id, (PLACES as Record<string, GameMap>)[id] ?? (await import(`./lab/${id}.ts`))[id], rays, only)
