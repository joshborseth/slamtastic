/** The sea: clear over sand and dark where it is deep, foam where it meets land and posts, waves, glitter, and what stands around it mirrored in it. */
import * as THREE from 'three'
import { groundAt, type GameMap, type Sea } from '../../shared/map.ts'
import { deep, DEEP } from './air.ts'
import { breath } from './breath.ts'
import { lit, texture } from './materials.ts'

/** What each kind of water takes out of the light a metre (red, green, blue), the colour it gives back where it is shallow and where it is deep, how high its waves are and how much it foams. */
const KINDS: Record<Sea['kind'], { murk: number[]; glow: number[]; dark: number[]; waves: number; foam: number }> = {
  lagoon: { murk: [0.62, 0.1, 0.085], glow: [0.012, 0.19, 0.2], dark: [0.002, 0.04, 0.085], waves: 1, foam: 1 },
  ocean: { murk: [0.7, 0.2, 0.13], glow: [0.008, 0.085, 0.12], dark: [0.002, 0.022, 0.05], waves: 1.6, foam: 1.2 },
  harbour: { murk: [0.95, 0.5, 0.55], glow: [0.012, 0.062, 0.055], dark: [0.004, 0.022, 0.024], waves: 0.55, foam: 0.5 },
}
/** How far the swell lifts the water, with how it slopes in y and z. The rules know a flat sea: it never moves by more than a hand. */
const SWELL = /* glsl */ `
  uniform float uTime, uWaves;
  vec3 swell( vec2 p ) {
    vec3 s = vec3( 0.0 );
    vec4 w[ 4 ]; w[ 0 ] = vec4( 0.80, 0.60, 0.33, 0.030 ); w[ 1 ] = vec4( 0.35, 0.94, 0.61, 0.021 ); w[ 2 ] = vec4( 0.98, -0.18, 0.95, 0.014 ); w[ 3 ] = vec4( 0.10, 0.99, 1.70, 0.008 );
    for ( int i = 0; i < 4; i ++ ) { float a = dot( w[ i ].xy, p ) * w[ i ].z - uTime * sqrt( w[ i ].z * 9.8 ) * 0.62 + float( i ) * 1.7; s += vec3( sin( a ), w[ i ].xy * cos( a ) * w[ i ].z ) * w[ i ].w; }
    return s * uWaves;
  }`
const REACH = 6, WIDE = 10, SIZE = 320, MARGIN = 46

/** A chart of the water around a map: how deep it is, and how far it is to land. Made in pieces, so that the page goes on meanwhile. */
export async function chart(map: GameMap) {
  const level = map.water!, [x0, z0, x1, z1] = map.bounds, ox = x0 - MARGIN, oz = z0 - MARGIN, cx = (x1 - x0 + MARGIN * 2) / SIZE, cz = (z1 - z0 + MARGIN * 2) / SIZE
  const far = new Float32Array(SIZE * SIZE).fill(1e6), under = new Float32Array(SIZE * SIZE).fill(REACH)
  for (let k = 0; k < SIZE; k++, k % 32 || await breath()) for (let i = 0; i < SIZE; i++) {
    const g = map.ground && groundAt(map.ground, ox + (i + 0.5) * cx, oz + (k + 0.5) * cz)
    if (!g) continue
    under[k * SIZE + i] = level - g.y
    if (g.y >= level) far[k * SIZE + i] = 0
  }
  for (const s of map.solids) {
    if (s.hidden || s.a[1] > level || s.b[1] < level - REACH) continue
    const i0 = Math.floor((s.a[0] - ox) / cx), i1 = Math.ceil((s.b[0] - ox) / cx), k0 = Math.floor((s.a[2] - oz) / cz), k1 = Math.ceil((s.b[2] - oz) / cz)
    for (let k = Math.max(0, k0); k < Math.min(SIZE, k1); k++) for (let i = Math.max(0, i0); i < Math.min(SIZE, i1); i++) {
      if (s.b[1] >= level) far[k * SIZE + i] = 0
      under[k * SIZE + i] = Math.min(under[k * SIZE + i], level - s.b[1])
    }
  }
  await breath()
  // The distance to the nearest land, exactly, first along the rows and then across them.
  const f = new Float64Array(SIZE), v = new Int32Array(SIZE), z = new Float64Array(SIZE + 1)
  const line = (at: (i: number) => number, step: number) => {
    let n = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20
    for (let i = 0; i < SIZE; i++) f[i] = far[at(i)]
    const c = step * step
    for (let q = 1; q < SIZE; q++) {
      let s = 0
      do { const p = v[n]; s = (f[q] + c * q * q - f[p] - c * p * p) / (2 * c * (q - p)) } while (s <= z[n] && --n >= 0)
      n++; v[n] = q; z[n] = s; z[n + 1] = 1e20
    }
    for (let i = 0, k = 0; i < SIZE; i++) { while (z[k + 1] < i) k++; const d = i - v[k]; far[at(i)] = c * d * d + f[v[k]] }
  }
  for (let k = 0; k < SIZE; k++, k % 64 || await breath()) line(i => k * SIZE + i, cx)
  for (let i = 0; i < SIZE; i++, i % 64 || await breath()) line(k => k * SIZE + i, cz)
  const out = new Uint8Array(SIZE * SIZE * 2)
  for (let i = 0; i < SIZE * SIZE; i++) { out[i * 2] = Math.max(0, Math.min(1, under[i] / REACH)) * 255; out[i * 2 + 1] = Math.min(1, Math.sqrt(far[i]) / WIDE) * 255 }
  const t = new THREE.DataTexture(out, SIZE, SIZE, THREE.RGFormat)
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return { t, at: new THREE.Vector4(ox, oz, 1 / (cx * SIZE), 1 / (cz * SIZE)) }
}

