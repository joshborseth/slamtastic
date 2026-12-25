/** The player's own arms: one skinned mesh for both, bent by placing the wrists. */
import * as THREE from 'three'
import type { Look } from '../../../shared/look.ts'
import { emblem, patchId } from '../../ui/emblems.ts'
import { CAMO, camo } from '../camo.ts'
import { retire } from '../free.ts'
import { hole, THROUGH } from '../gunskin.ts'
import { lit, texture } from '../materials.ts'
import { DIGITS } from './moves.ts'
import { file } from '../../file.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
export type Side = 'R' | 'L'
type Head = { bones: { name: string; up: number; p: number[]; q: number[] }[]; corners: number; index: number }
type Shape = { geometry: THREE.BufferGeometry; head: Head }
let shape: Promise<Shape> | null = null
function load() {
  return (shape ??= (async () => {
    const b = await file('/arms/arms.bin', Infinity), size = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))) as Head, n = head.corners, g = new THREE.BufferGeometry()
    let o = 4 + size
    const next = <T extends ArrayLike<number>>(make: new (b: ArrayBuffer, o: number, n: number) => T, count: number, bytes: number) => { const a = new make(b, o, count); o += count * bytes; return a }
    g.setAttribute('position', new THREE.BufferAttribute(next(Float32Array, n * 3, 4), 3)); g.setAttribute('normal', new THREE.BufferAttribute(next(Int8Array, n * 4, 1), 4, true))
    g.setAttribute('uv', new THREE.BufferAttribute(next(Uint16Array, n * 2, 2), 2, true)); g.setAttribute('kind', new THREE.BufferAttribute(next(Uint8Array, n * 4, 1), 4))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(next(Uint8Array, n * 4, 1), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(next(Uint8Array, n * 4, 1), 4, true))
    g.setIndex(new THREE.BufferAttribute(next(Uint16Array, head.index, 2), 1))
    return { geometry: g, head }
  })())
}

