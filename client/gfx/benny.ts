/** Benny. He is a real cat, and he is the gun: he rides on the forearm, looks about, wants to be stroked, and what comes out of his mouth takes walls down.
 *  tools/benny.ts makes his body and plants his fur; here it is grown, combed and moved. */
import * as THREE from 'three'
import { clamp, mix, ramp } from '../sums.ts'
import { file, once } from '../file.ts'
import { lit } from './materials.ts'
import { keep } from './free.ts'
import type { Gun3D } from './guns.ts'
import type { Paint } from '../../shared/look.ts'

const V = THREE.Vector3, TURN = Math.PI * 2
/** Metres to one of his centimetres: he is a big cat, and an arm is only so long. */
const SCALE = 0.0072
/** Where on the gun his own middle lies. */
const LIES = new V(0, 0.028, -0.115)
/** His head is drawn a little larger than it is, for it is what one looks at. */
const HEADY = 1.13
export const TEAL = [0.25, 0.95, 1] as const, PINK = [1, 0.22, 0.85] as const

type Bones = { parent: number; at: THREE.Vector3 }[]
type Made = { bones: Bones; skin: THREE.BufferGeometry; pile: THREE.InstancedBufferGeometry; few: THREE.InstancedBufferGeometry; tufts: THREE.InstancedBufferGeometry; face: THREE.DataTexture; tuft: THREE.Texture }
/** How often his short fur is drawn, one layer above the other, in someone's own hands and in those of others. */
const LAYERS = 8, FEW = 3
const made = once(async (): Promise<Made> => {
  const b = await file('/guns/benny.bin'), [, verts, tris, many, count, furred, wide, high] = new Uint32Array(b, 0, 8); let at = 32
  const next = <T>(kind: { new (b: ArrayBuffer, at: number, n: number): T; BYTES_PER_ELEMENT: number }, n: number) => { const a = new kind(b, at, n); at += Math.ceil((n * kind.BYTES_PER_ELEMENT) / 4) * 4; return a }
  const size = 1 / 700, long = (a: Int16Array) => Float32Array.from(a, v => v * size), linear = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r)
  const attr = (a: THREE.TypedArray, n: number, unit = false) => new THREE.BufferAttribute(a, n, unit), each = (a: THREE.TypedArray, n: number, unit = false) => new THREE.InstancedBufferAttribute(a, n, unit)
  /** Two bones for a corner, and how much of the first. */
  const hung = (a: Uint8Array) => { const n = a.length / 3, which = new Uint8Array(n * 4), much = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { which[i * 4] = a[i * 3]; which[i * 4 + 1] = a[i * 3 + 1]; much[i * 4] = a[i * 3 + 2]; much[i * 4 + 1] = 255 - a[i * 3 + 2] } return [which, much] }
  const round = new THREE.Sphere(new V(0, 12, 0), 60), own = next(Float32Array, count * 4), bones: Bones = Array.from({ length: count }, (_, i) => ({ parent: own[i * 4], at: new V(own[i * 4 + 1], own[i * 4 + 2], own[i * 4 + 3]) }))
  const skin = new THREE.BufferGeometry(), tufts = new THREE.InstancedBufferGeometry()
  skin.setAttribute('position', attr(long(next(Int16Array, verts * 3)), 3)); skin.setAttribute('normal', attr(next(Int8Array, verts * 3), 3, true)); skin.setAttribute('color', attr(Float32Array.from(next(Uint8Array, verts * 3), v => linear[v]), 3))
  const [on, much] = hung(next(Uint8Array, verts * 3)); skin.setAttribute('skinIndex', attr(on, 4)); skin.setAttribute('skinWeight', attr(much, 4, true)); skin.setAttribute('aWay', attr(next(Int8Array, verts * 3), 3, true)); skin.setAttribute('aFur', attr(next(Uint8Array, verts * 4), 4, true)); skin.setIndex(attr(next(Uint32Array, tris), 1))
  // The same skin again and again, each time a little further out, and only where the fur is short.
  const short = attr((skin.index!.array as Uint32Array).slice(0, furred), 1), piled = (n: number) => { const g = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(skin.attributes)) g.setAttribute(k, a); g.setIndex(short); g.setAttribute('aLayer', each(Float32Array.from({ length: n }, (_, i) => (i + 1) / n), 1)); g.instanceCount = n; return g }, pile = piled(LAYERS), few = piled(FEW)
  const root = each(long(next(Int16Array, many * 3)), 3), up = each(next(Int8Array, many * 3), 3, true), way = each(next(Int8Array, many * 3), 3, true), tint = each(Float32Array.from(next(Uint8Array, many * 3), v => linear[v]), 3), [hi, hm] = hung(next(Uint8Array, many * 3))
  // One tuft: a strip of three squares that bends. x is which edge, y how far along.
  const p: number[] = [], t: number[] = []; for (let i = 0; i < 4; i++) { p.push(-1, i / 3, 0, 1, i / 3, 0); if (i) { const a = i * 2 - 2; t.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
  tufts.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); tufts.setIndex(t); for (const [n, a] of Object.entries({ aRoot: root, aUp: up, aWay: way, aTint: tint, aHair: each(next(Uint8Array, many * 4), 4, true), skinIndex: each(hi, 4), skinWeight: each(hm, 4, true) })) tufts.setAttribute(n, a); tufts.instanceCount = many
  for (const g of [skin, pile, few, tufts]) { g.boundingSphere = round; keep(g) }
  const rgb = next(Uint8Array, wide * high * 3), dots = new Uint8Array(wide * high * 4).fill(255); for (let i = 0; i < wide * high; i++) dots.set(rgb.subarray(i * 3, i * 3 + 3), i * 4)
  const face = new THREE.DataTexture(dots, wide, high); face.colorSpace = THREE.SRGBColorSpace; face.magFilter = THREE.LinearFilter; face.minFilter = THREE.LinearMipmapLinearFilter; face.generateMipmaps = true; face.needsUpdate = true
  return { bones, skin, pile, few, tufts, face, tuft: painted() }
})
/** A tuft of fur, painted: many fine hairs that part toward the tip. Red is how light a hair is, alpha where there is one. */
function painted() {
  const w = 128, h = 256, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = w; c.height = h; let n = 5; const rand = () => (n = (n * 16807) % 2147483647) / 2147483647
  // The hairs gather in small locks, each as long as it likes, so a tuft ends like a brush and not like a spear.
  const locks = Array.from({ length: 9 }, (_, i) => ({ to: (i + 0.5) / 4.5 - 1 + (rand() - 0.5) * 0.12, tall: 0.66 + rand() * 0.32 - Math.abs(i - 4) * 0.03 }))
  for (let i = 0; i < 300; i++) {
    const back = i < 70, side = (rand() - 0.5) * 2, lock = locks[Math.min(8, Math.floor((side + 1) * 4.5))], x = w * (0.5 + side * 0.27), tall = h * (back ? 0.5 + rand() * 0.12 : lock.tall * (1 - rand() * rand() * 0.45)), tip = w * (0.5 + mix(side, lock.to, 0.75) * 0.43) + (rand() - 0.5) * 5, thick = back ? 7 : 2.4 + rand() * 2, tone = Math.round(back ? 128 + rand() * 40 : 140 + rand() * 100)
    g.fillStyle = `rgb(${tone},${tone},${tone})`; g.beginPath(); g.moveTo(x - thick / 2, h); g.quadraticCurveTo(w / 2 + side * w * 0.42 - thick / 2, h - tall * 0.55, tip, h - tall); g.quadraticCurveTo(w / 2 + side * w * 0.42 + thick / 2, h - tall * 0.55, x + thick / 2, h); g.fill()
  }
  // Where there is no hair the picture is as light as hair, or every tuft gets a dark rim.
  const dots = g.getImageData(0, 0, w, h).data, flat = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = dots[i + 3]; flat[o] = flat[o + 1] = flat[o + 2] = a > 40 ? dots[i] : 165; flat[o + 3] = a }
  const t = new THREE.DataTexture(flat, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}

