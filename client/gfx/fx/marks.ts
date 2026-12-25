/** What stays on surfaces: holes, blood, soot, wet patches. The oldest makes room for the newest. Big ones follow the surface they lie on. */
import * as THREE from 'three'
import type { Cast } from '../soldier.ts'
import { lit } from '../materials.ts'
import { clock, spawn } from './air.ts'
import { pictures } from './pictures.ts'

const V = THREE.Vector3
type V = THREE.Vector3
/** Cells of the sheet, by what they show. */
export const MARK = { stone: [0, 4], plaster: [4, 2], shot: [6, 2], metal: [8, 3], dent: [11, 1], wood: [12, 4], sand: [16, 2], dirt: [18, 2], glass: [20, 2], cloth: [22, 2], splat: [24, 5], drops: [29, 3], drips: [32, 4], pool: [36, 2], wet: [38, 2], scorch: [40, 3], scrape: [46, 2] } as const
export type MarkKind = keyof typeof MARK
export type MarkLook = {
  tint?: readonly [number, number, number]
  /** Seconds it stays. */
  life?: number
  /** Which way its top points. */
  up?: V
  /** How hot it is when it is made: it glows and cools. */
  hot?: number
  /** Seconds a pool takes to spread. */
  grow?: number
  k?: number
}
const u = new V(), w = new V(), at = new V(), from = new V(), down = new V(), got = new V()

let paint: THREE.MeshStandardMaterial | undefined
const material = () => {
  if (paint) return paint
  const [map, slope] = pictures().marks
  return (paint = lit(new THREE.MeshStandardMaterial({ map, normalMap: slope, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 1, metalness: 0, emissive: 0xffffff, normalScale: new THREE.Vector2(1.3, 1.3) }), false, {
    key: 'mark', uniforms: clock,
    vertex: [['#include <common>', '#include <common>\nattribute vec4 aLife, aInk; attribute vec2 aSpot; varying vec4 vLife, vInk; varying vec2 vSpot;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvLife = aLife; vInk = aInk; vSpot = aSpot;'], ['#include <project_vertex>', /* glsl */ `#include <project_vertex>
      // Stones and ribs stand out from the flat side that stops a bullet. The mark keeps its place in the picture, but counts as lying that much higher.
      vec3 faces = normalize( normalMatrix * objectNormal ); float off = abs( dot( mvPosition.xyz, faces ) ), out1 = objectNormal.y > 0.7 ? 0.045 : 0.1;
      vec4 raised = projectionMatrix * vec4( mvPosition.xyz * max( 0.4, 1.0 - out1 / max( off, 0.01 ) ), 1.0 ); gl_Position.z = raised.z / raised.w * gl_Position.w;`]],
    fragment: [
      ['#include <common>', '#include <common>\nvarying vec4 vLife, vInk; varying vec2 vSpot; uniform float uNow;'],
      ['#include <map_fragment>', /* glsl */ `
        // born, seconds it stays, seconds to spread, heat; colour, strength
        vec4 pic = texture2D( map, vMapUv ); float age = uNow - vLife.x, left = clamp( ( vLife.y - age ) * 0.5, 0.0, 1.0 );
        if ( vLife.z > 0.0 ) { float g = 1.0 - exp( - age / vLife.z * 2.2 ); pic.a = smoothstep( 1.0 - g * 0.92, 1.03 - g * 0.92, pic.a ); }
        diffuseColor = vec4( pic.rgb * vInk.rgb, pic.a * vInk.a * left ); if ( diffuseColor.a < 0.01 ) discard;`],
      ['#include <normal_fragment_maps>', /* glsl */ `
        vec3 lean = texture2D( normalMap, vNormalMapUv ).rgb; vec2 tip = ( lean.rg * 2.0 - 1.0 ) * normalScale; normal = normalize( tbn * vec3( tip, sqrt( max( 0.05, 1.0 - dot( tip, tip ) ) ) ) ); roughnessFactor = max( 0.25, lean.b );`],
      // Thin wet things show their own colour more than the sky's.
      ['#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.22; reflectedLight.directSpecular *= 0.45;'],
      ['#include <emissivemap_fragment>', /* glsl */ `
        float ember = vLife.w * exp( - age * 5.0 - dot( vSpot, vSpot ) * 9.0 ); totalEmissiveRadiance = vec3( ember * 9.0, ember * ember * 3.2, ember * ember * ember * 0.9 );`],
    ],
  }))
}

