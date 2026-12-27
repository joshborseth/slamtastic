/** What lies flat on walls and floors: dirt, leaks and cracks that darken them, and paint, signs and posters on top. One sheet and one draw for each. */
import * as THREE from 'three'
import { groundAt, type Decal, type GameMap, type Sign, type V3 } from '../../shared/map.ts'
import { LIGHT_WIDTH, type Patches, type Patch } from '../../shared/mesh.ts'
import { EMBLEMS, paint, type EmblemId } from '../ui/emblems.ts'
import { AIR, air } from './air.ts'
import { breath } from './breath.ts'
import { lit, painted, texture } from './materials.ts'
import { press } from './squeeze.ts'
import { dice } from '../sums.ts'
import { travel } from './travel.ts'

/** The cells of public/tex/grime.webp, made by tools/grime.py. */
const GRIME = ['leak', 'rust', 'dirt', 'moss', 'crack', 'scorch', 'oil', 'rustpatch']
const WIDTH = 2048, FINE = 200, FACE = '"Barlow Condensed", Impact, sans-serif'
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

type G = CanvasRenderingContext2D
/** Text as large as the box allows. */
function words(g: G, text: string, x: number, y: number, w: number, h: number, weight = 800) {
  let size = h
  do g.font = `${weight} ${size}px ${FACE}`; while (g.measureText(text).width > w && (size *= 0.95) > 6)
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h * 0.54)
}
const stripes = (g: G, x: number, y: number, w: number, h: number, a: string, b: string, step: number) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b; for (let i = -h; i < w + h; i += step * 2) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.lineTo(x + i + h + step, y); g.lineTo(x + i + step, y + h); g.fill() } g.restore() }
/** Paint that has been out in the weather loses flakes. */
function flake(g: G, w: number, h: number, seed: number, much: number) {
  const rnd = dice(seed); g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 900 * much; i++) { g.globalAlpha = rnd() * 0.6; const r = rnd() ** 3 * Math.min(w, h) * 0.07 + 0.6; g.fillRect(rnd() * w, rnd() * h, r * (1 + rnd() * 3), r) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'
}
/** Posters of our own world: headline, line below, colours, emblem. */
const POSTERS: [string, string, string, string, string, EmblemId][] = [
  ['VANGUARD', 'HOLD THE LINE', '#0d2f63', '#e9f2ff', '#2f9bff', 'vanguard'], ['REDLINE', 'NO BRAKES', '#c22a12', '#fff0d8', '#ffb21f', 'redline'], ['DEAD CALM', 'LIVE AT THE PIER', '#e9dfc6', '#16181c', '#c22a12', 'skull'],
  ['NIGHT WATCH', 'KEEP YOUR LIGHTS OFF', '#171a3c', '#ffd35a', '#5b5fd6', 'owl'], ['DEEP END', 'DIVING AND SALVAGE', '#0f6f86', '#f2fbff', '#ffd35a', 'shark'], ['TALON', 'AIR FREIGHT', '#f0b53a', '#1c140c', '#b3261e', 'hawk'],
]
function drawDecal(g: G, d: Decal, w: number, h: number, seed: number) {
  const color = hex(d.tint ?? 0xf0e8d6), [kind, more = ''] = d.kind.split(':'); g.fillStyle = color
  if (kind === 'arrow') { g.beginPath(); for (const [x, y] of [[0.5, 0.04], [0.94, 0.44], [0.66, 0.44], [0.66, 0.96], [0.34, 0.96], [0.34, 0.44], [0.06, 0.44]]) g.lineTo(x * w, y * h); g.fill() }
  else if (kind === 'stripes') stripes(g, 0, 0, w, h, hex(d.tint ?? 0xf2b81c), '#17181a', Math.min(w, h) * 0.45)
  else if (kind === 'line') g.fillRect(0, 0, w, h)
  else if (kind === 'box') { g.strokeStyle = color; g.lineWidth = Math.min(w, h) * 0.06; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth) }
  else if (kind === 'circle') { g.strokeStyle = color; g.lineWidth = w * 0.07; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.45, 0, 0, 7); g.stroke() }
  else if (kind === 'cross') { g.strokeStyle = color; g.lineWidth = w * 0.14; g.beginPath(); g.moveTo(w * 0.1, h * 0.1); g.lineTo(w * 0.9, h * 0.9); g.moveTo(w * 0.9, h * 0.1); g.lineTo(w * 0.1, h * 0.9); g.stroke() }
  else if (kind === 'text') words(g, more, 0, 0, w, h)
  else if (kind === 'emblem') { const s = Math.min(w, h); if (more in EMBLEMS) paint(g, more as EmblemId, (w - s) / 2, (h - s) / 2, s, undefined, 4) }
  else if (kind === 'poster' || kind === 'travel') {
    const rnd = dice(seed); let head: string, sub: string, ink: string
    if (kind === 'travel') ({ head, sub, ink } = travel(g, Number(more) || 0, w, h, seed))
    else { let back: string, warm: string, pic: EmblemId; [head, sub, back, ink, warm, pic] = POSTERS[(Number(more) || 0) % POSTERS.length]; g.fillStyle = back; g.fillRect(0, 0, w, h); g.fillStyle = warm; g.beginPath(); g.arc(w / 2, h * 0.42, w * 0.4, 0, 7); g.fill(); const s = w * 0.72; paint(g, pic, (w - s) / 2, h * 0.42 - s / 2, s, undefined, 4) }
    g.fillStyle = ink; words(g, head, w * 0.06, h * 0.72, w * 0.88, h * 0.15); words(g, sub, w * 0.1, h * 0.87, w * 0.8, h * 0.07, 600); g.strokeStyle = ink; g.lineWidth = w * 0.012; g.strokeRect(w * 0.04, w * 0.04, w * 0.92, h - w * 0.08)
    // Folds, sun and torn corners.
    g.fillStyle = 'rgba(255,240,210,.14)'; g.fillRect(0, 0, w, h); for (const y of [0.33, 0.66]) { const f = g.createLinearGradient(0, h * y - 5, 0, h * y + 5); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.5, 'rgba(0,0,0,.3)'); f.addColorStop(0.55, 'rgba(255,255,255,.25)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, h * y - 5, w, 10) }
    g.globalCompositeOperation = 'destination-out'
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const r = w * rnd() ** 2 * 0.3; g.beginPath(); g.moveTo(x * w, y * h); for (let a = 0; a <= 6; a++) { const q = (a / 6) * Math.PI / 2, l = r * (0.7 + rnd() * 0.6); g.lineTo(x * w + (x ? -1 : 1) * Math.cos(q) * l, y * h + (y ? -1 : 1) * Math.sin(q) * l) } g.fill() }
    g.globalCompositeOperation = 'source-over'
  }
  if (kind !== 'poster' && kind !== 'travel') flake(g, w, h, seed, kind === 'emblem' ? 0.6 : 1)
}
function drawSign(g: G, s: Sign, w: number, h: number, seed: number) {
  if (s.style === 'board') {
    // Enamel on steel: a rim, four screws, rust at the edge.
    g.fillStyle = '#1b2126'; g.fillRect(0, 0, w, h); g.fillStyle = '#26333b'; g.fillRect(w * 0.012, h * 0.05, w * 0.976, h * 0.9); g.strokeStyle = s.color; g.lineWidth = h * 0.03; g.strokeRect(h * 0.11, h * 0.11, w - h * 0.22, h * 0.78)
    g.fillStyle = s.color; words(g, s.text, h * 0.3, h * 0.18, w - h * 0.6, h * 0.64); g.fillStyle = '#8b8f92'; for (const x of [h * 0.055, w - h * 0.055]) for (const y of [0.07, 0.93]) { g.beginPath(); g.arc(x, h * y, h * 0.022, 0, 7); g.fill() }
    flake(g, w, h, seed, 0.25); return
  }
  const pad = s.style === 'hazard' ? h * 0.2 : 0
  if (pad) { stripes(g, 0, 0, w, pad * 0.72, '#f2b81c', '#17181a', pad * 0.6); stripes(g, 0, h - pad * 0.72, w, pad * 0.72, '#f2b81c', '#17181a', pad * 0.6) }
  g.fillStyle = s.color; words(g, s.text, 0, pad, w * 0.97, h - pad * 2, s.style === 'paint' ? 600 : 800)
  // Bridges, as a stencil needs them.
  if (!s.style || s.style === 'stencil') { g.globalCompositeOperation = 'destination-out'; const n = Math.max(6, Math.round(w / h) * 5); g.fillRect(0, h * 0.515, w, h * 0.022); for (let i = 1; i < n; i++) if (i % 3 === 0) g.fillRect((i / n) * w, 0, h * 0.02, h); g.globalCompositeOperation = 'source-over' }
  flake(g, w, h, seed, 1)
}

