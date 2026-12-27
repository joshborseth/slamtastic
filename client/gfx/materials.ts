/** Loads surfaces, and teaches three.js materials to use the light baked by tools/bake.ts. */
import * as THREE from 'three'
import { about, MATERIALS, slopes } from '../../shared/mesh.ts'
import { AIR, air } from './air.ts'
import { common } from './numbers.ts'
import { cover, SNOWY, WET, WET_HEAD, wetUniforms } from './roof.ts'
import { press } from './squeeze.ts'
import { once } from './thrift.ts'

export type Shared = {
  probes: { value: THREE.Data3DTexture | null }[]
  origin: { value: THREE.Vector3 }; step: { value: THREE.Vector3 }; count: { value: THREE.Vector3 }
  sun: { value: THREE.Vector3 }; glow: { value: THREE.Color }; time: { value: number }
  /** Short-lived lights without shadows: flashes, blasts, jets. Place and reach, then colour, four numbers each. */
  flareAt: { value: Float32Array }; flareTint: { value: Float32Array }; flares: { value: number }
  /** Goes with the light map: which way its light leans, and how much of the sky a place sees. */
  lean: { value: THREE.Texture | null }
}
export const FLARE_MAX = 8
export const shared: Shared = {
  probes: [{ value: null }, { value: null }, { value: null }],
  origin: { value: new THREE.Vector3() }, step: { value: new THREE.Vector3(2, 1.6, 2) }, count: { value: new THREE.Vector3(1, 1, 1) },
  sun: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 },
  flareAt: { value: new Float32Array(FLARE_MAX * 4) }, flareTint: { value: new Float32Array(FLARE_MAX * 4) }, flares: { value: 0 }, lean: { value: null },
}
export const uniforms = common({
  uP0: shared.probes[0], uP1: shared.probes[1], uP2: shared.probes[2], uOrigin: shared.origin, uStep: shared.step, uCount: shared.count,
  uSun: shared.sun, uGlow: shared.glow, uTime: shared.time,
  uFlareAt: shared.flareAt, uFlareTint: shared.flareTint, uFlares: shared.flares, uLean: shared.lean,
})

export let anisotropy = 8
export const setAnisotropy = (n: number) => { anisotropy = n }
const cache = new Map<string, { tex: THREE.Texture; round: number }>()
let round = 0
type Way = { flip?: boolean; slope?: boolean; keep?: boolean }
/** Pictures whose channels have nothing to do with each other: squeezing would mix them. */
const LOOSE = /^\/tex\/(clouds|noise|sea|worn_diff|camo\/)/
/** Any picture of the game, squeezed on the card (squeeze.ts). `slope` says it is a normal map, `flip` is off for pictures of glTF, which count rows from the top, and `keep` is for things that outlive the place they were first seen in. */
export function texture(path: string, color = false, repeat = true, { flip = true, slope = false, keep = false }: Way = {}) {
  const kind = slope ? 'slope' : color ? 'colour' : 'data', key = `${path}|${kind}`
  let e = cache.get(key)
  if (!e) cache.set(key, (e = { tex: press.take(path, kind, { repeat, flip, whole: LOOSE.test(path) }), round }))
  e.round = keep ? Infinity : Math.max(e.round, round)
  return e.tex
}
/** Pictures under /tex/ that outlive any single map. */
const KEEP = /^\/tex\/(clouds|noise|cloth_nor|camo\/)/
/** A new place is being built. What is asked for from now on is its own. */
export const newRound = () => { round++ }
/** Lets go of the pictures of props and map surfaces that are not used in the current place. */
export function sweep() { for (const [k, e] of cache) if (e.round < round && (k.startsWith('/props/') || (k.startsWith('/tex/') && !KEEP.test(k)))) { press.drop(e.tex); cache.delete(k) } }
/** A picture that was painted in the page. Its pixels are read out first, because a browser may hand the graphics card a canvas that is still empty when it was painted a moment ago. */
export function painted(c: HTMLCanvasElement) {
  const { data, width, height } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  return press.painted(width, height, new Uint8Array(data.buffer))
}

