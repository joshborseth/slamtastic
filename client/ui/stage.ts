/** The live picture behind the menus: your soldier and your squad in the gun room, or one gun on the bench, seen from a camera that glides from place to place. */
import * as THREE from 'three'
import { camoOf, plain, type Look } from '../../shared/look.ts'
import { withPart } from '../../shared/kits.ts'
import { MAINS } from '../../shared/modes.ts'
import type { LobbyState } from '../../shared/net.ts'
import { free } from '../gfx/free.ts'
import { bring, gun3D, leave, stay, stock, type Gun3D, type Mark, type PartName, type Seat } from '../gfx/guns.ts'
import { fitKit } from '../gfx/kit3d.ts'
import { alive } from '../gfx/gunskin.ts'
import { shared } from '../gfx/materials.ts'
import { Soldier } from '../gfx/soldier.ts'
import type { View } from '../gfx/view.ts'
import { drawArms } from '../hud/arms.ts'
import { MoveSounds, voiceOf } from '../sound/moves.ts'
import { model, type World } from '../gfx/world.ts'
import { settings } from '../settings.ts'
import { sticks } from './kit.ts'
import { Motes } from './motes.ts'
import { Studio } from './studio.ts'

type V3 = readonly [number, number, number]
/** From where, at what, how wide across. `key` is the soft light beside the camera. */
type Shot = { eye: V3; at: V3; fov: number; key?: number }
/** Where your soldier stands: in the sun that comes through the arch. */
const SPOT = new THREE.Vector3(0.1, 0, -1.5), BENCH = new THREE.Vector3(2.98, 1.06, 2.4)
const SHOTS: Record<string, Shot> = {
  home: { eye: [-0.9, 1.12, 1.8], at: [-0.42, 1.31, -1.5], fov: 64 }, side: { eye: [-1.9, 1.75, 4.7], at: [0.1, 1.5, -2.5], fov: 64 }, lobby: { eye: [0, 1.5, 3.7], at: [0, 1.12, -2.4], fov: 66 },
  body: { eye: [3.45, 1.15, 0.05], at: [0.25, 0.94, -0.55], fov: 66 }, chest: { eye: [2.6, 1.45, -0.62], at: [0.25, 1.28, -0.85], fov: 58 }, face: { eye: [1.85, 1.68, -0.95], at: [0.25, 1.62, -1.07], fov: 48 },
  card: { eye: [2.8, 1.5, -0.45], at: [0.25, 1.3, -0.72], fov: 58 }, gun: { eye: [1, 1.4, 1.8], at: [2.98, 1.05, 2.12], fov: 44, key: 0.6 }, class: { eye: [1, 1.4, 1.8], at: [2.98, 1.05, 2.12], fov: 44, key: 0.6 },
}
/** Your squad: people who look as if they belonged together. */
const MATES: [Partial<Look>, number][] = [
  [{ face: 5, build: 0.7, head: 5, mask: 4, kit: 2, pack: 1, cloth: '#2f4d5f', vest: '#22262a', gear: '#8a7a57', camo: 4, gun: '#22262a', gunCamo: 9, patch: 4 }, 6],
  [{ face: 6, build: 0.35, head: 9, kit: 0, pack: 2, cloth: '#5b5f45', vest: '#8a7a57', gear: '#22262a', camo: 5, gun: '#8a7a57', gunCamo: 11, patch: 7 }, 1],
  [{ face: 8, build: 0.6, head: 6, kit: 3, cloth: '#3b4149', vest: '#2f4d5f', gear: '#22262a', camo: 2, gun: '#5b5f45', gunCamo: 14, patch: 14 }, 2],
]
/** Where the others stand, and which way they turn away from the camera. */
const SQUAD: [number, number, number][] = [[1.55, -2.6, 0.35], [-1.35, -2.9, -0.35], [2.5, -0.9, 0.7]]
const LINE: [number, number][] = [[-0.52, -2.2], [0.52, -2.2], [-1.42, -2.4], [1.42, -2.4], [-0.98, -3.2], [0.98, -3.2], [-1.98, -3.05], [1.98, -3.05]]
/** From where a gun is looked at, and how far to the right of the middle it lies, because the lists are on the left. */
const BESIDE = new THREE.Vector3(-1, 0.2, -0.27).normalize(), ASIDE = 0.4
/** For each slot of a kit: the place on the gun it belongs to, how far the gun turns to show it, how much of the way is left between it and the eye, and how high it hangs on the screen. */
const SHOWS: [Mark | Seat, number, number, number][] = [['rail', 0.42, 0.74, 0.27], ['nose', -0.5, 0.66, 0.12], ['under', -0.22, 0.66, 0.15], ['well', 0.18, 0.84, 0.15]]
/** And for the small pictures: how high a piece of the gun is on them, in metres, and how far above and before the place they look. */
const CUTS: [number, number, number][] = [[0.19, 0.012, 0], [0.19, -0.02, -0.045], [0.22, -0.045, 0], [0.32, -0.09, 0]]
/** Where your soldier tries things on for the small pictures. For each thing: how high it is, from how far and how wide it is seen, and from which side. */
const BOOTH = new THREE.Vector3(-0.9, 0, -0.4)
const FIT = { face: [1.66, 1.1, 19, 0.35], head: [1.7, 1.2, 21, 0.45], mask: [1.66, 1.1, 19, 0.3], kit: [1.22, 1.9, 27, 0.35], pack: [1.3, 2, 24, Math.PI - 0.6], camo: [0.95, 1.7, 21, 0.5], win: [1.02, 3, 40, 0.3] } as const
export type Fit = keyof typeof FIT
/** What moves on a gun when it is taken up, and how it sounds. */
const RACK: Record<number, [PartName, string]> = { 0: ['handle', 'bolt'], 1: ['bolt', 'bolt'], 2: ['bolt', 'bolt'], 3: ['bolt', 'bolt'], 4: ['slide', 'bolt'], 5: ['pump', 'pump'], 6: ['cover', 'cover'] }
const near = (k: number, dt: number) => 1 - Math.exp(-dt * k)
/** `here` is whether there is a body yet: nobody wants to see a gun float. */
type Man = { man: Soldier; key: string; gun: number; kit: number; here: boolean }

