/** What the weather hits first. The place is looked at once from where the rain comes from, and the depth of that picture says for any spot whether something is over it. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { common } from './numbers.ts'
import { Pack, packed } from './pack.ts'

/** `uRain` takes a place to that picture, `uRainBack` takes a spot in it back to the place. */
export const roofs = { uRoof: { value: null as THREE.Texture | null }, uRain: { value: new THREE.Matrix4() }, uRainBack: { value: new THREE.Matrix4() } }

/** `openAbove(place)`: whether rain gets there. `struck(spot)`: where the rain that starts there lands, spots counting from 0 to 1 across the picture. */
export const ROOF = /* glsl */ `
  uniform highp sampler2D uRoof; uniform mat4 uRain, uRainBack;
  bool openAt( vec3 q ) { return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z < textureLod( uRoof, q.xy, 0.0 ).r + 0.0004; }
  bool openAbove( vec3 p ) { return openAt( ( uRain * vec4( p, 1.0 ) ).xyz ); }
  vec3 struck( vec2 spot ) { return ( uRainBack * vec4( spot, textureLod( uRoof, spot, 0.0 ).r, 1.0 ) ).xyz; }`

/** What lies on the surfaces of the place that is being built. They learn it as they are made. */
export const cover = { of: '' as '' | 'wet' | 'snowy' }
/** Makes something that lies out there. Whatever else is made meanwhile, a gun in the menu for one, stays dry. */
export function outside<T>(of: typeof cover.of, make: () => T) { cover.of = of; try { return make() } finally { cover.of = '' } }
export const wetUniforms = common({ ...roofs, uPools: { value: null as THREE.Texture | null }, uClock: { value: 0 } })
export const WET_HEAD = /* glsl */ `
  ${ROOF} uniform sampler2D uPools; uniform float uClock;
  // Where water stands on level ground.
  float poolAt( vec2 p ) { vec2 s = texture2D( uPools, p * 0.043 ).rg; return smoothstep( 0.47, 0.55, s.r * 0.72 + s.g * 0.4 ); }
  // Rings that run out over standing water, as a slope.
  vec2 rings( vec2 p ) {
    vec2 s = vec2( 0.0 );
    for ( int i = 0; i < 3; i ++ ) {
      vec2 q = p * ( 2.6 + 1.3 * float( i ) ) + float( i ) * 3.7, cell = floor( q ); float n = fract( sin( dot( cell, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), beat = uClock * ( 1.1 + 0.5 * n ) + n * 9.0, part = fract( beat );
      vec2 o = fract( q ) - 0.5 - ( vec2( fract( n * 57.3 + floor( beat ) * 0.377 ), fract( n * 91.7 + floor( beat ) * 0.619 ) ) - 0.5 ) * 0.5; float r = length( o ), at = part * 0.42;
      s += o / max( r, 0.001 ) * sin( ( r - at ) * 60.0 ) * smoothstep( 0.09, 0.0, abs( r - at ) ) * ( 1.0 - part );
    }
    return s;
  }`
/** `wet` becomes how much the weather gets to a spot, with an edge as soft as `blur` is wide, in metres, and `lies` the way its surface faces. */
const GRAIN = 'fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 )', reached = (blur: string) => /* glsl */ `
    vec3 lies = inverseTransformDirection( normalize( vNormal ), viewMatrix ); lies *= gl_FrontFacing ? 1.0 : - 1.0;
    float blur = ${blur}, wet = 0.0; vec3 from = ( uRain * vec4( vWorld + lies * 0.1, 1.0 ) ).xyz, over = uRain[ 0 ].xyz * blur, along = uRain[ 2 ].xyz * blur;
    for ( int i = 0; i < 4; i ++ ) wet += openAt( from + over * ( float( i & 1 ) - 0.5 ) + along * ( float( i >> 1 ) - 0.5 ) ) ? 0.25 : 0.0;`
/** Rain makes things darker and shiny where it gets to, and stands in pools on what is level. Goes in before the light falls on a surface. */
export const WET = /* glsl */ `
  { ${reached(`0.22 + 0.2 * ${GRAIN}`)}
    float level = smoothstep( 0.8, 0.98, lies.y );
    // Walls are only wet where water runs down them.
    float run = texture2D( uPools, vec2( ( vWorld.x + vWorld.z ) * 0.31, vWorld.y * 0.035 + 0.2 ) ).g;
    wet *= max( smoothstep( 0.1, 0.6, lies.y ), smoothstep( - 0.35, 0.1, lies.y ) * smoothstep( 0.36, 0.62, run ) * 0.8 );
    if ( wet > 0.0 ) {
      float pool = level * wet * poolAt( vWorld.xz );
      diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.5, 0.52, 0.56 ), wet * ( 1.0 - metalnessFactor * 0.6 ) * ( 0.8 + 0.2 * pool ) );
      roughnessFactor = mix( mix( roughnessFactor, roughnessFactor * 0.42 + 0.03, wet ), 0.035, pool );
      vec2 r = rings( vWorld.xz ) * ( 0.05 + 0.11 * pool ) * level * smoothstep( 22.0, 6.0, length( vWorld - cameraPosition ) );
      vec3 still = ( viewMatrix * vec4( normalize( lies + vec3( r.x, 0.0, r.y ) ), 0.0 ) ).xyz;
      normal = normalize( mix( normal, still, mix( wet * 0.3 * level, 1.0, pool ) ) );
    }
  }`