/** Rain that has not dried yet: a damp rim, and in the middle still water that mirrors the sky. */
const PUDDLE = { key: 'puddle', fragment: [['#include <map_fragment>', `
  float still = 1.0 - length( vMapUv * 2.0 - 1.0 ) + ( texture2D( map, vWorld.xz * 0.19 ).r * 0.75 + texture2D( map, vWorld.zx * 0.061 ).r * 0.6 - 0.66 ) * 0.95, damp = smoothstep( 0.04, 0.42, still ), pool = smoothstep( 0.36, 0.41, still );
  diffuseColor = vec4( vec3( 0.022, 0.023, 0.022 ), damp * 0.42 + pool * 0.42 );`], ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.75, 0.03, pool );']] as [string, string][] }

/** Where no rain falls nobody works out what a pool mirrors. Far off that is hardly ever the sky but what stands around, in the light of the place, and only near one's feet the sky. It has dried in from the edge. */
const DRY = { key: 'puddle dry', fragment: [[PUDDLE.fragment[0][0], PUDDLE.fragment[0][1].replace('0.36, 0.41', '0.34, 0.52')], PUDDLE.fragment[1], ['#include <lights_fragment_end>', `
  #ifdef USE_ENVMAP
    vec3 go = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ); float level = max( length( go.xz ), 0.01 );
    // By night a lamp may light the ground here and nothing else: what stands around is then hardly brighter than the sky.
    vec3 around = irradiance * 0.17; around *= min( 1.0, 0.6 * dot( radiance, vec3( 0.333 ) ) / max( dot( around, vec3( 0.333 ) ), 0.0001 ) );
    radiance = mix( around, radiance, smoothstep( - 0.08, 0.12, go.y / level - 0.3 - 0.4 * textureLod( map, go.xz / level * 0.3, 2.0 ).r ) );
  #endif
  #include <lights_fragment_end>`]] as [string, string][] }

type Batch = { pos: number[]; nor: number[]; uv: number[]; uv1: number[]; tint: number[]; idx: number[] }
const batch = (): Batch => ({ pos: [], nor: [], uv: [], uv1: [], tint: [], idx: [] })

/** `out` makes something that knows the weather. */
export async function decals(map: GameMap, mesh: Patches, light: THREE.Texture | null, out: <T>(make: () => T) => T) {
  const group = new THREE.Group(), trash: { dispose(): void }[] = [], walls = mesh.patches.filter(p => p.kind === 'flat') as Extract<Patch, { kind: 'flat' }>[], g = map.ground, sheet = mesh.ground
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  /** Which face of the map lies under a place, and with it which light. */
  const under = (p: V3, n: V3) => walls.find(w => {
    if (dot(w.n, n) < 0.995) return false
    const d: V3 = [p[0] - w.o[0], p[1] - w.o[1], p[2] - w.o[2]], a = dot(d, w.du) / dot(w.du, w.du), b = dot(d, w.dv) / dot(w.dv, w.dv)
    return Math.abs(dot(d, w.n)) < 0.06 && a > -0.5 && b > -0.5 && a < w.w - 0.5 && b < w.h - 0.5
  })
  /** Lays a rectangle on a wall or over the ground. `cell` is where its picture lies, from 0 to 1. */
  const lay = (at: V3, yaw: number, up: number, turn: number, w: number, h: number, cell: number[], tint: [number, number, number, number], into: (mapped: boolean) => Batch) => {
    const s = Math.sin(yaw), c = Math.cos(yaw), out: V3 = up ? [0, up, 0] : [s, 0, c], ct = Math.cos(turn), st = Math.sin(turn)
    // On a floor the top of the picture points where `yaw` faces.
    const across: V3 = up ? [-c * up, 0, s * up] : [c, 0, -s], rise: V3 = up ? [s, 0, c] : [0, 1, 0]
    const x1: V3 = [0, 1, 2].map(i => across[i] * ct + rise[i] * st) as V3, y1: V3 = [0, 1, 2].map(i => rise[i] * ct - across[i] * st) as V3
    const drape = up === 1 && g && groundAt(g, at[0], at[2]) && Math.abs(groundAt(g, at[0], at[2])!.y - at[1]) < 0.35, wall = drape ? undefined : under(at, out), t = into(!!wall || (!!drape && !!sheet)), first = t.pos.length / 3
    const n = drape ? Math.max(1, Math.ceil(Math.max(w, h) / g!.step / 0.7)) : 1
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = i / n, b = j / n, p: V3 = [0, 1, 2].map(k => at[k] + x1[k] * (a - 0.5) * w + y1[k] * (0.5 - b) * h + out[k] * 0.006) as V3; let q = out
      if (drape) { const f = groundAt(g!, p[0], p[2]); if (f) { p[1] = f.y + 0.012; q = f.n } }
      t.pos.push(...p); t.nor.push(...q); t.uv.push(cell[0] + a * (cell[2] - cell[0]), cell[1] + b * (cell[3] - cell[1])); t.tint.push(...tint)
      if (wall) { const d: V3 = [p[0] - wall.o[0], p[1] - wall.o[1], p[2] - wall.o[2]], u = dot(d, wall.du) / dot(wall.du, wall.du), v = dot(d, wall.dv) / dot(wall.dv, wall.dv); t.uv1.push((wall.x + 0.5 + Math.max(0, Math.min(wall.w - 1, u))) / LIGHT_WIDTH, (wall.y + 0.5 + Math.max(0, Math.min(wall.h - 1, v))) / mesh.height) }
      else if (drape && sheet) t.uv1.push((sheet.x + 0.5 + ((p[0] - g!.x0) / ((g!.nx - 1) * g!.step)) * (sheet.w - 1)) / LIGHT_WIDTH, (sheet.y + 0.5 + ((p[2] - g!.z0) / ((g!.nz - 1) * g!.step)) * (sheet.h - 1)) / mesh.height)
      else t.uv1.push(0, 0)
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = first + j * (n + 1) + i, b = a + n + 1; t.idx.push(a, b, b + 1, a, b + 1, a + 1) }
  }

  const dark = batch(), coats = [batch(), batch()], pools = [batch(), batch()], all = map.decals ?? []
  for (const d of all) {
    const i = GRIME.indexOf(d.kind); if (i < 0) continue
    // Pictures from files count from the bottom.
    const x = (i % 4) / 4, y = Math.floor(i / 4) / 2, e = 0.002, flip = (Math.round(d.at[0] * 7 + d.at[2] * 13) & 1) === 1, c = new THREE.Color(d.tint ?? 0xffffff)
    lay(d.at, d.yaw, d.up ?? 0, d.turn ?? 0, d.w, d.h, flip ? [x + 0.25 - e, 1 - y - e, x + e, 0.5 - y + e] : [x + e, 1 - y - e, x + 0.25 - e, 0.5 - y + e], [c.r, c.g, c.b, d.fade ?? 1], () => dark)
  }
  // Paint and signs share one sheet, and the same picture is painted once.
  const spots = new Map<string, { x: number; y: number; w: number; h: number; draw: (g: G, w: number, h: number, seed: number) => void }>(); let x = 0, y = 0, row = 0
  const spot = (key: string, w: number, h: number, draw: (g: G, w: number, h: number, seed: number) => void) => {
    let s = spots.get(key); if (s) return s
    const k = Math.min(1, 1016 / (w * FINE), 512 / (h * FINE)), pw = Math.ceil(w * FINE * k), ph = Math.ceil(h * FINE * k)
    if (x + pw + 8 > WIDTH) { x = 0; y += row; row = 0 }
    s = { x: x + 4, y: y + 4, w: pw, h: ph, draw }; spots.set(key, s); x += pw + 8; row = Math.max(row, ph + 8)
    return s
  }
  const jobs: (() => void)[] = []
  const put = (s: { x: number; y: number; w: number; h: number }, at: V3, yaw: number, up: number, turn: number, w: number, h: number, fade: number) => jobs.push(() => lay(at, yaw, up, turn, w, h, [s.x / WIDTH, s.y / high, (s.x + s.w) / WIDTH, (s.y + s.h) / high], [1, 1, 1, fade], mapped => coats[mapped && light ? 0 : 1]))
  for (const d of all) if (d.kind === 'puddle') lay(d.at, d.yaw, 1, d.turn ?? 0, d.w, d.h, [0, 0, 1, 1], [1, 1, 1, d.fade ?? 1], mapped => pools[mapped ? 0 : 1])
  for (const d of all) if (d.kind !== 'puddle' && !GRIME.includes(d.kind)) put(spot(`${d.kind}|${d.w}|${d.h}|${d.tint}`, d.w, d.h, (g, w, h, seed) => drawDecal(g, d, w, h, seed)), d.at, d.yaw, d.up ?? 0, d.turn ?? 0, d.w, d.h, d.fade ?? 1)
  for (const s of map.signs) put(spot(`${s.text}|${s.w}|${s.h}|${s.color}|${s.style}`, s.w, s.h, (g, w, h, seed) => drawSign(g, s, w, h, seed)), s.at, s.yaw, 0, 0, s.w, s.h, 1)
  const high = Math.ceil(Math.max(4, y + row) / 16) * 16
  await breath(); for (const j of jobs) j()

  const add = (t: Batch, m: THREE.Material, order: number) => {
    const geo = new THREE.BufferGeometry(), put = (n: string, a: number[], size: number) => geo.setAttribute(n, new THREE.Float32BufferAttribute(a, size))
    put('position', t.pos, 3); put('normal', t.nor, 3); put('uv', t.uv, 2); put('uv1', t.uv1, 2); put('color', t.tint, 4); geo.setIndex(t.idx)
    const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.decals = true
    group.add(o); trash.push(geo, m)
  }
  if (dark.idx.length) add(dark, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, uniforms: { ...air, uMap: { value: texture('/tex/grime.webp', true) } },
    vertexShader: 'attribute vec4 color; varying vec2 vUv; varying vec4 vTint; varying vec3 vAt; void main() { vUv = uv; vTint = color; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; varying vec4 vTint; varying vec3 vAt; uniform sampler2D uMap; ${AIR}\nvoid main() { vec3 c = texture2D( uMap, vUv ).rgb; float deep = 1.0 - dot( c, vec3( 0.3333 ) ); c = mix( c, c * vTint.rgb, deep ); gl_FragColor = vec4( mix( vec3( 1.0 ), c, vTint.a * ( 1.0 - hazeAt( vAt, cameraPosition ) ) ), 1.0 ); }`,
  }), -900)
  pools.forEach((t, i) => { if (t.idx.length) add(t, out(() => lit(new THREE.MeshStandardMaterial({ map: texture('/tex/clouds.webp'), lightMap: i ? null : light, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }), !i && !!light, map.weather === 'rain' ? PUDDLE : DRY)), -899) })
  if (jobs.length) {
    // All on the processor: fetching each picture back from the card would make the page wait for it.
    const board = document.createElement('canvas'); board.width = WIDTH; board.height = high; const g2 = board.getContext('2d', { willReadFrequently: true })!; let seed = 5
    for (const s of spots.values()) { await breath(); const one = document.createElement('canvas'); one.width = s.w; one.height = s.h; s.draw(one.getContext('2d', { willReadFrequently: true })!, s.w, s.h, seed++); g2.drawImage(one, s.x, s.y) }
    await breath(); const pic = painted(board); trash.push({ dispose: () => press.drop(pic) }); await breath()
    coats.forEach((t, i) => { if (t.idx.length) add(t, out(() => lit(new THREE.MeshStandardMaterial({ map: pic, lightMap: i ? null : light, vertexColors: true, transparent: true, roughness: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), !i && !!light, { key: 'paint' })), -890) })
  }
  return { group, dispose() { for (const t of trash) t.dispose() } }
}
