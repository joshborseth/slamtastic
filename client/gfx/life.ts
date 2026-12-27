/** Small things that move on their own: gulls over the water, moths at flowers and lamps, smoke from a far chimney, sparks, steam and fires (hot.ts), beams of lamps (beams.ts). All worked out on the graphics card. */
import * as THREE from 'three'
import type { GameMap, Life } from '../../shared/map.ts'
import { AIR, air } from './air.ts'
import { beams } from './beams.ts'
import { fires, sparks, steam } from './hot.ts'
import { lit, shared, texture } from './materials.ts'
import { WIND, wind } from './wind.ts'
import { dice } from '../sums.ts'

type V = [number, number, number]
/** Triangles with a colour each; `span` is how far out on a wing a corner lies, 0 on the body, below 0 on the left. */
class Shape {
  pos: number[] = []; col: number[] = []; span: number[] = []
  tri(a: V, b: V, c: V, color: number, sa = 0, sb = 0, sc = 0) { const k = new THREE.Color(color); this.pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.col.push(k.r, k.g, k.b); this.span.push(sa, sb, sc) }
  quad(a: V, b: V, c: V, d: V, color: number, sa = 0, sb = 0, sc = 0, sd = 0) { this.tri(a, b, c, color, sa, sb, sc); this.tri(a, c, d, color, sa, sc, sd) }
  geometry() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aSpan', new THREE.Float32BufferAttribute(this.span, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.pos.length).fill(1), 3)); return g }
}
/** Flies along +z. White below, grey wings with black tips. */
function gull() {
  const s = new Shape(), rings: [number, number, number][] = [[-0.2, 0.012, 0.01], [-0.1, 0.045, 0.015], [0.02, 0.062, 0], [0.12, 0.05, 0.005], [0.19, 0.034, 0.02], [0.235, 0.03, 0.026], [0.262, 0.012, 0.018]], n = 6
  const on = ([z, r, y]: V, i: number): V => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * r, y + Math.sin(a) * r * 0.9, z] }
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) s.quad(on(rings[j], i), on(rings[j], i + 1), on(rings[j + 1], i + 1), on(rings[j + 1], i), 0xf4f5f3)
  s.tri([-0.009, 0.02, 0.255], [0.009, 0.02, 0.255], [0, 0.006, 0.31], 0xe8a32a); s.tri([-0.009, 0.01, 0.255], [0, 0.006, 0.31], [0.009, 0.01, 0.255], 0xe8a32a)
  s.tri([0, 0.02, -0.16], [-0.075, 0.012, -0.33], [0.075, 0.012, -0.33], 0xf4f5f3)
  // Leading and trailing edge from the shoulder to the tip.
  const edge: [number, number, number, number][] = [[0.03, 0.12, -0.05, 0xb4bcc2], [0.2, 0.15, -0.045, 0xaab3ba], [0.36, 0.16, -0.02, 0xaab3ba], [0.54, 0.09, -0.04, 0x9aa4ac], [0.68, -0.01, -0.1, 0x1c1f22]]
  for (const side of [-1, 1]) for (let i = 0; i + 1 < edge.length; i++) { const [a, af, ab] = edge[i], [b, bf, bb, color] = edge[i + 1]; s.quad([side * a, 0.03, af], [side * b, 0.03, bf], [side * b, 0.03, bb], [side * a, 0.03, ab], color, side * a, side * b, side * b, side * a) }
  return s.geometry()
}
/** Two pairs of wings, white, so each copy can have its colour. */
function moth() {
  const s = new Shape()
  for (const d of [-1, 1]) { s.quad([0, 0, 0.004], [d * 0.022, 0, 0.022], [d * 0.03, 0, 0.012], [d * 0.004, 0, -0.002], 0xffffff, 0, d * 0.7, d, 0); s.quad([0, 0, 0], [d * 0.024, 0, -0.002], [d * 0.018, 0, -0.018], [0, 0, -0.008], 0xd8d8d8, 0, d * 0.8, d * 0.7, 0) }
  s.quad([-0.0015, 0.001, 0.012], [0.0015, 0.001, 0.012], [0.0015, 0.001, -0.012], [-0.0015, 0.001, -0.012], 0x1a1510)
  return s.geometry()
}

