/** Things only the player's own hands hold: the trolley that rides a rope, and the device that arms and cuts the bomb. */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { kept, retire } from '../free.ts'
import { lit, shared } from '../materials.ts'

type Bit = [THREE.BufferGeometry, number, number, number]
/** One mesh from many bits, each with its colour, roughness and metalness. Bits of the same name are put together only once. */
function build(name: string, bits: () => Bit[]) {
  const m = new THREE.Mesh(kept(name, () => mergeGeometries(bits().map(([g, c, rough, metal]) => {
    const f = g.index ? g.toNonIndexed() : g, n = f.attributes.position.count, rgb = new THREE.Color(c), col = new Float32Array(n * 3), sur = new Float32Array(n * 2); f.deleteAttribute('uv')
    for (let i = 0; i < n; i++) { col.set([rgb.r, rgb.g, rgb.b], i * 3); sur.set([rough, metal], i * 2) }
    f.setAttribute('color', new THREE.BufferAttribute(col, 3)); f.setAttribute('finish', new THREE.BufferAttribute(sur, 2)); return f
  }))), (paint ??= finish()))
  m.layers.set(1); m.receiveShadow = true; m.frustumCulled = false
  return m
}
let paint: THREE.MeshStandardMaterial | null = null
const finish = () => lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), false, {
  key: 'kit', vertex: [['#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 vFinish;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvFinish = finish;']],
  fragment: [['#include <common>', '#include <common>\nvarying vec2 vFinish;'], ['#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;'], ['#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;']],
})
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.003) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z)
const rod = (r: number, long: number, axis: 'x' | 'y' | 'z', x = 0, y = 0, z = 0, r2 = r, n = 18) => { const g = new THREE.CylinderGeometry(r2, r, long, n); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z) }
const ORANGE = 0xd8480f, STEEL = 0xa9adb0, DARK = 0x1b1d1f

