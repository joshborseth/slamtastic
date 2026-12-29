/** What the player sees of themselves: two arms and whatever they hold. Every picture follows from the state it is given, so replays can jump about in time. */
import * as THREE from 'three'
import { camoOf, type Look, type Paint } from '../../shared/look.ts'
import { free, retire } from './free.ts'
import { gun3D, type Gun3D } from './guns.ts'
import { hole } from './gunskin.ts'
import { fitKit } from './kit3d.ts'
import { equipment, type Equipment } from './things/equipment.ts'
import { Arms, BODY, type Side } from './hands/arms.ts'
import { Blade } from './hands/blade.ts'
import { Perch } from './hands/perch.ts'
import { isCat } from './benny.ts'
import { holdOf, PATHS, SHELL, TURN, type Cut, type Hold } from './hands/holds.ts'
import { Inspect } from './hands/inspect.ts'
import { device } from './hands/kit.ts'
import { AT, foot, moveSets, row, type Move, type MoveSet, type SetName, type Spot } from './hands/moves.ts'
import { cupOf, due, laidOut, Play, turns, type Laid } from './hands/play.ts'
import { climbing, poses, pumping, Reach, type Poses } from './hands/places.ts'
import { ITEMS, using, type Item } from './hands/items.ts'
import { Shins, type Worn } from './hands/shins.ts'
import type { Pose } from './hands/gait.ts'
import { hump } from './hands/springs.ts'
import { Sway } from './hands/sway.ts'
import { clamp, mix, ramp } from '../sums.ts'
import { Watch, type Readout } from './hands/watch.ts'

const V = THREE.Vector3, Q = THREE.Quaternion
type V = THREE.Vector3; type Q = THREE.Quaternion
/** Everything that is -1 is not happening; else it runs from 0 to 1. */
export type HandsState = {
  gun: number; kit?: number; ads: number; /** As the rules have it: 1 is a run. */ sprint: number; /** How much we are at full tilt, or on the way there. */ flat?: number; speed: number; ground: boolean; slide: boolean; carry: boolean; work: number
  reload: number; empty: boolean; melee: number; nade: number; swap: number; shot: number; turnX: number; turnY: number; low: number; up: number
  /** Speed to the right and ahead, how deep in water (0 to 1), how far through pulling up onto a ledge. */
  side?: number; ahead?: number; wet?: number; mantle?: number
  /** What `nade` and `cook` are about, and for how many seconds it has been held ready to be thrown. */
  item?: Item; cook?: number
  /** How dazed we are, and how much of all the swinging the player wants to see. */
  stun?: number; bob?: number
  /** Where the body is in its stride, in radians: a foot comes down at every whole half turn. Without it the gun counts for itself. */
  beat?: number
  /** The work at hand is cutting the bomb, not arming it. */
  cut?: boolean
  /** What the computer on the wrist shows, and whose side lights it (0 blue, 1 red). */
  readout?: Readout; team?: number
}
/** A gun and what is on it. */
export type Piece = readonly [id: number, kit: number]
const SIDES = [new THREE.Color(0.16, 0.9, 2.6), new THREE.Color(3, 0.35, 0.2)]
/** `pivot` is where the source's middle lies on our gun, for what goes along with the left hand. A loose shell goes with the hand all the way, so it has a second one. */
type Held = { gun: Gun3D; hold: Hold; laid: Record<string, Laid>; pivot: Record<string, readonly [V, V]>; carried: { part: THREE.Object3D; rest: THREE.Matrix4 }[] }
const BEHIND = new V(0, -0.05, 0.09), SPOTS = ['grip', 'fore', 'well', 'bolt', 'knob'] as const
const p1 = new V(), p2 = new V(), p3 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q()

