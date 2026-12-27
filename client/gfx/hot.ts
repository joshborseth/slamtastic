/** Sparks from a torch, a tap or a broken cable, steam from a pipe, and a wood fire. One draw for all sparks of a map, one for all steam and one for all fires, worked out on the graphics card. */
import * as THREE from 'three'
import type { Life } from '../../shared/map.ts'
import { AIR, air, AIRY, DEEP, deep } from './air.ts'
import { shared, texture } from './materials.ts'
import { WIND, wind } from './wind.ts'

const HASH = 'float hash( float n ) { return fract( sin( n ) * 43758.5453 ); }'
/** Bursts: what is thrown out at a moment of an emitter with `every` seconds from one burst to the next, 0 for one that never stops. */
const ON = 'float on( float t, float every, float seed ) { return every <= 0.0 ? 1.0 : step( fract( t / every + seed ), 0.55 ) * step( 0.22, hash( floor( t * 11.0 ) + seed * 91.0 ) ); }'

function cards(rows: number, attributes: Record<string, [number[], number]>, m: THREE.ShaderMaterial) {
  const flat = new THREE.PlaneGeometry(1, 1, 1, rows), geo = new THREE.InstancedBufferGeometry(); geo.index = flat.index; geo.setAttribute('position', flat.attributes.position); geo.setAttribute('uv', flat.attributes.uv)
  for (const [name, [a, size]] of Object.entries(attributes)) geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(a), size))
  const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(AIRY); o.userData.life = true
  return o
}

/** Where in its turn a burst stands when the clock starts: the ears need it too. */
export const turn = (l: Life) => (Math.abs(l.at[0]) * 0.37 + Math.abs(l.at[2]) * 0.61 + l.at[1] * 0.17 + (l.at[0] < 0 ? 0.5 : 0)) % 1
/** `r` is how fast they fly (metres a second), `h` how far down the floor is where they bounce, `to` the way they go, `every` the seconds between bursts. The first card of each is the glow of the place itself. */
export function sparks(list: Life[]) {
  const at: number[] = [], way: number[] = [], hue: number[] = [], seed: number[] = []; let n = 7
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  for (const l of list) for (let i = 0, one = turn(l); i <= (l.many ?? 60); i++) {
    const c = new THREE.Color(l.tint ?? 0xffa040)
    at.push(...l.at, l.h ?? 1); way.push(...(l.to ?? [0, 1, 0]), i ? (l.r ?? 4) : -(l.r ?? 4)); hue.push(c.r, c.g, c.b, l.every ?? 0); seed.push(rnd(), rnd(), rnd(), one)
  }
  return cards(1, { aAt: [at, 4], aWay: [way, 4], aHue: [hue, 4], aSeed: [seed, 4] }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, ...deep, uTime: shared.time, uWind: wind },
    vertexShader: /* glsl */ `attribute vec4 aAt, aWay, aHue, aSeed; varying vec2 vQ; varying vec3 vC; varying float vGlow; ${AIR} ${WIND} ${HASH} ${ON}
      void main() {
        vQ = uv * 2.0 - 1.0; vGlow = step( aWay.w, 0.0 );
        if ( vGlow > 0.5 ) {
          float lit = on( uTime, aHue.w, aSeed.w ) * ( 0.55 + 0.45 * hash( floor( uTime * 27.0 ) + aSeed.w ) );
          vec4 p = viewMatrix * vec4( aAt.xyz, 1.0 ); p.xy += vQ * ( 0.7 + 0.12 * -aWay.w ); vC = mix( aHue.rgb, vec3( 1.0 ), 0.35 ) * lit * 2.2 * ( 1.0 - hazeAt( aAt.xyz, cameraPosition ) );
          gl_Position = lit > 0.0 ? projectionMatrix * p : vec4( 0.0, 0.0, 3.0, 1.0 ); return;
        }
        float life = 0.45 + 0.8 * aSeed.x * aSeed.x, turn = uTime / life + aSeed.y * 17.0, age = fract( turn ) * life, id = floor( turn ) + aSeed.z * 53.0, born = uTime - age;
        vec3 dice = vec3( hash( id ), hash( id + 1.7 ), hash( id + 3.1 ) ) - 0.5;
        vec3 v = normalize( aWay.xyz + dice * 1.5 ) * aWay.w * ( 0.35 + 0.9 * hash( id + 5.3 ) );
        // Thrown, falling, and once off the floor.
        float hit = ( v.y + sqrt( v.y * v.y + 19.6 * max( aAt.w, 0.01 ) ) ) / 9.8, t = min( age, hit ), after = max( age - hit, 0.0 );
        vec3 p = aAt.xyz + v * t - vec3( 0.0, 4.9 * t * t, 0.0 ), now = v - vec3( 0.0, 9.8 * t, 0.0 );
        if ( after > 0.0 ) { vec3 b = vec3( now.x * 0.5, -now.y * 0.36, now.z * 0.5 ) + dice.zxy * 1.2; p += b * after - vec3( 0.0, 4.9 * after * after, 0.0 ); p.y = max( p.y, aAt.y - aAt.w + 0.01 ); now = b - vec3( 0.0, 9.8 * after, 0.0 ); }
        vec4 a = viewMatrix * vec4( p, 1.0 ), b = viewMatrix * vec4( p - now * min( 0.022, age ), 1.0 );
        vec2 along = b.xy - a.xy; float l = max( length( along ), 0.0001 ); along /= l;
        // Never thinner than a pixel.
        float wide = max( 0.0035, -a.z * 0.0011 ), k = uv.y; vec4 q = mix( a, b, k ); q.xy += along * ( k * 2.0 - 1.0 ) * wide + vec2( -along.y, along.x ) * vQ.x * wide;
        float cool = age / life; vC = mix( mix( aHue.rgb, vec3( 1.0, 0.9, 0.7 ), 0.65 ), aHue.rgb * vec3( 1.0, 0.45, 0.25 ), cool ) * ( 1.0 - cool * cool ) * ( 5.0 - 3.0 * k ) * ( 0.7 + 0.6 * hash( id + 9.0 ) ) * min( 1.0, 0.0035 / wide * 2.5 ) * ( 1.0 - hazeAt( p, cameraPosition ) );
        gl_Position = on( born, aHue.w, aSeed.w ) > 0.5 && a.z < -0.1 ? projectionMatrix * q : vec4( 0.0, 0.0, 3.0, 1.0 );
      }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vC; varying float vGlow; ${DEEP}
      void main() {
        float r = length( vQ ), edge = max( 1.0 - r, 0.0 );
        gl_FragColor = vec4( vC * ( vGlow > 0.5 ? edge * edge * ( 0.05 / ( r * r * 6.0 + 0.012 ) + 0.1 ) * soft( 0.5 ) : ( 1.0 - vQ.x * vQ.x ) * soft( 0.06 ) ), 1.0 );
      }`,
  }))
}

