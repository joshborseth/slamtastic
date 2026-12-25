/** Lamps that hang from whatever is above them and sway a little in the wind: two draws for all of a map. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GameMap } from '../../shared/map.ts'
import { lit, shared } from './materials.ts'
import { WIND, wind } from './wind.ts'

/** Each hangs from its own point: `aLong` is how far down the shade is. */
const HEAD = `#include <common>\n${WIND}\nattribute float aLong;`
const SWING = /* glsl */ `transformed.y -= aLong; vec3 root = ( modelMatrix * instanceMatrix[ 3 ] ).xyz;
  transformed.xz += uWind.xy * transformed.y * - 0.045 * ( 0.7 * gust( root.xz ) + 0.4 * sin( uTime * 1.7 + dot( root.xz, vec2( 1.7, 2.9 ) ) ) );`

export function lamps(map: GameMap) {
  const group = new THREE.Group(), list = map.lights.filter(l => l.lamp), trash: { dispose(): void }[] = []
  if (!list.length) return { group, dispose() {} }
  // The cord reaches up to the next thing overhead, or ends after half a metre.
  const cord = list.map(l => { const over = map.solids.filter(s => !s.hidden && s.a[0] < l.at[0] && s.b[0] > l.at[0] && s.a[2] < l.at[2] && s.b[2] > l.at[2] && s.a[1] > l.at[1] + 0.1).map(s => s.a[1] - l.at[1]); return Math.min(3, ...over, over.length ? 3 : 0.5) })
  const paint = (g: THREE.BufferGeometry, c: number, drop: number) => { g.translate(0, drop, 0); const k = new THREE.Color(c); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [k.r, k.g, k.b]).flat(), 3)); return g }
  const shade = mergeGeometries([
    paint(new THREE.LatheGeometry([[0.045, 0.2], [0.05, 0.13], [0.13, 0.1], [0.25, 0.03], [0.3, -0.05], [0.285, -0.05], [0.235, 0.015], [0.12, 0.075], [0.03, 0.08]].map(p => new THREE.Vector2(p[0], p[1])), 20), 0x2f3a38, 0),
    paint(new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true), 0x0c0d0e, 0.7),
  ])!
  // The cord is as long as it has to be: everything above the shade is stretched.
  shade.setAttribute('aCord', new THREE.Float32BufferAttribute(Array.from({ length: shade.attributes.position.count }, (_, i) => (shade.attributes.position.getY(i) > 1 ? 1 : 0)), 1))
  const ball = new THREE.SphereGeometry(0.075, 12, 8), o = new THREE.Object3D(), long = new THREE.InstancedBufferAttribute(new Float32Array(cord), 1)
  shade.setAttribute('aLong', long); ball.setAttribute('aLong', long)
  const uniforms = { uWind: wind, uTime: shared.time }
  const metal = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide }), false, {
    key: 'lampshade', uniforms, vertex: [['#include <common>', `${HEAD}\nattribute float aCord;`], ['#include <begin_vertex>', `#include <begin_vertex>\nif ( aCord > 0.5 ) transformed.y = aLong;\n${SWING}`]],
  })
  const glow = new THREE.MeshBasicMaterial({ fog: false })
  glow.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWING}`) }
  const a = new THREE.InstancedMesh(shade, metal, list.length), b = new THREE.InstancedMesh(ball, glow, list.length)
  list.forEach((l, i) => { o.position.set(l.at[0], l.at[1] + cord[i], l.at[2]); o.updateMatrix(); a.setMatrixAt(i, o.matrix); b.setMatrixAt(i, o.matrix); b.setColorAt(i, new THREE.Color(...l.color).multiplyScalar(1.6)) })
  a.receiveShadow = true
  for (const m of [a, b]) { m.computeBoundingSphere(); m.boundingSphere!.radius += 3; m.matrixAutoUpdate = false; group.add(m); trash.push(m) }
  trash.push(shade, ball, metal, glow)
  return { group, dispose() { for (const t of trash) t.dispose() } }
}