export class Stage {
  private hero: Man | null = null; private squad: Man[] = []; private guests = new Map<number, Man>(); private group = new THREE.Group(); private motes: Motes | null = null
  private gun: Gun3D | null = null; private gunKey = ''; private worn = -1; private trying = -1; private seen = -1; private still = 9; private stand = new THREE.Group(); private hung = new THREE.Group(); private long = 0.9
  private shot = 'home'; private eye = new THREE.Vector3(...SHOTS.home.eye); private at = new THREE.Vector3(...SHOTS.home.at); private fov = SHOTS.home.fov
  private heard = new MoveSounds(what => this.play(`${what}_${voiceOf(settings.look.face)}`), () => this.play('clap'))
  private spin = 0; private want = 0; private turn = 0.18; private speed = 0; private zoom = 0; private drag = false; private lean = new THREE.Vector2(); private pointer = new THREE.Vector2(); private time = 0; private pose = { move: -1, until: 0 }
  private racked: Gun3D[] = []; private taken = -9; private rackedAt = 0; private studio: Studio; private samples: Gun3D[] = []; private dummy: Soldier | null = null; private place: World | null = null; private cloth: THREE.BufferGeometry | null = null; private red = false; private hoarded: (() => void) | null = null; private glide = 0
  on = false
  /** True while the camera, a turn or locker swatches are moving quickly enough to warrant 60 fps instead of 30. */
  get busy() { return this.on && (this.drag || Math.abs(this.speed) > 0.15 || Math.abs(this.want - this.spin) > 0.04 || this.time < this.glide || this.time < this.taken + 1.7 || this.studio.busy) }
  constructor(private view: View, canvas: HTMLElement, private play: (name: string) => void) {
    this.studio = new Studio(view)
    canvas.addEventListener('pointerdown', () => { if (this.on) this.drag = true })
    window.addEventListener('pointerup', () => { this.drag = false })
    window.addEventListener('pointermove', e => { if (!this.on) return; this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); if (this.drag) { this.want += e.movementX * 0.008; this.speed = e.movementX * 0.5 } })
    canvas.addEventListener('wheel', e => { if (this.on) this.closer(-Math.sign(e.deltaY) * 0.2) }, { passive: true })
  }
  closer(d: number) { this.zoom = Math.max(0, Math.min(1, this.zoom + d)) }
  /** Sets it up in the gun room, which has just been loaded. */
  async open(world: World, off: AbortSignal) {
    this.place = world; this.red = false
    world.group.traverse(o => { if (o.userData.cloth) this.cloth = (o as THREE.Mesh).geometry }); this.cloth?.setDrawRange(0, (this.cloth.index!.count / 3) * 2)
    if (!this.hero) {
      this.hero = this.hire(settings.look, settings.gun, settings.kit)
      this.squad = SQUAD.map(([x, z], i) => { const m = this.hire({ ...plain(), ...MATES[i][0] }, MATES[i][1]); m.man.root.position.set(x, 0, z); return m })
      this.group.add(this.stand)
      const { sun, sunColor } = world.map
      this.motes = new Motes(sun, new THREE.Color(...sunColor).multiplyScalar(0.5)); this.group.add(this.motes.points)
      this.hung.position.set(1.35, 4.62, -3.88); this.group.add(this.hung)
      void Promise.all([model('front_rope'), model('front_lantern')]).then(([rope, lamp]) => { if (off.aborted || !this.hero) return; lamp.position.y = -2.5; this.hung.add(rope, lamp) })
      await Promise.race([this.hero.man.wear(settings.look), new Promise(r => { setTimeout(r, 2500); off.addEventListener('abort', r) })])
    }
    if (off.aborted) return
    this.view.scene.add(this.group); this.on = true; this.jump(); this.show()
  }
  /** Before a match: everybody and everything here gives its place on the graphics card back. */
  close() {
    this.clear(); this.hoarded?.(); this.on = false; this.cloth = null; this.view.scene.remove(this.group); shared.flares.value = 0; this.view.look.focus = 0
    for (const m of [this.hero, ...this.squad, ...this.guests.values()]) m?.man.dispose()
    free(this.hung); this.dummy?.dispose(); for (const g of this.racked) g.dispose(); this.gun?.dispose(); this.motes?.dispose()
    this.hero = this.dummy = this.gun = this.motes = null; this.squad = []; this.racked = []; this.guests.clear(); this.gunKey = ''; this.stand.clear(); this.hung.clear(); this.group.clear()
  }
  private hire(look: Look, gun: number, kit = 0): Man {
    const man = new Soldier(look, false, true), m: Man = { man, key: JSON.stringify(look), gun, kit, here: false }
    man.team = new THREE.Color(0.3, 1.5, 3.2); man.doing.gun = gun; man.doing.calm = 1; this.group.add(man.root); void man.arm(gun, look, kit); void man.wear(look).then(() => { m.here = true; this.show() })
    return m
  }
  private dressMan(m: Man, look: Look, gun: number, kit: number) { const key = JSON.stringify(look); if (key === m.key && gun === m.gun && kit === m.kit) return; m.key = key; m.gun = gun; m.kit = kit; m.man.doing.gun = gun; void m.man.arm(gun, look, kit); void m.man.wear(look) }
  /** One of every long gun, upright in the rack on the left wall. They come when all the rest is on the screen. */
  async rack() {
    if (this.racked.length) return
    const box = new THREE.Box3(), mine = this.racked
    await Promise.all(MAINS.map(async (id, i) => {
      const g = await gun3D(id, { ...settings.look, gun: ['#3a3d40', '#5b5445', '#2f3438'][i % 3], gunCamo: 0 }), up = new THREE.Group()
      if (this.racked !== mine) { g.dispose(); return }
      mine.push(g)
      g.root.rotation.x = Math.PI / 2; up.add(g.root); up.rotation.z = 0.1
      box.setFromObject(up, true); up.position.set(-4.11, 0.15 - box.min.y, -1.45 + 0.75 - i * 0.3)
      this.group.add(up)
    }))
    // The same guns from the side, in one colour, for the lists.
    if (this.racked === mine) await drawArms(this.view.renderer).catch(() => {})
  }
  /** Puts on what the settings say now. */
  dress() {
    for (const g of this.samples) g.skin.color.set(settings.look.gun)
    this.studio.again()
    if (this.hero) this.dressMan(this.hero, { ...settings.look }, settings.gun, settings.kit)
    if (this.bench) void this.arm()
  }
  /** This gun in every camouflage, close up and alive, one in each canvas. */
  swatches(id: number, list: HTMLCanvasElement[]) {
    this.clear()
    if (!this.place) return
    const samples: Gun3D[] = (this.samples = [])
    void this.studio.open(list.map((canvas, i) => ({ canvas, make: async () => {
      const g = await gun3D(id, { gun: settings.look.gun, gunCamo: i }, 1, 1), at = g.at.well.clone().lerp(g.at.bolt, 0.35).add(BENCH)
      g.root.position.copy(BENCH); samples.push(g)
      return { thing: g.root, at, eye: at.clone().add(new THREE.Vector3(-0.9, 0.2, -0.3)), fov: 14.5, bright: 3.4, live: alive(i), gone: () => g.dispose() }
    } })), this.place)
  }
  /** This gun with one part on it, seen where that part sits, one in each canvas. */
  parts(id: number, list: { canvas: HTMLCanvasElement; slot: number; part: number }[]) {
    this.clear()
    if (!this.place) return
    let one: Promise<Gun3D> | null = null
    void this.studio.open(list.map(({ canvas, slot, part }) => ({ canvas, make: async () => {
      const g = await (one ??= gun3D(id, { ...settings.look, camos: settings.camos }, 1, 1).then(g => { g.root.position.copy(BENCH); this.samples.push(g); return g }))
      await fitKit(g, withPart(0, slot, part), 1)
      const [high, y, z] = CUTS[slot], at = g.at[SHOWS[slot][0]]!.clone().add(BENCH).add(new THREE.Vector3(0, y, z)), far = 1.4
      return { thing: g.root, at, eye: at.clone().add(new THREE.Vector3(-far, 0.28, -0.42)), fov: (Math.atan(high / 2 / far) * 360) / Math.PI, bright: 3.4, once: true }
    } })), this.place).then(() => { void one?.then(g => g.dispose()); if (this.on && this.shot === 'class') this.hoard().catch(() => {}) })
  }
  /** Your soldier once more, changed in one thing for each canvas. */
  fittings(key: Fit, list: HTMLCanvasElement[]) {
    this.clear()
    if (!this.place) return
    if (!this.dummy) { const d = (this.dummy = new Soldier(settings.look, false, true)); d.root.position.copy(BOOTH); d.doing.win = 0; d.doing.calm = 1 }
    const man = this.dummy, [high, far, fov, side] = FIT[key], at = new THREE.Vector3(0, high, 0).add(BOOTH), eye = new THREE.Vector3(Math.sin(side) * far, 0.05, -Math.cos(side) * far).add(at), bare = key === 'face' || key === 'mask' ? { head: 0 } : {}
    void this.studio.open(list.map((canvas, i) => ({ canvas, make: async () => {
      await man.wear({ ...settings.look, ...bare, ...(key === 'face' || key === 'head' ? { mask: 0 } : {}), [key]: i })
      // A move is shown a good second in, when it says what it is.
      if (key === 'win') { man.doing.win = -1; man.update(0.1, eye); man.doing.win = i }
      for (let k = 0; k < 12; k++) man.update(0.1, eye)
      man.root.traverse(o => o.layers.set(1))
      return { thing: man.root, eye, at, fov, once: true }
    } })), this.place)
  }
  /** Nobody looks at the small pictures any more. */
  clear() { this.studio.close(); this.samples = [] }
  /** The victory move, played once. */
  move(i: number) { this.pose = { move: i, until: this.time + 5 } }
  look(shot: string, turn = 0.18) {
    if (shot !== this.shot) { this.zoom = 0; this.glide = this.time + 1.4 }
    this.shot = SHOTS[shot] ? shot : 'home'; this.turn = turn; this.speed = 0
    this.want = this.facing() + Math.round((this.spin - this.facing()) / (2 * Math.PI)) * 2 * Math.PI
    this.still = 9; this.show(); if (this.bench) void this.arm(); if (this.shot !== 'class') this.hoarded?.()
  }
  /** Whether the gun on the bench is what we look at. */
  private get bench() { return this.shot === 'gun' || this.shot === 'class' }
  /** Which way your soldier, or the gun, turns to face the camera of this shot. */
  private facing() {
    const s = SHOTS[this.shot]
    return this.bench ? 0 : Math.atan2(SPOT.x - s.eye[0], SPOT.z - s.eye[2]) + this.turn
  }
  /** Goes to the shot at once. */
  private jump() { const s = SHOTS[this.shot]; this.eye.set(...s.eye); this.at.set(...s.at); this.fov = s.fov; this.want = this.spin = this.facing(); this.view.cut = true }
  /** The gun room has three banners alike in size: left, right, and Redline's for the right. The first two are drawn, so the last two change places. */
  private banner(red: boolean) {
    const index = this.cloth?.index; if (!index || red === this.red) return
    const a = index.array as Uint16Array, n = a.length / 3, second = a.slice(n, n * 2); this.red = red
    a.copyWithin(n, n * 2); a.set(second, n * 2); index.needsUpdate = true
  }
  private show() {
    const lobby = this.shot === 'lobby', home = this.shot === 'home' || this.shot === 'side'
    this.banner(lobby)
    if (this.hero) this.hero.man.root.visible = !lobby && this.hero.here
    for (const m of this.squad) m.man.root.visible = home && m.here
    for (const m of this.guests.values()) m.man.root.visible = lobby && m.here
  }
  /** Everybody in a private match, side by side. */
  lobby(l: LobbyState | null) {
    const here = new Set(l?.people.map(p => p.id))
    for (const [id, m] of this.guests) if (!here.has(id)) { m.man.dispose(); this.guests.delete(id) }
    if (!l) return
    const count = [0, 0]
    for (const p of [...l.people].sort((a, b) => +(b.id === l.you) - +(a.id === l.you))) {
      let m = this.guests.get(p.id)
      if (!m) this.guests.set(p.id, (m = this.hire(p.look, p.gun, p.kit))); else this.dressMan(m, p.look, p.gun, p.kit)
      const k = count[p.team]++, [x, z] = LINE[k * 2 + p.team]
      m.man.root.position.set(x, 0, z); m.man.root.rotation.y = Math.PI - x * 0.09; m.man.team = p.team ? new THREE.Color(3.6, 0.7, 0.25) : new THREE.Color(0.3, 1.5, 3.2)
    }
    this.show()
  }
  /** While classes are built, all guns and the parts stay at hand, so the next one lies there at once. Those of the classes come first. */
  private async hoard() {
    if (this.hoarded) return
    const look = { ...settings.look, camos: settings.camos }; let over = false, free = () => {}
    this.hoarded = () => { over = true; this.hoarded = null; leave('kit', false); free() }
    stay('kit', false); void bring('kit', false).catch(() => {})
    free = await stock(MAINS.map(id => ({ gun: look.gun, gunCamo: camoOf(id, look) })), settings.classes.list.map(c => c.gun), Promise.resolve()); if (over) free()
  }
  /** Which gun lies on the bench: -1 for the one chosen. The pistol is in every loadout, so it is only looked at. */
  shows = -1
  /** Lays this gun there with this kit on it, whatever is in hand. Without them it is the one in hand again. */
  lay(gun = -1, kit = -1) { if (gun === this.shows && kit === this.trying) return; this.shows = gun; this.trying = kit; if (this.bench) void this.arm() }
  /** Comes closer to one place of a kit, or looks at all of the gun again (-1). */
  regard(slot: number) { if (slot !== this.seen) this.glide = this.time + 1.4; this.seen = slot }
  /** Puts the gun on the bench, whole and with every detail. The one before stays until the new one can be drawn. */
  private async arm() {
    if (!this.on) return
    const id = this.shows < 0 ? settings.gun : this.shows, look = { ...settings.look, camos: settings.camos }, key = `${id}:${look.gun}:${camoOf(id, look)}`
    const kit = () => (this.trying >= 0 ? this.trying : this.shows >= 0 && this.shows !== settings.gun ? 0 : settings.kit)
    if (key === this.gunKey) { const g = this.gun; if (g?.id === id && kit() !== this.worn) { this.worn = kit(); await fitKit(g, this.worn, 0) } return }
    this.gunKey = key
    // Another gun: this one goes at once, so the name never stands beside the wrong one.
    if (this.gun && this.gun.id !== id) this.gun.root.visible = false
    const g = await gun3D(id, look, 0, 0), b = new THREE.Box3().setFromObject(g.root, true)
    let on = -1
    // The kit may change while we wait for it.
    while (this.gunKey === key && on !== kit()) await fitKit(g, (on = kit()), 0)
    if (this.gunKey === key) { g.root.position.sub(b.getCenter(new THREE.Vector3())); g.root.visible = false; this.stand.add(g.root); if (!this.gun) await this.view.warm() }
    if (this.gunKey !== key) { this.stand.remove(g.root); g.dispose(); return }
    const was = this.gun; this.gun = g; this.worn = on; g.root.visible = true
    if (was) { this.stand.remove(was.root); was.dispose() }
    this.long = Math.max(0.6, b.max.z - b.min.z)
    if (was?.id !== g.id) { this.taken = this.time; this.rackedAt = 0; this.play('raise') }
    if (this.worn !== kit()) void this.arm()
  }
  /** Taken up: it swings round into the light, and somebody works the action. */
  private flourish() {
    const g = this.gun, t = this.time - this.taken
    if (!g || t > 1.6) return 0
    const [part, name] = RACK[g.id] ?? RACK[0], k = Math.min(1, Math.max(0, (t - 0.5) / 0.62)), out = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55
    g.set(part, Math.max(0, Math.min(1, out)) ** 0.7)
    if (this.rackedAt === 0 && k > 0) { this.rackedAt = 1; this.play(name === 'cover' ? 'coveropen' : `${name}back`) }
    if (this.rackedAt === 1 && k > 0.62) { this.rackedAt = 2; this.play(name === 'cover' ? 'covershut' : name === 'pump' ? 'pumpfwd' : 'boltfwd') }
    return 1 - Math.min(1, t / 1.6)
  }
  /** Lamps that flicker, and the soft light a photographer would hold beside the camera. */
  private lamps(key: number) {
    const at = shared.flareAt.value, tint = shared.flareTint.value, t = this.time, flick = (n: number) => 1 + 0.1 * Math.sin(t * 9.1 + n * 7) + 0.08 * Math.sin(t * 13.7 + n * 3) + 0.05 * Math.sin(t * 23.3 + n)
    const side = new THREE.Vector3().subVectors(this.at, this.eye).normalize().cross(new THREE.Vector3(0, 1, 0))
    ;[[this.eye.x - side.x * 1.1, this.eye.y + 0.75, this.eye.z - side.z * 1.1, 7, 4.6 * key, 4.2 * key, 3.8 * key], [1.35, 2.75, -3.88, 6, 2.2 * flick(1), 1.5 * flick(1), 0.9 * flick(1)], [3.3, 1.25, 1.62, 4, 1.3 * flick(2), 0.7 * flick(2), 0.3 * flick(2)], [3.42, 1.95, 3.1, 3, 1.5, 2.3, 3.4], [2.95, 1.12, -3.7, 4, 0.7 * flick(3), 0.46 * flick(3), 0.27 * flick(3)]]
      .forEach(([x, y, z, far, r, g, b], i) => { at.set([x, y, z, far], i * 4); tint.set([r, g, b, 1], i * 4) })
    shared.flares.value = 5
  }
  frame(dt: number) {
    if (!this.on) return
    this.time += dt; shared.time.value = this.time
    const [, , rx, ry] = sticks(), cam = this.view.camera, s = SHOTS[this.shot], gun = this.bench, part = this.shot === 'class' && this.gun ? SHOWS[this.seen] : undefined
    // Let go of it and it runs out slowly.
    if (rx) { this.want += rx * dt * 3.4; this.speed = rx * 3 } else if (!this.drag) { this.want += this.speed * dt; this.speed *= Math.exp(-dt * 3.2) }
    // Left alone, the gun of a class turns by itself, to and fro, so every part of it comes into view.
    this.still = rx || this.drag ? 0 : this.still + dt
    if (this.shot === 'class' && this.still > 2.5) { const round = Math.round(this.want / (2 * Math.PI)) * 2 * Math.PI, to = part ? part[1] + Math.sin(this.time * 0.6) * 0.1 : Math.sin(this.time * 0.42) * 0.55; this.want += (round + to - this.want) * near(part ? 5 : 1.6, dt) }
    this.spin += (this.want - this.spin) * near(gun ? 9 : 6, dt)
    this.lean.x += (this.pointer.x - this.lean.x) * near(3, dt); this.lean.y += (this.pointer.y + ry * 0.8 - this.lean.y) * near(3, dt)
    const k = near(4, dt), at = new THREE.Vector3(...s.at), to = new THREE.Vector3(...s.eye)
    // Every gun fills the same part of the screen, however long it is. That of a class lies in the space beside the lists and above the numbers, and so does the part of it one looks at.
    if (gun) {
      const mine = this.shot === 'class', half = this.long * (mine ? 1.26 : 1) * (part ? part[2] : 1), far = half / Math.tan((s.fov * Math.PI) / 360), spot = new THREE.Vector3()
      if (part) spot.copy(this.gun!.at[part[0]]!).add(this.gun!.root.position).applyEuler(this.stand.rotation).add(this.stand.position).sub(BENCH)
      at.copy(BENCH).add(spot); to.copy(at).addScaledVector(BESIDE, far); at.addScaledVector(new THREE.Vector3(BESIDE.z, 0, -BESIDE.x).normalize(), -half * (mine ? 0.505 : ASIDE)); at.y -= mine ? half * (part ? part[3] : 0.1) : 0.03
    }
    const side = new THREE.Vector3().subVectors(at, to).normalize().cross(new THREE.Vector3(0, 1, 0))
    to.lerp(at, this.zoom * 0.42).addScaledVector(side, this.lean.x * (gun ? 0.07 : 0.17) + Math.sin(this.time * 0.23) * 0.05); to.y += -this.lean.y * 0.07 + Math.sin(this.time * 0.31) * 0.025
    this.eye.lerp(to, k); this.at.lerp(at, k); this.fov += (s.fov - this.fov) * k
    cam.position.copy(this.eye); cam.lookAt(this.at); this.view.setFov(this.fov)
    if (this.hero) {
      const h = this.hero.man
      h.root.position.copy(SPOT); if (!gun) h.root.rotation.y = this.spin
      h.doing.win = this.time < this.pose.until ? this.pose.move : -1; this.heard.frame(h.doing.win, h.rig.pos)
    }
    this.squad.forEach((m, i) => { m.man.root.rotation.y = Math.atan2(SQUAD[i][0] - s.eye[0], SQUAD[i][1] - s.eye[2]) + SQUAD[i][2] })
    for (const m of [this.hero, ...this.squad, ...this.guests.values()]) if (m?.man.root.visible) m.man.update(dt, cam.position)
    // The gun lies in its stand until it is turned: then it comes up.
    const up = this.flourish() ** 2.2, spin = gun ? this.spin + up * 1.5 : 0, lift = Math.min(1, Math.abs(Math.sin(spin / 2)) * 5)
    this.stand.position.copy(BENCH); this.stand.position.y += 0.03 + lift * 0.13; this.stand.rotation.set(0, spin, up * 0.25)
    this.view.look.focus = gun ? this.eye.distanceTo(BENCH) : this.eye.distanceTo(new THREE.Vector3(SPOT.x, 1.4, this.shot === 'lobby' ? LINE[0][1] : SPOT.z))
    this.hung.rotation.set(Math.sin(this.time * 1.35) * 0.035 + Math.sin(this.time * 0.41) * 0.02, this.time * 0.02, Math.cos(this.time * 1.21) * 0.02)
    this.lamps(s.key ?? 1)
    this.studio.frame()
    this.motes?.update(this.time, this.view.renderSize.height, cam.fov)
  }
}
