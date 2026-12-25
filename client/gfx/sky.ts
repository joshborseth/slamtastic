/** The sky: a picture that drifts, the sun in it, stars, and lightning far out. Also gives the haze its colours and shiny things something to mirror. */
import * as THREE from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { SKY_SUN, skyTurn, type GameMap } from '../../shared/map.ts'
import { linear } from '../../shared/mesh.ts'
import { AIR, air } from './air.ts'
import { breath } from './breath.ts'
import { picture } from '../carrier.ts'
import { file } from '../file.ts'
import { linked } from './passes.ts'

export type Sky = {
  dome: THREE.Mesh; env: THREE.Texture
  /** The low sky toward the sun, to its sides and opposite, as bright as it is drawn. */
  low: [THREE.Color, THREE.Color, THREE.Color]
  /** 0, or how bright a far flash of lightning is right now. `onBolt` hears of each: how far away in metres, and where. */
  bolt: number; onBolt: ((far: number, dir: THREE.Vector3) => void) | null
  update(time: number): void; dispose(): void
}

/** The pictures hold the upper half of the sky, made for screens: bright parts get their strength back. The same in GLSL below. */
const strong = (c: number) => c / (1.12 - 0.82 * c)

type Inside = { _setSize(cube: number): void; _allocateTargets(): THREE.WebGLRenderTarget; _ggxMaterial: THREE.ShaderMaterial }
let mirror: { pm: THREE.PMREMGenerator; ready: Promise<void> } | null = null
/** What makes of a sky how surfaces of every roughness mirror it. The card needs a fifth of a second for its programs. So there is one for all places, and they are built while the first sky is still on its way: all skies are 512 wide. */
function mirrors(r: THREE.WebGLRenderer) {
  if (mirror) return mirror
  const pm = new THREE.PMREMGenerator(r), own = pm as unknown as Inside; own._setSize(512 / 4); const to = own._allocateTargets()
  r.setRenderTarget(to); pm.compileEquirectangularShader(); r.compile(new THREE.Mesh(new THREE.BufferGeometry(), own._ggxMaterial), new THREE.OrthographicCamera()); r.setRenderTarget(null); to.dispose()
  return (mirror = { pm, ready: linked(r, [own._ggxMaterial]) })
}