/** What a coat needs to know: how much it stands on end, how much it shines, how the air pulls at it. */
type Air = { uPuff: { value: number }; uCharge: { value: number }; uPull: { value: THREE.Vector3 }; uPupil: { value: number }; uFace: { value: THREE.Texture }; uTuft: { value: THREE.Texture } }
const GLOW = /* glsl */ `
  vec3 magic( vec3 p, float t ) { return mix( vec3( 0.1, 0.85, 1.0 ), vec3( 1.0, 0.12, 0.75 ), 0.5 + 0.5 * sin( p.z * 0.42 + p.y * 0.23 - t * 5.0 ) ); }`
/** Air between the hairs goes at the very end: whatever looks at its neighbours in the picture, such as shadows, needs them until then. */
const HOLES: [string, string] = ['#include <dithering_fragment>', '#include <dithering_fragment>\nif ( hair < 0.3 ) discard; gl_FragColor.a = hair;']
/** The long fur: painted tufts that turn about their own hairs toward whoever looks. Lying down they are shingles, and at the rim of him they stand out against what is behind. */
const tufted = (air: Air) => lit(new THREE.MeshStandardMaterial({ roughness: 0.8, alphaToCoverage: true }), false, {
  key: 'benny-tufts', uniforms: air,
  vertex: [
    ['#include <common>', `#include <common>
      attribute vec3 aRoot, aUp, aWay, aTint; attribute vec4 aHair; uniform float uPuff, uTime; uniform vec3 uPull; varying vec3 vTint, vAt; varying vec4 vHair; vec3 hairWay;`],
    ['#include <beginnormal_vertex>', `
      float along = position.y, tall = aHair.x * 10.625, odd = fract( sin( dot( aRoot, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 ), thin = step( aHair.y, 0.02 );
      tall *= mix( uPuff, 1.0, thin );
      vec3 rise = normalize( mix( aWay, aUp, clamp( aHair.z + ( uPuff - 1.0 ) * 0.9, 0.0, 0.95 ) ) );
      vec3 bend = aWay * 0.5 + vec3( 0.0, -0.05 * tall, 0.0 ) * ( 1.0 - thin * 0.6 ) + uPull * min( tall * 0.2, 1.0 ) + vec3( sin( uTime * 1.7 + odd * 6.28 ), 0.0, cos( uTime * 1.3 + odd * 6.28 ) ) * 0.05;
      hairWay = normalize( rise + bend * along );
      vec3 objectNormal = normalize( aUp * 0.8 + vec3( 0.0, 0.25, 0.0 ) + hairWay * 0.3 * along );`],
    ['#include <begin_vertex>', `
      vec3 transformed = aRoot + tall * ( rise * along + bend * along * along * 0.5 );
      vTint = aTint; vHair = vec4( position.x * ( odd > 0.5 ? 0.5 : -0.5 ) + 0.5, along, aHair.w, thin ); vAt = aRoot;`],
    ['#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
      vec3 seen = mat3( modelViewMatrix ) * ( mat3( skinMatrix ) * hairWay ), edge = normalize( cross( mvPosition.xyz, seen ) );
      float size = length( modelViewMatrix[ 0 ].xyz ), wide = aHair.y * 4.25 * size * 0.5;
      // A whisker is never thinner than a dot of the picture.
      if ( thin > 0.5 ) wide = max( 0.03 * size * ( 1.0 - along ), -mvPosition.z * 0.0008 / projectionMatrix[ 1 ][ 1 ] );
      mvPosition.xyz += edge * position.x * wide;
      gl_Position = projectionMatrix * mvPosition;`],
  ],
  fragment: [
    ['#include <common>', `#include <common>\nvarying vec3 vTint, vAt; varying vec4 vHair; uniform float uCharge; uniform sampler2D uTuft; float hair = 1.0;${GLOW}`],
    ['#include <color_fragment>', `
      vec4 hairs = texture2D( uTuft, vHair.xy );
      if ( vHair.w < 0.5 ) { hair = clamp( ( hairs.a - 0.42 ) / max( fwidth( hairs.a ), 0.001 ) + 0.5, 0.0, 1.0 ); diffuseColor.rgb *= vTint * mix( 0.76, 1.26, hairs.r ) * mix( 0.84, 1.05, smoothstep( 0.0, 0.7, vHair.y ) ); } else diffuseColor.rgb *= vTint;`],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += magic( vAt, uTime ) * uCharge * ( vHair.z * 1.8 + 0.08 ) * ( 0.3 + vHair.y ) * hairs.r * ( 1.0 - vHair.w );'], HOLES,
  ],
})
/** The skin, and with `pile` the short fur on it: the same skin again further out, with holes between the hairs. */
const skinned = (air: Air, pile: boolean) => lit(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, alphaToCoverage: pile }), false, {
  key: pile ? 'benny-pile' : 'benny-skin', uniforms: air,
  vertex: [
    ['#include <common>', `#include <common>\nattribute vec3 aWay; attribute vec4 aFur; uniform float uPuff; varying vec3 vAt; varying vec4 vFur; varying float vLayer;${pile ? 'attribute float aLayer;' : ''}`],
    ['#include <begin_vertex>', `#include <begin_vertex>
      vAt = position; vFur = vec4( aFur.xyz, aFur.w * smoothstep( 0.1, -0.35, normal.z ) ); vLayer = 0.0;
      ${pile ? 'vLayer = aLayer; transformed += ( normal * 0.62 * uPuff + aWay * 0.8 * aLayer ) * aLayer * aFur.x * 2.55;' : ''}`],
  ],
  fragment: [
    ['#include <common>', `#include <common>\nvarying vec3 vAt; varying vec4 vFur; varying float vLayer; uniform float uCharge; uniform sampler2D uFace; float hair = 1.0;${GLOW}`],
    ['#include <color_fragment>', `
      vec3 dye = mix( vColor.rgb, texture2D( uFace, vec2( vAt.x / 13.6 + 0.5, ( vAt.y - 19.0 ) / 12.4667 + 0.5 ) ).rgb, vFur.w );
      // Every hair has a small box of its own to grow in.
      vec3 room = vAt * 8.5, box = floor( room ), odd = fract( sin( vec3( dot( box, vec3( 127.1, 311.7, 74.7 ) ), dot( box, vec3( 269.5, 183.3, 246.1 ) ), dot( box, vec3( 113.5, 271.9, 124.6 ) ) ) ) * 43758.5453 );
      ${pile ? `float tall = mix( mix( 0.5, 0.8, smoothstep( 0.4, 0.8, vFur.x ) ), 1.0, odd.x ), off = length( room - box - 0.5 - ( odd - 0.5 ) * 0.45 );
      hair = vFur.x < 0.04 || vLayer > tall ? 0.0 : clamp( ( 0.66 * ( 1.0 - vLayer / tall ) + 0.2 - off ) / max( min( fwidth( off ), 0.5 ), 0.001 ) + 0.5, 0.0, 1.0 );` : ''}
      dye *= ${pile ? 'mix( 0.72, 1.16, vLayer ) * ( 0.8 + 0.4 * odd.y )' : 'mix( 1.0, 0.8, step( 0.04, vFur.x ) )'};
      diffuseColor.rgb *= dye;`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.34, vFur.z );'],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += magic( vAt, uTime ) * uCharge * vFur.y * ( 0.5 + vLayer * 1.6 );'], ...(pile ? [HOLES] : []),
  ],
})
/** An eye is a ball that looks along -z. Its colours are drawn here, so the pupil can open and close. */
const eyed = (air: Air) => lit(new THREE.MeshStandardMaterial({ roughness: 0.3 }), false, {
  key: 'benny-eye', uniforms: air,
  vertex: [['#include <common>', '#include <common>\nvarying vec3 vBall;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvBall = normalize( position );']],
  fragment: [
    ['#include <common>', `#include <common>\nvarying vec3 vBall; uniform float uPupil, uCharge; vec3 iris; float inIris;${GLOW}`],
    ['#include <color_fragment>', `
      vec3 b = normalize( vBall ); float off = acos( clamp( -b.z, -1.0, 1.0 ) ), turn = atan( b.y, b.x );
      float slit = off * ( 1.0 + ( 1.0 - min( uPupil * 1.25, 1.0 ) ) * 3.6 * abs( cos( turn ) ) ), rays = 0.5 + 0.5 * sin( turn * 46.0 + sin( turn * 17.0 ) * 2.0 );
      iris = mix( vec3( 0.23, 0.27, 0.28 ), vec3( 0.13, 0.17, 0.2 ), smoothstep( 0.6, 1.0, off ) ) * ( 0.8 + 0.4 * rays ); iris += vec3( 0.09, 0.1, 0.07 ) * ( 1.0 - smoothstep( 0.02, 0.2, off - 0.62 * uPupil ) );
      iris = mix( iris, vec3( 0.025, 0.03, 0.035 ), smoothstep( 0.98, 1.08, off ) );
      inIris = smoothstep( 0.0, 0.05, slit - 0.66 * mix( 0.7, 1.0, uPupil ) );
      diffuseColor.rgb = mix( vec3( 0.006, 0.005, 0.005 ), iris, inIris );`],
    ['#include <emissivemap_fragment>', `
      vec3 shiny = normalize( vNormal ); float spark = smoothstep( 0.965, 0.985, dot( shiny, normalize( vec3( -0.3, 0.52, 0.8 ) ) ) ) + 0.3 * smoothstep( 0.975, 0.99, dot( shiny, normalize( vec3( 0.34, -0.28, 0.9 ) ) ) );
      totalEmissiveRadiance += vec3( 0.75, 0.8, 0.85 ) * spark * 0.7 + iris * 0.1 * inIris + magic( vec3( 0.0 ), uTime * 0.7 ) * uCharge * 2.4 * mix( 0.15, 1.0, inIris );`],
  ],
})