const FLY = /* glsl */ `
  attribute float aSpan; attribute vec4 aHome, aSeed; ${WIND}
  /** Where it is at a moment. Bigger numbers in \`aSeed\` make it slower, higher, turn the other way. */
  vec3 pathAt( float t ) {
    #ifdef MOTH
      vec3 q = aSeed.xyz * 40.0 + vec3( t * 0.31, t * 0.43, t * 0.27 );
      return aHome.xyz + vec3( sin( q.x ) + 0.45 * sin( q.x * 2.7 + 1.0 ) + 0.12 * sin( q.x * 11.0 ), 0.35 + 0.35 * sin( q.y ) + 0.12 * sin( q.y * 5.3 ) + 0.05 * sin( q.y * 13.0 ), sin( q.z ) + 0.45 * sin( q.z * 2.3 + 2.0 ) + 0.12 * sin( q.z * 9.0 ) ) * vec3( aHome.w, 1.0, aHome.w ) * 0.6;
    #else
      float R = aHome.w * ( 0.35 + 0.65 * aSeed.x ), way = aSeed.y > 0.3 ? 1.0 : - 1.0, a = aSeed.z * 6.283 + way * t * ( 6.0 + 2.0 * aSeed.w ) / R;
      float wide = R * ( 1.0 + 0.22 * sin( a * 0.61 + aSeed.w * 9.0 ) );
      return aHome.xyz + vec3( cos( a ) * wide, ( aSeed.w - 0.5 ) * aHome.w * 0.3 + 1.6 * sin( t * 0.17 + aSeed.x * 20.0 ), sin( a ) * wide * 0.8 );
    #endif
  }`
const POSE = /* glsl */ `#include <begin_vertex>
  {
    vec3 here = pathAt( uTime ), next = pathAt( uTime + 0.12 ), later = pathAt( uTime + 0.24 ), go = next - here, ahead = normalize( go ), turnOf = ( later - next ) - go;
    float s = abs( aSpan ), side = sign( aSpan );
    #ifdef MOTH
      float open = 0.25 + 1.0 * abs( sin( uTime * 17.0 + aSeed.x * 40.0 ) ); transformed.xy = vec2( aSpan == 0.0 ? transformed.x : side * abs( transformed.x ) * cos( open ), transformed.y + abs( transformed.x ) * sin( open ) );
    #else
      // A few strokes, then a long glide with the hands held low.
      float busy = smoothstep( 0.1, 0.55, sin( uTime * ( 0.35 + 0.2 * aSeed.x ) + aSeed.z * 30.0 ) ) * 0.9 + 0.06, beat = uTime * 15.0 + aSeed.x * 40.0;
      float arm = 0.2 + busy * 0.55 * sin( beat ), hand = arm - 0.34 + busy * 0.5 * sin( beat - 1.1 );
      float inner = min( s, 0.36 ), outer = max( s - 0.36, 0.0 );
      if ( s > 0.0 ) { transformed.x = side * ( inner * cos( arm ) + outer * cos( hand ) ); transformed.y += inner * sin( arm ) + outer * sin( hand ); }
      transformed.y -= busy * 0.03 * sin( beat );
    #endif
    vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), ahead ) ), up = cross( ahead, right );
    float roll = clamp( dot( turnOf, right ) / 0.0144 / 9.8, - 0.9, 0.9 ); vec3 r2 = right * cos( roll ) - up * sin( roll ); up = up * cos( roll ) + right * sin( roll );
    transformed = here + ( r2 * transformed.x + up * transformed.y + ahead * transformed.z ) * aHowBig;
  }`

function flock(geo: THREE.InstancedBufferGeometry, list: Life[], big: number, tints: number[], isMoth: boolean) {
  const home: number[] = [], seed: number[] = [], tint: number[] = [], rnd = dice(list.length * 31 + list[0].many! + 7)
  for (const l of list) for (let i = 0; i < l.many!; i++) { home.push(...l.at, l.r ?? 10); seed.push(rnd(), rnd(), rnd(), rnd()); const c = new THREE.Color(tints[Math.floor(rnd() * tints.length)]); tint.push(c.r, c.g, c.b) }
  geo.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array(home), 4)); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4)); geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); geo.instanceCount = home.length / 4
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, flatShading: true })
  if (isMoth) m.defines = { ...m.defines, MOTH: '' }
  lit(m, false, {
    key: isMoth ? 'moth' : 'gull', uniforms: { uWind: wind, uTime: shared.time },
    vertex: [['#include <common>', `#include <common>\n#define aHowBig ${big.toFixed(2)}\nattribute vec3 aTint;\n${FLY}`], ['#include <begin_vertex>', POSE], ['#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= aTint;']],
  })
  const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.userData.life = true
  return o
}