export async function loadSky(map: GameMap, renderer: THREE.WebGLRenderer): Promise<Sky> {
  const turn = skyTurn(map), whole = ((turn % 1) + 1) % 1
  const { pm, ready } = mirrors(renderer), [bytes, image] = await Promise.all([file(`/sky/${map.sky}.hdr`), picture(`/sky/${map.sky}.webp`, true)])
  await breath()
  const { width, height, data } = new HDRLoader().parse(bytes) as unknown as { width: number; height: number; data: Uint16Array }, row = width * 4, shift = Math.round(whole * width) % width * 4, turned = new Uint16Array(data.length)
  for (let at = 0; at < data.length; at += row) { turned.set(data.subarray(at + shift, at + row), at); turned.set(data.subarray(at, at + shift), at + row - shift) }
  // The sun is its own light, with shadows. Left in here, walls in the shade would mirror it. 0x4600 is 6 as a half float.
  for (let i = 0; i < turned.length; i++) if (turned[i] > 0x4600) turned[i] = 0x4600
  const hdr = new THREE.DataTexture(turned, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  hdr.colorSpace = THREE.LinearSRGBColorSpace; hdr.minFilter = hdr.magFilter = THREE.LinearFilter; hdr.flipY = true
  hdr.mapping = THREE.EquirectangularReflectionMapping
  hdr.needsUpdate = true
  await ready; await breath()
  const mirrored = pm.fromEquirectangular(hdr), env = mirrored.texture
  hdr.dispose(); await breath()

  // Under a storm the sky is darker than what the lightning, the lamps and the gap at the horizon light.
  const power = map.storm ? 0.6 : 1.25, glow = new THREE.Color(map.sunColor[0] / 6, map.sunColor[1] / 6, map.sunColor[2] / 6)
  const pic = new THREE.Texture(image); pic.flipY = false; pic.needsUpdate = true
  pic.colorSpace = THREE.SRGBColorSpace; pic.wrapS = THREE.RepeatWrapping; pic.minFilter = THREE.LinearFilter; pic.generateMipmaps = false
  const low = horizon(image, SKY_SUN[map.sky], power, linear(map.haze))
  const seen = { ...air, uPic: { value: pic }, uTurn: { value: turn }, uPower: { value: power }, uSunC: { value: glow }, uTime: { value: 0 }, uBolt: { value: new THREE.Vector4(1, 0, 0, 0) }, uStars: { value: map.stars ?? 0 }, uWind: { value: new THREE.Vector2(0.8, 0.6) } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: seen,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform sampler2D uPic; uniform float uTurn, uPower, uTime, uStars; uniform vec3 uSunC; uniform vec4 uBolt; uniform vec2 uWind;
      ${AIR}
      float hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      vec3 look( vec3 d ) {
        vec3 c = textureLod( uPic, vec2( atan( d.z, d.x ) / 6.2831853 + 0.5 + uTurn, asin( clamp( d.y, 0.0, 1.0 ) ) / 1.5707963 * 0.9993 + 0.0004 ), 0.0 ).rgb;
        c = max( mix( vec3( dot( c, vec3( 0.25, 0.65, 0.1 ) ) ), c, 1.2 ), 0.0 ); return c / ( 1.12 - 0.82 * clamp( c, 0.0, 1.0 ) );
      }
      void main() {
        vec3 d = normalize( vDir );
        // Clouds drift: two copies slide along the wind and take turns, so none ever jumps.
        float a = fract( uTime / 80.0 ), b = fract( a + 0.5 ), high = clamp( d.y, 0.0, 1.0 );
        vec3 go = vec3( uWind.x, 0.0, uWind.y ) * high * 0.09;
        vec3 c = mix( look( normalize( d + go * ( a - 0.5 ) ) ), look( normalize( d + go * ( b - 0.5 ) ) ), abs( a * 2.0 - 1.0 ) );
        float dark = 1.0 - smoothstep( 0.02, 0.35, dot( c, vec3( 0.333 ) ) );
        if ( uStars > 0.0 ) {
          vec3 g = d * 190.0, cell = floor( g ); float n = hash( cell );
          if ( n > 0.955 ) { vec3 o = fract( g ) - 0.5; float big = pow( hash( cell + 7.0 ), 9.0 ), size = 0.016 + 0.1 * big; c += mix( vec3( 0.7, 0.8, 1.0 ), vec3( 1.0, 0.85, 0.7 ), hash( cell + 3.0 ) ) * smoothstep( size, 0.0, dot( o, o ) ) * ( 0.8 + 0.4 * sin( uTime * 3.0 + n * 900.0 ) ) * uStars * dark * smoothstep( 0.02, 0.25, d.y ) * ( 0.5 + 3.5 * big ); }
        }
        float toward = max( dot( d, uAirDir ), 0.0 ), open = smoothstep( -0.01, 0.015, d.y );
        c += uSunC * ( pow( toward, 8.0 ) * 0.12 + pow( toward, 90.0 ) * 0.6 + pow( toward, 900.0 ) * 1.6 + smoothstep( 0.99968, 0.9998, toward ) * 40.0 * open );
        if ( uBolt.w > 0.0 ) {
          float t = max( dot( d, uBolt.xyz ), 0.0 );
          c += vec3( 0.55, 0.65, 1.0 ) * uBolt.w * ( pow( t, 14.0 ) * ( 0.25 + c.g * 2.5 ) );
          // The bolt itself: a crooked line from the clouds down.
          float side = atan( d.z, d.x ) - atan( uBolt.z, uBolt.x ), up = d.y * 24.0, bend = 0.0, k = 0.012;
          for ( int i = 0; i < 4; i ++ ) { bend += ( abs( fract( up * 0.31 + uBolt.x * 9.0 ) - 0.5 ) - 0.25 ) * k * 4.0; up *= 2.3; k *= 0.45; }
          float far = abs( side - bend ); c += vec3( 0.8, 0.85, 1.0 ) * uBolt.w * ( smoothstep( 0.0022, 0.0004, far ) * 26.0 + smoothstep( 0.03, 0.0, far ) * 0.7 ) * smoothstep( 0.26, 0.2, d.y ) * step( 0.0, d.y ) * step( 0.55, uBolt.w );
        }
        c = mix( airColor( d ), c * uPower, smoothstep( -0.015, 0.12, d.y ) );
        gl_FragColor = vec4( c, 1.0 );
      }`,
  }))
  dome.frustumCulled = false; dome.renderOrder = 1000
  let next = 5, since = 9, beat = 0
  const sky: Sky = {
    dome, env, low, bolt: 0, onBolt: null,
    update(time) {
      seen.uTime.value = time
      if (!map.storm) return
      const dt = Math.min(0.1, Math.max(0, time - beat)); beat = time; since += dt; next -= dt
      if (next < 0) { next = 3 + Math.random() * 11; since = 0; const a = Math.random() * 6.283; seen.uBolt.value.set(Math.cos(a) * 0.995, 0.1, Math.sin(a) * 0.995, 0); sky.onBolt?.(900 + Math.random() * 3000, new THREE.Vector3(Math.cos(a), 0.1, Math.sin(a))) }
      // Two or three quick strokes, then the clouds glow out.
      const s = since, stroke = (at: number, k: number) => (s > at ? Math.exp((at - s) * 22) * k : 0)
      sky.bolt = seen.uBolt.value.w = Math.min(1.4, stroke(0, 1) + stroke(0.11, 0.6) + stroke(0.19, 1.3))
      if (sky.bolt < 0.004) sky.bolt = seen.uBolt.value.w = 0
      air.uAirFlash.value = sky.bolt * 0.9
    },
    dispose() { air.uAirFlash.value = 0; mirrored.dispose(); pic.dispose(); image.close(); dome.geometry.dispose(); (dome.material as THREE.Material).dispose() },
  }
  return sky
}

/** Averages the picture just above the horizon in three directions. The picture is upside down, as the card wants it. */
function horizon(image: ImageBitmap, sunAt: number, power: number, haze: [number, number, number]): Sky['low'] {
  const c = document.createElement('canvas'), W = c.width = 64, H = c.height = 64
  const g = c.getContext('2d', { willReadFrequently: true })!; g.scale(1, -1); g.drawImage(image, 0, -H, W, H)
  const px = g.getImageData(0, 54, W, 7).data, lin = (v: number) => strong(linear(v << 16)[0])
  return [0, 0.25, 0.5].map(off => {
    const s = [0, 0, 0]; let n = 0
    for (const way of off === 0.25 ? [-1, 1] : [1]) for (let i = -6; i <= 6; i++) for (let y = 0; y < 7; y++) {
      const x = ((Math.floor((sunAt + off * way) * W) + i) % W + W) % W, k = (y * W + x) * 4
      for (let j = 0; j < 3; j++) s[j] += lin(px[k + j]); n++
    }
    return new THREE.Color(...(s.map((v, j) => (v / n) * power * 0.65 + haze[j] * 0.35) as [number, number, number]))
  }) as Sky['low']
}
