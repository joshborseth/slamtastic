/** Builds machines out of simple shapes: every part has its own colour, metal, roughness and glow, and all of them are drawn at once. */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { kept } from '../free.ts'
import { lit } from '../materials.ts'

export const NOBODY = new THREE.Color(0.75, 0.75, 0.72), FOUGHT = new THREE.Color(1, 0.62, 0.05)
type Part = {
  at?: [number, number, number]; turn?: [number, number, number]; size?: number | [number, number, number]
  metal?: number; rough?: number
  /** How brightly it shines by itself, in the colour of whoever owns the thing. */
  glow?: number
}
export class Machine {
  private list: THREE.BufferGeometry[] = []
  private o = new THREE.Object3D(); private c = new THREE.Color()
  add(g: THREE.BufferGeometry, color: number, p: Part = {}) {
    g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, col = new Float32Array(n * 3), stuff = new Float32Array(n * 3), { o, c } = this
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    c.set(color); for (let i = 0; i < n; i++) { c.toArray(col, i * 3); stuff[i * 3] = p.metal ?? 0.1; stuff[i * 3 + 1] = p.rough ?? 0.6; stuff[i * 3 + 2] = p.glow ?? 0 }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aStuff', new THREE.BufferAttribute(stuff, 3))
    o.position.set(...(p.at ?? [0, 0, 0])); o.rotation.set(...(p.turn ?? [0, 0, 0])); if (typeof p.size === 'number') o.scale.setScalar(p.size); else o.scale.set(...(p.size ?? [1, 1, 1])); o.updateMatrix()
    this.list.push(g.applyMatrix4(o.matrix)); return this
  }
  box(w: number, h: number, d: number, color: number, p: Part = {}, soft = 0.12) { return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * soft), color, p) }
  tube(r0: number, r1: number, h: number, color: number, p: Part = {}, sides = 20) { return this.add(new THREE.CylinderGeometry(r1, r0, h, sides), color, p) }
  hoop(r: number, thick: number, color: number, p: Part = {}, arc = 6.2832, sides = 64) { return this.add(new THREE.TorusGeometry(r, thick, 8, sides, arc), color, p) }
  cable(points: [number, number, number][], thick: number, color: number, p: Part = {}) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(...q))), points.length * 6, thick, 6), color, p) }
  /** Everything added so far, as one shape. */
  shape() { return mergeGeometries(this.list) }
  /** The same as one thing. `light` colours what shines. */
  mesh(light: THREE.IUniform<THREE.Color>, layer = 0) { return whole(this.shape(), light, layer) }
}
const whole = (g: THREE.BufferGeometry, light: THREE.IUniform<THREE.Color>, layer: number) => { const m = new THREE.Mesh(g, paint(light)); m.layers.set(layer); m.castShadow = layer === 0; m.receiveShadow = layer === 0; return m }
/** A shape that is always the same, put together only the first time. */
export const shapeOf = (name: string, fill: (m: Machine) => void) => kept(name, () => { const m = new Machine(); fill(m); return m.shape() })
export const machine = (name: string, light: THREE.IUniform<THREE.Color>, layer: number, fill: (m: Machine) => void) => whole(shapeOf(name, fill), light, layer)
const paint = (light: THREE.IUniform<THREE.Color>) => lit(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff }), false, {
  key: 'machine', uniforms: { uLight: light },
  vertex: [['#include <common>', '#include <common>\nattribute vec3 aStuff; varying vec3 vStuff, vHere;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvStuff = aStuff; vHere = position;']],
  fragment: [
    ['#include <common>', /* glsl */ `#include <common>
      varying vec3 vStuff, vHere; uniform vec3 uLight;
      float grain( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 a = fract( sin( vec4( 0.0, 57.0, 113.0, 170.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) ) ) * 43758.5453 ), b = fract( sin( vec4( 1.0, 58.0, 114.0, 171.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) ) ) * 43758.5453 ); a = mix( a, b, f.x ); vec2 c = mix( a.xz, a.yw, f.y ); return mix( c.x, c.y, f.z ); }`],
    // Handled and scratched: nothing is one even tone.
    ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float worn = grain( vHere * 26.0 ) * 0.6 + grain( vHere * 110.0 ) * 0.4, scuff = smoothstep( 0.62, 0.8, grain( vHere * vec3( 9.0, 60.0, 9.0 ) ) * 0.55 + worn * 0.45 ); diffuseColor.rgb *= 0.74 + worn * 0.5; diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.03, scuff * 0.55 );`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vStuff.y + ( worn - 0.5 ) * 0.34, 0.08, 1.0 );'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.x;'],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance = uLight * vStuff.z;'],
  ],
})
