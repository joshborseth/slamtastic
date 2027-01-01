/** A soldier: one mesh of everything they wear, moved by the rig, and a gun. */
import * as THREE from 'three'
import { camoOf, type Look } from '../../shared/look.ts'
import type { Team } from '../../shared/modes.ts'
import { isCat } from './benny.ts'
import { gun3D, knife3D, type Gun3D } from './guns.ts'
import { fitKit } from './kit3d.ts'
import { legsAhead } from './hands/shins.ts'
import { FOE, FRIEND } from './sides.ts'
import { sight } from './angle.ts'
import { Badge } from './soldier/badge.ts'
import { Fall, type Blow, type Cast, type Cause } from './soldier/fall.ts'
import { camo, HITS, paint } from './soldier/paint.ts'
import { armpits, COUNT, I, ready, rest, Rig, still } from './soldier/rig.ts'
import { guard } from './soldier/guard.ts'
import { Strap } from './soldier/strap.ts'
import { Fist } from './soldier/held.ts'
import { dressed, gather } from './soldier/wardrobe.ts'
import { spread } from './spread.ts'
import { threw } from './sun.ts'
export { still, type Doing } from './soldier/rig.ts'
export type { Cast, Cause } from './soldier/fall.ts'

const V = THREE.Vector3, AHEAD = new V(0, 0, -1)
/** From the left wrist to the middle of the fist. */
const PALM = new V().subVectors(rest[I.middleL1], rest[I.handL]).multiplyScalar(0.75).add(new V(0.045, -0.045, 0))
/** Up to which distance each of the lists of triangles is drawn. A sight brings them nearer. */
const NEAR = [8, 22], BIG = new Set(['mag', 'slide', 'pump', 'kit'])
const unseen = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), bodyUnseen = unseen(), gunUnseen = unseen()
// Bodies bend, so they need their own shadow material: one shared with stiff things would be rebuilt every frame.
const bodyDepth = new THREE.MeshDepthMaterial()

