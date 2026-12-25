/** What hangs between the eye and the world: haze and ground fog that take the colour of the sky behind them, and the depth of the picture for whatever has to melt into it.
 *  Every material uses the same few lines of GLSL, so walls, water, plants, smoke and sky agree. */
import * as THREE from 'three'
import { common } from './numbers.ts'
import type { GameMap } from '../../shared/map.ts'

/** The layer of everything that hangs in the air. It must use `soft` below to hide behind things. */
export const AIRY = 2

export const air = common({
  /** One over how far one sees, how thick the mist on the ground is, one over how deep it lies, and the height it lies on. */
  uAir: { value: new THREE.Vector4(0.003, 0, 0.3, 0) },
  /** The low sky toward the sun, to the sides and away from it. */
  uAirSun: { value: new THREE.Color(1, 0.8, 0.6) }, uAirSide: { value: new THREE.Color(0.6, 0.6, 0.7) }, uAirAway: { value: new THREE.Color(0.5, 0.55, 0.7) },
  uAirDir: { value: new THREE.Vector3(0, 1, 0) }, uAirGlow: { value: new THREE.Color(1, 0.9, 0.7) },
  /** How much brighter a far flash of lightning makes everything the sky lights. */
  uAirFlash: { value: 0 },
})
/** Stands in for the sun's shadows while there is no sun: everything is in the shade. */
export const NO_SUN = new THREE.DepthTexture(1, 1); NO_SUN.compareFunction = THREE.LessEqualCompare
/** The world as far as it is drawn before anything see-through: `uDeep` is its depth, `uDeepIn` holds how big a texel is and the near and far ends. `uShot` is its colour (only where there is water), `uDeepTo` how much of both pictures is in use. */
export const deep = common({ uDeep: { value: null as THREE.Texture | null }, uDeepIn: { value: new THREE.Vector4(1, 1, 0.06, 900) }, uShot: { value: null as THREE.Texture | null }, uDeepTo: { value: new THREE.Vector2(1, 1) } })

/** How far the eyes are open: what `lens.ts` measured in the last picture, and the exposure. Light that is only made of light holds back by `calm()`, so it is as strong to the eye in a cellar as in the sun. */
export const eyes = common({ uEyes: { value: null as THREE.Texture | null }, uEyesAt: { value: 1 } })
export const CALM = /* glsl */ `
  uniform sampler2D uEyes; uniform float uEyesAt;
  float calm() { return pow( clamp( pow( 0.3 / max( texelFetch( uEyes, ivec2( 0 ), 0 ).r * uEyesAt, 0.002 ), 0.42 ), 0.72, 3.0 ), - 0.8 ); }`

/** `airColor(direction)`, `hazeAt(place, eye)` from 0 to 1, and `hazed(colour, place, eye)`. For light that is added on top (fire, tracers) multiply by `1 - hazeAt`. */
export const AIR = /* glsl */ `
  uniform vec4 uAir; uniform float uAirFlash; uniform vec3 uAirSun, uAirSide, uAirAway, uAirDir, uAirGlow;
  vec3 airColor( vec3 d ) {
    float flat2 = max( length( uAirDir.xz ), 0.001 ), t = dot( d.xz, uAirDir.xz ) / ( flat2 * max( length( d.xz ), 0.001 ) );
    vec3 c = t > 0.0 ? mix( uAirSide, uAirSun, t * t ) : mix( uAirSide, uAirAway, - t );
    float toward = max( dot( d, uAirDir ), 0.0 );
    return c + uAirGlow * ( pow( toward, 6.0 ) * 0.12 + pow( toward, 48.0 ) * 0.4 );
  }
  float hazeAt( vec3 at, vec3 eye ) {
    vec3 ray = at - eye; float far = length( ray ), thick = pow( max( far * uAir.x, 1e-6 ), 1.8 ) * 1.6;
    if ( uAir.y > 0.0 ) {
      // Mist thins with height. This sums it up along the way there.
      float rise = ray.y * uAir.z;
      thick += uAir.y * far * exp( - max( eye.y - uAir.w, 0.0 ) * uAir.z ) * ( abs( rise ) > 0.001 ? ( 1.0 - exp( - clamp( rise, - 12.0, 60.0 ) ) ) / rise : 1.0 );
    }
    return 1.0 - exp( - thick );
  }
  vec3 hazed( vec3 c, vec3 at, vec3 eye ) { float k = hazeAt( at, eye ); return k < 0.002 ? c : mix( c, airColor( normalize( at - eye ) ), k ); }`

/** The part of it that works in a vertex shader too. */
export const METRES = /* glsl */ `
  uniform highp sampler2D uDeep; uniform vec4 uDeepIn;
  float metres( float d ) { return uDeepIn.z * uDeepIn.w / ( uDeepIn.w - d * ( uDeepIn.w - uDeepIn.z ) ); }`
/** `metres(depth)` along the view, `behind()`: how far the solid world lies behind this pixel, `soft(size)`: fades a see-through thing as it nears it. */
export const DEEP = /* glsl */ `${METRES}
  float behind() { return metres( texelFetch( uDeep, ivec2( gl_FragCoord.xy ), 0 ).r ); }
  float soft( float size ) { return clamp( ( behind() - metres( gl_FragCoord.z ) ) / size, 0.0, 1.0 ); }`

/** Fills in the air of a map. */
export function setAir(map: GameMap, low: [THREE.Color, THREE.Color, THREE.Color]) {
  const a = map.air ?? {}
  air.uAir.value.set(1 / map.hazeFar, a.mist ?? 0, 1 / (a.ground ?? 3), a.floor ?? 0)
  air.uAirSun.value.copy(low[0]); air.uAirSide.value.copy(low[1]); air.uAirAway.value.copy(low[2])
  air.uAirDir.value.set(...map.sun).normalize(); air.uAirGlow.value.setRGB(map.sunColor[0] / 6, map.sunColor[1] / 6, map.sunColor[2] / 6)
}