/** The hands' own lens, from the hip and on the sights. */
export const LENS = [54, 36] as const
const HALF = Math.PI / 360
/** Hands are drawn through that lens. Takes a place in front of the eye to where it seems to be in the world. */
export function seems(p: V, camera: THREE.PerspectiveCamera, near: THREE.PerspectiveCamera) { const k = Math.tan(camera.fov * HALF) / Math.tan(near.fov * HALF); p.x *= k; p.y *= k; return p.applyQuaternion(camera.quaternion).add(camera.position) }
export class Hands {
  readonly root = new THREE.Group()
  readonly ball = new THREE.Group()
  /** Equipment on its way out of the left hand. */
  private readonly things = new THREE.Group(); private readonly items = new Map<Item, Equipment>()
  /** The gun's own place in front of the eye. */
  readonly hold = new THREE.Group()
  readonly sway = new Sway()
  private shins = new Shins()
  arms: Arms | null = null
  private held: Held | null = null; private guns = new Map<string, Held>(); private wanted = new Set<string>(); private from: Held | null = null
  private play = new Play(); private poses: Poses | null = null; private perch = new Perch(); private blade: Blade | null = null; private watch = new Watch(); private box = device(); private reach = { R: new Reach('R'), L: new Reach('L') }; private l = { carry: 0, work: 0, cook: 0 }; private tap = { n: -1, from: new V(), to: new V() }; cuts = 0; private lastMelee = -1; private vein = new V(); private side = -1
  readonly over = new Inspect(); private idle = false
  private time = 0; private shells = 0; private lastReload = -1; private lastSwap = -1; private low = 0; private began = 1; private since = 0; private fresh = 9; private rise = 0; private glide = 0.18; private rack = 9; private playing: SetName = 'carbine'; private gone = false

  constructor(private look: Look) {
    this.ball.scale.setScalar(0.74); this.root.add(this.hold, this.ball, this.things, this.box.root); this.ball.visible = this.things.visible = false
    for (const item of Object.keys(ITEMS) as Item[]) { const o = equipment(item, 1); o.visible = false; this.items.set(item, o); this.things.add(o) }
    void Arms.make(look).then(a => { if (this.gone) { a.dispose(); return } this.arms = a; a.paint.own.uScreen.value = this.watch.texture; a.wear(this.look); this.root.add(a.mesh) })
  }
  get gun() { return this.held?.gun ?? null }
  async wear(look: Look) { this.look = look; this.arms?.wear(look); await this.blade?.wear(look) }
  /** The legs one sees in a slide. */
  legs(worn: Worn) { this.shins.wear(worn); if (!this.shins.mesh.parent) this.root.add(this.shins.mesh) }
  /** Loads the guns this player will carry, so changing hands never waits, and lets go of those from before. */
  async carry(guns: readonly Piece[], look: Look & Paint) {
    const wanted = (this.wanted = new Set(guns.map(g => keyOf(g, look)))), sets = await moveSets()
    if (this.gone) return
    this.poses ??= poses(sets)
    if (!this.blade) { this.blade = new Blade(sets.knife); this.root.add(this.blade.root, this.blade.trail.mesh) }
    void this.blade.wear(look)
    await Promise.all(guns.map(async g => {
      const key = keyOf(g, look); if (this.guns.has(key)) return
      const gun = await gun3D(g[0], look, 1); await fitKit(gun, g[1], 1)
      if (this.gone || this.wanted !== wanted || this.guns.has(key)) gun.dispose(); else this.guns.set(key, take(gun, g[1], sets))
    }))
    if (!this.gone && this.wanted === wanted) this.tidy()
  }
  private tidy() { for (const [key, h] of this.guns) if (!this.wanted.has(key) && h !== this.held && h !== this.from) { h.gun.dispose(); this.guns.delete(key) } }

