/** Banners, awnings, sails and strings of flags. All of a map in one mesh, painted into one sheet, moved by the wind while drawing. */
import * as THREE from 'three'
import type { Cloth, GameMap } from '../../shared/map.ts'
import { EMBLEMS, paint, type EmblemId } from '../ui/emblems.ts'
import { lit, painted, shared, texture } from './materials.ts'
import { breath } from './breath.ts'
import { told } from './sun.ts'
import { WIND, wind } from './wind.ts'
import { dice } from '../sums.ts'

type V = THREE.Vector3
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

const WIDTH = 2048, FINE = 230
/** One painted cloth on the sheet: where it lies, in pixels. */
type Spot = { x: number; y: number; w: number; h: number }

/** Weather: sun has bleached the top, dirt has gathered below, and rain has run down. */
function wear(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) {
  g.globalCompositeOperation = 'source-atop'
  const fade = g.createLinearGradient(0, 0, 0, h)
  fade.addColorStop(0, 'rgba(255,240,210,.16)'); fade.addColorStop(0.35, 'rgba(255,240,210,0)'); fade.addColorStop(0.7, 'rgba(40,26,12,0)'); fade.addColorStop(1, 'rgba(40,26,12,.42)')
  g.fillStyle = fade; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 26; i++) { const r = (0.05 + rnd() * 0.2) * w, x = rnd() * w, y = rnd() * h, s = g.createRadialGradient(x, y, 0, x, y, r), dark = rnd() < 0.7; s.addColorStop(0, dark ? 'rgba(50,34,18,.16)' : 'rgba(255,236,200,.1)'); s.addColorStop(1, 'rgba(50,34,18,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2) }
  for (let i = 0; i < 22; i++) { const x = rnd() * w, y = rnd() * h * 0.6, l = (0.15 + rnd() * 0.5) * h, s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, 'rgba(40,28,16,.2)'); s.addColorStop(1, 'rgba(40,28,16,0)'); g.fillStyle = s; g.fillRect(x, y, 1 + rnd() * 5, l) }
  g.globalCompositeOperation = 'source-over'
}
/** Tears the lower edge into strips, and moth holes above it. */
function tear(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, deep: number) {
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.strokeStyle = '#000'
  g.beginPath(); g.moveTo(-2, h + 2); g.lineTo(-2, h * (1 - deep * rnd() * 0.5))
  for (let x = 0; x < w;) {
    const strip = w * (0.03 + rnd() * 0.09), y = h * (1 - deep * (0.08 + rnd() ** 2 * 0.55))
    g.lineTo(x + strip * 0.25, y); g.lineTo(x + strip * 0.6, y + h * deep * (rnd() - 0.4) * 0.08); x += strip
    if (rnd() < 0.6) { const up = h * (1 - deep * (0.4 + rnd() * 0.9)); g.lineTo(x - 1, y); g.lineTo(x + w * 0.004, up); g.lineTo(x + w * 0.012, y) }
  }
  g.lineTo(w + 2, h + 2); g.fill()
  for (let i = 0; i < 9; i++) { const x = rnd() * w, y = h * (0.45 + rnd() * 0.5), r = w * (0.004 + rnd() ** 3 * 0.035); g.beginPath(); for (let a = 0; a < 7; a++) { const q = (a / 7) * Math.PI * 2, d = r * (0.6 + rnd() * 0.7); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d * 1.6) } g.fill() }
  g.globalCompositeOperation = 'source-over'
}
function draw(g: CanvasRenderingContext2D, c: Cloth, w: number, h: number, seed: number) {
  const rnd = dice(seed), second = c.second ?? 0xe8dcc0, first = hex(c.color), other = hex(second), m = w / c.w
  g.fillStyle = first; g.fillRect(0, 0, w, h)
  if (c.kind === 'banner') {
    const rim = Math.min(w, h) * 0.045
    g.fillStyle = other; g.fillRect(rim * 1.6, 0, rim * 0.7, h); g.fillRect(w - rim * 2.3, 0, rim * 0.7, h)
    // Below the emblem two chevrons point down.
    const top = h * 0.66, step = w * 0.13
    for (let i = 0; i < 2; i++) { const y = top + i * step * 1.7; g.beginPath(); g.moveTo(rim * 3.2, y); g.lineTo(w / 2, y + w * 0.22); g.lineTo(w - rim * 3.2, y); g.lineTo(w - rim * 3.2, y + step); g.lineTo(w / 2, y + w * 0.22 + step); g.lineTo(rim * 3.2, y + step); g.fill() }
    if (c.emblem && c.emblem in EMBLEMS) { const s = Math.min(w * 0.74, h * 0.5); paint(g, c.emblem as EmblemId, (w - s) / 2, h * 0.34 - s / 2, s, undefined, 4) }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h * 0.018)
  } else if (c.kind === 'awning') {
    const n = Math.max(3, Math.round(c.w / 0.34)) | 1
    g.fillStyle = other; for (let i = 0; i < n; i += 2) g.fillRect((i / n) * w, 0, w / n + 1, h)
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h * 0.88 - 2, w, 4)
  } else {
    // Strips of canvas sewn together, with a patch or two.
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(1.5, m * 0.012)
    const n = Math.max(2, Math.round(c.w / 0.7)); for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo((i / n) * w, 0); g.lineTo((i / n) * w, h); g.stroke() }
    for (let i = 0; i < 3; i++) { const s = m * (0.2 + rnd() * 0.3), x = rnd() * (w - s), y = rnd() * (h - s); g.fillStyle = i % 2 ? other : 'rgba(255,245,220,.35)'; g.fillRect(x, y, s, s * 0.8); g.setLineDash([m * 0.02, m * 0.015]); g.strokeRect(x + 3, y + 3, s - 6, s * 0.8 - 6); g.setLineDash([]) }
    if (c.emblem && c.emblem in EMBLEMS) { const s = Math.min(w, h) * 0.55; paint(g, c.emblem as EmblemId, (w - s) / 2, h * 0.45 - s / 2, s, undefined, 4) }
  }
  wear(g, w, h, rnd)
  if (c.kind === 'banner') tear(g, w, h, rnd, 0.16)
  if (c.kind === 'sail') tear(g, w, h, rnd, 0.05)
  if (c.kind === 'awning') { g.globalCompositeOperation = 'destination-out'; const n = Math.max(6, Math.round(c.w / 0.17)), r = w / n / 2; g.beginPath(); for (let i = 0; i < n; i++) { g.rect(i * r * 2, h - r, r * 2, r + 2); g.moveTo(i * r * 2 + r * 2, h - r); g.arc(i * r * 2 + r, h - r, r, 0, Math.PI, false) } g.fill('evenodd'); g.globalCompositeOperation = 'source-over' }
}

