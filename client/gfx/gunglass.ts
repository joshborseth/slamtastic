/** Glass on the guns: the one with the mark, the front of a sight, and the dark lenses of a scope. */
import * as THREE from 'three'
import { lit } from './materials.ts'

/** What is drawn inside a sight: a dot, a dot in a broken ring, an arrow over lines for far shots, or a fine cross with a lit middle. Green, because enemies are red. */
const DOT = 0, RING = 1, ARROW = 2, CROSS = 3
/** Mirrors at full strength while what lies behind shows through. `tube` glass turns dark for whoever does not look along it. */
function clear(tint: number, veil: number, mark = -1, tube = 0) {
  const m = new THREE.MeshStandardMaterial({ color: tint, metalness: 1, roughness: 0.03, transparent: true, opacity: veil, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  if (mark < 0) return lit(m, false, { key: 'pane' })
  return lit(m, false, {
    key: 'sight', uniforms: { uMark: { value: mark }, uTube: { value: tube } },
    vertex: [['#include <common>', '#include <common>\nvarying vec3 vAhead;'], ['#include <project_vertex>', '#include <project_vertex>\nvAhead = ( inverse( modelViewMatrix ) * vec4( mvPosition.xyz, 0.0 ) ).xyz;']],
    fragment: [
      ['#include <common>', '#include <common>\nvarying vec3 vAhead; uniform int uMark; uniform float uTube;'],
      // The mark hangs far ahead of the glass, along the barrel, so it stays on the target wherever the eye is.
      ['#include <emissivemap_fragment>', /* glsl */ `
        vec2 off = vAhead.xy / max( - vAhead.z, 0.001 ); float r = length( off ), w = fwidth( r ) + 0.00001, big = uMark == 0 ? 0.0034 : 0.0026, on = 1.0 - smoothstep( big - w, big + w, r ), near = smoothstep( big * 3.6, big, r );
        if ( uMark == 1 ) { float turn = atan( off.y, off.x ) / 1.5708; float gap = step( 0.25, abs( abs( turn - floor( turn ) ) - 0.5 ) * 2.0 ); on = max( on, ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( r - 0.021 ) ) ) * gap * 0.85 ); near = max( near, smoothstep( 0.0035, 0.0009, abs( r - 0.021 ) ) * gap * 0.7 ); }
        if ( uMark == 2 ) {
          float d = abs( off.y + abs( off.x ) * 1.1 - 0.0005 ) * 0.67, arrow = ( 1.0 - smoothstep( 0.0011, 0.0011 + w, d ) ) * step( abs( off.x ), 0.0105 );
          float post = ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( off.x ) ) ) * step( off.y, -0.017 ) * step( -0.052, off.y ), rung = ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( fract( ( - off.y - 0.017 ) / 0.0117 + 0.5 ) - 0.5 ) * 0.0117 ) ) * step( abs( off.x ), 0.008 + off.y * 0.09 ) * step( off.y, -0.02 ) * step( -0.054, off.y );
          on = max( arrow, max( post, rung ) * 0.8 ); near = smoothstep( 0.0045, 0.0011, d ) * step( abs( off.x ), 0.013 ); }
        float etched = 0.0;
        if ( uMark == 3 ) {
          vec2 a = abs( off ); float rung = ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( fract( - off.y / 0.02 + 0.5 ) - 0.5 ) * 0.02 ) ) * step( a.x, 0.0075 ) * step( off.y, -0.03 ) * step( -0.09, off.y );
          etched = max( rung, max( ( 1.0 - smoothstep( 0.0009, 0.0009 + w, a.y ) ) * step( 0.014, a.x ), ( 1.0 - smoothstep( 0.0009, 0.0009 + w, a.x ) ) * step( 0.014, a.y ) ) );
          etched = max( etched, max( ( 1.0 - smoothstep( 0.0034, 0.0034 + w, a.y ) ) * step( 0.095, a.x ), ( 1.0 - smoothstep( 0.0034, 0.0034 + w, a.x ) ) * step( 0.095, a.y ) ) );
          on = 1.0 - smoothstep( 0.0027 - w, 0.0027 + w, r ); near = smoothstep( 0.0085, 0.0027, r ); }
        // Hottest in the middle, with a little shade around it: it has to be seen on snow and on a red wall.
        float hot = ( 1.0 - smoothstep( 0.0, big * 0.75, r ) ) * step( float( uMark ), 1.5 );
        totalEmissiveRadiance += mix( vec3( 0.05, 2.6, 0.22 ), vec3( 1.6, 4.4, 1.7 ), hot ) * on + vec3( 0.02, 1.0, 0.09 ) * exp( - r * 420.0 ) * 0.25 * step( float( uMark ), 1.5 );
        diffuseColor.a = mix( mix( max( diffuseColor.a, max( near * 0.5, etched * 0.94 ) ), 0.97, uTube * ( uMark == 3 ? smoothstep( 0.17, 0.215, r ) : smoothstep( 0.16, 0.3, r ) ) ), 1.0, on );`],
    ],
  })
}
/** Sights by gun: open ones, the Ripsaw's short tube, the Anvil's scope. */
export const sightGlass = [clear(0x0e1013, 0.05, RING), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, ARROW, 1), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, RING)]
/** The same for what is put on a gun. */
export const kitGlass = { reflex: clear(0x0e1013, 0.04, DOT), holo: clear(0x0e1013, 0.05, RING), scope: clear(0x0e1013, 0.05, CROSS, 1) }
export const frontGlass = clear(0x120d0a, 0.03)
/** A scope's lens: a bulging mirror with a violet and green coating, and behind it the dark tube with a small bright round at its end. */
export const darkGlass = lit(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.17 }), false, {
  key: 'scope',
  vertex: [['#include <common>', '#include <common>\nattribute vec2 disc; varying vec2 vDisc; varying vec3 vToEye; varying float vWay;'], ['#include <project_vertex>', '#include <project_vertex>\nvDisc = disc; vWay = normal.z; vToEye = ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz - position;']],
  fragment: [
    ['#include <common>', '#include <common>\nvarying vec2 vDisc; varying vec3 vToEye; varying float vWay; uniform mat3 normalMatrix;'],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normalMatrix * vec3( vDisc * 0.62, sign( vWay ) ) );'],
    ['#include <emissivemap_fragment>', /* glsl */ `
      vec3 toEye = normalize( vToEye ); float r = length( vDisc ), side = dot( normalize( vDisc + 0.0001 ), normalize( toEye.xy + 0.0001 ) );
      // What lies deep in the tube slides away under the glass as the eye moves off its line.
      vec2 slide = toEye.xy / max( abs( toEye.z ), 0.25 ); float deep = length( vDisc + slide * 1.5 ), wall = length( vDisc + slide * 0.45 );
      float end = 1.0 - smoothstep( 0.30, 0.36, deep ), lip = smoothstep( 0.74, 0.80, wall ) * ( 1.0 - smoothstep( 0.84, 0.95, wall ) );
      totalEmissiveRadiance += vec3( 0.05, 0.13, 0.16 ) * end * ( 1.0 - 0.6 * smoothstep( 0.0, 0.34, deep ) ) + vec3( 0.012, 0.016, 0.026 ) * lip;
      diffuseColor.rgb = mix( vec3( 0.075, 0.045, 0.17 ), vec3( 0.02, 0.15, 0.13 ), smoothstep( 0.35, 0.95, r + side * 0.25 ) ) * ( 1.0 - smoothstep( 0.90, 0.98, r ) );`],
    ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.25;'],
  ],
})
/** A pane of each kind. The full guns of others bring theirs in the middle of a match, and by then the card should know them. */
export const panes = () => { const g = new THREE.PlaneGeometry(), all = new THREE.Group(); all.add(...[sightGlass[0], frontGlass, darkGlass].map(m => new THREE.Mesh(g, m))); return { all, dispose() { all.removeFromParent(); g.dispose() } } }
