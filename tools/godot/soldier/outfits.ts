/** The whole soldiers: joins what each wears into one mesh of three levels of detail, and paints their pictures into ordinary ones: colour, slope, and shade with roughness and metal.
 *  What the page's shader works out for every dot (client/gfx/soldier/paint.ts) is worked out here once. What goes by whose side somebody is on stays open: the alpha of the colour says how much of a dot takes the side's hue, and the light and dark there is how bright it takes it. */
import { ROOT, WORK } from './shim.ts'
import * as THREE from 'three'
import { Glb, used } from './glb.ts'
const at = (f: string) => import(`${ROOT}/${f}`)
const { outfit, sewn } = await at('client/gfx/soldier/wardrobe.ts'), { parts } = await at('client/gfx/soldier/parts.ts'), { breath } = await at('client/gfx/breath.ts'), { NAMES, PARENT, REST } = await at('client/gfx/soldier/bones.ts'), { OPERATORS, plain } = await at('shared/look.ts')

/** Who there is, by their names in `OPERATORS` of shared/look.ts, and the face behind it all. */
export const MEN: [string, number][] = [['Nightjar', 5], ['Grim', 1], ['Vapor', 7], ['Ronin', 4]]
const SIZE = 2048, SKIN = 1, METAL = 2, LAMP = 8, EYE = 16, KNIT = 32, HAIR = 64, POUCH = 1, SHOULDER = 2, BACK = 3, SHELL = 4, PACK = 5, TILE = 1024, BADGE = 15
/** How bright what is dyed in the side's colour is before the picture shades it. */
const SIDE = 0.05
type V3 = [number, number, number]
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const light = (r: number, g: number, b: number) => r * 0.25 + g * 0.65 + b * 0.1, lum = (c: THREE.Color) => light(c.r, c.g, c.b)
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
const srgb = (x: number) => 255 * (x < 0.0031308 ? x * 12.92 : 1.055 * clamp(x) ** (1 / 2.4) - 0.055)

// The colours, as `sided` and `tints` in paint.ts make them.
const pale = (c: THREE.Color) => c.lerp(new THREE.Color().setScalar(lum(c)), 1 - 0.74)
const TINTS: V3[][] = [
  [[0, 1, 1], [0, 1, 1], [0, 1, 1]], [[1, 1, 0.55], [0.3, 0.8, 0.16], [0.5, 0.8, 1.75]], [[0.3, 0.9, 0.45], [0, 0.6, 1.8], [0.2, 0.8, 0.18]], [[0.5, 1, 0.48], [0, 0.6, 0.11], [0.3, 0.9, 1.5]], [[1, 1, 0.55], [0.2, 0.9, 0.26], [0.4, 0.75, 1.7]],
  [[1, 1.05, 0.5], [0.2, 0.9, 0.14], [0.6, 0.9, 1.6]], [[0.8, 1, 0.45], [0, 0.8, 0.17], [0.5, 0.9, 1.65]], [[0, 0.9, 1.6], [0, 1, 0.42], [0, 0.9, 1.6]], [[0, 0.9, 0.5], [0.4, 0.8, 1.5], [0, 0.7, 0.2]],
]
const companion = (h: number) => (h < 0.15 && h > 0.03 ? h + 0.09 : h >= 0.15 && h < 0.45 ? 0.085 : h)
const tints = (cloth: THREE.Color, pattern: number) => TINTS[pattern].map(([turn, strong, l]) => { const c = cloth.clone(), h = c.getHSL({ h: 0, s: 0, l: 0 }); c.setHSL(h.h + (companion(h.h) - h.h) * turn, Math.min(1, h.s * strong), Math.min(0.92, h.l)); return c.multiplyScalar(l ** 0.68).toArray() as V3 })
const bound = (c: THREE.Color, low: number, high: number) => { const l = lum(c); return c.multiplyScalar(Math.min(high, Math.max(low, l)) / Math.max(l, 1e-4)) }
function colours(look: any) {
  const cloth = pale(new THREE.Color(look.cloth)), vest = pale(new THREE.Color(look.vest)), gear = pale(new THREE.Color(look.gear)), pouch = vest.clone().multiplyScalar(0.82)
  // Nobody in black, or one would not see them in the shade: everybody is seen alike.
  bound(cloth, 0.034, 0.08); bound(pouch, 0.02, 0.07); bound(gear, 0.016, 1)
  return { cloth: cloth.toArray() as V3, pouch: pouch.toArray() as V3, gear: gear.toArray() as V3, boot: bound(gear.clone().lerp(cloth, 0.45).multiplyScalar(0.6), 0.014, 0.055).toArray() as V3, tints: tints(cloth, look.camo) }
}
const lot = (look: any) => { let n = 7; for (const c of `${look.face} ${look.cloth} ${look.vest} ${look.kit} ${look.patch} ${look.tag} ${look.head} ${look.build}`) n = (n * 31 + c.charCodeAt(0)) % 65521; return [(n % 251) / 251, (n % 241) / 241] }