const BAKED = /* glsl */ `
  vec3 baked = texture2D( lightMap, vLightMapUv ).rgb;
  // Which way that light comes from on the whole: it brings out the relief of a wall even in the shade.
  vec4 lean = texture2D( uLean, vLightMapUv );
  vec3 from = ( viewMatrix * vec4( lean.xyz * 2.0 - 1.0, 0.0 ) ).xyz;
  baked *= clamp( ( 0.5 + dot( geometryNormal, from ) ) / max( 0.5 + dot( normalize( vNormal ), from ), 0.2 ), 0.25, 2.0 );
  irradiance += baked * ( 1.0 + uAirFlash );
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    // The sky is reflected only as far as its light gets here.
    float open = lean.a;
    if ( open > 0.002 ) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open;
  #endif`
const PROBED = /* glsl */ `
  vec3 wn = inverseTransformDirection( geometryNormal, viewMatrix );
  vec3 cell = ( ( vWorld + wn * 0.25 - uOrigin ) / uStep + 0.5 ) / uCount;
  vec4 pr = texture( uP0, cell ), pg = texture( uP1, cell ), pb = texture( uP2, cell );
  vec3 mean = vec3( pr.x, pg.x, pb.x );
  vec3 probed = max( mean * PI + 2.0 * PI * vec3( dot( pr.yzw, wn ), dot( pg.yzw, wn ), dot( pb.yzw, wn ) ), mean * 0.5 );
  irradiance += probed * ( 1.0 + uAirFlash );
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    float open = smoothstep( 0.0, 1.0, dot( mean, vec3( 1.3 ) ) );
    if ( open > 0.002 ) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open;
    #ifdef USE_CLEARCOAT
      clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) * open;
    #endif
  #endif`
/** Shines the short-lived lights onto a surface. Costs next to nothing while none is near. */
export const FLARES_HEAD = `uniform vec4 uFlareAt[ ${FLARE_MAX} ], uFlareTint[ ${FLARE_MAX} ]; uniform int uFlares;`
const FLARES = /* glsl */ `
  #ifdef RE_Direct
    for ( int i = 0; i < uFlares; i ++ ) {
      vec3 to = uFlareAt[ i ].xyz - vWorld; float d2 = dot( to, to ), edge = 1.0 - d2 / ( uFlareAt[ i ].w * uFlareAt[ i ].w );
      if ( edge <= 0.0 ) continue;
      IncidentLight flare; flare.visible = true; flare.color = uFlareTint[ i ].rgb * edge * edge / ( d2 + 0.3 );
      flare.direction = ( viewMatrix * vec4( to * inversesqrt( d2 + 0.0001 ), 0.0 ) ).xyz;
      RE_Direct( flare, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  #endif`
/** Things that stand still carry their own probe, so no light leaks to them through a wall. They mirror the sky as far as they see it, and the light of the room for the rest. */
const OWNED = PROBED.replace(/  vec3 cell = [^\n]*\n[^\n]*\n/, '  vec4 pr = vLit0, pg = vLit1, pb = vLit2;\n')
  .replace(/float open = [^\n]*/, `float open = smoothstep( 0.0, 0.6, vSky );
    vec3 away = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), room = max( mean + 3.0 * vec3( dot( pr.yzw, away ), dot( pg.yzw, away ), dot( pb.yzw, away ) ), mean * 0.4 );`)
  .replace(/ if \( open > 0.002 \) radiance \+= (.*) \* open;/, ' radiance += open > 0.002 ? mix( room, $1, open ) : room;')
const HAZE = /* glsl */ `
  #ifdef USE_FOG
    gl_FragColor.rgb = hazed( gl_FragColor.rgb, vWorld, cameraPosition );
  #endif`

export type Extra = { vertex?: [string, string][]; fragment?: [string, string][]; uniforms?: Record<string, THREE.IUniform>; key?: string }

/** Where a surface gets the light that has bounced around: a light map, the probes of the place, or a probe of its own. */
export type From = boolean | 'own'

