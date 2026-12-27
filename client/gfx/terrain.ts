/** Uneven ground: a height field with four kinds of ground that lie between each other the way they would, wet where the sea reaches. */
import * as THREE from 'three'
import type { GameMap, Ground } from '../../shared/map.ts'
import { about, LIGHT_WIDTH, slopes, type Patches } from '../../shared/mesh.ts'
import { anisotropy, lit, texture } from './materials.ts'
import { breath } from './breath.ts'
import { picture } from '../carrier.ts'

const SIZE = 1024

/** Packs the pictures of four grounds into two stacks: colour with height, and slope with roughness and shade. */
export async function soils(renderer: THREE.WebGLRenderer, layers: string[]) {
  const maps = await Promise.all(layers.flatMap(n => (['diff', 'nor', 'arm'] as const).map(p => picture(p === 'nor' ? slopes(n) : `/tex/${n}_${p}.webp`, true)))), pics = maps.map(m => { const t = new THREE.Texture(m); t.flipY = false; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t })
  const make = () => {
    const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, layers.length, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; t.texture.anisotropy = anisotropy
    return t
  }
  const color = make(), slope = make(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  const draw = (body: string, to: THREE.WebGLArrayRenderTarget, i: number) => {
    const m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { uA: { value: pics[i * 3] }, uB: { value: pics[i * 3 + 1] }, uC: { value: pics[i * 3 + 2] } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: `varying vec2 vUv; uniform sampler2D uA, uB, uC; void main() { ${body} }`,
    })
    quad.material = m; renderer.setRenderTarget(to, i); renderer.render(quad, flat); m.dispose()
  }
  for (const [i, n] of layers.entries()) {
    await breath()
    const high = about(n).ground, was = renderer.getRenderTarget()
    draw(`gl_FragColor = vec4( texture2D( uA, vUv ).rgb, ${high ? 'texture2D( uC, vUv ).b' : '0.5'} );`, color, i)
    draw('gl_FragColor = vec4( texture2D( uB, vUv ).xy, texture2D( uC, vUv ).g, texture2D( uC, vUv ).r );', slope, i)
    renderer.setRenderTarget(was)
  }
  for (const p of pics) p.dispose(); for (const m of maps) m.close()
  quad.geometry.dispose()
  return { color, slope, dispose() { color.dispose(); slope.dispose() } }
}