// The pictures, as tools/godot/soldier/pictures.py has laid them out: three numbers a dot.
type Pic = { w: number; h: number; d: Uint8Array }
const open = new Map<string, Pic>()
async function pic(name: string) { let p = open.get(name); if (!p) { const d = new Uint8Array(await Bun.file(`${WORK}/raw/${name}.rgb`).arrayBuffer()), [w, h] = (await Bun.file(`${WORK}/raw/${name}.size`).text()).split(' ').map(Number); open.set(name, (p = { w, h, d })) } return p }
/** Between four dots, within a part of the picture that begins at (x0, y0) and is `w` by `h`. `round` goes from one edge on to the other. */
function look4(p: Pic, x0: number, y0: number, w: number, h: number, u: number, v: number, ch: number, round = false, table?: Float32Array) {
  const fx = u * w - 0.5, fy = v * h - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), kx = fx - ix, ky = fy - iy, X = (i: number) => x0 + (round ? ((i % w) + w) % w : Math.min(w - 1, Math.max(0, i))), Y = (i: number) => y0 + (round ? ((i % h) + h) % h : Math.min(h - 1, Math.max(0, i))), g = (i: number, j: number) => { const q = p.d[(Y(j) * p.w + X(i)) * 3 + ch]; return table ? table[q] : q / 255 }
  return (g(ix, iy) * (1 - kx) + g(ix + 1, iy) * kx) * (1 - ky) + (g(ix, iy + 1) * (1 - kx) + g(ix + 1, iy + 1) * kx) * ky
}
const camos = await pic('camo'), field = (x: number, y: number, layer: number, ch: number) => look4(camos, ch * 512, layer * 512, 512, 512, x, y, 0, true)

/** Every dot of a picture of `w` by `h` that lies in a triangle, or within `more` of a dot outside it. */
function fill(w: number, h: number, a: number[], b: number[], c: number[], more: number, put: (x: number, y: number, i: number, j: number, k: number) => void) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-9) return
  const e0 = Math.hypot(c[0] - b[0], c[1] - b[1]) * more / Math.abs(area), e1 = Math.hypot(c[0] - a[0], c[1] - a[1]) * more / Math.abs(area), e2 = Math.hypot(b[0] - a[0], b[1] - a[1]) * more / Math.abs(area)
  for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - more)); y <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + more)); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - more)); x <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + more)); x++) {
    const px = x + 0.5, py = y + 0.5, i = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area, j = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area, k = 1 - i - j
    if (i >= -e0 && j >= -e1 && k >= -e2) put(x, y, i, j, k)
  }
}

type Isle = { layer: number; x: number; y: number; w: number; h: number; size: number; k: number; tx: number; ty: number }
/** Puts boxes into a square, the tall ones first, each as low as it goes. False if they do not fit. */
function pack(isles: Isle[], size: number, density: number) {
  const gap = 6, boxes = isles.map(i => { i.k = Math.min(1.25, density * i.size); return i }), sky = new Int32Array(size)
  for (const b of [...boxes].sort((p, q) => q.h * q.k - p.h * p.k)) {
    const w = Math.ceil(b.w * b.k) + gap, h = Math.ceil(b.h * b.k) + gap; if (w > size || h > size) return false
    let best = size, bx = -1
    for (let x = 0; x + w <= size; x += 2) { let top = 0; for (let i = x; i < x + w; i++) if (sky[i] > top) { top = sky[i]; if (top >= best) break } if (top < best) { best = top; bx = x } }
    if (bx < 0 || best + h > size) return false
    b.tx = bx + gap / 2; b.ty = best + gap / 2; sky.fill(best + h, bx, bx + w)
  }
  return true
}