/** `baked` surfaces have a light map. Everything else asks the probes. */
export function lit<T extends THREE.MeshStandardMaterial>(m: T, baked: From = false, extra: Extra = {}) {
  const lies = cover.of, one = once(m), backlit = extra.fragment?.some(([, b]) => b.includes('directLight.'))
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, air, lies ? wetUniforms : null, extra.uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 atWorld = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          atWorld = instanceMatrix * atWorld;
        #endif
        vWorld = ( modelMatrix * atWorld ).xyz;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `${backlit ? '#define BACKLIT\n' : ''}#include <common>
      varying vec3 vWorld;
      uniform highp sampler3D uP0, uP1, uP2;
      uniform vec3 uOrigin, uStep, uCount, uSun, uGlow;
      uniform float uTime; uniform sampler2D uLean;
      ${AIR}
      ${FLARES_HEAD}`)
      .replace('#include <lights_fragment_maps>', (baked === 'own' ? OWNED : baked ? BAKED : PROBED) + FLARES).replace('#include <fog_fragment>', HAZE)
    if (lies) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `${WET_HEAD}\n#include <clipping_planes_pars_fragment>`).replace('#include <lights_physical_fragment>', `${lies === 'wet' ? WET : SNOWY}\n#include <lights_physical_fragment>`)
    if (baked === 'own') {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vLit0, vLit1, vLit2; varying float vSky;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit0 = aLit0; vLit1 = aLit1; vLit2 = aLit2; vSky = aSky;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLit0, vLit1, vLit2; varying float vSky;')
    }
    for (const [a, b] of extra.vertex ?? []) s.vertexShader = s.vertexShader.replace(a, b)
    for (const [a, b] of [...(extra.fragment ?? []), ...one]) s.fragmentShader = s.fragmentShader.replace(a, b)
  }
  m.customProgramCacheKey = () => `${baked === 'own' ? 'own' : baked ? 'baked' : 'probed'}${lies}${one.length || ''}:${extra.key ?? ''}`
  return m
}

/** Large surfaces repeat. A slow change of tone and a second, larger look at the picture hide it. */
const VARIED: Extra = {
  key: 'varied',
  // How bright the picture is on the whole is the same everywhere: its smallest copy says so.
  vertex: [['#include <common>', '#include <common>\nuniform sampler2D map; flat varying float vMean;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvMean = max( dot( textureLod( map, vec2( 0.5 ), 12.0 ).rgb, vec3( 0.333 ) ), 0.02 );']],
  fragment: [['#include <common>', '#include <common>\nflat varying float vMean;'], ['#include <map_fragment>', /* glsl */ `
    #ifdef USE_MAP
      vec4 near = texture2D( map, vMapUv );
      vec3 large = texture2D( map, vMapUv * 0.173 + 0.37 ).rgb;
      float tone = dot( large, vec3( 0.333 ) ) / vMean;
      diffuseColor *= vec4( near.rgb * mix( 1.0, clamp( tone, 0.55, 1.5 ), 0.55 ), 1.0 );
    #endif`]],
}