/** What he is up to. Everything runs from 0 to 1, or says how many seconds ago something was. */
export type Mood = { /** How far he has to turn his head to look where we do. */ ahead: number; /** Since the last shot, and whether it was the big one. */ shot: number; big: boolean; /** How deep a breath he has drawn. */ charge: number; /** Being stroked. */ stroke: number; /** Through a swipe of the paw, or -1. */ swipe: number; /** Through licking a paw, or -1. */ wash: number; /** Told to look at whoever carries him. */ regard: number; /** How fast we run. */ speed: number; /** What he says: how far his mouth is open for it. */ says: number }
const calm = (): Mood => ({ ahead: 0, shot: 99, big: false, charge: 0, stroke: 0, swipe: -1, wash: -1, regard: 0, speed: 0, says: 0 })
const hump = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d))
/** Slow noise that never repeats soon. */
const drift = (t: number, k: number) => Math.sin(t * 0.71 + k) * 0.5 + Math.sin(t * 1.37 + k * 2.3) * 0.3 + Math.sin(t * 2.9 + k * 4.1) * 0.2
const enum B { hips, chest, head, jaw, earL, earR, pawL, pawR, tail }

export class Benny {
  readonly root = new THREE.Group(); readonly mood = calm()
  /** His mouth, on the gun. */
  readonly mouth = new V()
  private bones: THREE.Bone[]; private rest: THREE.Vector3[]; private eyes: THREE.Object3D[] = []; private lids: [THREE.Object3D, THREE.Object3D][] = []
  private air: Air = { uPuff: { value: 1 }, uCharge: { value: 0 }, uPull: { value: new V() }, uPupil: { value: 0.9 }, uFace: { value: null as never }, uTuft: { value: null as never } }
  private mats: THREE.Material[] = []; private own: THREE.BufferGeometry[] = []; private time = Math.random() * 50; private ease = { yaw: 0, pitch: 0, roll: 0, regard: 0, puff: 0, jaw: 0, stroke: 0 }; private was = new V(); private pull = new V(); private fresh = true; private tail = 0

