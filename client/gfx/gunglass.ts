/** Glass on the guns: the one with the mark, the front of a sight, and the dark lenses of a scope. */
import * as THREE from 'three'
import { onSettings, settings } from '../settings.ts'
import { lit } from './materials.ts'

/** What is drawn inside a sight: a dot, a dot in a broken ring, an arrow over lines for far shots, a fine cross with a lit middle. A player can also ask for an arrow alone, 4 in the shader. */
const DOT = 0, RING = 1, ARROW = 2, CROSS = 3
/** What a player can have in every open sight: the mark it was made with, or always the same one. Scopes keep their lines, and only take the colour. */
export const DOTS = ['Default', 'Dot', 'Ring', 'Arrow'] as const
/** Green comes first: enemies are red, and nothing in the world is this green. */
export const DOT_COLOURS = [['Green', '#24ff52'], ['Cyan', '#2fe6ff'], ['Amber', '#ffb01c'], ['Pink', '#ff58d8'], ['White', '#f6f9ff'], ['Red', '#ff3626']] as const
const mark = { value: 0 }, tone = { value: new THREE.Color() }, core = { value: new THREE.Color() }
const at = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : DOT_COLOURS[0][1])
/** All colours are equally bright, and nearly white in the middle. Any brighter, and they wash out to white and drown their dark edge. */
function choose() { mark.value = settings.dot; tone.value.set(at(settings.dotColour)); tone.value.multiplyScalar(1.3 / Math.max(tone.value.r, tone.value.g, tone.value.b)); core.value.setRGB(1.5, 1.6, 1.5).add(tone.value) }
choose(); onSettings(choose)
/** Draws one of `DOTS` as large as the canvas allows, for menus. */
export function dotArt(canvas: HTMLCanvasElement, dot: number, colour: string) {
  const p = canvas.getContext('2d')!, m = Math.min(canvas.width, canvas.height), u = m / 0.056, x = canvas.width / 2, y = canvas.height / 2
  p.clearRect(0, 0, canvas.width, canvas.height); p.lineCap = 'round'; p.lineJoin = 'round'
  const round = (r: number) => { p.beginPath(); p.arc(x, y, r * u, 0, 7); p.fill() }
  // Once in the dark and a little wider, for the edge, then in its colour.
  for (const [ink, more] of [['#000a', 0.0012], [at(colour), 0]] as const) {
    p.fillStyle = p.strokeStyle = ink
    if (dot === 3) { p.lineWidth = (0.003 + more) * u; p.beginPath(); p.moveTo(x - 0.0105 * u, y + 0.0115 * u); p.lineTo(x, y); p.lineTo(x + 0.0105 * u, y + 0.0115 * u); p.stroke(); continue }
    if (dot === 2) { p.lineWidth = (0.002 + more) * u; for (let i = 0; i < 4; i++) { p.beginPath(); p.arc(x, y, 0.021 * u, i * Math.PI / 2 + 0.2, (i + 1) * Math.PI / 2 - 0.2); p.stroke() } }
    round((dot === 2 ? 0.0028 : 0.0036) + more / 2)
  }
  if (dot !== 3) { p.fillStyle = '#fff'; p.globalAlpha = 0.65; round(0.0016); p.globalAlpha = 1 }
}
/** Mirrors at full strength while what lies behind shows through. `tube` glass turns dark for whoever does not look along it. */
function clear(tint: number, veil: number, made = -1, tube = 0) {
  const m = new THREE.MeshStandardMaterial({ color: tint, metalness: 1, roughness: 0.03, transparent: true, opacity: veil, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  if (made < 0) return lit(m, false, { key: 'pane' })
  return lit(m, false, {
    key: 'sight', uniforms: { uMark: { value: made }, uTube: { value: tube }, uDot: mark, uTone: tone, uCore: core },
    vertex: [['#include <common>', '#include <common>\nvarying vec3 vAhead;'], ['#include <project_vertex>', '#include <project_vertex>\nvAhead = ( inverse( modelViewMatrix ) * vec4( mvPosition.xyz, 0.0 ) ).xyz;']],
    fragment: [
      ['#include <common>', '#include <common>\nvarying vec3 vAhead; uniform int uMark, uDot; uniform float uTube; uniform vec3 uTone, uCore;\n// A line, and the thin dark edge that begins where its light ends: `d` from its middle, `h` half its width, `w` a pixel. White gets more of it, or snow would swallow it.\nfloat inked( float d, float h, float w ) { return 1.0 - smoothstep( h - w * 0.4, h + w * 0.6, d ); }\nfloat edged( float d, float h, float w ) { float more = min( uTone.r, min( uTone.g, uTone.b ) ) > 1.1 ? 1.6 : 1.0; return 1.0 - smoothstep( h + w * 1.3 * more, h + w * 2.4 * more, d ); }'],
      // The mark hangs far ahead of the glass, along the barrel, so it stays on the target wherever the eye is.
      ['#include <emissivemap_fragment>', /* glsl */ `
        int mark = uMark < 2 && uDot > 0 ? ( uDot == 3 ? 4 : uDot - 1 ) : uMark; bool plainly = uMark < 2;
        vec2 off = vAhead.xy / max( - vAhead.z, 0.001 ); float r = length( off ), w = fwidth( r ) + 0.00001, big = mark == 0 ? 0.0034 : 0.0026, on = inked( r, big, w ), edge = edged( r, big, w );
        if ( mark == 1 ) { float turn = atan( off.y, off.x ) / 1.5708; float gap = step( 0.25, abs( abs( turn - floor( turn ) ) - 0.5 ) * 2.0 ); on = max( on, inked( abs( r - 0.021 ), 0.001, w ) * gap ); edge = max( edge, edged( abs( r - 0.021 ), 0.001, w ) * gap ); }
        if ( mark == 2 ) {
          float d = abs( off.y + abs( off.x ) * 1.1 - 0.0005 ) * 0.67, arrow = inked( d, 0.0013, w ) * step( abs( off.x ), 0.0105 );
          float post = inked( abs( off.x ), 0.001, w ) * step( off.y, -0.017 ) * step( -0.052, off.y ), rung = ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( fract( ( - off.y - 0.017 ) / 0.0117 + 0.5 ) - 0.5 ) * 0.0117 ) ) * step( abs( off.x ), 0.008 + off.y * 0.09 ) * step( off.y, -0.02 ) * step( -0.054, off.y );
          on = max( arrow, max( post, rung ) * 0.8 ); edge = max( edged( d, 0.0013, w ) * step( abs( off.x ), 0.0105 + w ), edged( abs( off.x ), 0.001, w ) * step( off.y, -0.017 + w ) * step( -0.052 - w, off.y ) ); }
        if ( mark == 4 ) { float d = abs( off.y + abs( off.x ) * 1.1 - 0.0005 ) * 0.67; on = inked( d, 0.0013, w ) * step( abs( off.x ), 0.0105 ); edge = edged( d, 0.0013, w ) * step( abs( off.x ), 0.0105 + w ); }
        float etched = 0.0;
        if ( mark == 3 ) {
          vec2 a = abs( off ); float rung = ( 1.0 - smoothstep( 0.0009, 0.0009 + w, abs( fract( - off.y / 0.02 + 0.5 ) - 0.5 ) * 0.02 ) ) * step( a.x, 0.0075 ) * step( off.y, -0.03 ) * step( -0.09, off.y );
          etched = max( rung, max( ( 1.0 - smoothstep( 0.0009, 0.0009 + w, a.y ) ) * step( 0.014, a.x ), ( 1.0 - smoothstep( 0.0009, 0.0009 + w, a.x ) ) * step( 0.014, a.y ) ) );
          etched = max( etched, max( ( 1.0 - smoothstep( 0.0034, 0.0034 + w, a.y ) ) * step( 0.095, a.x ), ( 1.0 - smoothstep( 0.0034, 0.0034 + w, a.x ) ) * step( 0.095, a.y ) ) );
          on = 1.0 - smoothstep( 0.0027 - w, 0.0027 + w, r ); edge = edged( r, 0.0027, w ); }
        // Hottest in the middle, with a thin dark edge: it has to be seen on snow, on grass and on a red wall.
        float hot = ( 1.0 - smoothstep( 0.0, big * 0.75, r ) ) * float( plainly );
        totalEmissiveRadiance += mix( uTone, uCore, hot ) * on + uTone * 0.1 * exp( - r * 420.0 ) * float( plainly );
        diffuseColor.a = mix( mix( max( diffuseColor.a, max( edge * 0.8, etched * 0.94 ) ), 0.97, uTube * ( mark == 3 ? smoothstep( 0.17, 0.215, r ) : smoothstep( 0.16, 0.3, r ) ) ), 1.0, on );`],
    ],
  })
}
/** Sights by gun: open ones, the Ripsaw's short tube, the Anvil's scope. */
export const sightGlass = [clear(0x0e1013, 0.05, RING), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, ARROW, 1), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, DOT), clear(0x0e1013, 0.05, RING), clear(0x0e1013, 0.05, RING), clear(0x0e1013, 0.05, DOT)]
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