/** Walls of the map know where on them a point lies: across, up, and how wide and high they are (0 high on floors). Dirt gathers at their foot, rain draws lines down from the top, corners are rubbed bare. */
const GRIMY: Extra = {
  key: 'grimy',
  vertex: [['#include <common>', '#include <common>\nattribute vec4 aFace; varying vec4 vFace;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvFace = aFace;']],
  fragment: [
    ['#include <common>', '#include <common>\nvarying vec4 vFace; uniform sampler2D uNoise;'],
    ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
      if ( vFace.w > 0.3 ) {
        float along = vFace.x + vWorld.x * 0.7 + vWorld.z * 0.6, up = vFace.y, down = vFace.w - up;
        float rim = min( min( vFace.x, vFace.z - vFace.x ), min( up, down ) ), high = min( vFace.w, 2.6 );
        vec4 slow = texture2D( uNoise, vec2( along, vWorld.y ) * 0.13 ), fine = up < 1.05 || rim < 0.05 ? texture2D( uNoise, vec2( along * 0.9, vWorld.y * 0.9 ) ) : vec4( 0.0 );
        float runs = down < high ? smoothstep( 0.42, 0.9, texture2D( uNoise, vec2( along * 0.31, vWorld.y * 0.045 ) ).g ) * smoothstep( high, 0.0, down ) * ( 0.35 + slow.a ) : 0.0;
        float foot = smoothstep( 0.55 + slow.a * 0.5, 0.0, up ) * ( 0.35 + 0.65 * fine.b );
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.56, 0.5, 0.43 ), clamp( runs * 0.75 + foot * 0.7, 0.0, 1.0 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.02, smoothstep( 0.035 * fine.r * fine.r + 0.004, 0.0, rim - 0.006 ) * 0.7 );
      }`],
  ],
}

/** Steel under paint that chips. The fourth number of the paint says how whole it is: the upper half takes a map's tint, the lower half keeps its own colour.
 *  Slow noise moves the rust about, so no two boxes of one kind look alike. Made by tools/worn.py. */
const wornNoise = { value: null as THREE.Texture | null }
const WORN: Extra = {
  key: 'worn', uniforms: { uNoise: wornNoise },
  vertex: [['#include <common>', '#include <common>\nvarying vec2 vShift;'], ['#include <project_vertex>', /* glsl */ `#include <project_vertex>
    #ifdef USE_INSTANCING
      vShift = fract( ( modelMatrix * instanceMatrix )[ 3 ].xz * vec2( 0.371, 0.613 ) );
    #else
      vShift = vec2( 0.0 );
    #endif`]],
  fragment: [
    ['#include <common>', /* glsl */ `#include <common>
      uniform sampler2D uNoise; varying vec2 vShift;
      float wornDice( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      // Rust that weeps from a bolt or a seam: x is the spot it comes from, y the streak below, which gets thinner and paler until it is gone. One in every field of \`size\`, if at all.
      vec2 weeping( vec2 p, vec2 size, float often, float high, float waver ) {
        vec2 q = p / size, id = floor( q ), f = fract( q ); float a = wornDice( id + 0.37 ), b = wornDice( id + 7.91 ), c = wornDice( id * 1.7 + 3.3 );
        float top = high + 0.12 * b, len = mix( 0.2, 0.75, c * c ), t = ( top - f.y ) / len, x = ( f.x - 0.3 - 0.4 * c + waver * max( t, 0.0 ) ) * size.x, wide = size.x * ( 0.08 + 0.17 * b * b );
        float on = step( a, often ), down = clamp( t, 0.0, 1.0 ), half_ = wide * 1.25 * ( 1.0 - down * 0.85 );
        return on * vec2( 1.0 - smoothstep( wide * 0.45, wide * 1.15, length( vec2( x, ( f.y - top ) * size.y * 0.8 ) ) ), step( 0.0, t ) * ( 1.0 - smoothstep( half_ * 0.3, half_, abs( x ) ) ) * pow( 1.0 - down, 0.7 ) );
      }`],
    ['#include <map_fragment>', /* glsl */ `
      vec4 under = texture2D( map, vMapUv ), slow = texture2D( uNoise, vMapUv * 0.19 + vShift ), quick = texture2D( uNoise, vMapUv * 0.83 + vShift.yx );
      // How many metres one goes up along v: about 2 on a wall of ours, -2 on a model's, where v counts from the top, next to nothing on floors.
      vec2 ux = dFdx( vMapUv ), uy = dFdy( vMapUv ); float turn = ux.x * uy.y - uy.x * ux.y, rise = ( ux.x * dFdy( vWorld.y ) - uy.x * dFdx( vWorld.y ) ) / ( abs( turn ) < 1e-12 ? 1e-12 : turn ), upright = smoothstep( 1.0, 1.5, abs( rise ) );
      float above = texture2D( uNoise, vMapUv * 0.19 + vShift + vec2( 0.0, rise < 0.0 ? -0.045 : 0.045 ) ).r;
      #ifdef USE_COLOR_ALPHA
        float whole = vColor.a >= 0.5 ? vColor.a * 2.0 - 1.0 : vColor.a * 2.0;
      #else
        float whole = 0.88;
      #endif
      // Paint fails where it is thin: at edges, seams and feet, which the models say. On whole sheets only a few small spots go.
      float weak = 1.0 - whole, patchy = pow( slow.r, 6.0 ), thin = weak * weak;
      float sheet = 1.0 - smoothstep( 0.2, 0.5, weak );
      // Below edges and bolts it runs down: long runs from the seam under the roof of a container (1.3 pictures up), short ones from single spots, more of both where the sheet is in a bad way.
      vec2 on = vec2( vMapUv.x, rise < 0.0 ? 1.0 - vMapUv.y : vMapUv.y ), at = on + vShift, runs = vec2( 0.0 ); float waver = ( quick.r - 0.5 ) * 0.25, bad = clamp( weak * 1.6 + smoothstep( 0.45, 0.9, slow.r ) * 0.45, 0.0, 1.0 );
      if ( upright > 0.0 && weak > 0.04 ) runs = max( weeping( vec2( at.x, on.y ), vec2( 0.13, 1.3 ), 0.16 + 0.7 * bad, 0.8, waver ), weeping( at + 0.43, vec2( 0.085, 0.47 ), 0.06 + 0.35 * bad, 0.7, waver ) * vec2( 1.0, 0.8 ) ) * upright * min( 1.0, weak * 9.0 );
      float gone = weak * ( 0.02 + patchy * ( 0.22 + 0.3 * slow.a ) + 0.16 * quick.g * slow.a * slow.a ) * mix( 1.0, 0.3, sheet ) + runs.x * ( 0.25 + 0.5 * quick.b ) + runs.y * runs.y * 0.16 + thin * ( 0.55 + patchy * 1.3 + 0.5 * quick.g ) * mix( 1.0, 0.35, sheet ) + smoothstep( 0.75, 1.0, weak ) * 0.7;
      float paint = smoothstep( gone - 0.03, gone + 0.045, under.a );
      float lip = paint * ( 1.0 - smoothstep( gone + 0.03, gone + 0.16, under.a ) );
      vec3 coat = vColor.rgb * ( 0.8 + 0.3 * slow.a + 0.14 * quick.b );
      // Rust that has run down from there over the paint, and rain that has washed it.
      float run = smoothstep( 0.4, 0.95, quick.g ) * smoothstep( 0.02, 0.22, weak * ( pow( above, 5.0 ) * 0.8 + patchy * 0.6 + weak * 0.7 ) ) * mix( 1.0, 0.6, sheet );
      coat = mix( coat, coat * vec3( 0.6, 0.45, 0.32 ) + vec3( 0.022, 0.012, 0.005 ), run * 0.75 );
      coat = mix( coat, coat * vec3( 0.3, 0.14, 0.06 ) + vec3( 0.05, 0.02, 0.006 ), clamp( runs.y * ( 0.7 + 0.6 * quick.g ), 0.0, 0.92 ) );
      coat = mix( coat, coat * vec3( 0.6, 0.48, 0.38 ) + vec3( 0.016, 0.009, 0.004 ), lip * 0.6 );
      // Rust is burnt orange where it is young, at the rim, and dark brown at its heart. Never red: that is what blood looks like.
      float grain = dot( under.rgb, vec3( 0.4, 0.5, 0.1 ) ) * 5.6, heart = smoothstep( 0.02, 0.3, gone - under.a + 0.12 * ( slow.r - 0.5 ) );
      vec3 rust = mix( vec3( 0.26, 0.112, 0.036 ), vec3( 0.082, 0.042, 0.024 ), heart ) * clamp( grain, 0.35, 1.5 );
      diffuseColor.rgb = mix( rust, coat, paint );`],
    ['#include <color_fragment>', ''],
    ['#include <roughnessmap_fragment>', 'vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv ); float roughnessFactor = mix( texelRoughness.g, 0.4 + 0.22 * quick.b + run * 0.2, paint );'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = 0.2 * ( 1.0 - paint );'],
    ['#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * mix( 1.0, 0.18 + lip, paint );')],
  ],
}