/** A round bar from one point to another. */
const bar = (r: number, a: readonly number[], b: readonly number[], n = 12) => { const p = new THREE.Vector3(...(a as [number, number, number])), d = new THREE.Vector3(...(b as [number, number, number])).sub(p); return new THREE.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2) }
/** A wheel that turns about x, with a groove for the rope. */
const wheel = () => new THREE.LatheGeometry([[0.006, -0.0135], [0.031, -0.0135], [0.0315, -0.0115], [0.0245, -0.0085], [0.0195, -0.003], [0.0195, 0.003], [0.0245, 0.0085], [0.0315, 0.0115], [0.031, 0.0135], [0.006, 0.0135]].map(([x, y]) => new THREE.Vector2(x, y)), 32).rotateZ(Math.PI / 2)
/** One cheek of the trolley: wide over the wheels, narrow where it carries, with holes to save weight. */
function cheek(x: number) {
  const s = new THREE.Shape(), corner = (z: number, y: number, z0: number, y0: number, z1: number, y1: number) => { s.lineTo(z0, y0); s.quadraticCurveTo(z, y, z1, y1) }
  s.moveTo(-0.05, 0.064); corner(0.078, 0.064, 0.06, 0.064, 0.076, 0.044); corner(0.07, 0.012, 0.0715, 0.02, 0.064, 0.006); corner(0.022, -0.06, 0.03, -0.05, 0.012, -0.062); corner(-0.022, -0.06, -0.012, -0.062, -0.03, -0.05); corner(-0.07, 0.012, -0.064, 0.006, -0.0715, 0.02); corner(-0.078, 0.064, -0.076, 0.044, -0.06, 0.064)
  for (const [z, y, r] of [[0, 0.034, 0.0115], [-0.021, -0.022, 0.0075], [0.021, -0.022, 0.0075]]) s.holes.push(new THREE.Path().absarc(z, y, r, 0, Math.PI * 2))
  return new THREE.ExtrudeGeometry(s, { depth: 0.0035, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.00175).rotateY(-Math.PI / 2).translate(x, 0, 0)
}

/** How far the rope runs above the bar one hangs from. */
export const ROPE = 0.17
/** What one rides a rope with. The bar in the fist lies along x with its middle at 0. The head sits on the rope, which runs along its z through its middle. */
export function trolley() {
  const root = new THREE.Group(), head = new THREE.Group(), wheels = [-0.043, 0.043].map(z => { const m = build('wheel', () => [[wheel(), STEEL, 0.22, 1], [rod(0.0075, 0.03, 'x'), DARK, 0.4, 0.8]]); m.position.set(0, 0.0335, z); return m })
  const grip = build('grip', () => [
    [rod(0.0128, 0.112, 'x'), 0x17181a, 0.9, 0], ...Array.from({ length: 9 }, (_, i) => [rod(0.014, 0.0055, 'x', -0.048 + i * 0.012), 0x24272a, 0.82, 0] as Bit),
    ...[-1, 1].flatMap(x => [[rod(0.0172, 0.009, 'x', x * 0.0605), ORANGE, 0.42, 0.15], [new THREE.SphereGeometry(0.0118, 14, 10).translate(x * 0.0715, 0, 0), STEEL, 0.3, 1], [bar(0.0056, [x * 0.0715, 0, 0], [x * 0.0115, 0.0925, 0]), STEEL, 0.3, 1], [bar(0.0078, [x * 0.0505, 0.0325, 0], [x * 0.036, 0.0548, 0]), DARK, 0.7, 0]] as Bit[]),
    [box(0.034, 0.013, 0.02, 0, 0.0935, 0, 0.004), DARK, 0.45, 0.7],
  ])
  const body = build('trolley', () => [
    [cheek(-0.0205), ORANGE, 0.34, 0.45], [cheek(0.0205), ORANGE, 0.34, 0.45], [box(0.036, 0.016, 0.026, 0, -0.05, 0, 0.003), DARK, 0.4, 0.8], [rod(0.0085, 0.022, 'y', 0, -0.066, 0), STEEL, 0.25, 1], [rod(0.0125, 0.006, 'y', 0, -0.0665, 0, 0.0125, 6), STEEL, 0.25, 1],
    ...[[-0.043, 0.0335], [0.043, 0.0335], [0, -0.05]].flatMap(([z, y]) => [-1, 1].flatMap(x => [[rod(0.0085, 0.004, 'x', x * 0.0245, y, z, 0.0085, 6), STEEL, 0.25, 1], [rod(0.0042, 0.0075, 'x', x * 0.0245, y, z), DARK, 0.4, 0.9]] as Bit[])),
  ])
  head.add(body, ...wheels); head.position.y = ROPE; root.add(grip, head); root.visible = false
  return { root, grip, head, spin(a: number) { for (const w of wheels) w.rotation.x = a } }
}

/** A hand-held arming set: screen, keys, a lamp and an antenna. It lies flat, its top edge toward -z. */
export function device() {
  const root = new THREE.Group()
  const keys = () => [0, 1, 2, 3].flatMap(y => [0, 1, 2].map(x => [box(0.0165, 0.006, 0.0115, -0.0225 + x * 0.0225, 0.0185, 0.012 + y * 0.0155, 0.0024), y === 3 && x !== 1 ? (x ? 0x2f8a4a : 0xa12c1d) : 0x3d4247, 0.7, 0] as Bit))
  const body = build('device', () => [
    [box(0.094, 0.03, 0.165, 0, 0, 0, 0.007), 0x2c3134, 0.62, 0.1], [box(0.102, 0.022, 0.034, 0, 0, -0.068, 0.006), 0x15171a, 0.75, 0], [box(0.102, 0.022, 0.03, 0, 0, 0.07, 0.006), 0x15171a, 0.75, 0], [box(0.08, 0.006, 0.062, 0, 0.0145, -0.038, 0.0025), 0x0d0e10, 0.35, 0.2], ...keys(),
    [rod(0.0065, 0.03, 'z', 0.034, 0.004, -0.09), 0x17191b, 0.5, 0.4], [rod(0.0036, 0.1, 'z', 0.034, 0.004, -0.15, 0.0028), 0x101113, 0.8, 0], [rod(0.004, 0.012, 'y', -0.04, 0.02, -0.072), STEEL, 0.3, 1], ...[[-0.043, 0.074], [0.043, 0.074], [-0.043, -0.074], [0.043, -0.074]].map(([x, z]) => [rod(0.0036, 0.004, 'y', x, 0.0125, z, 0.0036, 6), STEEL, 0.35, 1] as Bit),
  ])
  const u = { uK: { value: 0 }, uTime: shared.time, uCut: { value: 0 } }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.052).rotateX(-Math.PI / 2).translate(0, 0.0178, -0.038), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    // A bar that fills, a row of numbers settling one by one, and a line that beats faster toward the end.
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uK, uTime, uCut;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
      // Which strokes make which figure: bottom, middle, top, then both on the left and both on the right.
      const int FIGURES[ 10 ] = int[ 10 ]( 125, 96, 55, 103, 106, 79, 95, 100, 127, 111 );
      float seg( vec2 p, float n ) { p = ( p - 0.5 ) * vec2( 1.5, 1.15 ); float on = 0.0, w = 0.08;
        float bits = float( FIGURES[ int( h( vec2( n, 3.0 ) ) * 9.99 ) ] );
        for ( int i = 0; i < 7; i ++ ) { float b = mod( floor( bits / pow( 2.0, float( i ) ) ), 2.0 ); vec2 c = i < 3 ? vec2( 0.0, float( i - 1 ) * 0.4 ) : vec2( i < 5 ? -0.27 : 0.27, i == 3 || i == 5 ? 0.2 : -0.2 ); vec2 d = abs( p - c ) - ( i < 3 ? vec2( 0.2, w * 0.4 ) : vec2( w * 0.4, 0.14 ) ); on = max( on, b * ( 1.0 - smoothstep( 0.0, 0.05, max( d.x, d.y ) ) ) ); }
        return on; }
      void main() { vec3 ink = mix( vec3( 3.4, 0.62, 0.1 ), vec3( 0.35, 2.6, 1.2 ), uCut ), c = vec3( 0.012, 0.016, 0.018 ) + ink * 0.02; vec2 p = vUv;
        if ( p.y > 0.42 && p.y < 0.9 ) { vec2 g = vec2( ( p.x - 0.07 ) / 0.86 * 6.0, ( p.y - 0.42 ) / 0.48 ); float i = floor( g.x ); if ( i >= 0.0 && i < 6.0 ) { float set = step( ( i + 0.7 ) / 6.5, uK ); c += ink * seg( vec2( fract( g.x ), g.y ), set > 0.5 ? i + 11.0 : floor( uTime * 14.0 ) + i * 7.0 ) * ( set > 0.5 ? 1.0 : 0.32 ); } }
        if ( p.y > 0.2 && p.y < 0.32 && p.x > 0.07 && p.x < 0.93 ) { float x = ( p.x - 0.07 ) / 0.86; c += ink * ( x < uK ? 0.9 : 0.09 ) * step( 0.2, fract( x * 24.0 ) ); }
        if ( p.y < 0.14 && p.y > 0.06 ) c += ink * 0.5 * step( 0.5, fract( uTime * ( 2.0 + uK * 7.0 ) ) ) * step( 0.07, p.x ) * step( p.x, 0.16 );
        gl_FragColor = vec4( c * ( 0.85 + 0.15 * sin( vUv.y * 220.0 ) ), 1.0 ); }`,
  }))
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 12, 8), new THREE.MeshBasicMaterial()); lamp.position.set(-0.04, 0.026, -0.072)
  for (const m of [screen, lamp]) m.layers.set(1)
  root.add(body, screen, lamp); root.visible = false
  /** Where the finger goes for its n-th press: some key, and the green one at the end. */
  const key = (n: number, last: boolean, out: THREE.Vector3) => { const x = last ? 2 : [1, 0, 2, 1, 0, 1, 2, 0][n % 8], y = last ? 3 : [1, 0, 2, 0, 1, 2, 0, 2][n % 8]; return out.set(-0.0225 + x * 0.0225, 0.022, 0.012 + y * 0.0155) }
  return {
    root, key,
    show(k: number, cut: boolean, time: number) { u.uK.value = k; u.uCut.value = cut ? 1 : 0; const on = (time * (2 + k * 7)) % 1 < 0.5 ? 1 : 0.08; (lamp.material as THREE.MeshBasicMaterial).color.setRGB((cut ? 0.2 : 6) * on, (cut ? 5 : 0.4) * on, (cut ? 1.6 : 0.1) * on) },
    dispose() { retire([screen.material, lamp.material]) },
  }
}