/** `h` metres of steam, `r` metres wide where it ends, blown along `to`. With `every` a valve opens and closes. It is thin enough to see a person through: only what somebody throws may hide one. */
export function steam(list: Life[]) {
  const at: number[] = [], way: number[] = [], hue: number[] = [], seed: number[] = []
  list.forEach(l => { const c = new THREE.Color(l.tint ?? 0xf2f4f6), w = new THREE.Vector3(...(l.to ?? [0, 1, 0])).normalize(); at.push(...l.at, l.h ?? 3); way.push(w.x, w.y, w.z, l.r ?? 1); hue.push(c.r, c.g, c.b, l.every ?? 0); seed.push(turn(l)) })
  return cards(14, { aAt: [at, 4], aWay: [way, 4], aHue: [hue, 4], aOne: [seed, 1] }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { ...air, ...deep, uTime: shared.time, uWind: wind, uMap: { value: texture('/tex/clouds.webp') }, uSunLight: shared.glow },
    vertexShader: /* glsl */ `attribute vec4 aAt, aWay, aHue; attribute float aOne; varying vec3 vAt, vC; varying vec4 vK; varying float vWide; ${WIND}
      void main() {
        float k = uv.y; vec3 p = aAt.xyz + aWay.xyz * aAt.w * ( 1.0 - pow( 1.0 - k, 1.6 ) ) + ( vec3( uWind.x, 0.0, uWind.y ) * 0.3 + vec3( 0.0, 0.35, 0.0 ) ) * aAt.w * k * k;
        vec3 side = normalize( cross( aWay.xyz + vec3( 0.0, 0.3 * k, 0.001 ), p - cameraPosition ) );
        p += side * ( ( uv.x - 0.5 ) * aWay.w * ( mix( 0.12, 0.9, step( 0.95, aWay.y ) ) + 1.9 * pow( k, 0.8 ) ) + aWay.w * 0.12 * k * sin( k * 6.0 - uTime * 1.3 + aOne * 9.0 ) );
        // What rises from the ground is as wide as its grate and comes out thin; a pipe lets it go in a point.
        vWide = mix( 0.04, 0.22, step( 0.95, aWay.y ) );
        // An open valve throws a front of steam that runs to the end and thins out.
        float beat = aHue.w > 0.0 ? fract( uTime / aHue.w + aOne ) * aHue.w : 3.0, push = aHue.w > 0.0 ? smoothstep( k * 1.4, k * 1.4 + 0.35, beat ) * smoothstep( 2.4 + k * 1.6, 1.0 + k, beat ) : 1.0;
        // Over a grate in the ground people walk through it.
        push *= 1.0 - 0.6 * step( 0.95, aWay.y ) * step( aAt.y, 1.0 );
        vK = vec4( uv.x, k, push, aOne ); vAt = p; vC = aHue.rgb; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform sampler2D uMap; uniform vec3 uSunLight; varying vec3 vAt, vC; varying vec4 vK; varying float vWide; ${AIR} ${DEEP}
      void main() {
        float k = vK.y, t = uTime * 0.42 + vK.w * 7.0, x = vK.x * 2.0 - 1.0; vec2 q = vec2( x * ( 0.12 + 0.3 * k ) + vK.w, pow( k, 0.75 ) * 0.6 - t );
        float a = texture2D( uMap, q ).r, b = texture2D( uMap, q * 2.1 + vec2( 0.3, -t * 0.6 ) ).r, body = 1.0 - x * x;
        float thick = smoothstep( 0.4, 1.15, a * 0.7 + b * 0.35 + body * 0.6 - k * 0.45 ) * body * smoothstep( 0.0, vWide, k ) * smoothstep( 1.0, 0.35, k ) * vK.z * soft( 0.5 ) * smoothstep( 0.3, 2.5, distance( vAt, cameraPosition ) );
        vec3 c = vC * ( airColor( vec3( 0.0, 1.0, 0.0 ) ) * ( 0.75 + 0.4 * b ) + uSunLight * ( 0.2 + 0.35 * a ) );
        gl_FragColor = vec4( hazed( c, vAt, cameraPosition ), thick * 0.4 );
      }`,
  }))
}