type Limb = { arm: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone; digits: THREE.Bone[]; upper: number; lower: number; armTurn: Q; rest: Q; frame: Q }
const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), q1 = new Q(), q2 = new Q(), m1 = new THREE.Matrix4(), BACK = new V(0, 0, -1)
/** Where the sleeves go, behind the eye and out of the picture. */
export const BODY = { R: new V(0.22, -0.24, 0.12), L: new V(-0.22, -0.24, 0.12) }
export class Arms {
  readonly mesh: THREE.SkinnedMesh; readonly paint = cloth()
  readonly limbs: Record<Side, Limb>; private patch = -1
  static async make(look: Look) { return new Arms(await load(), look) }
  private constructor({ geometry, head }: Shape, look: Look) {
    const bones = head.bones.map(b => Object.assign(new THREE.Bone(), { name: b.name })), at = head.bones.map(b => new V(...(b.p as [number, number, number]))), turn = head.bones.map(b => new Q(...(b.q as [number, number, number, number])).normalize())
    const inverse = head.bones.map((_, i) => new THREE.Matrix4().compose(at[i], turn[i], new V(1, 1, 1)).invert()), find = (n: string) => head.bones.findIndex(b => b.name === n)
    this.mesh = new THREE.SkinnedMesh(geometry, this.paint); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.layers.set(1)
    const limb = (s: Side): Limb => {
      const [a, e, h] = [find(`${s}_arm`), find(`${s}_elbow`), find(`${s}_wrist`)], digits = DIGITS.map(d => find(`${s}_${d}`))
      // Nobody draws bones, so nobody has to look through them for something to draw.
      for (const i of [a, e, h]) { this.mesh.add(bones[i]); bones[i].visible = false }
      for (const d of digits) { const up = head.bones[d].up; bones[up].add(bones[d]); bones[d].position.copy(at[d]).sub(at[up]).applyQuaternion(turn[up].clone().invert()) }
      // The hand's own directions: -z along the fingers, y out of its back.
      const along = at[find(`${s}_middle1`)].clone().sub(at[h]).normalize(), across = at[find(`${s}_point1`)].clone().sub(at[find(`${s}_pink1`)]); across.addScaledVector(along, -across.dot(along)).normalize()
      const back = new V().crossVectors(along, across).multiplyScalar(s === 'L' ? -1 : 1), basis = new THREE.Matrix4().makeBasis(new V().crossVectors(along, back), back, along.clone().negate())
      return {
        arm: bones[a], fore: bones[e], hand: bones[h], digits: digits.map(d => bones[d]), upper: at[a].distanceTo(at[e]), lower: at[e].distanceTo(at[h]),
        armTurn: turn[e].clone().invert().multiply(turn[a]), rest: turn[e].clone().invert().multiply(turn[h]), frame: new Q().setFromRotationMatrix(basis).invert().multiply(turn[h]),
      }
    }
    this.limbs = { R: limb('R'), L: limb('L') }
    // The badge lies on the outside of both forearms, its top toward the hand so it reads from the eye.
    const l = this.limbs.L, wrist = at[find('L_wrist')], fore = wrist.clone().sub(at[find('L_elbow')]).normalize(), back = new V(0, 1, 0).applyQuaternion(turn[find('L_wrist')].clone().multiply(l.frame.clone().invert())), out = back.addScaledVector(fore, -back.dot(fore)).normalize().applyAxisAngle(fore, BADGE[1])
    this.paint.own.uBadge.value.makeBasis(new V().crossVectors(fore, out), fore, out).setPosition(wrist.clone().addScaledVector(fore, -BADGE[0])).invert()
    this.mesh.bind(new THREE.Skeleton(bones, inverse), new THREE.Matrix4())
    this.wear(look)
  }
  wear(look: Look) {
    const u = this.paint.own; u.uSleeve.value.set(look.cloth); u.uGlove.value.set(look.gear); u.uStrap.value.set(look.vest); u.uCamo.value = camo(look.camo)
    if (this.patch !== look.patch) { this.patch = look.patch; u.uPatch.value?.dispose(); u.uPatch.value = badge(look.patch) }
  }
  /** How a hand is turned when its fingers point along `f` and its back along `u`. */
  aim(side: Side, f: V, u: V, out: Q) {
    t3.copy(f).normalize().negate(); t1.crossVectors(u, t3).normalize(); t2.crossVectors(t3, t1)
    return out.setFromRotationMatrix(m1.makeBasis(t1, t2, t3)).multiply(this.limbs[side].frame)
  }
  /** The wrist's bend for a hand turned like `turn` on a forearm that comes along `fore`. */
  bent(side: Side, turn: Q, fore: V, out: Q) {
    q1.copy(this.limbs[side].rest).invert().premultiply(turn); t1.copy(BACK).applyQuaternion(q1)
    return out.setFromUnitVectors(t1, fore).multiply(q1).invert().multiply(turn)
  }
  /** Puts a wrist somewhere. `bend` is the wrist against the forearm, which says where the elbow wants to be; the shoulder keeps it honest.
   *  Moves are made for shoulders in front of the eye. Ours are behind it, so what is seen above the elbow goes there, or to `body`. */
  place(side: Side, wrist: V, turn: Q, bend: Q, shoulder: V, body: V = BODY[side]) {
    const l = this.limbs[side]
    l.hand.position.copy(wrist); l.hand.quaternion.copy(turn)
    q1.copy(bend).invert().premultiply(turn)
    const want = t1.copy(BACK).applyQuaternion(q1), elbow = t2.copy(wrist).addScaledVector(want, -l.lower), reach = t3.copy(wrist).sub(shoulder), far = Math.max(reach.length(), Math.abs(l.lower - l.upper) + 0.02)
    if (far < l.upper + l.lower - 0.004) {
      // The elbow lies on a circle around the line from shoulder to wrist: take the point nearest to where it wants to be.
      reach.divideScalar(far)
      const a = (l.upper * l.upper - l.lower * l.lower + far * far) / (2 * far), r = Math.sqrt(Math.max(0, l.upper * l.upper - a * a)), mid = t4.copy(shoulder).addScaledVector(reach, a)
      elbow.sub(mid); elbow.addScaledVector(reach, -elbow.dot(reach)); if (elbow.lengthSq() < 1e-6) elbow.set(0, -1, 0)
      elbow.setLength(r).add(mid)
    } else elbow.copy(reach).normalize().multiplyScalar(-l.lower).add(wrist)
    const way = t3.copy(wrist).sub(elbow).normalize()
    l.fore.quaternion.copy(q2.setFromUnitVectors(want, way)).multiply(q1); l.fore.position.copy(wrist).addScaledVector(way, -l.lower)
    q1.copy(l.fore.quaternion).multiply(l.armTurn); t1.copy(BACK).applyQuaternion(q1); t4.copy(elbow).sub(body)
    // It is as long as it has to be to get there, so a stretched arm never shows where the sleeve ends.
    const long = Math.max(l.upper, t4.length()); t4.normalize(); l.arm.scale.z = long / l.upper
    l.arm.quaternion.copy(q2.setFromUnitVectors(t1, t4)).multiply(q1); l.arm.position.copy(elbow).addScaledVector(t4, -long)
  }
  fingers(side: Side, r: Float32Array, from: number) { this.limbs[side].digits.forEach((b, i) => b.quaternion.fromArray(r, from + i * 4)) }
  dispose() { this.paint.own.uPatch.value?.dispose(); this.mesh.skeleton.dispose(); retire([this.paint]) }
}