/** Snow lies on what faces up, thin and patchy on slopes, with a blue shade and a few glittering grains. */
export const SNOWY = /* glsl */ `
  #ifndef LEDGE
    #define LEDGE
  #endif
  {
    vec4 slow = texture2D( uPools, vWorld.xz * 0.09 ), quick = texture2D( uPools, ( vWorld.xz + vWorld.y ) * 0.71 );
    // It blows in under a roof in tongues, not in single grains: those were black specks on dark wood.
    ${reached(`0.16 + 0.3 * quick.b + 0.04 * ${GRAIN}`)}
    wet = smoothstep( 0.3, 0.7, wet + ( quick.r - 0.5 ) * 0.7 * step( 0.1, wet ) * step( wet, 0.9 ) );
    float lay = wet * smoothstep( 0.45, 0.62, lies.y + ( slow.r - 0.5 ) * 0.5 + ( quick.g - 0.5 ) * 0.35 + normal.y * 0.05 LEDGE );
    if ( lay > 0.0 ) {
      // Trodden places show through.
      lay *= 1.0 - 0.75 * smoothstep( 0.6, 0.72, slow.g + quick.r * 0.12 ) * smoothstep( 0.9, 1.0, lies.y );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.85, 0.92 ) * ( 0.9 + 0.14 * quick.b ), lay ); roughnessFactor = mix( roughnessFactor, 0.75, lay ); metalnessFactor *= 1.0 - lay;
      vec3 bed = ( viewMatrix * vec4( normalize( lies + vec3( quick.r - 0.5, 0.0, quick.b - 0.5 ) * 0.35 ), 0.0 ) ).xyz; normal = normalize( mix( normal, bed, lay * 0.85 ) );
      vec3 grain = floor( vWorld * 140.0 ); float glit = fract( sin( dot( grain, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
      roughnessFactor = mix( roughnessFactor, 0.12, lay * step( 0.985, glit ) * smoothstep( 9.0, 2.0, length( vWorld - cameraPosition ) ) );
    }
  }`

/** The layer that is only there while the picture is taken. */
const ONCE = 7

export class Roof {
  private size = 1024; private pic: THREE.WebGLRenderTarget; private seen = new Uint8Array(0); private at = new THREE.Vector3()

  constructor(map: GameMap, fall: THREE.Vector3, still: THREE.Object3D[], scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    const [x0, z0, x1, z1] = map.bounds, mid = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2), wide = Math.max(x1 - x0, z1 - z0) / 2 + 12
    const cam = new THREE.OrthographicCamera(-wide, wide, wide, -wide, 1, 130), way = fall.clone().normalize()
    cam.position.copy(mid).addScaledVector(way, -80); cam.up.set(0, 0, -1); cam.lookAt(mid); cam.updateMatrixWorld(true); cam.layers.set(ONCE)
    const n = this.size, pic = (this.pic = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) }))
    pic.depthTexture!.minFilter = pic.depthTexture!.magFilter = THREE.NearestFilter
    const flat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), was = renderer.getRenderTarget(), over = scene.overrideMaterial, ground = scene.background, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
    // Copies need a plain material that knows where each of them stands.
    const many = packed(flat.clone()), own = new Map<Pack, THREE.Material>()
    for (const o of still) o.traverse(c => { c.layers.enable(ONCE); if (c instanceof Pack) { own.set(c, c.material); c.material = many } })
    // Clear glass is only known to the rules, so that the sun shines through it. Snow stays outside.
    const glass = map.solids.filter(s => s.hidden && s.mat === 'pane').map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s.b.map((v, i) => v - s.a[i]) as [number, number, number])); m.position.set(...s.b.map((v, i) => (v + s.a[i]) / 2) as [number, number, number]); m.layers.set(ONCE); scene.add(m); return m })
    scene.overrideMaterial = flat; scene.background = null
    renderer.setRenderTarget(pic); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam)
    // The same picture for the processor, which asks about the player's own head. A quarter is plenty.
    this.seen = new Uint8Array(n * n * 4); renderer.readRenderTargetPixels(pic, 0, 0, n, n, this.seen)
    renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha); scene.overrideMaterial = over; scene.background = ground; flat.dispose(); many.dispose(); for (const m of glass) { scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose() } for (const [c, m] of own) c.material = m
    for (const o of still) o.traverse(c => c.layers.disable(ONCE))
    const half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    roofs.uRain.value.copy(half).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); roofs.uRainBack.value.copy(roofs.uRain.value).invert(); roofs.uRoof.value = pic.depthTexture
  }
  /** Whether the weather gets to this place. */
  open(p: THREE.Vector3) {
    const q = this.at.copy(p).applyMatrix4(roofs.uRain.value), n = this.size, x = Math.floor(q.x * n), y = Math.floor(q.y * n)
    if (x < 0 || y < 0 || x >= n || y >= n) return true
    const i = (y * n + x) * 4, s = this.seen
    return q.z < s[i] / 256 + s[i + 1] / 65536 + s[i + 2] / 16777216 + 0.002
  }
  dispose() { this.pic.depthTexture?.dispose(); this.pic.dispose(); roofs.uRoof.value = null }
}