/** A plume that leans with the wind and thins out: a few cards deep, seen from far off. */
function smoke(l: Life) {
  const h = l.h ?? 60, w = l.r ?? 6, geo = new THREE.PlaneGeometry(1, 1, 1, 16).translate(0, 0.5, 0), c = new THREE.Color(l.tint ?? 0x5b5f66)
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, uWind: wind, uTime: shared.time, uMap: { value: texture('/tex/clouds.webp') }, uTint: { value: c }, uSunLight: shared.glow },
    vertexShader: `varying vec2 vUv; varying vec3 vAt; ${WIND} void main() { vUv = uv; float k = uv.y; vec3 at = modelMatrix[ 3 ].xyz, side = normalize( vec3( cameraPosition.z - at.z, 0.0, at.x - cameraPosition.x ) );
      vec3 p = at + vec3( uWind.x, 0.0, uWind.y ) * pow( k, 1.5 ) * ${(h * 0.75).toFixed(1)} + vec3( 0.0, k * ${h.toFixed(1)}, 0.0 ) + side * ( ( uv.x - 0.5 ) * ${(w * 2).toFixed(1)} * ( 0.35 + 3.2 * k ) + ${(w * 0.5).toFixed(1)} * k * sin( k * 5.0 - uTime * 0.25 ) );
      vAt = p; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uMap; uniform vec3 uTint, uSunLight; varying vec2 vUv; varying vec3 vAt; ${AIR}
      void main() {
        float k = vUv.y, t = uTime * 0.035; vec2 q = vec2( ( vUv.x - 0.5 ) * ( 0.35 + 1.4 * k ), pow( k, 0.7 ) * 1.8 - t );
        float a = texture2D( uMap, q ).r, b = texture2D( uMap, q * 2.3 + vec2( 0.3, - t * 0.8 ) ).r, body = 1.0 - pow( abs( vUv.x * 2.0 - 1.0 ), 2.0 );
        float thick = smoothstep( 0.35, 1.05, a * 0.75 + b * 0.35 + body * 0.55 - k * 0.38 ) * body * smoothstep( 0.0, 0.03, k ) * smoothstep( 1.0, 0.45, k );
        vec3 c = uTint * ( airColor( vec3( 0.0, 1.0, 0.0 ) ) * ( 0.7 + 0.5 * b ) + uSunLight * ( 0.25 + 0.7 * vUv.x ) * ( 0.4 + a ) );
        gl_FragColor = vec4( hazed( c, vAt, cameraPosition ), thick * 0.85 );
      }`,
  })
  const o = new THREE.Mesh(geo, m); o.position.set(...l.at); o.frustumCulled = false; o.userData.life = true
  return o
}

export function life(map: GameMap) {
  const group = new THREE.Group(), of = (kind: Life['kind']) => (map.life ?? []).filter(l => l.kind === kind).map(l => ({ ...l, many: l.many ?? 10 }))
  const gulls = of('gulls'), moths = of('moths')
  if (gulls.length) group.add(flock(gull(), gulls, 1.35, [0xffffff, 0xf4f1ea, 0xdedcd6], false))
  if (moths.length) group.add(flock(moth(), moths, 1.5, [0xfff4d8, 0xffc23a, 0xff8a3a, 0x7ec0ff, 0xf6f6ff], true))
  for (const l of of('smoke')) group.add(smoke(l))
  const all = map.life ?? [], hot = all.filter(l => l.kind === 'sparks'), white = all.filter(l => l.kind === 'steam'), beam = all.filter(l => l.kind === 'beam'), wood = all.filter(l => l.kind === 'fire')
  if (hot.length) group.add(sparks(hot))
  if (white.length) group.add(steam(white))
  if (beam.length) group.add(beams(beam))
  if (wood.length) group.add(fires(wood))
  return { group, dispose() { for (const o of group.children as THREE.Mesh[]) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } } }
}