/** The grain of real stone on big rocks, whose own picture is stretched over metres: laid on from three sides, only close by. It never moves with the thing, so it is for what stands still.
 *  `far` is for mountains: the same stone much larger, in two sizes so it does not repeat, wherever nothing grows. */
export const grained = (name: string, far = false): Extra => ({
  key: `grain${name}${far ? 'far' : ''}`, uniforms: { uGrain: { value: texture(`/tex/${name}_diff.webp`, true) }, uRelief: { value: texture(slopes(name), false, true, { slope: true }) } },
  fragment: [
    ['#include <common>', '#include <common>\nuniform sampler2D uGrain, uRelief;'],
    ['#include <map_fragment>', /* glsl */ `#include <map_fragment>
      // A side with next to no weight is not looked at.
      vec3 sides = max( pow( abs( inverseTransformDirection( normalize( vNormal ), viewMatrix ) ), vec3( 4.0 ) ) - 0.015, 0.0 ); sides /= sides.x + sides.y + sides.z;
      float close = ${far ? 'clamp( 1.0 - ( diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) ) * 22.0, 0.25, 1.0 ) * ( 1.0 - 0.45 * smoothstep( 0.35, 0.8, diffuseColor.b ) )' : '1.0 - smoothstep( 14.0, 40.0, length( vViewPosition ) )'}; vec3 rough = vec3( 0.0 );
      if ( close > 0.0 ) {
        vec3 q = vWorld * ${far ? '0.021' : '0.62'}; vec2 a = q.zy, b = q.xz + 0.37, c = q.xy + 0.71;
        vec3 grain = vec3( 0.0 ), finer = vec3( 0.0 ); vec2 n;
        ${([['x', 'a', 'vec3( 0.0, n.y, n.x )'], ['y', 'b', 'vec3( n.x, 0.0, n.y )'], ['z', 'c', 'vec3( n, 0.0 )']] as const).map(([s, uv, lie]) => `if ( sides.${s} > 0.0 ) { grain += texture2D( uGrain, ${uv} ).rgb * sides.${s}; ${far ? `finer += texture2D( uGrain, ${uv}.yx * 3.7 ).rgb * sides.${s};` : ''} n = texture2D( uRelief, ${uv} ).xy * 2.0 - 1.0; rough += ${lie} * sides.${s}; }`).join('\n        ')}
        ${far ? 'grain = sqrt( grain * finer ); grain = mix( grain, vec3( dot( grain, vec3( 0.333 ) ) ), 0.65 );' : ''}
        float even = dot( textureLod( uGrain, vec2( 0.5 ), 12.0 ).rgb, vec3( 0.333 ) ); rough *= close;
        diffuseColor.rgb *= mix( vec3( 1.0 ), clamp( grain / max( even, 0.02 ), 0.35, 1.9 ), close * 0.8 );
      }`],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( rough * 1.1, 0.0 ) ).xyz );'],
  ],
})

