/** What pools mirror: a ray from each spot of standing water is followed through the picture itself. What it does not find there stays the sky, which the surface shows already. */
import * as THREE from 'three'
import { AIR, air } from './air.ts'
import { pass } from './passes.ts'
import { WET_HEAD, wetUniforms } from './roof.ts'

/** Adds to what `shade.ts` works out, at half the size. `place` is its way to turn a pixel into a spot before the eye. */
export const mirror = (place: string, steps: number) => pass(/* glsl */ `
  ${place} ${AIR} ${WET_HEAD}
  uniform sampler2D uTex; uniform vec2 uPart; uniform vec3 uEye, uRight, uUp, uAhead;
  void main() {
    ivec2 px = ivec2( gl_FragCoord.xy ); float z = away( px ); if ( z <= 0.0 || z > 45.0 ) discard;
    vec3 p = place( gl_FragCoord.xy, z ), ray = normalize( uRight * p.x + uUp * p.y - uAhead * p.z ), at = uEye + ray * length( p );
    if ( ray.y > - 0.01 ) discard;
    float pool = poolAt( at.xz ); if ( pool < 0.02 ) discard;
    // Level ground: its neighbours lie as high as it does.
    vec2 c = gl_FragCoord.xy; vec3 a = place( c + vec2( 2.0, 0.0 ), away( px + ivec2( 2, 0 ) ) ) - p, b = place( c + vec2( 0.0, 2.0 ), away( px + ivec2( 0, 2 ) ) ) - p, n = cross( a, b ), nw = uRight * n.x + uUp * n.y - uAhead * n.z;
    pool *= smoothstep( 0.93, 0.99, nw.y / max( length( nw ), 1e-6 ) ); if ( pool < 0.02 || ! openAbove( at + vec3( 0.0, 0.1, 0.0 ) ) ) discard;
    vec2 r = rings( at.xz ) * 0.1 * smoothstep( 22.0, 6.0, z ); vec3 up = normalize( vec3( r.x, 1.0, r.y ) ), go = reflect( ray, up ); go.y = abs( go.y );
    vec3 v = vec3( dot( go, uRight ), dot( go, uUp ), - dot( go, uAhead ) );
    float slip = float( ( ( px.x + px.y ) & 3 ) * 4 + ( px.x & 3 ) ) / 16.0, t = 0.0, was = 0.0; vec2 hit = vec2( - 1.0 );
    for ( int i = 0; i < ${steps}; i ++ ) {
      float e = ( float( i ) + 0.4 + slip ) / float( ${steps} ); was = t; t = 0.1 + 30.0 * e * e * ( 0.3 + 0.7 * min( z / 12.0, 1.0 ) );
      vec3 q = p + v * t; if ( q.z > - 0.1 ) break;
      vec2 s = q.xy / ( - q.z * uLens.xy ) * 0.5 + 0.5; if ( s.x < 0.0 || s.x > 1.0 || s.y > 1.0 || s.y < 0.0 ) break;
      float there = away( ivec2( s * uSize2 ) ), past = - q.z - there;
      if ( there > 0.0 && past > 0.0 && past < 0.35 + ( t - was ) * 1.4 ) {
        // Nearer to where it went in.
        float lo = was, hi = t;
        for ( int k = 0; k < 4; k ++ ) { float mid = ( lo + hi ) * 0.5; vec3 m = p + v * mid; vec2 w = m.xy / ( - m.z * uLens.xy ) * 0.5 + 0.5; if ( - m.z > away( ivec2( w * uSize2 ) ) ) { hi = mid; hit = w; } else lo = mid; }
        if ( hit.x < 0.0 ) hit = s; break;
      }
    }
    if ( hit.x < 0.0 ) discard;
    vec2 rim = min( hit, 1.0 - hit ); float facing = 0.02 + 0.98 * pow( 1.0 - clamp( - dot( ray, up ), 0.0, 1.0 ), 5.0 ), k = pool * facing * smoothstep( 0.0, 0.1, rim.x ) * smoothstep( 0.0, 0.12, rim.y );
    vec3 there = min( textureLod( uTex, hit * uPart, 0.0 ).rgb, vec3( 12.0 ) );
    gl_FragColor = vec4( ( there - airColor( go ) * 0.62 ) * k, 0.0 );
  }`, {
  ...air, ...wetUniforms, uTex: { value: null }, uPart: { value: new THREE.Vector2() }, uNear2: { value: null }, uLens: { value: new THREE.Vector4() }, uSize2: { value: new THREE.Vector2() },
  uEye: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3() },
}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