/** A wood fire: `at` is the middle of its embers, `r` half its width, `h` how high the tallest tongue licks. One card that turns with the eye, so what burns in front of it, logs and people, hides it. */
export function fires(list: Life[]) {
  const at: number[] = [], size: number[] = []; for (const l of list) { at.push(...l.at, turn(l)); size.push(l.r ?? 0.5, l.h ?? 0.8) }
  return cards(1, { aAt: [at, 4], aSize: [size, 2] }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, ...deep, uTime: shared.time, uMap: { value: texture('/tex/clouds.webp') } },
    vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec2 aSize; varying vec3 vK, vAt; varying vec2 vSize;
      void main() {
        vec3 side = normalize( vec3( cameraPosition.z - aAt.z, 0.0, aAt.x - cameraPosition.x ) ), p = aAt.xyz + side * ( uv.x - 0.5 ) * aSize.x * 2.6 + vec3( 0.0, ( uv.y * 1.25 - 0.1 ) * aSize.y, 0.0 );
        vK = vec3( ( uv.x - 0.5 ) * 2.6, uv.y * 1.25 - 0.1, aAt.w ); vSize = aSize; vAt = p; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform sampler2D uMap; varying vec3 vK, vAt; varying vec2 vSize; ${AIR} ${DEEP}
      void main() {
        float t = uTime * 0.55 + vK.z * 7.0, k = max( vK.y, 0.0 ), wide = vSize.x / vSize.y;
        // Tongues lean and part as they rise: the air is looked up three times, fast and fine over slow and large.
        vec2 q = vec2( vK.x * wide * 0.42 + vK.z, vK.y * 0.3 );
        float slow = texture2D( uMap, q - vec2( 0.0, t * 0.5 ) ).r, fine = texture2D( uMap, vec2( q.x * 2.9 + slow * 0.2, q.y * 1.5 - t * 1.35 ) ).r, tiny = texture2D( uMap, vec2( q.x * 7.1 + slow * 0.3, q.y * 3.1 - t * 2.3 ) ).r;
        float x = vK.x + ( slow - 0.5 ) * 1.1 * k, tall = 0.35 + 0.95 * texture2D( uMap, vec2( vK.x * wide * 0.62 + vK.z * 3.0, t * 0.16 ) ).r, body = 1.0 - smoothstep( 0.2, 1.05, abs( x ) * ( 1.0 + 0.35 * k ) );
        float heat = body * smoothstep( 1.0, 0.0, k / tall ) * 1.42 - ( 1.0 - fine ) * ( 0.62 + 0.8 * k ) - ( 1.0 - tiny ) * 0.4;
        heat = clamp( heat * 1.25, 0.0, 1.0 ) * smoothstep( -0.1, 0.08, vK.y );
        vec3 c = mix( vec3( 0.28, 0.02, 0.002 ), vec3( 1.1, 0.24, 0.018 ), smoothstep( 0.04, 0.5, heat ) ); c = mix( c, vec3( 1.9, 0.92, 0.2 ), smoothstep( 0.42, 1.0, heat ) );
        // The embers: they breathe.
        float bed = ( 1.0 - smoothstep( 0.0, 0.16, abs( vK.y ) ) ) * ( 1.0 - smoothstep( 0.55, 1.1, abs( vK.x ) ) ) * smoothstep( 0.42, 0.75, texture2D( uMap, vec2( vK.x * 0.9, vK.y * 0.7 + uTime * 0.01 ) ).r + 0.1 * sin( uTime * 0.9 + vK.x * 4.0 ) );
        gl_FragColor = vec4( ( c * smoothstep( 0.0, 0.25, heat ) + vec3( 1.1, 0.2, 0.02 ) * bed ) * soft( 0.05 ) * ( 1.0 - hazeAt( vAt, cameraPosition ) ), 1.0 );
      }`,
  }))
}