/** Bare paint on what stands about in a map: rained on, wiped and bumped into. Without it cars and cabinets look like toys next to stone and steel that have a picture. It is laid on in the thing's own measure, so it goes along with what moves. */
export const used = (): Extra => ({
  key: 'used', uniforms: { uNoise: (wornNoise.value ??= texture('/tex/noise.webp'), wornNoise) },
  vertex: [['#include <common>', '#include <common>\nvarying vec3 vOwn;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvOwn = transformed;']],
  fragment: [
    ['#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec3 vOwn;'],
    ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float level = step( 0.7, abs( inverseTransformDirection( normalize( vNormal ), viewMatrix ).y ) );
      vec2 lain = mix( vec2( vOwn.x + vOwn.z * 1.37, vOwn.y ), vOwn.xz, level ); vec4 slow = texture2D( uNoise, lain * 0.27 ), quick = texture2D( uNoise, lain * 1.1 + 0.37 );
      // Dirt runs down the sides, lies in clouds on top, and splashes up from the floor.
      float dirt = smoothstep( 0.4, 0.95, slow.r * 0.55 + mix( quick.g, quick.r, level ) * 0.45 ), foot = ( 1.0 - level ) * smoothstep( 0.55, 0.0, vOwn.y ) * step( -0.02, vOwn.y ) * ( 0.35 + 0.65 * quick.r );
      // Where it gets rubbed the paint has gone dull and pale.
      float dull = smoothstep( 0.66, 0.8, quick.r * 0.7 + quick.b * 0.3 ) * ( 0.35 + 0.65 * slow.b );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.333 ) ) ) * 1.15 + 0.012, dull * 0.3 ) * ( 0.95 + 0.1 * quick.b );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.52, 0.48, 0.44 ) + vec3( 0.006, 0.005, 0.004 ), clamp( dirt * 0.5 + foot * 0.7, 0.0, 0.8 ) );`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = min( 1.0, roughness * ( 0.82 + 0.3 * slow.r ) + 0.3 * dirt + 0.25 * dull );'],
  ],
})

/** Liquid iron: it runs along v, brightest where its skin tears. */
const MOLTEN: Extra = {
  key: 'molten',
  fragment: [['#include <map_fragment>', /* glsl */ `
    float slow = texture2D( map, vMapUv * vec2( 0.5, 0.3 ) - vec2( 0.0, uTime * 0.02 ) ).b, skin = texture2D( map, vMapUv * vec2( 0.9, 0.5 ) + vec2( slow * 0.16, slow * 0.1 - uTime * 0.045 ) ).r;
    float crust = smoothstep( 0.42, 0.66, skin * 0.8 + slow * 0.32 ), rim = 1.0 - smoothstep( 0.0, 0.14, abs( skin * 0.8 + slow * 0.32 - 0.5 ) );
    vec3 hot = mix( vec3( 9.0, 4.1, 0.75 ), vec3( 1.3, 0.17, 0.014 ), crust ) + vec3( 5.0, 2.3, 0.4 ) * rim;`],
  ['#include <emissivemap_fragment>', 'totalEmissiveRadiance = hot * vColor.rgb * ( 0.92 + 0.08 * sin( uTime * 5.0 + vWorld.x * 0.7 + vWorld.z ) );']],
}

/** Where a painted prop's colour has an alpha of 0, the map's tint leaves it alone. */
export const TINTED: [string, string] = ['#include <color_vertex>', `#include <color_vertex>
  #if defined( USE_COLOR_ALPHA ) && defined( USE_INSTANCING_COLOR )
    vColor = vec4( color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, color.a ), 1.0 );
  #endif`]