/** How far behind the wrist the badge is, and how far round the arm. */
const BADGE = [0.135, 0.35] as const
function badge(n: number) { const t = new THREE.CanvasTexture(emblem(patchId(n), 256)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
export type ArmPaint = ReturnType<typeof cloth>
/** Cloth, leather, armour and lamps in one material. The pictures only hold folds, stitches and wear: every colour comes from the look. */
function cloth() {
  const own = {
    uMap: { value: plain('/arms/arms_map.webp') }, uWeave: { value: texture('/tex/cloth_nor.webp') }, uSleeve: { value: new THREE.Color() }, uGlove: { value: new THREE.Color() }, uStrap: { value: new THREE.Color() },
    uCamo: { value: camo(0) }, uPatch: { value: null as THREE.Texture | null }, uBadge: { value: new THREE.Matrix4() }, uTeam: { value: new THREE.Color(0.16, 0.9, 2.6) }, uWet: { value: 0 }, uScreen: { value: null as THREE.Texture | null }, uHole: hole,
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, normalMap: plain('/arms/arms_nor.webp'), normalScale: new THREE.Vector2(1.5, 1.5) })
  lit(m, false, {
    key: 'arms', uniforms: own,
    vertex: [['#include <common>', '#include <common>\nattribute vec4 kind; varying vec4 vKind; varying vec3 vRest;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvKind = kind; vRest = position;']],
    fragment: [
      ['#include <common>', /* glsl */ `#include <common>
        varying vec4 vKind; varying vec3 vRest; uniform sampler2D uMap, uWeave, uScreen, uCamo, uPatch; uniform vec3 uSleeve, uGlove, uStrap, uTeam; uniform float uWet; uniform mat4 uBadge; uniform vec4 uHole;
        ${CAMO}
        float h31( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
        float n31( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
        bool is( float k ) { return abs( vKind.x - k ) < 0.5; }`],
      ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
        ${THROUGH}
        vec3 print = texture2D( uMap, vNormalMapUv ).rgb, tones = texture2D( uCamo, vNormalMapUv * vec2( 1.57, 2.16 ) ).rgb, shown = texture2D( uScreen, 1.0 - vNormalMapUv ).rgb;
        // A badge stitched onto the forearm, the same on both sides.
        vec3 b = ( uBadge * vec4( abs( vRest.x ), vRest.yz, 1.0 ) ).xyz; vec2 q = vec2( vRest.x < 0.0 ? - b.x : b.x, b.y ) / 0.056 + 0.5; vec4 patch_ = texture2D( uPatch, clamp( q, 0.0, 1.0 ) );
        float tone = print.r * 2.2, rough = print.g, shade = print.b, metal = 0.0, weave = 0.0; vec3 lamp = vec3( 0.0 );
        if ( is( 0.0 ) ) {
          diffuseColor.rgb = camouflage( uSleeve, tones ) * mix( 1.0, tone, 0.9 ); weave = 1.0; rough = 0.86;
          if ( b.z > 0.0 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) { float thread = 0.82 + 0.18 * sin( ( q.x + q.y ) * 260.0 ); diffuseColor.rgb = mix( diffuseColor.rgb, patch_.rgb * thread * mix( 1.0, tone, 0.5 ), smoothstep( 0.4, 0.6, patch_.a ) ); rough = mix( rough, 0.7, patch_.a ); }
        }
        else if ( is( 1.0 ) ) { diffuseColor.rgb = uGlove * mix( 1.0, tone, 0.8 ); weave = 0.45; rough = mix( rough, 0.78, 0.5 ); }
        else if ( is( 2.0 ) ) { diffuseColor.rgb = uGlove * 0.5 * tone + 0.006; rough = rough * 0.9; }
        else { shade = 1.0;
          if ( is( 3.0 ) ) {
            // Hard armour: fine grain, edges rubbed bright, and on the knuckles a hair of light in the side's colour.
            float up = vKind.y / 255.0, rub = smoothstep( 0.36, 0.1, up ) * smoothstep( 0.38, 0.62, n31( vRest * 260.0 ) ), line = vKind.z * smoothstep( 0.03, 0.0, abs( up - 0.42 ) - 0.05 );
            diffuseColor.rgb = mix( mix( vec3( 0.02, 0.022, 0.025 ), uGlove, 0.12 ), vec3( 0.2 ), rub * 0.6 ); rough = 0.36 + n31( vRest * 900.0 ) * 0.16; metal = rub * 0.5; lamp = uTeam * line * 0.55;
          }
          if ( is( 4.0 ) ) { diffuseColor.rgb = vec3( 0.42 ); rough = 0.3; metal = 1.0; }
          if ( is( 5.0 ) ) { diffuseColor.rgb = uStrap * 0.7; rough = 0.8; weave = 1.0; }
          if ( is( 6.0 ) ) { diffuseColor.rgb = vec3( 0.008 ); rough = 0.12; lamp = shown * 1.7; }
        }
        shade = mix( 1.0, shade, 0.9 ); diffuseColor.rgb *= mix( 0.55, 1.0, shade );`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rough - uWet * 0.35, 0.05, 1.0 );'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = metal;'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        if ( vKind.x < 2.5 ) {
          vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
          mapN.xy += ( texture2D( uWeave, vNormalMapUv * vec2( 17.0, 23.0 ) ).xy - 0.5 ) * weave * 1.5;
          normal = normalize( tbn * mapN );
        }`],
      ['#include <emissivemap_fragment>', /* glsl */ `
        float rim = 1.0 - max( dot( normalize( vViewPosition ), normal ), 0.0 );
        totalEmissiveRadiance += lamp + diffuseColor.rgb * ( 0.1 + 0.35 * rim * rim * rim ) * shade;`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= shade; reflectedLight.indirectSpecular *= shade;'],
    ],
  })
  return Object.assign(m, { own })
}
const plain = (path: string) => texture(path, false, false, { flip: false })