  constructor({ bones, skin, pile, few, tufts, face, tuft }: Made, readonly layer: number, far: boolean) {
    const cat = new THREE.Group(); cat.scale.setScalar(SCALE); cat.position.copy(LIES); this.root.add(cat)
    this.rest = bones.map(b => b.at.clone().sub(b.parent < 0 ? new V() : bones[b.parent].at)); this.bones = bones.map((_, i) => { const o = new THREE.Bone(); o.position.copy(this.rest[i]); return o })
    bones.forEach((b, i) => (b.parent < 0 ? cat : this.bones[b.parent]).add(this.bones[i])); cat.updateMatrixWorld(true)
    const frame = new THREE.Skeleton(this.bones, bones.map(b => new THREE.Matrix4().makeTranslation(b.at.x, b.at.y, b.at.z).invert())), { air } = this; air.uFace.value = face; air.uTuft.value = tuft
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.SkinnedMesh(g, m); o.bind(frame, new THREE.Matrix4()); o.frustumCulled = false; o.layers.set(layer); this.mats.push(m); cat.add(o); return o }
    const body = add(skin, skinned(air, false)); body.name = 'body'; body.castShadow = body.receiveShadow = true
    for (const coat of [add(far ? few : pile, skinned(air, true)), add(tufts, tufted(air))]) coat.receiveShadow = true
    // The eyes and their lids sit in his head.
    const ball = new THREE.SphereGeometry(1.42, far ? 12 : 32, far ? 8 : 24), lid = new THREE.SphereGeometry(1.46, 24, 14, 0, TURN, 0, Math.PI / 2), iris = eyed(air), fur = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), false); this.own.push(ball, lid); this.mats.push(iris, fur)
    // A lid is as pale as the fur round it, and dark along its edge.
    const edge = new THREE.Color('#2a211c'), pale = new THREE.Color('#a3978a'), y = lid.attributes.position; lid.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: y.count }, (_, i) => edge.clone().lerp(pale, ramp(y.getY(i), 0.2, 0.5)).toArray()).flat(), 3))
    for (const s of [-1, 1]) {
      const at = new THREE.Group(); at.position.set(2.45 * s, 19.62, -20.42).sub(bones[B.head].at); at.rotation.y = -0.2 * s; this.bones[B.head].add(at)
      const eye = new THREE.Mesh(ball, iris), top = new THREE.Mesh(lid, fur), low = new THREE.Mesh(lid, fur); for (const o of [eye, top, low]) { o.layers.set(layer); at.add(o) } this.eyes.push(eye); this.lids.push([top, low])
    }
    this.update(0)
  }
  /** Moves him on. */
  update(dt: number) {
    const { mood: m, bones: b, ease: e, air, rest } = this, t = (this.time += dt), to = (k: keyof typeof e, v: number, rate: number) => (e[k] += (v - e[k]) * (dt ? 1 - Math.exp(-dt * rate) : 1))
    const kick = Math.exp(-m.shot * (m.big ? 4 : 11)), busy = Math.max(m.charge, m.shot < 1.5 ? 1 - m.shot / 1.5 : 0, m.swipe >= 0 ? 1 : 0), idle = 1 - busy
    // Every so often he looks round to see whether he is still being admired. In the menus he can see that you do.
    const glance = hump((t / 11) % 1, 0.52, 0.56, 0.72, 0.77), regard = to('regard', Math.max(m.regard, glance * idle * (m.speed > 3 || Math.abs(m.ahead) > 1 ? 0 : 1)), 7), wash = m.wash >= 0 ? hump(m.wash, 0, 0.16, 0.84, 1) : 0, lick = Math.sin(t * 13) * wash
    const stroke = to('stroke', m.stroke, 9), look = idle * (1 - regard) * (1 - wash)
    // He looks about in jumps, as cats do: a place, and then another.
    const n = Math.floor(t / 1.7), spot = (k: number) => Math.sin(n * 12.9898 + k * 78.2) * 0.5 + Math.sin(n * 4.31 + k) * 0.5
    to('yaw', m.ahead * (1 - regard) * (1 - wash) + spot(1) * 0.5 * look + regard * 1.95 + wash * -0.25, 9); to('pitch', spot(2) * 0.16 * look - regard * 0.1 - wash * 0.62 + stroke * 0.2 - kick * 0.05, 9); to('roll', spot(3) * 0.12 * look + regard * -0.16 + stroke * 0.16, 7)
    const breath = Math.sin(t * (2.1 + m.charge * 7)), shake = m.charge * m.charge * Math.sin(t * 61) * 0.012
    b[B.hips].position.copy(rest[B.hips]); b[B.hips].position.y += breath * 0.05 - m.charge * 0.7 + Math.sin(t * 13) * 0.12 * clamp(m.speed / 8); b[B.hips].rotation.set(0, 0, shake + drift(t, 9) * 0.02)
    b[B.chest].rotation.set(breath * 0.012 + stroke * 0.07 + kick * 0.13 - m.charge * 0.07, e.yaw * 0.24, 0); b[B.chest].scale.setScalar(1 + breath * 0.008 + m.charge * 0.05)
    b[B.head].rotation.set(e.pitch + kick * 0.34 + lick * 0.05, e.yaw * 0.76, e.roll + shake * 2, 'YXZ'); b[B.head].position.copy(rest[B.head]); b[B.head].position.z += kick * 1.5 + m.charge * 0.7; b[B.head].position.y -= m.charge * 0.5
    b[B.head].scale.setScalar(HEADY / b[B.chest].scale.x)
    to('jaw', Math.max(m.charge * 0.62, m.shot < 0.16 ? 1 : 0, m.says, wash * (0.3 + 0.2 * Math.sin(t * 13))), 26); b[B.jaw].rotation.x = 0.03 - e.jaw * 0.66
    // Ears turn to what they hear, and lie flat when it gets loud.
    const flat = Math.max(kick, m.charge * 0.8), twitch = (k: number) => hump((t * 0.31 + k) % 1, 0.4, 0.408, 0.415, 0.43)
    for (const [i, s] of [[B.earL, -1], [B.earR, 1]] as const) b[i].rotation.set(flat * 0.55 + twitch(s * 0.3 + 0.4) * 0.3, s * (drift(t, s * 3) * 0.18 - twitch(s * 0.3 + 0.4) * 0.5) - s * flat * 0.4, -s * flat * 0.5)
    // Paws: knead when stroked, and one goes up to be washed, or out to scratch.
    const swipe = m.swipe >= 0 ? m.swipe : 0, up = m.swipe >= 0 ? hump(swipe, 0, 0.1, 0.42, 0.85) : 0, out = hump(swipe, 0.06, 0.2, 0.36, 0.8)
    b[B.pawL].rotation.set(Math.max(0, Math.sin(t * 5)) * 0.12 * stroke + kick * 0.1, 0, 0); b[B.pawR].rotation.set(Math.max(0, -Math.sin(t * 5)) * 0.12 * stroke + kick * 0.1 + wash * 0.98 + up * 2.1 - out * 1.1, wash * 0.3 - up * 0.5 + out * 1.5, -up * 0.5)
    // The tail has a will of its own.
    const lash = 0.55 + m.charge * 0.5 + (1 - stroke) * 0.15; this.tail += dt * (1.3 + m.charge * 5 + clamp(m.speed / 8)); const T = this.tail, own = this.layer ? 1 : 0
    for (let i = 0; i < 6; i++) { const s = Math.sin(T - i * 0.62), c = Math.sin(T * 0.63 - i * 0.5 + 1); b[B.tail + i].scale.setScalar(own && !i ? 0.86 : 1); b[B.tail + i].rotation.set((i ? 0 : (0.3 + m.charge * 0.55) * own) + c * 0.07 * lash - this.pull.y * 0.03 + kick * 0.09, s * 0.05 * lash, s * 0.16 * lash * (0.4 + i * 0.2) + this.pull.x * 0.05) }
    // Eyes: a slow blink is a kiss.
    const blink = Math.max(hump((t * 0.23) % 1, 0.5, 0.515, 0.52, 0.55), regard > 0.6 ? hump((t * 0.19 + 0.3) % 1, 0.2, 0.32, 0.4, 0.56) * 0.8 : 0, stroke * 0.72, kick * 0.6, wash * 0.65), open = 1 - blink
    for (const [i, [top, low]] of this.lids.entries()) { this.eyes[i].rotation.set(spot(5) * 0.07 * look, spot(6) * 0.1 * look + Math.sign(this.eyes[i].parent!.position.x) * 0.13 * regard, 0); top.rotation.x = mix(-1.5, 0.64, open); low.rotation.x = mix(Math.PI + 1.5, Math.PI - 0.78, open) }
    air.uPupil.value += (clamp(0.98 + m.charge * 0.2 - (m.shot < 0.4 ? 0.5 : 0) + drift(t, 5) * 0.08, 0.25, 1.1) - air.uPupil.value) * (dt ? 1 - Math.exp(-dt * 8) : 1)
    air.uPuff.value = 1 + to('puff', m.charge * 0.35 + kick * 0.3, 14); air.uCharge.value = Math.max(m.charge ** 1.5 * (0.8 + 0.2 * Math.sin(t * 38)), kick * 0.8)
    this.root.updateWorldMatrix(true, true)
    // His fur hangs behind when he is moved.
    const now = p.setFromMatrixPosition(b[B.chest].matrixWorld); if (this.fresh || !dt) { this.was.copy(now); this.fresh = false }
    q.setFromRotationMatrix(r.extractRotation(this.root.matrixWorld)).invert(); d.copy(now).sub(this.was).applyQuaternion(q); this.was.copy(now); if (dt && d.lengthSq() < 0.5) this.pull.lerp(d.multiplyScalar(-0.35 / dt).clampLength(0, 0.9), 1 - Math.exp(-dt * 9)); air.uPull.value.copy(this.pull)
    this.mouth.set(0, 16.1, -23.6).sub(MOUTH).applyMatrix4(b[B.head].matrixWorld); this.root.worldToLocal(this.mouth)
  }
  dispose() { for (const m of this.mats) m.dispose(); for (const g of this.own) g.dispose() }
}
const p = new V(), d = new V(), q = new THREE.Quaternion(), r = new THREE.Matrix4(), MOUTH = new V(0, 15.5, -12.5)

/** He goes wherever a gun goes. */
export type Cat = Gun3D & { cat: Benny }
export const isCat = (g: Gun3D | null | undefined): g is Cat => !!(g as Cat | null)?.cat
export async function benny3D(id: number, look: Paint, layer: number, far: boolean): Promise<Cat> {
  const cat = new Benny(await made(), layer, far), at = (x: number, y: number, z: number) => new V(x, y, z), body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.5).translate(0, 0.1, -0.01))
  return {
    root: cat.root, cat, id, far, skin: cat.root.getObjectByName('body') as never, paint: { gun: look.gun, gunCamo: 0 }, loose: {}, parts: { body }, beam: null, front: null, window: null, fist: 0,
    at: { eye: at(-0.1, 0.2, -0.12), muzzle: cat.mouth, grip: at(0, 0, 0), fore: at(0, 0, -0.24), eject: at(0, 0.1, 0), well: at(0, 0, -0.12), bolt: at(0, 0.12, -0.1) },
    set() {}, spent: () => null, dispose() { body.geometry.dispose(); cat.dispose() },
  }
}
/** Behind the loading screen, if somebody here has him. */
export const callBenny = () => made().then(() => {})