export function ground(map: GameMap, g: Ground, mesh: Patches, light: THREE.Texture | null, { color, slope }: Awaited<ReturnType<typeof soils>>) {
  const at = (i: number, k: number) => g.h[Math.max(0, Math.min(g.nz - 1, k)) * g.nx + Math.max(0, Math.min(g.nx - 1, i))]
  const n = g.nx * g.nz, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), patch = mesh.ground
  for (let k = 0, j = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++, j++) {
    pos[j * 3] = g.x0 + i * g.step; pos[j * 3 + 1] = g.h[j]; pos[j * 3 + 2] = g.z0 + k * g.step
    const dx = (at(i + 1, k) - at(i - 1, k)) / 2 / g.step, dz = (at(i, k + 1) - at(i, k - 1)) / 2 / g.step, l = Math.hypot(dx, 1, dz)
    nor[j * 4] = Math.round((-dx / l) * 127); nor[j * 4 + 1] = Math.round(127 / l); nor[j * 4 + 2] = Math.round((-dz / l) * 127)
  }
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nor, 4), 3, 0, true), M = new THREE.BufferAttribute(g.mix, 4, true)
  const list = (v: (m: { tile: number; gain?: number }) => number) => { const a = g.layers.map(l => v(about(l))); return new THREE.Vector4(a[0], a[1], a[2], a[3]) }
  const mat = lit(new THREE.MeshStandardMaterial({ lightMap: light, roughness: 1, metalness: 0 }), !!light, {
    key: 'ground',
    uniforms: {
      uKind: { value: color.texture }, uSlope: { value: slope.texture }, uTile: { value: list(m => 1 / m.tile) }, uGain: { value: list(m => m.gain ?? 1) }, uSea: { value: map.water ?? -1e3 },
      uSheet: { value: patch ? new THREE.Vector4((patch.x + 0.5) / LIGHT_WIDTH, (patch.y + 0.5) / mesh.height, (patch.w - 1) / LIGHT_WIDTH / ((g.nx - 1) * g.step), (patch.h - 1) / mesh.height / ((g.nz - 1) * g.step)) : new THREE.Vector4() },
      uCorner: { value: new THREE.Vector2(g.x0, g.z0) }, uNoise: { value: texture('/tex/clouds.webp') },
    },
    vertex: [
      ['#include <common>', '#include <common>\nattribute vec4 aMix; varying vec4 vMix; uniform vec4 uSheet; uniform vec2 uCorner;'],
      ['#include <uv_vertex>', light ? '#include <uv_vertex>\nvLightMapUv = uSheet.xy + ( position.xz - uCorner ) * uSheet.zw;' : '#include <uv_vertex>'],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;'],
    ],
    fragment: [
      ['#include <clipping_planes_pars_fragment>', /* glsl */ `#include <clipping_planes_pars_fragment>
        varying vec4 vMix; uniform highp sampler2DArray uKind, uSlope; uniform sampler2D uNoise; uniform vec4 uTile, uGain; uniform float uSea;
        vec4 gColor, gSlope; float gWet, gDeep; vec2 gSpot; vec3 gFace; bool gSteep, gEast;
        // Where a place lies in the pictures: seen from above, on steep ground from the side it faces, where its stones would become long streaks. There they lie across, as ledges.
        vec2 laid( vec3 v ) { return gSteep ? gEast ? v.yz : v.yx : v.xz; }
        const mat2 gTurn = mat2( 0.8290, 0.5592, -0.5592, 0.8290 );
        // \`most\` is the greatest weight here: a kind that cannot come near it, however high it stands, is not looked at.
        vec4 look( float layer, float tile, float gain, float weight, float most, vec4 clouds, vec2 gx, vec2 gy, out float other ) {
          other = 0.0; if ( weight < 0.004 || ( most - weight ) * 1.6 > 0.97 ) return vec4( 0.0, 0.0, 0.0, -9.0 );
          vec2 p = gSpot * tile;
          vec4 c = textureGrad( uKind, vec3( p, layer ), gx * tile, gy * tile );
          // A second look, turned and shifted, takes over in places. So no stone is seen twice in the same spot of the pattern.
          other = smoothstep( 0.44, 0.56, clouds.b + ( c.a - 0.5 ) * 0.22 );
          if ( other > 0.003 ) c = mix( c, textureGrad( uKind, vec3( gTurn * p * 0.93 + vec2( 0.37, 0.61 ), layer ), gTurn * gx * tile, gTurn * gy * tile ), other );
          return vec4( c.rgb * c.rgb * gain, weight * 1.6 + c.a * 0.75 );
        }
        // Slope, roughness and shade of the same spot.
        vec4 slant( float layer, float tile, vec2 gx, vec2 gy, float other ) {
          vec2 p = gSpot * tile; vec4 s = vec4( 0.0 );
          if ( other < 0.997 ) s = textureGrad( uSlope, vec3( p, layer ), gx * tile, gy * tile );
          if ( other > 0.003 ) { vec4 t = textureGrad( uSlope, vec3( gTurn * p * 0.93 + vec2( 0.37, 0.61 ), layer ), gTurn * gx * tile, gTurn * gy * tile ); t.xy = ( t.xy * 2.0 - 1.0 ) * gTurn * 0.5 + 0.5; s = mix( s, t, other ); }
          return s;
        }`],
      ['#include <map_fragment>', /* glsl */ `
        {
          vec4 clouds = texture2D( uNoise, vWorld.xz * 0.021 ), fine = texture2D( uNoise, vWorld.xz * 0.13 );
          vec4 w = clamp( vMix + ( fine.r - 0.5 ) * 0.45 * step( 0.002, vMix ) * ( 1.0 - vMix ) * 2.0, 0.0, 1.0 ), other;
          // The seam between the two follows the noise, so nobody sees a line.
          // Asked of the bare face: the soft normals hide a bank that is one step wide.
          gFace = normalize( cross( dFdy( vWorld ), dFdx( vWorld ) ) ); gFace *= sign( gFace.y ); gSteep = gFace.y < 0.66 + ( fine.g - 0.5 ) * 0.24; gEast = abs( gFace.x ) > abs( gFace.z );
          gSpot = laid( vWorld ); vec2 gx = laid( dFdx( vWorld ) ), gy = laid( dFdy( vWorld ) ); float most = max( max( w.x, w.y ), max( w.z, w.w ) );
          vec4 k0 = look( 0.0, uTile.x, uGain.x, w.x, most, clouds, gx, gy, other.x ), k1 = look( 1.0, uTile.y, uGain.y, w.y, most, clouds, gx, gy, other.y );
          vec4 k2 = look( 2.0, uTile.z, uGain.z, w.z, most, clouds, gx, gy, other.z ), k3 = look( 3.0, uTile.w, uGain.w, w.w, most, clouds, gx, gy, other.w );
          float top = max( max( k0.a, k1.a ), max( k2.a, k3.a ) );
          vec4 k = max( vec4( k0.a, k1.a, k2.a, k3.a ) - top + 0.22, 0.0 ), col = k0 * k.x + k1 * k.y + k2 * k.z + k3 * k.w, slo = vec4( 0.0 ); float all = k.x + k.y + k.z + k.w;
          if ( k.x > 0.0 ) slo += slant( 0.0, uTile.x, gx, gy, other.x ) * k.x;
          if ( k.y > 0.0 ) slo += slant( 1.0, uTile.y, gx, gy, other.y ) * k.y;
          if ( k.z > 0.0 ) slo += slant( 2.0, uTile.z, gx, gy, other.z ) * k.z;
          if ( k.w > 0.0 ) slo += slant( 3.0, uTile.w, gx, gy, other.w ) * k.w;
          gColor = col / all; gSlope = slo / all;
          // Large, soft changes of tone, warmer here and cooler there.
          float tone = clouds.r * 0.6 + texture2D( uNoise, vWorld.xz * 0.0063 ).g * 0.6 - 0.6;
          gColor.rgb *= 1.0 + tone * 0.55; gColor.rgb *= mix( vec3( 1.05, 1.0, 0.93 ), vec3( 0.95, 1.0, 1.06 ), clouds.g );
          gDeep = uSea - vWorld.y;
          // The sand stays wet a hand above the highest wave.
          gWet = smoothstep( -0.42, -0.1, gDeep + ( fine.g - 0.5 ) * 0.22 + ( clouds.r - 0.5 ) * 0.2 );
          gColor.rgb *= mix( vec3( 1.0 ), vec3( 0.5, 0.48, 0.47 ), gWet );
          diffuseColor.rgb = gColor.rgb;
        }`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( clamp( gSlope.b, 0.35, 1.0 ), 0.22, gWet * smoothstep( 0.3, 0.75, 1.0 - gColor.a * 0.25 ) );'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 up = inverseTransformDirection( normal, viewMatrix ); vec2 s = ( gSlope.xy * 2.0 - 1.0 ) * mix( 1.25, 0.7, gWet );
          vec3 tx = normalize( vec3( up.y, - up.x, 0.0 ) ), tz = normalize( vec3( 0.0, - up.z, up.y ) );
          if ( gSteep ) { tx = normalize( vec3( 0.0, 1.0, 0.0 ) - gFace * gFace.y ); tz = normalize( gEast ? vec3( 0.0, 0.0, 1.0 ) - gFace * gFace.z : vec3( 1.0, 0.0, 0.0 ) - gFace * gFace.x ); }
          normal = normalize( ( viewMatrix * vec4( normalize( tx * s.x + tz * s.y + up * sqrt( max( 1.0 - dot( s, s ), 0.05 ) ) ), 0.0 ) ).xyz );
        }`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix( 1.0, gSlope.a, 0.9 );'],
      ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if ( gDeep > 0.0 ) {
          // Sunlight gathered into moving lines by the waves above.
          vec2 q = vWorld.xz * 1.5 + uSun.xz * gDeep; float t = uTime * 0.07;
          float a = texture2D( uNoise, q * 0.31 + vec2( t, t * 0.7 ) ).a, b = texture2D( uNoise, q * 0.37 - vec2( t * 0.8, t * 1.1 ) ).a;
          float web = pow( max( 1.0 - abs( a - b ) * 2.4, 0.0 ), 9.0 );
          reflectedLight.directDiffuse *= 1.0 + ( web * 1.5 - 0.2 ) * smoothstep( 0.0, 0.25, gDeep ) * exp( - gDeep * 0.5 );
        }`],
    ],
  })
  const under = new THREE.MeshDepthMaterial({ side: THREE.FrontSide })
  const idx = new Uint32Array((g.nz - 1) * (g.nx - 1) * 6); let q = 0
  // Cut the same way as the rules cut them: from (x + 1, z) to (x, z + 1).
  for (let k = 0; k < g.nz - 1; k++) for (let i = 0; i < g.nx - 1; i++) { const a = k * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d }
  // All in one piece: leaving out what is behind the eye would cost the page more than drawing it costs the card.
  const geo = new THREE.BufferGeometry().setAttribute('position', P).setAttribute('normal', N).setAttribute('aMix', M).setIndex(new THREE.BufferAttribute(idx, 1)), m = new THREE.Mesh(geo, mat)
  // Last of all that is solid: most of it lies behind something.
  m.customDepthMaterial = under; m.renderOrder = 900; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false
  return { mesh: m, dispose() { for (const x of [geo, mat, under]) x.dispose() } }
}