/** Turns the rig's joints into what the card wants, broad or slim. */
class Frame extends THREE.Skeleton {
  build = 0
  /** Nothing has moved since the last time: whoever lies dead does not go to the card again. */
  same = false
  constructor(private rig: Rig) { super(Array.from({ length: COUNT }, () => new THREE.Bone())) }
  override update() {
    if (this.same) return
    const o = this.boneMatrices as Float32Array, { pos, rot } = this.rig
    armpits(pos, rot)
    for (let i = 0; i < COUNT; i++) {
      const { x, y, z, w } = rot[i], p = pos[i], r = rest[i], a = AXES[i], e = i * 16
      o[e] = 1 - 2 * (y * y + z * z); o[e + 1] = 2 * (x * y + z * w); o[e + 2] = 2 * (x * z - y * w); o[e + 4] = 2 * (x * y - z * w); o[e + 5] = 1 - 2 * (x * x + z * z); o[e + 6] = 2 * (y * z + x * w); o[e + 8] = 2 * (x * z + y * w); o[e + 9] = 2 * (y * z - x * w); o[e + 10] = 1 - 2 * (x * x + y * y)
      if (a && this.build) {
        // Wider across the bone, as long as before.
        const k = this.build * a.k
        for (let j = e; j < e + 3; j++) { const c0 = o[j], c1 = o[4 + j], c2 = o[8 + j], along = c0 * a.v.x + c1 * a.v.y + c2 * a.v.z; o[j] = c0 + k * (c0 - along * a.v.x); o[4 + j] = c1 + k * (c1 - along * a.v.y); o[8 + j] = c2 + k * (c2 - along * a.v.z) }
      }
      o[e + 12] = p.x - o[e] * r.x - o[e + 4] * r.y - o[e + 8] * r.z; o[e + 13] = p.y - o[e + 1] * r.x - o[e + 5] * r.y - o[e + 9] * r.z; o[e + 14] = p.z - o[e + 2] * r.x - o[e + 6] * r.y - o[e + 10] * r.z; o[e + 15] = 1
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true
  }
}
const AXES: ({ v: THREE.Vector3; k: number } | null)[] = Array.from({ length: COUNT }, () => null)
for (const [b, to, k] of [['hips', 'waist', 0.05], ['waist', 'ribs', 0.06], ['ribs', 'chest', 0.06], ['chest', 'neck', 0.05], ['armR', 'foreR', 0.09], ['armL', 'foreL', 0.09], ['foreR', 'handR', 0.07], ['foreL', 'handL', 0.07], ['legR', 'shinR', 0.06], ['legL', 'shinL', 0.06], ['shinR', 'footR', 0.04], ['shinL', 'footL', 0.04]] as const) AXES[I[b]] = { v: new V().subVectors(rest[I[to]], rest[I[b]]).normalize(), k }

/** Everything that has to be there before the first soldier can be drawn as they are. */
export const soldiersReady = Promise.all([ready, camo])

export class Soldier {
  readonly root = new THREE.Group()
  readonly rig = new Rig()
  readonly doing = still()
  readonly paint = paint()
  gun: Gun3D | null = null; kit = 0
  look: Look
  private frame = new Frame(this.rig); private mesh: THREE.SkinnedMesh; private ranges: [number, number][] = []; private step = 0; private wish = ''
  private badge = new Badge(); private hold = new THREE.Group(); private strap: Strap | null = null; private fist: Fist | null = null; private knife: { root: THREE.Group; skin: THREE.Material } | null | undefined; private asked = 0; private reached = 0; private asks = ''; private armed = Promise.resolve(); private fall: Fall | null = null; /** The last hit, for as long as a picture. */ private blow: Blow | null = null; private hits = 0; private small: THREE.Object3D[] = []; private at = new V(); private ours = true; private side = -1; private plays?: Team; private gone = false
  /** `ghost` is the player's own soldier: seen only as a shadow. `close` is one to be looked at: never drawn rougher than they are. */
  constructor(look: Look, readonly ghost = false, readonly close = false) {
    this.look = look
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), ghost ? bodyUnseen : this.paint)
    const m = this.mesh; m.bindMode = THREE.DetachedBindMode; m.bind(this.frame, new THREE.Matrix4()); m.customDepthMaterial = bodyDepth; m.castShadow = true; m.receiveShadow = !ghost; m.visible = false; m.boundingSphere = new THREE.Sphere(new V(0, 0.6, 0), 2.1)
    // Shadows make do with fewer triangles than the eye.
    m.onBeforeShadow = () => { threw(m.boundingSphere!, m.matrixWorld); if (this.ranges.length) m.geometry.setDrawRange(...this.ranges[Math.min(2, this.step + 1)]) }
    m.onAfterShadow = () => { if (this.ranges.length) m.geometry.setDrawRange(...this.ranges[this.step]) }
    this.paint.own.uBadge.value = this.badge.texture
    this.root.add(m, this.hold)
    this.ready = this.wear(look)
  }
  /** Done when they are drawn as they are, pictures and all. */
  ready: Promise<void>
  wear(look: Look) {
    const key = JSON.stringify(look)
    if (key !== this.wish) { this.wish = key; this.look = look; this.paint.wear(look, this.side); this.badge.draw(look, this.ours, this.plays); this.frame.build = look.build * 1.3 - 0.2; this.ready = this.dress(look, ++this.asked) }
    return this.ready
  }
  private async dress(look: Look, turn: number) {
    const here = this.ghost ? soldiersReady : Promise.all([gather(look), soldiersReady])
    // Whoever has nothing on yet is shown in plain colours while the pictures come in.
    const bare = !this.ranges.length
    if (bare) { await ready; if (turn !== this.asked) return; await this.put(look, turn) }
    await here
    if (turn !== this.asked) return
    if (!bare) await this.put(look, turn)
    this.paint.own.uBare.value = 0
  }
  /** What is drawn of them close by, for whoever sees their own legs. */
  get worn() { return { shape: this.mesh.geometry, range: this.ranges[0], paint: this.paint } }
  private async put(look: Look, turn: number) {
    const { shape, ranges, skin, tone } = await dressed(look)
    // Films look out of everybody's eyes, and some of them slide.
    if (spread.gentle) await spread.run(legsAhead({ shape, range: ranges[0], paint: this.paint }))
    if (turn !== this.asked) { shape.dispose(); return }
    this.mesh.geometry.dispose(); this.mesh.geometry = shape; this.mesh.visible = true; this.ranges = ranges
    this.paint.own.uSkin.value.setRGB(skin[0], skin[1], skin[2]); this.paint.own.uTone.value.setRGB(tone[0], tone[1], tone[2]); shape.setDrawRange(...ranges[this.step])
  }
  /** Takes this gun in hand once it is here, with these parts on it. */
  arm(id: number, look = this.look, kit = 0) {
    const key = `${id}:${kit}:${look.gun}:${camoOf(id, look)}`
    if (key !== this.asks) { this.asks = key; this.armed = this.take(id, look, kit).catch(e => { this.asks = ''; console.error(e) }) }
    return this.armed
  }
  private async take(id: number, look: Look, kit: number) {
    const turn = ++this.reached, g = await gun3D(id, look); await fitKit(g, kit)
    if (turn !== this.reached) { g.dispose(); return }
    if (this.ghost) g.root.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = gunUnseen })
    // Small parts throw no shadow, and from afar they are left out.
    this.small = []; g.root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.name !== 'body') { o.castShadow = false; if (!BIG.has(o.name)) this.small.push(o) } })
    for (const o of this.small) o.visible = o.name !== 'shell' && this.step === 0
    this.hold.clear(); this.hold.add(g.root); this.gun?.dispose()
    this.gun = g; this.kit = kit; this.rig.butt = new THREE.Box3().setFromObject(g.parts.body).max.z; this.rig.guard = guard(g)
  }
  set team(c: THREE.Color) { this.light(c, c.b > c.r) }
  private light(c: THREE.Color, ours: boolean) { this.paint.own.uTeam.value = c; this.ours = ours; this.badge.draw(this.look, ours, this.plays) }
  /** Puts them in the colours of a side for a match, as the player has them now: 0 ours, 1 theirs. `team` is who they play for. */
  join(side: number, team?: Team) { this.plays = team; this.light(side ? FOE : FRIEND, !side); this.side = side; this.paint.wear(this.look, side) }
  get dead() { return !!this.fall }
  /** A shot or a blade got them: `at` in the world, `way` where it was going. The body flinches and the cloth takes the blood. */
  hit(at: THREE.Vector3, way: THREE.Vector3, force = 1) {
    this.root.updateMatrixWorld(); const p = this.root.worldToLocal(at.clone())
    if (!this.fall) this.blow = { at: at.clone(), way: way.clone(), push: 0, cause: p.y > this.doing.h - 0.36 ? 'head' : 'shot' }
    if (!this.fall) this.rig.flinch(p, way.clone().applyQuaternion(this.root.quaternion.clone().invert()).normalize(), force)
    const g = this.mesh.geometry.attributes.position; if (!g) return
    // Which spot of the cloth that is: the nearest corner of the body as it stands now. One in seven is looked at, which leaves some two centimetres between them: a shotgun asks eight times at once.
    this.frame.update()
    const bones = this.mesh.geometry.attributes.skinIndex.array, spots = g.array, m = this.frame.boneMatrices as Float32Array
    let best = 9, which = -1
    for (let i = 0; i < g.count; i += 7) {
      const o = bones[i * 4] * 16, x = spots[i * 3], y = spots[i * 3 + 1], z = spots[i * 3 + 2], dx = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12] - p.x, dy = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13] - p.y, dz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14] - p.z, d = dx * dx + dy * dy + dz * dz
      if (d < best) { best = d; which = i }
    }
    if (which >= 0) this.paint.own.uHits.value[this.hits++ % HITS].set(g.getX(which), g.getY(which), g.getZ(which), 0.05 + 0.03 * force + Math.random() * 0.02)
  }
  /** Lets go of the strings. `push` is where and how hard it sends the body as a whole. The hit that did it, if there was one just now, knows better where it struck, unless something blew up. */
  die(push: THREE.Vector3, speed: THREE.Vector3, cast: Cast, cause: Cause = this.blow?.cause ?? 'shot') {
    this.root.updateMatrixWorld(); const hard = push.length(), b = cause === 'blast' ? null : this.blow, high = this.doing.h
    this.fall = new Fall(this.rig, this.root, speed, cast, b ? { ...b, push: hard, cause } : { at: this.root.position.clone().setY(this.root.position.y + high * 0.7), way: push.clone().multiplyScalar(1 / (hard || 1)), push: hard, cause }); this.blow = null
  }
  rise() { this.fall = null; this.paint.own.uWet.value = 0; for (const h of this.paint.own.uHits.value) h.w = 0; this.root.rotation.x = this.root.rotation.z = 0; this.rig.reset() }
  update(dt: number, eye: THREE.Vector3) {
    const { rig, doing, gun } = this
    // The lights on their gear go out with them.
    const down = this.fall?.time ?? 0; this.paint.own.uLive.value = down ? Math.max(0, 1 - down / 1.1) * (Math.sin(down * 47) > -0.3 ? 1 : 0.25) : 1
    this.blow = null
    this.frame.same = !!this.fall?.laid
    if (this.fall) { this.fall.step(dt); this.fall.pose(rig, this.root) }
    else {
      const at = this.root.position; if (this.at.distanceToSquared(at) > 4) rig.reset()
      this.at.copy(at); rig.home.copy(at); rig.yaw = this.root.rotation.y; rig.update(dt, doing, gun)
    }
    this.hold.position.copy(rig.gunAt); this.hold.quaternion.copy(rig.gunRot)
    // Whoever has nobody to carry him any more stops shouting.
    if (isCat(gun)) { const { mood } = gun.cat, d = doing, still = !!this.fall; if (d.shot < mood.shot) mood.big = mood.charge > 0.95; Object.assign(mood, { shot: still ? 9 : d.shot, charge: still || d.shot < 0.1 ? 0 : d.ads, swipe: still ? -1 : d.melee, wash: still ? -1 : d.reload, speed: Math.hypot(d.forward, d.side), /* In the menus he looks at whoever looks at him. */ ahead: d.calm ? -1.25 : 0 }); gun.cat.update(dt) }
    if (gun?.parts.mag && !this.fall) { const r = doing.reload, k = (a: number, b: number) => Math.min(1, Math.max(0, (r - a) / (b - a))); gun.set('mag', r < 0 ? 0 : r < 0.4 ? k(0.16, 0.26) : 1 - k(0.66, 0.74)); gun.parts.mag.visible = r < 0.27 || r > 0.62 }
    const cuts = !this.fall && !this.ghost && doing.melee >= 0 && doing.melee < 0.8 && !isCat(gun)
    if (cuts && this.knife === undefined) { this.knife = null; void knife3D(this.look).then(k => { if (this.gone) { k.skin.dispose(); return } this.knife = k; this.root.add(k.root) }, () => {}) }
    if (this.knife) { const k = this.knife; k.root.visible = cuts; if (cuts) { k.root.quaternion.setFromUnitVectors(AHEAD, rig.blade); k.root.position.copy(PALM).applyQuaternion(rig.rot[I.handL]).add(rig.pos[I.handL]) } }
    const thing = this.fall || this.ghost ? null : rig.thing
    if (thing && !this.fist) this.root.add((this.fist = new Fist()).root)
    if (this.fist) { this.fist.show(thing); if (thing) rig.fist(thing === 'cutter' ? 'R' : 'L', thing === 'set' ? 0.03 : 0.036, this.fist.root.position, this.fist.root.quaternion) }
    const slung = !this.fall && !!gun && rig.slung > 0.3
    if (slung && !this.strap) this.root.add((this.strap = new Strap()).mesh)
    if (this.strap) { this.strap.mesh.visible = slung; if (slung) { const tie = (z: number) => new V(0, 0, z).applyQuaternion(rig.gunRot).add(rig.gunAt); this.strap.lay(rig, tie(rig.butt - 0.02), tie(gun.at.fore.z - 0.03)) } }
    const d = this.close ? 0 : eye.distanceTo(this.root.position) / sight.zoom, step = d < NEAR[0] ? 0 : d < NEAR[1] ? 1 : 2
    if (step !== this.step && this.ranges.length) { this.step = step; this.mesh.geometry.setDrawRange(...this.ranges[step]); for (const o of this.small) o.visible = o.name !== 'shell' && step === 0 }
  }
  private spot(bone: number, p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).sub(rest[bone]).applyQuaternion(this.rig.rot[bone]).add(this.rig.pos[bone]).applyMatrix4(this.root.matrixWorld) }
  chest(out: THREE.Vector3) { return out.copy(this.rig.pos[I.chest]).applyMatrix4(this.root.matrixWorld) }
  hand(out: THREE.Vector3) { return this.spot(I.handR, new V().copy(rest[I.middleR1]).lerp(rest[I.handR], 0.3).add(new V(-0.05, -0.05, 0)), out) }
  private onGun(p: THREE.Vector3) { return p.applyQuaternion(this.rig.gunRot).add(this.rig.gunAt).applyMatrix4(this.root.matrixWorld) }
  muzzle(out: THREE.Vector3) { return this.onGun(out.copy(this.gun?.at.muzzle ?? out.set(0, 0.05, -0.6))) }
  /** Where the laser leaves the gun, if there is one. */
  beam(out: THREE.Vector3) { return this.gun?.beam ? this.onGun(out.copy(this.gun.beam)) : null }
  /** The front glass of a scope. */
  glass(out: THREE.Vector3) { if (this.gun?.front) return this.onGun(out.copy(this.gun.front)); out.copy(this.gun?.at.eye ?? out.set(0, 0.11, 0)); out.z -= 0.32; return this.onGun(out) }
  headTop(out: THREE.Vector3) { return out.copy(this.rig.pos[I.head]).applyMatrix4(this.root.matrixWorld) }
  dispose() { this.gone = true; this.asked++; this.reached++; this.strap?.dispose(); this.fist?.dispose(); this.gun?.dispose(); this.knife?.skin.dispose(); this.mesh.geometry.dispose(); this.paint.dispose(); this.badge.texture.dispose(); this.frame.dispose(); this.root.removeFromParent() }
}