const MOVE = /* glsl */ `
  ${WIND}
  attribute vec4 aCloth; attribute vec3 aAcross; attribute vec2 aSpan;
  /** How far the cloth stands out here, and how that changes across and down. */
  vec3 billow( vec3 at, vec3 out1, vec4 c, vec2 q ) {
    float g = gust( at.xz ), k = 0.35 + 0.65 * g, a = q.y * 3.1 - uTime * 3.6 + c.y + q.x * 0.9, b = q.x * 5.3 + q.y * 2.1 - uTime * 5.7 + c.y * 2.0;
    float lean = dot( uWind.xy, out1.xz ) * g, d = ( c.z < 0.0 ? - c.z * 0.55 * abs( lean ) : c.z * lean ) + c.w * k * ( sin( a ) * 0.65 + sin( b ) * 0.35 ), slope = 1.0;
    // With a wall right behind it (a push below zero) cloth lifts off and falls back, but never goes through.
    if ( c.z < 0.0 ) { float s = sqrt( d * d + 0.003 ); slope = 0.5 + 0.5 * d / s; d = 0.5 * ( d + s ); }
    return vec3( d * c.x, slope * c.x * c.w * k * vec2( cos( a ) * 0.585 + cos( b ) * 1.85, cos( a ) * 2.0 + cos( b ) * 0.735 ) );
  }`

