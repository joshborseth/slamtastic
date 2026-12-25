/** The ropes people ride: twisted steel, the hardware that holds it, and bright paint where the hands take hold. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Zip } from '../../shared/map.ts'
import { lit } from './materials.ts'

const V = THREE.Vector3, UP = new V(0, 1, 0), R = 0.017
const STEEL = 0x8d9296, DARK = 0x3a3e40, PAINT = 0xe8641c

/** A part of the rope, `from` metres along it from the end it hangs on. The cable itself also learns which way is outward, and where its strands run. */
function piece(at: THREE.Vector3, turn: THREE.Quaternion, geo: THREE.BufferGeometry, from: number, color: number, cable = false) {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color), out = new Float32Array(n * 4), p = g.attributes.position, uv = g.attributes.uv
  if (cable) for (let i = 0; i < n; i++) { const o = new V(p.getX(i), 0, p.getZ(i)).normalize().applyQuaternion(turn); out.set([o.x, o.y, o.z, uv.getX(i) * 6 * Math.PI * 2 + p.getY(i) * 85], i * 4) }
  g.translate(0, from, 0).applyQuaternion(turn).translate(at.x, at.y, at.z)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 4)); g.deleteAttribute('uv')
  return g
}

const cable = () => lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }), false, {
  key: 'rope',
  // Never thinner than a pixel or so, or it would flicker from afar.
  vertex: [['#include <common>', '#include <common>\nattribute vec4 aOut; varying vec4 vOut;'], ['#include <begin_vertex>', `#include <begin_vertex>
    vOut = aOut; transformed += aOut.xyz * max( 0.0, distance( ( modelMatrix * vec4( position, 1.0 ) ).xyz, cameraPosition ) * 0.00085 - ${R} );`]],
  // Strands run around the steel.
  fragment: [['#include <common>', '#include <common>\nvarying vec4 vOut;'], ['#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    if ( dot( vOut.xyz, vOut.xyz ) > 0.1 ) diffuseColor.rgb *= mix( 0.85, 0.55 + 0.6 * smoothstep( -0.8, 0.5, sin( vOut.w ) ), clamp( 1.6 - 0.25 * distance( vWorld, cameraPosition ), 0.0, 1.0 ) );`]],
})
/** A short length of the same rope along z, about 0, to go through what we hold in our hands. */
export const strand = (long: number) => new THREE.Mesh(piece(new V(0, 0, -long / 2), new THREE.Quaternion().setFromUnitVectors(UP, new V(0, 0, 1)), new THREE.CylinderGeometry(R, R, long, 12, 1, true), long / 2, STEEL, true), cable())

export function ropes(zips: readonly Zip[]) {
  const parts: THREE.BufferGeometry[] = []
  for (const z of zips) {
    const a = new V(...z.a), b = new V(...z.b), way = b.clone().sub(a), long = way.length(), turn = new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())
    parts.push(piece(a, turn, new THREE.CylinderGeometry(R, R, long, 8, Math.ceil(long / 3), true), long / 2, STEEL, true))
    for (const [end, back] of [[a, turn], [b, turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), Math.PI))]] as const) {
      const add = (geo: THREE.BufferGeometry, from: number, color: number) => parts.push(piece(end, back, geo, from, color)), rod = (r: number, l: number, sides = 10) => new THREE.CylinderGeometry(r, r, l, sides)
      // An eye, a turnbuckle that keeps the rope tight, three clamps, then the painted sleeve that says: here.
      add(new THREE.TorusGeometry(0.055, 0.014, 8, 16), 0.02, DARK); add(rod(0.012, 0.36), 0.24, STEEL)
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.012, 0.22, 0.018).translate(s * 0.026, 0, 0), 0.26, DARK)
      for (const y of [0.14, 0.38]) add(rod(0.032, 0.03, 6), y, DARK)
      for (let i = 0; i < 3; i++) { add(new THREE.BoxGeometry(0.052, 0.026, 0.06), 0.52 + i * 0.09, DARK); add(rod(0.008, 0.07, 6).rotateX(Math.PI / 2).translate(0.018, 0, 0), 0.52 + i * 0.09, STEEL) }
      add(rod(0.029, 0.9), 1.3, PAINT); for (const y of [0.83, 1.77]) add(rod(0.034, 0.05), y, DARK); for (const y of [1.1, 1.3, 1.5]) add(rod(0.0298, 0.07), y, 0xf2ead8)
    }
  }
  const geo = mergeGeometries(parts)!, material = cable()
  for (const p of parts) p.dispose()
  const mesh = new THREE.Mesh(geo, material)
  mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false
  return { mesh, dispose() { geo.dispose(); material.dispose() } }
}