  /** Nobody looks at these hands again. */
  dispose() {
    this.gone = true; hole.value.w = 0
    for (const h of this.guns.values()) h.gun.dispose()
    // What is still on its way finds that nobody wants it any more.
    this.guns.clear(); this.wanted = new Set(); this.arms?.dispose(); this.blade?.dispose(); this.watch.dispose(); this.box.dispose(); this.shins.dispose()
    const mats: THREE.Material[] = []
    this.ball.traverse(c => { const m = (c as THREE.Mesh).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])) })
    for (const o of this.items.values()) o.dispose()
    free(this.ball, this.things, this.box.root); retire(mats)
  }

  /** `gun` is what the rules know of it. */
  fired(aimed: number, gun: Float32Array) { if (this.held) this.sway.fired(this.held.hold, aimed, gun) }
  landed(hard: number) { this.sway.landed(hard) }
  hop() { this.sway.hop() }
  /** A slide begins, or is broken off. */
  slid(bob: number) { this.sway.slid(bob) }
  cancelled(bob: number) { this.sway.cancelled(bob) }
  /** We were hit from one side, -1 left to 1 right. */
  struck(side: number, k: number) { this.sway.struck(side, k) }
  /** Looks the gun over. Asked again meanwhile, the knife comes out. Anything else that happens ends it. Says which of them it is, if there is time for it. */
  inspect() { if (this.idle) this.over.start(); return this.idle ? this.over.what : null }
  /** Back in play: the gun comes up, and at the start of a round it is made ready with a flourish, unless there is something to do. */
  begin(flourish = true) { this.rise = 1; if (flourish) this.perch.taken(); this.fresh = flourish ? 0 : 9; this.play.cut() }

  update(dt: number, s: HandsState, look: Look & Paint, camera: THREE.Camera) {
    this.root.position.copy(camera.position); this.root.quaternion.copy(camera.quaternion); this.time += dt
    // The old gun goes down before the new one comes up.
    const want = this.guns.get(keyOf([s.gun, s.kit ?? 0], look))
    // Asked again meanwhile, whichever is out turns around where it is.
    if (s.swap >= 0 && (this.lastSwap < 0 || s.swap < this.lastSwap - 0.05)) { this.began = this.low; this.since = s.swap }
    this.lastSwap = s.swap
    if (want && want !== this.held) {
      if (this.held && s.swap >= 0 && s.swap < SWAP) this.from = this.held
      else { this.hold.clear(); this.hold.add(want.gun.root); if (this.from) { this.began = 1; this.since = s.swap } this.held = want; this.from = null; this.play.cut(); this.tidy(); this.perch.taken() }
    } else this.from = null
    const h = this.held, arms = this.arms
    if (!h) return
    const { gun, hold } = h, set = h.laid[hold.set].set, { sway, play } = this, cooks = (s.cook ?? -1) >= 0, busy = s.reload >= 0 || s.nade >= 0 || s.melee >= 0 || cooks ? 0.85 : 0

    // What the hands play.
    if (s.reload >= 0 && s.reload < this.lastReload - 0.3 || this.lastReload < 0) this.shells++
    // A reload cut short by a shot or by aiming: the hand is back on the gun at once.
    if (s.reload < 0 && this.lastReload >= 0) this.glide = this.lastReload < 0.95 ? 0.1 : 0.18
    this.lastReload = s.reload; this.fresh += dt; this.rise = Math.max(0, this.rise - dt / 0.2)
    const idle = set.moves.idle, act = (cuts: readonly Cut[], t: number, key: string, over?: number) => { const [m, f] = due(cuts, t), name = setOf(m, hold); this.playing = name; play.show(dt, h.laid[name], key + m, m.slice(m.indexOf('/') + 1), f, over) }, still = s.ads < 0.05 && s.sprint < 0.1 && s.melee < 0 && s.nade < 0 && !cooks && s.shot > 0.3 && s.reload < 0
    // A shotgun that was shot dry is pumped once its shells are in.
    if (hold.set !== 'shotgun' || s.shot < 0.3 || s.swap >= 0) this.rack = 9; else if (s.reload >= 0) { if (s.empty) this.rack = 0 } else if (this.rack < 9) this.rack += dt / 0.6
    const cycle = hold.acts.cycle, turn = cycle ? Math.min((s.shot - 0.09) / (hold.set === 'sniper' ? 0.98 : 0.58), s.reload < 0 ? this.rack : 9) : 9
    if (!still || this.fresh > 1.25) this.fresh = 9
    const { over } = this; this.idle = still && !s.carry && s.work <= 0 && s.swap < 0 && !s.slide && !((s.mantle ?? -1) >= 0); if (!this.idle) over.stop(); over.step(dt, gun.id); const seen = over.pose(gun.id), pull = over.pull
    const working = turn >= 0 && turn < 1; sway.step(dt, s, hold, gun.at.eye, busy, seen ?? (s.reload >= 0 && s.reload < 0.86 ? hold.show : working && turn < 0.8 ? hold.turned ?? null : this.fresh > 0.2 && this.fresh < 1.05 ? hold.racked ?? null : null))
    const doing = s.reload >= 0 || working || this.fresh < 9 || pull >= 0
    if (s.reload >= 0) act(s.empty ? hold.acts.empty : hold.acts.reload, s.reload, `reload${this.shells}`, 0.13)
    else if (working) act(cycle!, turn, 'cycle', 0.1)
    else if (pull >= 0) act(hold.acts.check, pull, 'check', 0.16)
    else if (this.fresh < 9) act(hold.acts.raise, this.fresh / 1.25, 'raise')
    else { const n = (idle.n - 1) * 2, f = (this.time * 14) % n; act([[0, 'idle', 0], [1, 'idle', idle.n - 1]], (f < idle.n - 1 ? f : n - f) / (idle.n - 1), 'idle', this.glide) }
    const r = play.now, calm = 1 - sway.aim * (doing ? 0.91 : 1)

    // Places away from the gun.
    const l = this.l, to = (k: keyof typeof l, v: number, rate: number) => (l[k] += (v - l[k]) * (1 - Math.exp(-dt * rate))), { R, L } = this.reach; R.rest(); L.rest()
    to('carry', s.carry ? 1 : 0, 15); to('work', s.work > 0 ? 1 : 0, 11); to('cook', cooks ? 1 : 0, 24)
    // Benny does his own scratching.
    const cat = isCat(gun) ? gun.cat : null, cutting = s.melee >= 0 && !cat ? hump(s.melee, 0, 0.05, 0.52, 0.84) : 0, item = s.item ?? 'frag', stim = item === 'stim' && s.nade >= 0 ? hump(s.nade, 0, 0.26, 0.76, 1) : 0, throws = Math.max(l.cook, s.nade >= 0 ? hump(s.nade, -l.cook, 0.14, item === 'stim' ? 0.84 : 0.55, item === 'stim' ? 1 : 0.9) : 0), climbs = (s.mantle ?? -1) >= 0 ? hump(s.mantle!, 0, 0.18, 0.7, 1) : 0, knife = over.knife, one = Math.max(cutting, throws, climbs, knife), gone = Math.max(l.carry, l.work)
    if (over.free > 0) L.go(over.free, -0.2, -0.34, -0.3, [0.3, 0.2, -1], [-0.6, 0.8, 0], [0.2, 0.7, -0.8], 'open')
    const inHand = throws > 0.01 && using(L, item, s.nade, l.cook, s.cook ?? 0, this.vein)
    if (climbs > 0) climbing(L, s.mantle!)
    // At full tilt one hand carries the gun and the other runs along.
    const high = sway.gait.run * sway.gait.high * (1 - Math.max(one, gone)); if (high > 0.01) pumping(L, high, s.beat ?? this.time * 13, (s.bob ?? 1) * clamp(s.speed / 7))
    if (l.carry > 0.01) this.cradle(R, L)
    if (l.work > 0.01) this.toil(R, L, s)
    this.box.root.visible = l.work > 0.05; this.ball.visible = l.carry > 0.05
    this.things.visible = inHand; for (const [name, o] of this.items) o.visible = name === item

    // The gun.
    this.low = s.swap < 0 ? 0 : this.from ? mix(this.began, 1, clamp((s.swap - this.since) / (SWAP - this.since)) ** 2) : this.began * (1 - ramp(s.swap, this.since, 0.86)) ** 1.5
    const g = this.hold, down = Math.max(this.low, gone * 1.4, this.rise ** 2)
    p1.fromArray(r, AT.gun).multiplyScalar(calm).applyQuaternion(sway.turn); q1.fromArray(r, AT.gun + 3); if (calm < 1) q1.slerp(q2.identity(), 1 - calm)
    g.position.copy(sway.at).add(p1); g.quaternion.copy(sway.turn).multiply(q1); g.visible = gone < 0.97
    // With one hand the gun hangs a little lower and further out, and out of the way of what the other one does.
    if (one > 0) { const k = one * (1 - sway.aim * 0.7), low = Math.max(cutting, throws * 0.8, climbs, knife); g.position.x += k * (0.012 + low * 0.03); g.position.y -= k * (0.004 + low * 0.045); g.quaternion.premultiply(q2.setFromEuler(tilt.set(-0.02 * k - low * 0.1, -low * 0.22, -0.1 * k - low * 0.16))) }
    // For the needle the gun goes up in the right hand, and the forearm under it lies open.
    if (stim > 0) { g.position.lerp(p1.set(...STUCK[0]), stim); g.quaternion.slerp(q2.setFromEuler(tilt.set(...STUCK[1])), stim) }
    if (down > 0) { g.position.y -= down * 0.24; g.position.x += down * 0.02; g.quaternion.premultiply(q2.setFromEuler(tilt.set(-down * 0.75, down * 0.3, 0))) }
    if (cat) { const k = s.melee >= 0 ? hump(s.melee, 0, 0.14, 0.34, 0.8) : 0; g.position.x -= k * 0.07; g.position.y += k * 0.03; g.position.z -= k * 0.1; this.perch.update(dt, cat, g, s, over.turned) }
    this.parts(h, s); this.window(gun); this.shins.pose(sway.gait.slid, this.time, (s.bob ?? 1) * clamp(s.speed / 9))

    // The knife changes its cut every time.
    if (s.melee >= 0 && this.lastMelee < 0) sway.swung(++this.cuts % 2 ? -1 : 1)
    this.lastMelee = s.melee; const blade = this.blade
    let loose = 0
    if (blade) {
      blade.root.visible = Math.max(cutting, knife) > 0.02 && !(s.melee > 0.5 && cutting < 0.5)
      if (cutting > 0) blade.cut(CUTS[this.cuts % CUTS.length], through(s.melee), hump(s.melee, 0.04, 0.09, 0.15, 0.36)); else if (knife > 0) { loose = blade.spin(over.t); if (arms) arms.bent('L', blade.turn, SPUN, blade.bend) } else blade.trail.mesh.visible = false
    }

    if (!arms) return
    if (s.readout) this.watch.show(dt, s.readout)
    if (s.team !== undefined && s.team !== this.side) { this.side = s.team; arms.paint.own.uTeam.value.copy(SIDES[s.team]); blade?.trail.dye(s.team) } arms.paint.own.uWet.value += (clamp((s.wet ?? 0) * 2) - arms.paint.own.uWet.value) * (1 - Math.exp(-dt * ((s.wet ?? 0) > 0.05 ? 3 : 0.12)))
    const roll = sway.gait.run
    for (const side of ['R', 'L'] as Side[]) {
      const o = side === 'R' ? AT.right : AT.left, wrist = p1.fromArray(r, o).add(side === 'R' ? play.right : play.left).applyQuaternion(g.quaternion).add(g.position), hand = q1.fromArray(r, o + 3).premultiply(g.quaternion), bend = q2.fromArray(r, o + 7)
      // Shoulders go along with the gun about halfway: arms stay as they were made, and still belong to a body.
      const rest = p3.copy(set.shoulders[side]).add(p2.set(...hold.hip)).add(BEHIND), shoulder = p2.copy(set.shoulders[side]).applyQuaternion(sway.turn).add(sway.at).add(BEHIND).lerp(rest, 0.35 + Math.max(roll, over.turned) * 0.45), way = this.reach[side]
      shoulder.y -= hold.set === 'pistol' ? 0.24 : 0.07 * sway.aim + (side === 'R' ? 0.22 * sway.shown : 0)
      const arm = side === 'R' ? hold.arm : hold.rest?.arm; if (arm) bend.slerp(arms.bent(side, hand, along.set(...arm).normalize().applyQuaternion(g.quaternion), qa), side === 'R' ? 1 : play.home)
      if (side === 'R' && stim > 0) bend.slerp(arms.bent('R', hand, BARE, qa), stim)
      if (cat) { const on = this.perch[side]; wrist.copy(on.wrist); on.aim(arms); arms.bent(side, on.turn, on.fore, bend); hand.copy(on.turn); shoulder.copy(on.from)
        // The forearm stays under him however he is turned, and the shoulder is wherever that needs it.
        if (side === 'R') shoulder.copy(wrist).addScaledVector(on.fore, -arms.limbs.R.lower).addScaledVector(p3.set(0.45, -0.75, 0.5).normalize(), arms.limbs.R.upper * 0.97) }
      if (way.k > 0) { wrist.lerp(way.wrist, way.k); way.aim(arms); bend.slerp(arms.bent(side, way.turn, way.fore, qa), way.k); hand.slerp(way.turn, way.k); shoulder.lerp(way.from, way.k) }
      const armed = side === 'L' && blade ? Math.max(cutting, knife) : 0
      if (armed > 0) { wrist.lerp(blade!.wrist, armed); hand.slerp(blade!.turn, armed); bend.slerp(blade!.bend, armed); shoulder.lerp(p3.set(-0.17, -0.21, 0.1), armed)
        // The knife is put away below the picture, and the hand comes back to the gun without it.
        if (s.melee > 0.5) wrist.y -= Math.sin(cutting * Math.PI) * 0.26 }
      arms.place(side, wrist, hand, bend, shoulder, qv.copy(BODY[side]).add(p3.set(0, hold.set === 'pistol' ? -0.22 : 0, 0)).lerp(way.body, way.k))
      if (armed > 0) blade!.held(wrist, hand)
      if (side === 'R') this.vein.copy(arms.limbs.R.fore.position).lerp(wrist, 0.6).add(p3.set(-0.028, 0.01, 0.006))
      if (side === 'L' && inHand) { const { at, turn } = ITEMS[item].lies; qa.copy(hand).multiply(qb.copy(arms.limbs.L.frame).invert()); this.things.position.set(at[2], -at[1], -at[0]).applyQuaternion(qa).add(wrist); this.things.quaternion.copy(qa).multiply(qb.setFromEuler(tilt.set(...turn))) }
      const from = AT.digits + (side === 'L' ? 64 : 0); f1.set(r.subarray(from, from + 64)); if (cat && this.poses) f1.set(this.poses[this.perch[side].pose][side])
      if (way.k > 0 && this.poses) { const a = this.poses[way.pose][side], b = this.poses[way.then][side]; mingle(f1, a, way.k * (1 - way.mixed)); if (way.mixed > 0) mingle(f1, b, way.k * way.mixed) }
      if (armed > 0) { mingle(f1, blade!.fingers, armed); if (loose > 0 && this.poses) mingle(f1, this.poses.open.L, loose * 0.8) }
      arms.fingers(side, f1, 0)
    }
    this.root.updateMatrixWorld(true)
  }
  /** The core in both hands, low enough to see over. */
  private cradle(R: Reach, L: Reach) {
    const k = this.l.carry, { at, turn } = this.sway, b = this.ball.position.set(0.02, -0.188 - (1 - k) * 0.3, -0.5).add(p1.copy(at).sub(p2.set(...this.held!.hold.hip)).multiplyScalar(0.7)); tilt.setFromQuaternion(turn); this.ball.quaternion.setFromEuler(tilt)
    for (const [r, x] of [[R, 1], [L, -1]] as const) r.go(k, b.x + x * 0.142, b.y - 0.03, b.z + 0.085, [-0.12 * x, 0.72, -0.8], [x, 0.3, 0.5], [-0.5 * x, 0.55, -0.9], 'claw')
  }
  /** The device in the left hand, and the right forefinger at its keys. */
  private toil(R: Reach, L: Reach, s: HandsState) {
    const k = this.l.work, root = this.box.root, t = this.time, beat = 0.24, n = Math.floor(t / beat), part = (t % beat) / beat, tap = this.tap
    root.position.set(-0.03 + Math.sin(t * 1.3) * 0.002, -0.1 - (1 - k) * 0.25 + Math.sin(t * 1.9) * 0.002, -0.36); root.quaternion.setFromEuler(tilt.set(0.92, 0.12, 0.05)); this.box.show(s.work, !!s.cut, t)
    if (n !== tap.n) { tap.n = n; tap.from.copy(tap.to); this.box.key(n, s.work > 0.93, tap.to) }
    const key = p1.copy(tap.from).lerp(tap.to, ramp(part, 0, 0.55)); key.y += 0.02 * (1 - hump(part, 0.5, 0.72, 0.78, 1)); key.applyQuaternion(root.quaternion).add(root.position)
    const f = p2.set(-0.72, -0.1, -0.72).normalize(), u = p3.set(0.12, 1, -0.28).normalize()
    R.go(k, key.x - f.x * 0.172 + u.x * 0.022, key.y - f.y * 0.172 + u.y * 0.022, key.z - f.z * 0.172 + u.z * 0.022, [f.x, f.y, f.z], [u.x, u.y, u.z], [-0.46, 0.85, -0.62], 'point')
    const under = p1.set(-0.05, -0.036, 0.03).applyQuaternion(root.quaternion).add(root.position); L.go(k, under.x - 0.045, under.y - 0.018, under.z + 0.05, [0.85, 0.15, -0.75], [-0.25, -1, -0.42], [0.75, 0.5, -0.7], 'claw')
  }
  /** Bolt, slide, trigger, and the magazine that goes along with the left hand. */
  private parts({ gun, pivot, carried, hold }: Held, s: HandsState) {
    const { play } = this, r = play.now, fire = Math.exp(-s.shot * 26), open = s.empty && s.reload < 0 ? 1 : fire, own = !!hold.acts.cycle, [about, to] = pivot[this.playing]
    // What is pulled by hand and what the shot throws back are two things on some guns.
    const turned = play.move === TURN.move && hold.set === 'sniper' ? hump(play.frame, TURN.up[0], TURN.up[1], TURN.down[0], TURN.down[1]) * TURN.part : 0
    if (gun.parts.handle) { gun.set('handle', r[AT.bolt]); gun.set('bolt', Math.max(r[AT.bolt], open)) } else gun.set('bolt', own ? turned + r[AT.bolt] * (1 - TURN.part) : Math.max(r[AT.bolt], open))
    gun.set('slide', Math.max(r[AT.slide], open)); gun.set('cover', r[AT.cover]); gun.set('trigger', Math.exp(-s.shot * 12)); if (gun.parts.pump) gun.set('pump', r[AT.slide])
    q3.fromArray(r, AT.held + 3); p1.fromArray(r, AT.held)
    for (const { part, rest } of carried) { part.quaternion.setFromRotationMatrix(rest).premultiply(q3); part.position.setFromMatrixPosition(rest).sub(about).applyQuaternion(q3).add(p1).add(to) }
    if (gun.parts.shell) gun.parts.shell.visible = play.move === SHELL.move && play.frame >= SHELL.from && play.frame <= SHELL.to
  }

  /** With the eye behind a scope the gun beyond its glass is left out. From aside one looks at dark glass instead. */
  private window(gun: Gun3D) {
    const w = gun.window; hole.value.w = 0; if (!w || p2.set(0, 0, -1).applyQuaternion(this.hold.quaternion).z > -0.985) return
    p1.copy(w.at).applyQuaternion(this.hold.quaternion).add(this.hold.position); if (p1.z < -0.02) hole.value.set(-p1.x / p1.z, -p1.y / p1.z, -p1.z, -w.wide / p1.z)
  }
  /** Where the muzzle seems to be in the world, for the main camera's wider lens. */
  muzzle(out: V, camera: THREE.PerspectiveCamera, near: THREE.PerspectiveCamera) {
    return this.gun ? seems(out.copy(this.gun.at.muzzle).applyQuaternion(this.hold.quaternion).add(this.hold.position), camera, near) : out.copy(camera.position)
  }
  /** The same for where a spent case leaves the gun. */
  port(out: V, camera: THREE.PerspectiveCamera, near: THREE.PerspectiveCamera) { return seems(out.copy(this.gun!.at.eject).applyQuaternion(this.hold.quaternion).add(this.hold.position), camera, near) }
}
/** Works out how each set of moves lies on this gun. */
function take(gun: Gun3D, kit: number, sets: Record<SetName, MoveSet>): Held {
  const left = (m: Move, f: number) => (m.read(f, spare), spare.slice(AT.digits + 64)), fist = left(sets.knife.moves.idle, 0), open = left(sets.carbine.moves.reload, 42)
  const { id, at, parts } = gun, hold = holdOf(id, kit), load = parts.mag ?? parts.shell, rest = load ? foot((load as THREE.Mesh).geometry.boundingBox!) : at.well, laid: Held['laid'] = {}, pivot: Held['pivot'] = {}, turned = at.bolt.clone(), shell = !parts.mag && !!parts.shell
  if (hold.acts.cycle && parts.bolt && !parts.pump) { gun.set('bolt', TURN.part); parts.bolt.updateMatrix(); turned.applyMatrix4(parts.bolt.matrix); gun.set('bolt', 0) }
  for (const name of new Set([hold.set, ...Object.values(hold.acts).flatMap(l => l.map(c => setOf(c[1], hold)))])) {
    const set = sets[name], from = rest.clone().sub(set.at.well), port = p2.set(0, 0, 0)
    if (shell) { set.moves[SHELL.move].read(SHELL.to, spare); port.copy(set.at.well).applyQuaternion(q3.fromArray(spare, AT.held + 3)).add(p1.fromArray(spare, AT.held)).sub(set.at.well) }
    const way: Record<Spot, V> = { grip: at.grip.clone().sub(set.at.grip), fore: at.fore.clone().sub(set.at.fore), well: shell ? at.well.clone().sub(set.at.well).sub(port) : from.clone(), bolt: turned.clone().sub(set.at.bolt), knob: at.bolt.clone().sub(set.at.bolt).sub(p1.set(...TURN.drop)) }
    for (const s of SPOTS) way[s].add(p1.set(...(hold.fit?.[s] ?? [0, 0, 0])))
    const cup = hold.cup || hold.rest || name !== hold.set ? cupOf(sets[hold.cup ?? hold.set], set) : null
    laid[name] = { set, paths: PATHS[name], by: way, cup: cup && hold.rest ? laidOut(cup, set, hold.rest, open, fist) : cup, thumb: turns(hold.thumb) }; pivot[name] = [from, shell ? way.well : from]
  }
  return { gun, hold, laid, pivot, carried: [load, parts.belt].flatMap(part => (part ? (part.updateMatrix(), [{ part, rest: part.matrix.clone() }]) : [])) }
}
const spare = row(), tilt = new THREE.Euler(0, 0, 0, 'YXZ'), CUTS = ['slash', 'stab'] as const, SPUN = new V(0.42, 0.62, -0.75).normalize(), f1 = new Float32Array(64), qv = new V(), along = new V(), qa = new Q(), qb = new Q()
/** The gun out of the way of the needle: where, and how it is turned. */
const STUCK: Pose = [[0.272, -0.092, -0.38], [0.95, 0.26, -0.3]], BARE = new V(-0.3, 0.85, -0.42).normalize()
/** Brings 16 finger turns toward others. */
function mingle(out: Float32Array, to: Float32Array, k: number) { for (let i = 0; i < 64; i += 4) qa.fromArray(out, i).slerp(qb.fromArray(to, i), k).toArray(out, i) }
/** How far through a swap one gun makes way for the other. The hands are empty for less than a tenth of a second. */
const SWAP = 0.26
/** A blow lands in the step of the key, so the blade is there at once: most of the drawing back is left out, and it is through whoever was hit in the fourth picture. The moves also rest a while after the cut. In a fight nobody does, so that part goes by faster. */
const through = (t: number) => (t < 0.1 ? 0.08 + t * 1.2 : t < 0.25 ? 0.2 + (t - 0.1) * 0.7 : Math.min(1, 0.305 + (t - 0.25) * 1.75))
const setOf = (move: string, hold: Hold) => (move.includes('/') ? move.slice(0, move.indexOf('/')) : hold.set) as SetName
const keyOf = ([id, kit]: Piece, look: Paint) => `${id}:${kit}:${look.gun}:${camoOf(id, look)}`