const filled = (map: GameMap, p: number[]) => map.solids.some(s => p.every((v, i) => v > s.a[i] && v < s.b[i]))

/** `out` makes something that knows the weather. */
export async function cloths(map: GameMap, out: <T>(make: () => T) => T) {
  const list = map.cloths ?? []
  if (!list.length) return null
  // The sheet: one painting for each kind of cloth, however often it hangs.
  const paints = new Map<string, Spot & { c: Cloth; seed: number }>()
  let x = 0, y = 0, row = 0
  const place = (key: string, c: Cloth, w: number, h: number) => {
    let s = paints.get(key); if (s) return s
    const k = Math.min(1, 1000 / (w * FINE), 1000 / (h * FINE)), pw = Math.ceil(w * FINE * k), ph = Math.ceil(h * FINE * k)
    if (x + pw + 8 > WIDTH) { x = 0; y += row; row = 0 }
    s = { x: x + 4, y: y + 4, w: pw, h: ph, c, seed: paints.size + 3 }; paints.set(key, s); x += pw + 8; row = Math.max(row, ph + 8)
    return s
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], span: number[] = [], across: number[] = [], move: number[] = [], idx: number[] = []
  /** A piece of cloth: `f(a, b)` is its shape from 0 to 1 across and down, and `free` how loose it is there. */
  const sheet = (s: Spot, nx: number, ny: number, w: number, h: number, phase: number, push: number, ripple: number, f: (a: number, b: number) => V, free: (a: number, b: number) => number, part = [0, 0, 1, 1]) => {
    const first = pos.length / 3, e = 0.01
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = i / nx, b = j / ny, p = f(a, b), t = f(Math.min(1, a + e), b).sub(f(Math.max(0, a - e), b)).normalize(), d = f(a, Math.min(1, b + e)).sub(f(a, Math.max(0, b - e))).normalize(), n = d.clone().cross(t).normalize()
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); across.push(t.x, t.y, t.z); span.push(a * w, b * h); move.push(free(a, b), phase, push, ripple)
      uv.push(s.x + (part[0] + a * (part[2] - part[0])) * s.w, s.y + (part[1] + b * (part[3] - part[1])) * s.h)
    }
    if (push || ripple) { const ball = new THREE.Sphere().setFromPoints(Array.from({ length: pos.length / 3 - first }, (_, i) => new THREE.Vector3().fromArray(pos, (first + i) * 3))); ball.radius += 0.1 + (Math.abs(push) + ripple) * 2.5; reach.push(ball) }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = first + j * (nx + 1) + i, r = q + nx + 1; idx.push(q, r, r + 1, q, r + 1, q + 1) }
  }
  const wood = place('rod', { kind: 'sail', at: [0, 0, 0], yaw: 0, w: 0.2, h: 0.2, color: 0x4a3524 }, 0.2, 0.2)
  /** A stick or a rope from one place to another. */
  const rod = (p: V, q: V, r: number, sides = 6) => {
    const d = q.clone().sub(p), l = d.length(), up = Math.abs(d.y / l) > 0.9 ? v(1, 0, 0) : v(0, 1, 0), s = d.clone().cross(up).normalize(), t = d.clone().cross(s).normalize()
    sheet(wood, sides, 1, 0.1, 0.1, 0, 0, 0, (a, b) => { const w = -a * Math.PI * 2; return p.clone().addScaledVector(d, b).addScaledVector(s, Math.cos(w) * r).addScaledVector(t, Math.sin(w) * r) }, () => 0, [0.3, 0.3, 0.7, 0.7])
  }
  /** Around everything the wind moves. */
  const reach: THREE.Sphere[] = []
  list.forEach((c, k) => {
    const key = `${c.kind}|${c.w}|${c.h}|${c.color}|${c.second}|${c.emblem}|${c.kind === 'banner' ? k % 3 : 0}`, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), phase = (k * 2.399) % 6.283
    const at = (lx: number, ly: number, lz: number) => v(c.at[0] + lx * cy + lz * sy, c.at[1] + ly, c.at[2] + lz * cy - lx * sy)
    if (c.kind === 'banner') {
      const s = place(key, c, c.w, c.h), back = [0.35, 0.65, 0.95].some(b => [-0.15, -0.45].some(z => [-0.4, 0, 0.4].some(x => filled(map, at(x * c.w, -b * c.h, z).toArray()))))
      sheet(s, 10, Math.max(8, Math.round(c.h * 6)), c.w, c.h, phase, (back ? -0.3 : 0.3) * Math.min(1.3, c.h / 2), 0.075, (a, b) => at((a - 0.5) * c.w * (1 - b * 0.03), -b * c.h, Math.sin(a * 23) * 0.012 * (1 - b * 0.4)), (_, b) => b ** 1.3)
      rod(at(-c.w * 0.56, 0.01, 0), at(c.w * 0.56, 0.01, 0), 0.022)
      for (const e of [-0.5, 0.5]) rod(at(e * c.w, 0.02, 0), at(0, 0.3, -0.05), 0.006, 3)
    } else if (c.kind === 'awning') {
      const s = place(key, c, c.w, c.h + 0.24), lean = c.lean ?? c.h * 0.28, edge = 0.24 / (c.h + 0.24), sag = 0.05 + Math.min(c.w, c.h) * 0.025
      sheet(s, Math.max(6, Math.round(c.w * 3)), Math.max(5, Math.round(c.h * 3)), c.w, c.h, phase, 0.02, 0.05, (a, b) => at((a - 0.5) * c.w, -b * lean - Math.sin(a * Math.PI) * Math.sin(b * Math.PI) * sag, (b - 0.5) * c.h), (a, b) => Math.sin(a * Math.PI) * Math.sin(b * Math.PI), [0, 0, 1, 1 - edge])
      sheet(s, Math.max(8, Math.round(c.w * 5)), 2, c.w, 0.24, phase, 0.03, 0.035, (a, b) => at((a - 0.5) * c.w, -lean - b * 0.24, c.h / 2 + b * 0.012), (_, b) => b, [0, 1 - edge, 1, 1])
      rod(at(-c.w / 2, -lean, c.h / 2), at(c.w / 2, -lean, c.h / 2), 0.02); rod(at(-c.w / 2, 0, -c.h / 2), at(c.w / 2, 0, -c.h / 2), 0.02)
      for (const e of [-0.5, 0.5]) rod(at(e * c.w, 0, -c.h / 2), at(e * c.w, -lean, c.h / 2), 0.016)
    } else if (c.kind === 'sail') {
      const s = place(key, c, c.w, c.h)
      sheet(s, 12, 12, c.w, c.h, phase, 0.1 * Math.min(c.w, c.h), 0.06, (a, b) => at((a - 0.5) * c.w, -b * c.h, Math.sin(a * Math.PI) * Math.sin((0.15 + b * 0.85) * Math.PI * 0.75) * Math.min(c.w, c.h) * 0.16), (a, b) => Math.sin(a * Math.PI) * Math.min(1, b * 2.2) * (1 - 0.5 * b))
      rod(at(-c.w * 0.54, 0.02, 0), at(c.w * 0.54, 0.02, 0), 0.05)
    } else {
      // Pennants on a rope that hangs through.
      const a0 = v(...c.at), b0 = c.to ? v(...c.to) : at(c.w, 0, 0), l = a0.distanceTo(b0), n = Math.max(3, Math.round(l / (c.w * 1.5))), sag = l * 0.07
      const on = (t: number) => a0.clone().lerp(b0, t).setY(a0.y + (b0.y - a0.y) * t - 4 * sag * t * (1 - t))
      for (let i = 0; i < n * 2; i++) rod(on(i / n / 2), on((i + 1) / n / 2), 0.007, 3)
      const spots = [c.color, c.second ?? 0xf0e6cc].map(color => place(`flag|${color}`, { ...c, kind: 'sail', color, second: color, w: 0.3, h: 0.36, emblem: undefined }, 0.3, 0.36))
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, p = on(t - c.w / 2 / l), q = on(t + c.w / 2 / l), d = q.clone().sub(p)
        sheet(spots[i % 2], 2, 3, c.w, c.h, phase + i * 1.7, 0.16, 0.06, (a, b) => p.clone().addScaledVector(d, 0.5 + (a - 0.5) * (1 - b * 0.94)).add(v(0, -b * c.h, 0)), (_, b) => b, [0.08, 0.05, 0.92, 0.9])
      }
    }
  })
  await breath(); const high = 2 ** Math.ceil(Math.log2(y + row)), board = document.createElement('canvas'); board.width = WIDTH; board.height = high
  // All on the processor: fetching each picture back from the card would make the page wait for it.
  const g = board.getContext('2d', { willReadFrequently: true })!
  for (const s of paints.values()) { await breath(); const one = document.createElement('canvas'); one.width = s.w; one.height = s.h; draw(one.getContext('2d', { willReadFrequently: true })!, s.c, s.w, s.h, s.seed); g.drawImage(one, s.x, s.y) }
  await breath(); const map1 = painted(board); await breath()
  const weave = texture('/tex/canvas_nor.webp', false, true, { slope: true }).clone(); weave.channel = 2
  const geo = new THREE.BufferGeometry(), put = (n: string, a: number[], size: number) => geo.setAttribute(n, new THREE.Float32BufferAttribute(a, size))
  put('position', pos, 3); put('normal', nor, 3); put('uv', uv.map((u, i) => u / (i % 2 ? high : WIDTH)), 2); put('uv2', span.map(s => s * 2.2), 2); put('aSpan', span, 2); put('aAcross', across, 3); put('aCloth', move, 4); geo.setIndex(idx)
  const uniforms = { uWind: wind, uTime: shared.time }
  const m = out(() => lit(new THREE.MeshStandardMaterial({ map: map1, normalMap: weave, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.86, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true }), false, {
    key: 'cloth', uniforms,
    vertex: [
      ['#include <common>', `#include <common>\n${MOVE}\nuniform vec3 uSun;`],
      ['#include <beginnormal_vertex>', /* glsl */ `
        vec3 wave = billow( position, normal, aCloth, aSpan ), down1 = cross( aAcross, normal );
        vec3 objectNormal = normalize( normal - aAcross * wave.y - down1 * wave.z );`],
      ['#include <begin_vertex>', 'vec3 transformed = position + normal * wave.x; transformed.y += abs( wave.x ) * aCloth.x * 0.25;'],
      // Its own shadow must not fall on its back, or no light could shine through.
      ['#include <shadowmap_vertex>', 'worldPosition.xyz += uSun * 0.16;\n#include <shadowmap_vertex>'],
    ],
    fragment: [
      ['#include <alphatest_fragment>', 'diffuseColor.a = ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 0.0001 ) + 0.5;\nif ( diffuseColor.a < 0.02 ) discard;'],
      ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 ) * 0.62 * directLight.color * diffuseColor.rgb * ( 0.35 + 0.65 * diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.02 ) ) ) * RECIPROCAL_PI;
        #endif`],
    ],
  }))
  const depth = new THREE.MeshDepthMaterial({ map: map1, alphaTest: 0.5, side: THREE.DoubleSide })
  depth.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`).replace('#include <begin_vertex>', 'vec3 wave = billow( position, normal, aCloth, aSpan ); vec3 transformed = position + normal * wave.x; transformed.y += abs( wave.x ) * aCloth.x * 0.25;') }
  depth.customProgramCacheKey = () => 'cloth'
  const mesh = new THREE.Mesh(geo, m)
  mesh.customDepthMaterial = depth; mesh.onBeforeShadow = told; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.cloth = mesh.userData.moves = true
  geo.computeBoundingSphere(); geo.boundingSphere!.radius += 1
  return { mesh, reach, dispose() { geo.dispose(); m.dispose(); depth.dispose(); map1.dispose(); weave.dispose() } }
}