export function water(map: GameMap, { t: shore, at }: Awaited<ReturnType<typeof chart>>) {
  const kind = KINDS[map.sea?.kind ?? 'lagoon'], [x0, z0, x1, z1] = map.bounds, g = map.ground
  // Squares of a metre near the map, wider and wider toward the horizon.
  const N = 144, pos = new Float32Array((N + 1) * (N + 1) * 3), idx: number[] = [], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
  const out = (i: number) => { const t = (i / N) * 2 - 1; return t * 72 + Math.sign(t) * Math.max(0, Math.abs(t) - 0.62) ** 2 * 5400 }
  for (let k = 0, j = 0; k <= N; k++) for (let i = 0; i <= N; i++, j += 3) { pos[j] = mx + out(i); pos[j + 1] = map.water!; pos[j + 2] = mz + out(k) }
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + 1, c = a + N + 1; idx.push(a, c, b, b, c, c + 1) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(idx)

  const rings = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)), lens = new THREE.Vector4()
  const u = {
    ...deep, uSeaPic: { value: texture('/tex/sea.webp') }, uShore: { value: shore }, uShoreAt: { value: at }, uWaves: { value: kind.waves * (map.sea?.waves ?? 1) }, uFoam: { value: kind.foam * (map.sea?.foam ?? 1) },
    uMurk: { value: new THREE.Vector3(...kind.murk) }, uDark: { value: new THREE.Vector3(...kind.dark) }, uRings: { value: rings }, uRing: { value: 0 }, uLens: { value: lens },
    uAround: { value: new THREE.Vector4(x0, z0, x1, z1) }, uSkyUp: { value: new THREE.Color() },
    uBed: { value: g ? new THREE.Vector4(g.x0, g.z0, g.x0 + (g.nx - 1) * g.step, g.z0 + (g.nz - 1) * g.step) : new THREE.Vector4(-1e4, -1e4, 1e4, 1e4) },
  }
  const m = lit(new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(kind.glow[0], kind.glow[1], kind.glow[2]), roughness: 0.06, metalness: 0, transparent: true, blending: THREE.NoBlending, depthWrite: true, side: THREE.DoubleSide }), false, {
    key: 'water', uniforms: u,
    vertex: [
      ['#include <common>', `#include <common>\n${SWELL}\nuniform sampler2D uShore; uniform vec4 uShoreAt;`],
      ['#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        {
          vec2 sh = textureLod( uShore, ( position.xz - uShoreAt.xy ) * uShoreAt.zw, 0.0 ).rg * vec2( ${REACH}.0, ${WIDE}.0 );
          float open = smoothstep( 0.0, 1.6, sh.x ), far = 1.0 - smoothstep( 60.0, 160.0, length( position.xz - cameraPosition.xz ) );
          transformed.y += swell( position.xz ).x * open * far;
          // At a beach the water runs up the sand and back.
          transformed.y += ( sin( uTime * 0.8 + position.x * 0.17 + position.z * 0.23 ) * 0.035 + sin( uTime * 1.27 + position.x * 0.31 ) * 0.018 ) * ( 1.0 - open );
        }`],
    ],
    fragment: [
      ['#include <clipping_planes_pars_fragment>', /* glsl */ `#include <clipping_planes_pars_fragment>
        ${SWELL.replace('uniform float uTime, uWaves;', 'uniform float uWaves;')}
        ${DEEP}
        uniform sampler2D uSeaPic, uShore, uShot; uniform vec2 uDeepTo; uniform vec4 uShoreAt, uRings[ 8 ], uLens, uAround, uBed; uniform vec3 uMurk, uDark, uSkyUp; uniform float uFoam; uniform int uRing;
        vec3 sNormal, sShot, sThrough; float sFoam, sEdge, sFar;
        /** What stands above the water, seen in it: walks along the ray over the picture until it goes behind something. */
        vec4 mirrored( vec3 at, vec3 dir ) {
          vec3 p = ( viewMatrix * vec4( at, 1.0 ) ).xyz, d = mat3( viewMatrix ) * dir; float t = 0.22 * ( 0.7 + 0.6 * fract( 52.98 * fract( dot( gl_FragCoord.xy, vec2( 0.0671, 0.00584 ) ) ) ) ), was = 0.0;
          for ( int i = 0; i < 14; i ++ ) {
            vec3 q = p + d * t; vec2 uv = q.xy * uLens.xy / - q.z * 0.5 + 0.5;
            if ( q.z > -0.1 || uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0 ) break;
            float over = - q.z - metres( textureLod( uDeep, uv * uDeepTo, 0.0 ).r );
            if ( over > 0.0 && over < ( t - was ) * 1.6 + 0.3 ) {
              float a = was, b = t;
              for ( int j = 0; j < 4; j ++ ) { float c = ( a + b ) * 0.5; q = p + d * c; uv = q.xy * uLens.xy / - q.z * 0.5 + 0.5; if ( - q.z > metres( textureLod( uDeep, uv * uDeepTo, 0.0 ).r ) ) b = c; else a = c; }
              vec2 rim = smoothstep( vec2( 0.0 ), vec2( 0.08 ), min( uv, 1.0 - uv ) );
              return vec4( textureLod( uShot, uv * uDeepTo, 0.0 ).rgb, rim.x * rim.y * ( 1.0 - smoothstep( 40.0, 70.0, t ) ) );
            }
            was = t; t *= 1.5;
          }
          return vec4( 0.0 );
        }`],
      ['#include <map_fragment>', /* glsl */ `
        {
          vec2 p = vWorld.xz, sh = texture2D( uShore, ( p - uShoreAt.xy ) * uShoreAt.zw ).rg * vec2( ${REACH}.0, ${WIDE}.0 );
          sFar = length( vWorld - cameraPosition );
          // Three sizes of the same waves, each on its own way. The large ones carry the small ones along.
          vec4 a = texture2D( uSeaPic, p * 0.041 + uTime * vec2( 0.011, 0.007 ) ), b = texture2D( uSeaPic, mat2( 0.79, 0.61, -0.61, 0.79 ) * p * 0.137 + uTime * vec2( -0.021, 0.024 ) + a.rg * 0.06 ), c = texture2D( uSeaPic, mat2( 0.28, -0.96, 0.96, 0.28 ) * p * 0.43 + uTime * vec2( 0.05, 0.037 ) );
          float calm = mix( 0.45, 1.0, smoothstep( 0.0, 1.8, sh.x ) );
          vec2 slope = swell( p ).yz * calm + ( ( a.rg - 0.5 ) * 0.34 + ( b.rg - 0.5 ) * vec2( 0.26 ) + ( c.rg - 0.5 ) * 0.2 * ( 1.0 - smoothstep( 8.0, 40.0, sFar ) ) ) * calm * ( 0.55 + 0.45 * uWaves );
          float ringed = 0.0;
          for ( int i = 0; i < uRing; i ++ ) {
            vec4 r = uRings[ i ]; vec2 to = p - r.xy; float age = uTime - r.z, d = length( to ), edge = d - 0.15 - age * 1.5, k = r.w * exp( - age * 1.3 ) * exp( - edge * edge * 5.0 );
            slope += to / max( d, 0.05 ) * cos( edge * 11.0 ) * k * 0.5; ringed += r.w * exp( - age * 2.2 ) * ( 1.0 - smoothstep( 0.0, 0.5 + age * 0.8, d ) );
          }
          sNormal = normalize( vec3( - slope.x, 1.0, - slope.y ) );
          // How much water one looks through, straight on and a little bent by the waves.
          vec2 uv = gl_FragCoord.xy * uDeepIn.xy; float here = metres( gl_FragCoord.z ), run = sFar / here;
          float straight = max( metres( textureLod( uDeep, uv, 0.0 ).r ) - here, 0.0 ) * run;
          vec2 bent = clamp( uv + slope * vec2( uLens.z, 1.0 ) * min( straight, 2.5 ) * 0.22 / max( here, 1.0 ), vec2( 0.0 ), uDeepTo - uDeepIn.xy );
          float path = ( metres( textureLod( uDeep, bent, 0.0 ).r ) - here ) * run;
          if ( path < 0.0 ) { path = straight; bent = uv; }
          vec3 look = ( vWorld - cameraPosition ) / sFar; vec2 bed = vWorld.xz + look.xz * path;
          // The ground ends somewhere under water. Nobody shall see where.
          path += 14.0 * ( 1.0 - smoothstep( 1.0, 9.0, min( min( bed.x - uBed.x, uBed.z - bed.x ), min( bed.y - uBed.y, uBed.w - bed.y ) ) ) );
          float down = path * max( - look.y, 0.02 );
          sShot = textureLod( uShot, bent, 0.0 ).rgb;
          // Light goes down through the water as well as up to the eye.
          sThrough = exp( - uMurk * ( path * 0.8 + down * 0.8 ) );
          sEdge = smoothstep( 0.0, 0.035, straight * max( - look.y, 0.08 ) );

          // Foam: a lace that waves carry up the beach, a rim around whatever stands in the water, the tops of high waves, and splashes.
          float lace = texture2D( uSeaPic, p * 0.21 + slope * 0.25 + uTime * vec2( 0.008, -0.006 ) ).b * 0.62 + texture2D( uSeaPic, p.yx * 0.47 - uTime * 0.011 ).b * 0.38;
          float wander = a.a * 1.6 + b.a * 0.5, beach = 1.0 - smoothstep( 0.35, 1.5, sh.x );
          float line = fract( ( sh.y + uTime * 0.42 ) / 2.9 + wander * 0.42 ), front = smoothstep( 0.0, 0.05, line ) * pow( 1.0 - line, 2.4 );
          float amount = front * beach * ( 1.0 - smoothstep( 1.0, 6.5, sh.y ) ) * 1.05;
          amount = max( amount, ( 1.0 - smoothstep( 0.0, 0.5, sh.y + ( a.a - 0.5 ) * 0.5 ) ) * 0.55 );
          float rim = straight * max( - look.y, 0.25 ); amount = max( amount, ( 1.0 - smoothstep( 0.02, 0.3, rim + ( b.a - 0.5 ) * 0.12 ) ) * 0.95 );
          amount = max( amount, smoothstep( 0.74, 0.98, a.a * 0.6 + b.a * 0.45 ) * 0.5 * smoothstep( 0.9, 1.6, uWaves ) * smoothstep( 1.0, 3.0, sh.x ) );
          amount = max( amount * uFoam, ringed );
          sFoam = smoothstep( 1.0 - amount, 1.0 - amount * 0.45, lace ) * step( 0.01, amount ) * mix( 1.0, 0.75, smoothstep( 20.0, 120.0, sFar ) );
          diffuseColor.rgb = mix( uDark, diffuseColor.rgb, exp( - min( down, sh.x + 0.6 ) * 0.42 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.9, 0.9 ), sFoam );
        }`],
      // Far away one pixel holds many waves: they blur the mirror.
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.07, 0.3, smoothstep( 6.0, 260.0, sFar ) ), 0.8, sFoam );'],
      ['#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( mix( sNormal, vec3( 0.0, 1.0, 0.0 ), sFoam * 0.6 ), 0.0 ) ).xyz );'],
      ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3( 0.021 );'],
      ['#include <lights_fragment_end>', /* glsl */ `
        // Out at sea there are no probes: the open sky takes over.
        vec2 past = max( max( uAround.xy - vWorld.xz, vWorld.xz - uAround.zw ), 0.0 ); float outside = smoothstep( 0.0, 7.0, max( past.x, past.y ) );
        irradiance = mix( irradiance, uSkyUp * ( 1.0 + uAirFlash ), outside );
        vec3 eyeward = ( cameraPosition - vWorld ) / sFar, mir = reflect( - eyeward, sNormal ); mir.y = abs( mir.y ) + 0.015; mir = normalize( mir );
        radiance = textureCubeUV( envMap, envMapRotation * mir, material.roughness ).rgb * envMapIntensity;
        #ifdef MIRROR
          if ( gl_FrontFacing && sFoam < 0.9 ) { vec4 hit = mirrored( vWorld, normalize( mix( mir, reflect( - eyeward, vec3( 0.0, 1.0, 0.0 ) ), 0.45 ) ) ); radiance = mix( radiance, hit.rgb, hit.a ); }
        #endif
        #include <lights_fragment_end>`],
      ['#include <opaque_fragment>', /* glsl */ `
        float facing = clamp( dot( ( cameraPosition - vWorld ) / sFar, sNormal ), 0.0, 1.0 );
        if ( gl_FrontFacing ) {
          float mirror = ( 0.021 + 0.979 * pow( 1.0 - facing, 5.0 ) ) * mix( 1.0, 0.5, smoothstep( 15.0, 220.0, sFar ) );
          // Low sun through the back of a wave makes it glow.
          float lift = pow( max( dot( ( vWorld - cameraPosition ) / sFar, uSun ), 0.0 ), 3.0 ) * max( sNormal.x * - uSun.x + sNormal.z * - uSun.z, 0.0 );
          vec3 body = totalDiffuse * ( 1.0 + lift * 5.0 ), inside = mix( body, sShot, sThrough );
          outgoingLight = mix( inside * ( 1.0 - mirror ) + radiance * mirror, totalDiffuse, sFoam ) + reflectedLight.directSpecular * ( 1.0 - sFoam );
          outgoingLight = mix( textureLod( uShot, gl_FragCoord.xy * uDeepIn.xy, 0.0 ).rgb, outgoingLight, sEdge );
        } else {
          // From below: a bright window overhead, and beyond its rim only the deep.
          float up = abs( dot( ( cameraPosition - vWorld ) / sFar, sNormal ) );
          outgoingLight = mix( totalDiffuse * 1.4, sShot, smoothstep( 0.52, 0.8, up ) * 0.85 );
        }
        gl_FragColor = vec4( outgoingLight, 1.0 );`],
    ],
  })
  m.defines = { ...m.defines, MIRROR: '' }; m.forceSinglePass = true
  const mesh = new THREE.Mesh(geo, m)
  // First of the see-through things, so smoke and glass come on top of it.
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -1000; mesh.matrixAutoUpdate = false
  let next = 0
  return {
    mesh,
    /** A ring that runs outward, and foam where something broke the surface. `power` 1 is somebody falling in, 0.2 a bullet. */
    splash(x: number, z: number, power: number, time: number) { rings[next].set(x, z, time, Math.min(1.4, power)); next = (next + 1) % rings.length; u.uRing.value = rings.length },
    /** `sky` is how much light comes down where nothing is in the way. */
    sky(c: THREE.Color) { u.uSkyUp.value.copy(c) },
    update(camera: THREE.PerspectiveCamera, time: number) {
      lens.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5], camera.projectionMatrix.elements[0] / camera.projectionMatrix.elements[5], 0)
      if (u.uRing.value && rings.every(r => time - r.z > 5 || time < r.z)) u.uRing.value = 0
    },
    dispose() { geo.dispose(); m.dispose(); shore.dispose() },
  }
}
export type Water = ReturnType<typeof water>