export class Marks {
  readonly mesh: THREE.Mesh
  private geo = new THREE.BufferGeometry(); private next = 0; private side: number; private per: number; private fresh = false
  private a: Record<'position' | 'normal' | 'uv' | 'aSpot' | 'aLife' | 'aInk', THREE.BufferAttribute>
  /** `grid` squares along each side. One lies flat, more bend to the surface. */
  constructor(private cast: Cast, readonly max: number, readonly grid: number) {
    const s = (this.side = grid + 1), n = (this.per = s * s), idx: number[] = []
    for (let m = 0; m < max; m++) for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) { const o = m * n + j * s + i; idx.push(o, o + s + 1, o + 1, o, o + s, o + s + 1) }
    const make = (k: number) => { const b = new THREE.BufferAttribute(new Float32Array(max * n * k), k); b.setUsage(THREE.DynamicDrawUsage); return b }
    this.a = { position: make(3), normal: make(3), uv: make(2), aSpot: make(2), aLife: make(4), aInk: make(4) }
    for (const [k, b] of Object.entries(this.a)) this.geo.setAttribute(k, b)
    this.geo.setIndex(idx); this.geo.setDrawRange(0, 0)
    this.mesh = new THREE.Mesh(this.geo, material()); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 2; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false
  }
  put(p: V, n: V, size: number, kind: MarkKind, o: MarkLook = {}) {
    const [first, many] = MARK[kind], pick = Math.floor(Math.random() * many), big = kind === 'scorch', cell = first + pick * (big ? 2 : 1), wide = big ? 2 : 1, cx = (cell % 8) / 8, cy = Math.floor(cell / 8) / 8
    const m = this.next, s = this.side; this.next = (m + 1) % this.max
    if (o.up) u.copy(o.up).addScaledVector(n, -o.up.dot(n)); else u.set(0, 0, 0)
    if (u.lengthSq() < 0.001) { const a = Math.random() * 6.283; u.set(Math.cos(a), Math.sin(a), Math.sin(a * 2)).addScaledVector(n, -u.dot(n)) }
    u.addScaledVector(n, -u.dot(n)).normalize(); w.crossVectors(u, n)
    const { position, normal, uv, aSpot, aLife, aInk } = this.a, t = o.tint ?? WHITE, flip = Math.random() < 0.5 ? -1 : 1; down.copy(n).negate()
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const v = m * this.per + j * s + i, x = (i / this.grid) * 2 - 1, y = 1 - (j / this.grid) * 2; let k = o.k ?? 1
      at.copy(p).addScaledVector(w, x * size * 0.5).addScaledVector(u, y * size * 0.5); got.copy(n)
      if (this.grid > 1) {
        const reach = 0.1 + size * 0.16, d = this.cast(from.copy(at).addScaledVector(n, reach), down, reach * 2, got)
        if (d > reach * 2 || got.dot(n) < 0.6) { k = 0; got.copy(n) } else at.copy(from).addScaledVector(down, d)
      }
      at.addScaledVector(got, 0.006)
      position.setXYZ(v, at.x, at.y, at.z); normal.setXYZ(v, got.x, got.y, got.z); aSpot.setXY(v, x, y)
      uv.setXY(v, cx + ((x * flip * 0.485 + 0.5) * wide) / 8, cy + ((0.5 - y * 0.485) * wide) / 8)
      aLife.setXYZW(v, spawn.now, o.life ?? 60, o.grow ?? 0, o.hot ?? 0); aInk.setXYZW(v, t[0], t[1], t[2], k)
    }
    for (const b of Object.values(this.a)) b.addUpdateRange(m * this.per * b.itemSize, this.per * b.itemSize)
    this.fresh = true; this.geo.drawRange.count = Math.max(this.geo.drawRange.count, (m + 1) * this.grid * this.grid * 6); this.mesh.visible = true
  }
  update() { if (this.fresh) { this.fresh = false; for (const b of Object.values(this.a)) b.needsUpdate = true } }
  clear() { this.next = 0; this.geo.setDrawRange(0, 0); this.mesh.visible = false }
  dispose() { this.geo.dispose() }
}
const WHITE = [1, 1, 1] as const