/** The same for `worn`, where the lower half keeps its own colour and the number is still needed. */
const REPAINTED: [string, string] = ['#include <color_vertex>', `#include <color_vertex>
  #if defined( USE_COLOR_ALPHA ) && defined( USE_INSTANCING_COLOR )
    vColor = vec4( color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, step( 0.5, color.a ) ), color.a );
  #endif`]
/** Rock with ledges: the fourth number of its paint says how near one is, and snow blows over from there. */
const LEDGED: [string, string][] = [['#include <common>', '#include <common>\nvarying float vLedge;'], ['#include <color_vertex>', '#include <color_vertex>\nvLedge = color.a; vColor.a = 1.0;']]
/** Under a roof a prop has no sky to mirror. Blue tells how much of the light there is the sky's: a fire does not open the roof. */
const ROOFED: [string, string] = ['float open = smoothstep( 0.0, 1.0, dot( mean, vec3( 1.3 ) ) );', 'float open = min( 1.0, mean.b * 1.4 ); open *= open;']
/** Props with a patch of the light map: where in it each copy looks. */
const PATCHED: [string, string][] = [['#include <uv_vertex>', '#include <uv_vertex>\nvLightMapUv = aPatch.xy + LIGHTMAP_UV * aPatch.zw;']]

/** One of the materials of a map. `prop` draws it on a prop, whose UVs count in repeats and whose vertex colours are paint. */
export function surface(name: string, lightMap: THREE.Texture | null, from: From = !!lightMap, prop = false) {
  const vertex = prop ? [TINTED, ...(lightMap ? PATCHED : [])] : [], tag = prop ? ':prop' : '', under = prop && !lightMap ? [ROOFED] : []
  // Blind panes: dark, and a good part of the sky in them.
  if (name === 'glass') return lit(new THREE.MeshStandardMaterial({ color: 0x5d7078, roughness: 0.08, metalness: 0.88, lightMap, vertexColors: true }), from, { key: tag, vertex })
  if (name === 'glow') return lit(new THREE.MeshStandardMaterial({ color: 0x110400, emissive: new THREE.Color(9, 2.6, 0.5), lightMap }), from, { key: tag, vertex })
  if (name === 'molten') return lit(new THREE.MeshStandardMaterial({ color: 0x050302, map: wornNoise.value ??= texture('/tex/noise.webp'), roughness: 0.6, lightMap, vertexColors: true }), from, { ...MOLTEN, key: MOLTEN.key + tag, vertex })
  if (name === 'lamp') return lit(new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(...MATERIALS.lamp.emit!), lightMap, vertexColors: true }), from, { key: `lamp${tag}`, vertex, fragment: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;']] })
  if (name === 'metal') return lit(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 1, normalMap: texture(slopes('painted'), false, true, { slope: true }), lightMap, vertexColors: true, envMapIntensity: 1 }), from, { key: tag, vertex })
  const file = MATERIALS[name] ? name : 'concrete', arm = texture(`/tex/${file}_arm.webp`), { ground, gain, albedo } = about(name)
  const m = new THREE.MeshStandardMaterial({
    // The blue of a kind of ground says how high it stands, not how much metal it is.
    map: texture(`/tex/${file}_diff.webp`, true), normalMap: texture(slopes(file), false, true, { slope: true }), roughnessMap: arm, metalnessMap: ground ? null : arm, aoMap: arm,
    metalness: ground ? 0 : 1, roughness: 1, aoMapIntensity: 0.9, lightMap, vertexColors: true, normalScale: new THREE.Vector2(1.15, 1.15), envMapIntensity: 1,
  })
  if (name === 'worn') { wornNoise.value ??= texture('/tex/noise.webp'); return lit(m, from, { ...WORN, key: WORN.key + tag, vertex: [...WORN.vertex!, ...(prop ? [REPAINTED, ...vertex.slice(1)] : [])], fragment: [...WORN.fragment!, ...under] }) }
  // Tarpaulins, sofas and sandbags have finer threads than the picture shows at its own size.
  if (name === 'canvas') for (const t of [m.map!, m.normalMap!, arm]) t.repeat.set(2, 2)
  m.color.setScalar(gain ?? (albedo[0] === albedo[1] && albedo[0] > 0.35 ? 1.45 : 1))
  if (prop && name === 'cliff') return lit(m, from, { ...VARIED, key: `ledged${tag}`, vertex: [...VARIED.vertex!, ...LEDGED, ...vertex.slice(1)], fragment: [...VARIED.fragment!, ['#include <common>', '#include <common>\nvarying float vLedge;\n#define LEDGE + vLedge * 0.9'], ...under] })
  if (prop || ground) return lit(m, from, { ...VARIED, key: VARIED.key + tag, vertex: [...VARIED.vertex!, ...vertex], fragment: [...VARIED.fragment!, ...under] })
  wornNoise.value ??= texture('/tex/noise.webp')
  return lit(m, from, { key: `${VARIED.key} ${GRIMY.key}`, uniforms: { uNoise: wornNoise }, vertex: [...VARIED.vertex!, ...GRIMY.vertex!], fragment: [...VARIED.fragment!, ...GRIMY.fragment!] })
}
