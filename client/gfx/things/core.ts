/** The core: plates of steel around something that burns and moves. */
import * as THREE from 'three'
import { AIR, air, CALM, DEEP, deep, eyes } from '../air.ts'
import { shared } from '../materials.ts'
import { airy, energy, NOISE } from './energy.ts'
import { machine } from './kit.ts'

const GOLD = new THREE.Color(1, 0.5, 0.08)
/** `light` is its colour, and `ghost` what is seen of it through walls. */
export type Core = THREE.Group & { userData: { light: THREE.IUniform<THREE.Color>; ghost?: THREE.Object3D } }
/** A curved plate that faces +z: `half` of the way to the edge of the cube's side, corners cut by `cut`, `thick` from inside to outside. */
function plate(r: number, thick: number, half: number, cut: number) {
  const N = 10, pos: number[] = [], idx: number[] = [], rim: [number, number][] = [], v = new THREE.Vector3(), put = (x: number, y: number, q: number) => { v.set(Math.tan(x * Math.PI / 4), Math.tan(y * Math.PI / 4), 1).normalize().multiplyScalar(q); pos.push(v.x, v.y, v.z); return pos.length / 3 - 1 }
  // Rings of an octagon from the middle to the edge.
  const c = 1 - cut, corner: [number, number][] = [[1, -c], [1, c], [c, 1], [-c, 1], [-1, c], [-1, -c], [-c, -1], [c, -1]]
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { const a = corner[i], b = corner[(i + 1) % 8], t = k / 3; rim.push([(a[0] + (b[0] - a[0]) * t) * half, (a[1] + (b[1] - a[1]) * t) * half]) }
  const L = rim.length, mid = put(0, 0, r); let last: number[] = []
  for (let n = 1; n <= N / 2; n++) { const row = rim.map(p => put(p[0] * n * 2 / N, p[1] * n * 2 / N, r)); for (let i = 0; i < L; i++) { const j = (i + 1) % L; if (n === 1) idx.push(mid, row[i], row[j]); else idx.push(last[i], row[i], row[j], last[i], row[j], last[j]) } last = row }
  // The edge goes down in a bevel, then straight in.
  const smooth = (g: THREE.BufferGeometry) => { g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed() }, bend = 1 + 0.03 / half
  const a = rim.map(p => put(p[0], p[1], r)), b = rim.map(p => put(p[0] * bend, p[1] * bend, r - 0.004)), d = rim.map(p => put(p[0] * bend, p[1] * bend, r - thick))
  for (let i = 0; i < L; i++) { const j = (i + 1) % L; for (const [p, q] of [[a, b], [b, d]]) idx.push(p[i], q[i], q[j], p[i], q[j], p[j]) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g)
}
/** `layer` 1 is the one in our own hands. It burns lower there, so its colour is seen and not only its light. */
export function core(layer = 0): Core {
  const g = new THREE.Group() as Core, light = { value: GOLD.clone() }, heat = { uLight: light }; g.userData.light = light
  // Six curved plates with gaps between them, like a ball cut along the edges of a cube. The heart shines through.
  g.add(machine('core', light, layer, m => {
    for (let f = 0; f < 6; f++) {
      const turn: [number, number, number] = f < 4 ? [0, f * Math.PI / 2, 0] : [f === 4 ? Math.PI / 2 : -Math.PI / 2, 0, 0], way = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...turn)), at = (r: number): [number, number, number] => [way.x * r, way.y * r, way.z * r]
      m.add(plate(0.155, 0.013, 0.72, 0.3), 0x2f3438, { turn, metal: 0.9, rough: 0.34 }).add(plate(0.163, 0.01, 0.44, 0.42), f & 1 ? 0x4a5257 : 0x1c2022, { turn, metal: 0.85, rough: 0.4 })
      // A port in the middle of each, and four bolts.
      const ring = new THREE.TorusGeometry(0.03, 0.006, 8, 24), lens = new THREE.CircleGeometry(0.027, 20); m.add(ring, 0x8b9296, { at: at(0.166), turn, metal: 1, rough: 0.24 }).add(lens, 0x111111, { at: at(0.1655), turn, glow: 3 })
      for (const x of [-1, 1]) for (const y of [-1, 1]) { const p = new THREE.Vector3(x * 0.066, y * 0.066, 0.1335).applyEuler(new THREE.Euler(...turn)); m.add(new THREE.SphereGeometry(0.0062, 8, 6), 0x9aa1a5, { at: [p.x, p.y, p.z], metal: 1, rough: 0.25 }) }
    }
  }))
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.132, 32, 20), new THREE.ShaderMaterial({
    uniforms: { ...air, uTime: shared.time, ...heat }, vertexShader: 'varying vec3 vN, vV, vO, vP; void main() { vO = position; vec4 w = modelMatrix * vec4( position, 1.0 ), v = viewMatrix * w; vP = w.xyz; vN = normalMatrix * normal; vV = - v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `varying vec3 vN, vV, vO, vP; uniform float uTime; uniform vec3 uLight; ${AIR} ${NOISE}
      void main() {
        vec3 o = normalize( vO ); float f = max( dot( normalize( vN ), normalize( vV ) ), 0.0 ), beat = 0.8 + 0.2 * sin( uTime * 4.0 ) + 0.12 * sin( uTime * 9.3 );
        // Three flows that fold into each other.
        float a = fbm( o.xy * 3.0 + vec2( uTime * 0.5, o.z * 2.0 ) ), b = fbm( o.yz * 4.0 + vec2( a * 2.4, - uTime * 0.7 ) ), v = pow( 1.0 - abs( b * 2.0 - 1.0 ), 5.0 );
        vec3 c = uLight * ( 1.5 + a * 3.0 ) + vec3( 1.0, 0.82, 0.55 ) * ( v * ${layer ? '3.0' : '3.4 + pow( f, 5.0 ) * 0.6'} ); c *= beat${layer ? ' * 0.42' : ''};
        gl_FragColor = vec4( hazed( c, vP, cameraPosition ), 1.0 ); }`,
  }))
  heart.layers.set(layer); g.add(heart)
  // The air around it glows. A ball seen through its own rim, so it looks the same from every side.
  const halo = airy(new THREE.SphereGeometry(layer ? 0.24 : 0.42, 24, 16), energy(heat, 'uniform vec3 uLight;', 'float f = max( dot( normalize( vN ), normalize( cameraPosition - vP ) ), 0.0 ); if ( ! gl_FrontFacing ) discard; // Only around it, not over it.\n c = uLight * pow( f, 5.0 ) * ( 1.1 + 0.25 * sin( uTime * 4.0 ) ) * mix( 0.12, 1.0, smoothstep( 0.13, 0.19, sqrt( 1.0 - f * f ) * R ) ) * smoothstep( 0.0, 0.06, gap );'.replace('R', layer ? '0.24' : '0.42'), layer || undefined), 8, layer || undefined)
  g.add(halo); if (!layer) g.add((g.userData.ghost = ghost(light))); return g
}
/** Its outline, wherever something stands before it. Far away it is drawn a little larger, so it never gets lost. */
function ghost(light: THREE.IUniform<THREE.Color>) {
  return airy(new THREE.SphereGeometry(0.24, 24, 16), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...deep, ...eyes, uTime: shared.time, uLight: light },
    vertexShader: `varying vec3 vN, vV; varying float vCalm; ${CALM} void main() { vCalm = calm(); vec4 mid = viewMatrix * modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ), v = viewMatrix * modelMatrix * vec4( position, 1.0 ); v.xyz = mid.xyz + ( v.xyz - mid.xyz ) * max( 1.0, - mid.z / 26.0 ); vV = - v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vV; varying float vCalm; uniform vec3 uLight; uniform float uTime; ${DEEP}
      void main() {
        if ( behind() > metres( gl_FragCoord.z ) - 0.3 ) discard;
        float f = max( dot( normalize( vN ), normalize( vV ) ), 0.0 ), rim = smoothstep( 0.62, 0.3, f ) * smoothstep( 0.0, 0.12, f ), beat = 0.75 + 0.25 * sin( uTime * 4.0 ), k = ( rim * 1.1 + 0.16 + 0.12 * step( 0.5, fract( gl_FragCoord.y * 0.25 ) ) ) * beat;
        gl_FragColor = vec4( uLight * vCalm * k * 1.5, k * 0.45 ); }`,
  }), 9)
}