async function make(name: string, face: number) {
  const wear = OPERATORS.find((o: any) => o.name === name).wear, look = { ...plain(), ...wear, face }, steps = sewn(look); let r = steps.next(); while (!r.done) r = steps.next()
  const { shape: g, ranges, skin } = r.value as { shape: THREE.BufferGeometry; ranges: [number, number][]; skin: V3 }, A = g.attributes as Record<string, THREE.BufferAttribute>, n = A.position.count, index = g.index!.array, P = A.position.array, KIND = A.kind.array as Uint8Array, UV = A.uv.array as Uint16Array, CUV = A.cuv.array as Int16Array
  const tiles = new Map<string, string>(); for (const [t, layer, q] of outfit(look).tiles) tiles.set(`${layer} ${q}`, t)
  const layerOf = (i: number) => (KIND[i * 4] === 255 ? BADGE : KIND[i * 4] & 15)
  // Which spots of the sheets are used at all, at half their size, and which of them hang together.
  const HALF = 1024, masks = new Map<number, Uint8Array>(), whole = ranges[0][0], end = ranges[2][0] + ranges[2][1], uv = (i: number, size: number) => [(UV[i * 2] / 65535) * size, (UV[i * 2 + 1] / 65535) * size]
  for (let t = whole; t < end; t += 3) { const [a, b, c] = [index[t], index[t + 1], index[t + 2]], l = layerOf(a); let m = masks.get(l); if (!m) masks.set(l, (m = new Uint8Array(HALF * HALF))); fill(HALF, HALF, uv(a, HALF), uv(b, HALF), uv(c, HALF), 1.5, (x, y) => { m![y * HALF + x] = 1 }) }
  const isles: Isle[] = [], owner = new Map<number, Int32Array>()
  for (const [layer, m] of masks) {
    const own = new Int32Array(HALF * HALF).fill(-1); owner.set(layer, own)
    for (let s = 0; s < m.length; s++) if (m[s] && own[s] < 0) {
      const id = isles.length, stack = [s]; own[s] = id; let x0 = HALF, y0 = HALF, x1 = 0, y1 = 0
      while (stack.length) { const q = stack.pop()!, x = q % HALF, y = (q / HALF) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, k = Y * HALF + X; if (X >= 0 && Y >= 0 && X < HALF && Y < HALF && m[k] && own[k] < 0) { own[k] = id; stack.push(k) } } }
      isles.push({ layer, x: x0 * 2, y: y0 * 2, w: (x1 - x0 + 1) * 2, h: (y1 - y0 + 1) * 2, size: 0, k: 1, tx: 0, ty: 0 })
    }
  }
  const isleOf = (i: number) => { const [u, v] = uv(i, HALF), own = owner.get(layerOf(i))!; for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1]]) { const x = Math.floor(u) + dx, y = Math.floor(v) + dy; if (x >= 0 && y >= 0 && x < HALF && y < HALF && own[y * HALF + x] >= 0) return own[y * HALF + x] } return -1 }
  // Every piece gets as many dots for a metre as every other, and heads half as many again: that is where everybody looks.
  const big = isles.map(() => [0, 0, 0]), e = (a: number, b: number, q: number) => P[b * 3 + q] - P[a * 3 + q]
  for (let t = whole; t < ranges[0][0] + ranges[0][1]; t += 3) { const [a, b, c] = [index[t], index[t + 1], index[t + 2]], s = big[isleOf(a)]; if (!s) continue; const [ua, ub, uc] = [a, b, c].map(i => uv(i, 2048)), m = Math.hypot(e(a, b, 1) * e(a, c, 2) - e(a, b, 2) * e(a, c, 1), e(a, b, 2) * e(a, c, 0) - e(a, b, 0) * e(a, c, 2), e(a, b, 0) * e(a, c, 1) - e(a, b, 1) * e(a, c, 0)) / 2; s[0] += m; s[1] += Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1])) / 2; s[2] += m * P[a * 3 + 1] }
  isles.forEach((i, k) => { const [m, u, y] = big[k]; i.size = m > 0 && u > 0 ? Math.sqrt(m / u) * (y / m > 1.58 && i.layer !== BADGE ? 1.5 : 1) : 1e-4 })
  let low = 50, high = 4000; for (let i = 0; i < 24; i++) { const d = (low + high) / 2; if (pack(isles, SIZE, d)) low = d; else high = d } pack(isles, SIZE, low)
  const to = new Float32Array(n * 2), place = (i: number) => { const s = isles[isleOf(i)], [u, v] = uv(i, 2048); return s ? [s.tx + (u - s.x) * s.k, s.ty + (v - s.y) * s.k] : [0, 0] }
  const seen = new Uint8Array(n); for (let t = whole; t < end; t++) { const i = index[t]; if (!seen[i]) { seen[i] = 1; const [x, y] = place(i); to[i * 2] = x; to[i * 2 + 1] = y } }

  // The painting.
  const colour = new Float32Array(SIZE * SIZE * 4), slope = new Float32Array(SIZE * SIZE * 2), stuff = new Float32Array(SIZE * SIZE * 4), near = new Float32Array(SIZE * SIZE).fill(1e9), { cloth, pouch, gear, boot, tints: T } = colours(look), [lx, ly] = lot(look), span = 1 / low
  const sheets = new Map<string, [Pic, Pic, Pic]>(); for (const t of new Set(tiles.values())) sheets.set(t, [await pic(`${t}_c`), await pic(`${t}_n`), await pic(`${t}_m`)])
  const dyed = (x: number, y: number): V3 => { if (!look.camo) return cloth; const k = look.camo === 5 ? 2.5 : look.camo === 8 ? 2.2 : 1.7, w = [0, 1, 2].map(c => clamp((field(x * k, y * k, look.camo - 1, c) - 0.5) / 0.03 + 0.5)); let o = cloth; for (let q = 0; q < 3; q++) o = o.map((v, c) => v + (T[q][c] - v) * w[q]) as V3; return o }
  const dot = (o: number, i: number, su: number, sv: number, cx: number, cy: number, body: V3, band: number, openness: number) => {
    const type = KIND[i * 4 + 1], badge = KIND[i * 4] === 255, layer = KIND[i * 4] & 15, piece = badge ? 0 : KIND[i * 4] >> 4, is = (b: number) => (type & b) !== 0 && !badge
    let raw: V3 = [0.03, 0.033, 0.038], what = [0, 0, 0, 0.78], sx = 0, sy = 0, side = 0, glow = 0
    if (badge) {
      // A dark field with a hem and two bars in the side's colour: whose patch it is, is their business.
      const u = su, v = sv, left = u < 0.5, x = left ? u * 2 : u < 0.875 && v < 0.75 ? (u - 0.5) / 0.375 : 0, y = left ? v : v / 0.75, edge = Math.min(x, y, 1 - x, 1 - y)
      if (edge > 0 && edge < 0.06) { raw = [0.12, 0.12, 0.12]; side = 1 } else if (edge > 0 && ((Math.abs(y - 0.32 - Math.abs(x - 0.5) * 0.5) < 0.06) || Math.abs(y - 0.55 - Math.abs(x - 0.5) * 0.5) < 0.06) && Math.abs(x - 0.5) < 0.3) raw = [0.42, 0.42, 0.4]
      what = [0, 0, 0, 0.78]
    } else {
      const tile = tiles.get(`${layer} ${(su >= 0.5 ? 1 : 0) + (sv >= 0.5 ? 2 : 0)}`), s = tile && sheets.get(tile); if (!s) return
      const u = (su * 2) % 1, v = (sv * 2) % 1, half = TILE / 2; raw = [0, 1, 2].map(c => look4(s[0], 0, 0, TILE, TILE, u, v, c, false, LINEAR)) as V3
      sx = look4(s[1], 0, 0, TILE, TILE, u, v, 0) * 2 - 1; sy = look4(s[1], TILE, 0, TILE, TILE, u, v, 0) * 2 - 1
      what = [[0, 0], [half, 0], [0, half], [half, half]].map(([x, y]) => look4(s[2], x, y, half, half, u, v, 0))
    }
    const flesh = is(SKIN), eye = is(EYE)
    if (flesh && layer < 4) raw = raw.map((c, k) => c * skin[k]) as V3
    if (flesh) { const l = light(...raw), k = Math.max(0.95 - 0.8 * l, 0.58); raw = raw.map(c => (l + (c - l) * 0.72) * k) as V3 }
    const dye = Math.min(what[0] + what[1] + what[2], 1); let shade = raw[1]; const rubbed = dye * clamp(((raw[0] - shade) * 1.35) / (1.02 - shade)); let dusty = dye * clamp(((raw[2] - shade) * 1.35) / (1.02 - shade)); shade *= piece === PACK ? 5 : 2
    const fine = [0, 1, 2].map(c => field(cx * 3.1, cy * 3.1, 4, c) - [0.432, 0.303, 0.24][c]), wide = [0, 1, 2].map(c => field(cx + 0.37, cy + 0.37, 4, c) - [0.432, 0.303, 0.24][c]), stain = dyed(cx, cy)
    let vest: V3 = [SIDE, SIDE, SIDE], own = 1; if (piece === POUCH) { own = 0.94 * clamp(body[1] * 16 - 16); vest = pouch.map(c => c + (SIDE * 0.62 - c) * own) as V3 } else if (piece === SHOULDER) vest = [SIDE * 1.5, SIDE * 1.5, SIDE * 1.5]
    if (!badge) side = what[1] * own
    const low = body[1] < 0.3 ? boot : gear, warm = [0.12, 0.04, -0.12]
    raw = raw.map((c, k) => c * (1 - dye) + (stain[k] * what[0] + vest[k] * what[1] + low[k] * what[2]) * (shade + shade * (wide[0] * 0.44 + fine[1] * 0.2 + wide[2] * warm[k]))) as V3
    const steel = (layer === 2 || layer === 8) && !badge ? (1 - dye) * clamp((0.485 - what[3]) * 22) : 0; raw = raw.map(c => c * (1 - 0.5 * steel)) as V3
    { const l = light(...raw); raw = raw.map(c => c + rubbed * (c * 0.15 + l * 0.33 + 0.007)) as V3 }
    const speck = fine[0] + 0.432, ground = clamp(1.05 - body[1] * 2.5); dusty *= 0.55 + speck
    if (!badge) { const k = Math.max(dusty * 0.27, ground * (0.07 + 0.3 * speck)); raw = raw.map((c, q) => c + (Math.min([0.108, 0.091, 0.069][q], c * 2.2 + 0.008) - c) * k) as V3 }
    if (type & 4) { raw = raw.map(c => c * 1.6) as V3; side = 1 }
    // Strips in the side's pure colour: round the helmet, and across the back.
    if (piece === SHELL || piece === BACK) { let strip = piece === SHELL ? (layer === 8 || layer === 11 ? 0.0135 - Math.abs(body[1] - 1.768) : -1) : Math.min(0.032 - Math.abs(body[1] - 1.37), 0.105 - Math.abs(body[0])); strip = clamp(strip / span + 0.5); const l = SIDE * 2.6 * clamp(shade, 0.3, 1.2); raw = raw.map(c => c + (l - c) * strip) as V3; side = Math.max(side, strip) }
    // The band on each upper arm, between two dark seams, with a line of light.
    if (band > 0.5 && band < 0.84 && !badge) {
      const off = Math.abs(band * 0.3 - 0.2), in0 = clamp((0.0325 - off) / span + 0.5), in1 = clamp((0.0285 - off) / span + 0.5), folds = clamp(light(...raw) / Math.max(light(...stain), 0.02), 0.45, 1.3), l = (0.02 + (0.24 - 0.02) * in1) * folds
      raw = raw.map(c => c + (l - c) * in0) as V3; side = Math.max(side * (1 - in0), in1); glow = clamp((0.0042 - off) / span + 0.5) * 0.45
    }
    if (type & LAMP) { glow = Math.max(glow, clamp(shade * 0.75)); side = 1 }
    const steep = Math.hypot(sx, sy), held = eye ? 0.3 : 1; if (!badge) raw = raw.map(c => c * (1 - held * (flesh || eye ? 0 : 0.36) * smooth(steep, 0.12, 0.75))) as V3
    let rough = eye ? 0.1 : flesh ? clamp((what[3] - 0.7) * 1.7 + 0.64 + fine[0] * 0.1, 0.42, 0.8) : what[3] - rubbed * 0.26 + dusty * 0.1 + dye * fine[2] * 0.28 - steel * 0.06
    colour.set([...raw, side], o * 4); slope.set([sx * held * 1.15, sy * held * 1.15], o * 2); stuff.set([badge ? 1 : openness, clamp(rough, 0.05), is(METAL) ? 0.75 : steel * 0.7, glow], o * 4)
  }
  for (let t = whole; t < ranges[0][0] + ranges[0][1]; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], q = v.map(i => [to[i * 2], to[i * 2 + 1]]), s = v.map(i => uv(i, 1)), w = (f: (i: number) => number, a: number, b: number, c: number) => f(v[0]) * a + f(v[1]) * b + f(v[2]) * c
    fill(SIZE, SIZE, q[0], q[1], q[2], 1.2, (x, y, a, b, c) => {
      const o = y * SIZE + x, out = Math.max(0, -a, -b, -c); if (near[o] <= out) return; near[o] = out
      const A = clamp(a), B = clamp(b), C = clamp(c), all = A + B + C, [i, j, k] = [A / all, B / all, C / all], f = (g: (i: number) => number) => w(g, i, j, k), cu = 32767 / 8000 / 32767
      dot(o, v[0], s[0][0] * a + s[1][0] * b + s[2][0] * c, s[0][1] * a + s[1][1] * b + s[2][1] * c, f(i => CUV[i * 2]) * cu + lx, f(i => CUV[i * 2 + 1]) * cu + ly, [f(i => P[i * 3]), f(i => P[i * 3 + 1]), f(i => P[i * 3 + 2])], f(i => KIND[i * 4 + 2]) / 255, f(i => KIND[i * 4 + 3]) / 255)
    })
  }
  // Round every piece its own edge goes on for a while, and the rest is the middle of everything, so that nothing foreign shows from afar.
  let edge: number[] = []; const has = new Uint8Array(SIZE * SIZE); for (let o = 0; o < has.length; o++) if (near[o] < 1e9) has[o] = 1
  for (let ring = 0; ring < 24; ring++) { const more: [number, number][] = []; for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const o = y * SIZE + x; if (has[o]) continue; const f = x && has[o - 1] ? o - 1 : x < SIZE - 1 && has[o + 1] ? o + 1 : y && has[o - SIZE] ? o - SIZE : y < SIZE - 1 && has[o + SIZE] ? o + SIZE : -1; if (f >= 0) more.push([o, f]) } if (!more.length) break; for (const [o, f] of more) { colour.copyWithin(o * 4, f * 4, f * 4 + 4); slope.copyWithin(o * 2, f * 2, f * 2 + 2); stuff.copyWithin(o * 4, f * 4, f * 4 + 4); has[o] = 1 } } void edge
  const mean = [0, 0, 0, 0]; let m = 0; for (let o = 0; o < has.length; o += 7) if (near[o] < 1e9) { m++; for (let c = 0; c < 4; c++) mean[c] += colour[o * 4 + c] }
  const c8 = new Uint8Array(SIZE * SIZE * 4), n8 = new Uint8Array(SIZE * SIZE * 4), s8 = new Uint8Array(SIZE * SIZE * 4)
  for (let o = 0; o < SIZE * SIZE; o++) {
    if (!has[o]) { for (let c = 0; c < 4; c++) colour[o * 4 + c] = mean[c] / m; stuff.set([1, 0.8, 0, 0], o * 4) }
    for (let c = 0; c < 3; c++) c8[o * 4 + c] = srgb(colour[o * 4 + c]); c8[o * 4 + 3] = clamp(colour[o * 4 + 3]) * 255
    let x = slope[o * 2], y = slope[o * 2 + 1]; const l = Math.hypot(x, y); if (l > 0.97) { x *= 0.97 / l; y *= 0.97 / l } n8.set([x * 127.5 + 127.5, y * 127.5 + 127.5, Math.sqrt(1 - x * x - y * y) * 127.5 + 127.5, 255], o * 4)
    for (let c = 0; c < 4; c++) s8[o * 4 + c] = clamp(stuff[o * 4 + c]) * 255
  }
  const id = name.toLowerCase(); await Bun.write(`${WORK}/out/${id}_colour.rgba`, c8); await Bun.write(`${WORK}/out/${id}_slope.rgba`, n8); await Bun.write(`${WORK}/out/${id}_stuff.rgba`, s8)

  // The mesh: one skeleton, three levels of detail, each with only the corners it uses.
  const glb = new Glb(), J = glb.json, bones = (NAMES as string[]).map((b, i) => { const p = PARENT[i], a = REST[i], o = p < 0 ? [0, 0, 0] : REST[p]; return glb.node({ name: b, translation: a.map((v: number, k: number) => v - o[k]), children: [] }) })
  PARENT.forEach((p: number, i: number) => { if (p >= 0) J.nodes[bones[p]].children.push(bones[i]) })
  // One more, which bends nothing: where the gun is in the right hand.
  const gun = glb.node({ name: 'gun' }); J.nodes[bones[NAMES.indexOf('handR')]].children.push(gun)
  for (const b of J.nodes) if (!b.children?.length) delete b.children
  const joints = [...bones, gun], inverse = new Float32Array(joints.length * 16), hand = REST[NAMES.indexOf('handR')]
  joints.forEach((_, i) => { const p = i < bones.length ? REST[i] : hand; inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16) })
  J.skins = [{ joints, inverseBindMatrices: glb.add(inverse, 'MAT4'), skeleton: bones[0] }]
  const made = ranges.map(([from, size], l) => {
    const { from: v, index: tri } = used(index.slice(from, from + size)), pos = new Float32Array(v.length * 3), nor = new Float32Array(v.length * 3), tex = new Float32Array(v.length * 2), jo = new Uint8Array(v.length * 4), we = new Uint8Array(v.length * 4), N = A.normal.array
    v.forEach((i, k) => {
      const l = Math.hypot(N[i * 4], N[i * 4 + 1], N[i * 4 + 2]) || 1, w = [0, 1, 2, 3].map(q => A.skinWeight.array[i * 4 + q]), all = w.reduce((a, b) => a + b) || 1, big = w.indexOf(Math.max(...w)), eight = w.map(x => Math.round((x / all) * 255)); eight[big] += 255 - eight.reduce((a, b) => a + b)
      for (let q = 0; q < 3; q++) { pos[k * 3 + q] = P[i * 3 + q]; nor[k * 3 + q] = N[i * 4 + q] / l } tex[k * 2] = to[i * 2] / SIZE; tex[k * 2 + 1] = to[i * 2 + 1] / SIZE
      for (let q = 0; q < 4; q++) { we[k * 4 + q] = eight[q]; jo[k * 4 + q] = eight[q] ? A.skinIndex.array[i * 4 + q] : 0 }
    })
    console.log(`${name} level ${l}: ${v.length} corners, ${size / 3} triangles`)
    J.meshes.push({ name: `lod${l}`, primitives: [{ attributes: { POSITION: glb.add(pos, 'VEC3', { bounds: true }), NORMAL: glb.add(nor, 'VEC3'), TEXCOORD_0: glb.add(tex, 'VEC2'), JOINTS_0: glb.add(jo, 'VEC4'), WEIGHTS_0: glb.add(we, 'VEC4', { normalized: true }) }, indices: glb.add(tri, 'SCALAR') }] })
    return glb.node({ name: `lod${l}`, mesh: l, skin: 0 })
  })
  J.scenes[0].nodes = [bones[0], ...made]
  await glb.save(`${WORK}/out/${id}.glb`); console.log(`${name}: ${isles.length} pieces, ${low.toFixed(0)} dots a metre`)
}
await parts; await breath()
// One of them, or all: each is a minute's work of its own, so build.sh has them made side by side.
const asked = process.argv.slice(2); for (const [name, face] of MEN) if (!asked.length || asked.includes(name)) await make(name, face)
process.exit(0)
