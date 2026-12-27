/** The live picture behind the menus: your soldier and your party in the gun room, or one gun on the bench, seen from a camera that glides from place to place. */
import * as THREE from 'three'
import { camoOf, type Look } from '../../shared/look.ts'
import { withPart } from '../../shared/kits.ts'
import { MAINS } from '../../shared/modes.ts'
import type { LobbyState } from '../../shared/net.ts'
import { upright } from '../gfx/angle.ts'
import { breath } from '../gfx/breath.ts'
import { free } from '../gfx/free.ts'
import { bring, gun3D, leave, stay, stock, type Gun3D, type Mark, type PartName, type Seat } from '../gfx/guns.ts'
import { fitKit } from '../gfx/kit3d.ts'
import { alive } from '../gfx/gunskin.ts'
import { shared } from '../gfx/materials.ts'
import { Soldier } from '../gfx/soldier.ts'
import { equipment, type Equipment, type Kind } from '../gfx/things.ts'
import type { View } from '../gfx/view.ts'
import { MoveSounds, voiceOf } from '../sound/moves.ts'
import { model, type World } from '../gfx/world.ts'
import { settings } from '../settings.ts'
import { sticks } from './kit.ts'
import { Motes } from './motes.ts'
import { Studio } from './studio.ts'
import { word, type Word } from './word.ts'

type V3 = readonly [number, number, number]
/** From where, at what, how wide across. `key` is the soft light beside the camera. `aside` says where on the screen the thing stands, from -1 to 1 to the right and up, else in the middle. */
type Shot = { eye: V3; at: V3; fov: number; key?: number; aside?: readonly [number, number] }
/** Where your soldier stands: in the sun that comes through the arch. */
const SPOT = new THREE.Vector3(0.1, 0, -1.5), BENCH = new THREE.Vector3(2.98, 1.06, 2.4)
/** On the mat before the cradle of the gun stands what is thrown, two of them this far apart. */
const MAT = new THREE.Vector3(2.81, 0.904, 2.3), APART = 0.1
const SHOTS: Record<string, Shot> = {
  home: { eye: [-0.9, 1.12, 1.8], at: [-0.03, 1.31, -1.5], fov: 62 }, side: { eye: [-1.9, 1.75, 4.7], at: [0.1, 1.5, -2.5], fov: 64 },
  body: { eye: [3.45, 1.15, 0.05], at: [0.25, 0.94, -0.55], fov: 66 }, chest: { eye: [2.6, 1.45, -0.62], at: [0.25, 1.28, -0.85], fov: 58 }, face: { eye: [1.85, 1.68, -0.95], at: [0.25, 1.62, -1.07], fov: 48 },
  card: { eye: [2.8, 1.5, -0.45], at: [0.25, 1.3, -0.72], fov: 58 }, gun: { eye: [1, 1.4, 1.8], at: [2.98, 1.05, 2.12], fov: 44, key: 0.6 }, class: { eye: [1, 1.4, 1.8], at: [2.98, 1.05, 2.12], fov: 44, key: 0.6 },
  gear: { eye: [1, 1.4, 1.8], at: [2.81, 0.97, 2.12], fov: 44, key: 0.6 },
  // Along a gun and through its sight, at your soldier.
  sight: { eye: [2.98, 1.2, 2.7], at: [2.98, 1.2, 0], fov: 40, key: 0.6, aside: [0.45, 0.05] },
  // Whoever carries the class one works on, beside the board and above the numbers.
  kit: { eye: [1.2, 1.5, 2.1], at: [0.1, 1.36, -1.5], fov: 52, aside: [0.55, 0.4] },
}
/** Where the first three of the party stand, and which way they turn away from the camera. */
const SQUAD: [number, number, number][] = [[1.22, -2.5, 0.3], [-0.3, -2.7, -0.3], [0.62, -3.3, 0.05]]
/** From where a gun is looked at, and how far to the right of the middle it lies, because the lists are on the left. */
const BESIDE = new THREE.Vector3(-1, 0.2, -0.27).normalize(), ASIDE = 0.4
/** For each slot of a kit: the place on the gun it belongs to, how far the gun turns to show it, how much of the way is left between it and the eye, and how high it hangs on the screen. */
const SHOWS: [Mark | Seat, number, number, number][] = [['rail', 0.42, 0.74, 0.27], ['nose', -0.5, 0.66, 0.12], ['under', -0.22, 0.66, 0.15], ['well', 0.18, 0.84, 0.15]]
/** And for the small pictures: how high a piece of the gun is on them, in metres, and how far above and before the place they look. */
const GREY = { gun: '#7b838b', gunCamo: 0 }, CUTS: [number, number, number][] = [[0.19, 0.012, 0], [0.19, -0.02, -0.045], [0.22, -0.045, 0], [0.32, -0.09, 0]]
/** Where your soldier tries things on for the small pictures. For each thing: how high it is, from how far and how wide it is seen, and from which side. */
const BOOTH = new THREE.Vector3(-0.9, 0, -0.4)
const FIT = { face: [1.66, 1.1, 19, 0.35], head: [1.7, 1.2, 21, 0.45], mask: [1.66, 1.1, 19, 0.3], kit: [1.22, 1.9, 27, 0.35], pack: [1.3, 2, 24, Math.PI - 0.6], camo: [0.95, 1.7, 21, 0.5], win: [1.02, 3, 40, 0.3] } as const
export type Fit = keyof typeof FIT
/** What moves on a gun when it is taken up, and how it sounds. */
const RACK: Record<number, [PartName, string]> = { 0: ['handle', 'bolt'], 1: ['bolt', 'bolt'], 2: ['bolt', 'bolt'], 3: ['bolt', 'bolt'], 4: ['slide', 'bolt'], 5: ['pump', 'pump'], 6: ['cover', 'cover'], 7: ['handle', 'bolt'], 8: ['bolt', 'bolt'] }
const paste = (from: HTMLCanvasElement, to: HTMLCanvasElement) => { to.width = from.width; to.height = from.height; to.getContext('2d')!.drawImage(from, 0, 0); to.classList.add('done'); return to }
const near = (k: number, dt: number) => 1 - Math.exp(-dt * k)
/** `here` is whether there is a body yet: nobody wants to see a gun float. */
type Man = { man: Soldier; key: string; gun: number; kit: number; here: boolean }

export class Stage {
  private hero: Man | null = null; private guests = new Map<number, Man>(); private group = new THREE.Group(); private motes: Motes | null = null
  private gun: Gun3D | null = null; private gunKey = ''; private worn = -1; private trying = -1; private seen = -1; private still = 9; private stand = new THREE.Group(); private mat = new THREE.Group(); private gear: Equipment[] = []; private laid = ''; private hung = new THREE.Group(); private long = 0.9
  private shot = 'home'; private eye = new THREE.Vector3(...SHOTS.home.eye); private at = new THREE.Vector3(...SHOTS.home.at); private fov = SHOTS.home.fov
  private heard = new MoveSounds(what => this.play(`${what}_${voiceOf(settings.look.face)}`), () => this.play('clap'))
  private spin = 0; private want = 0; private turn = 0.18; private speed = 0; private zoom = 0; private drag = false; private lean = new THREE.Vector2(); private pointer = new THREE.Vector2(); private time = 0; private pose = { move: -1, until: 0 }
  private racked: Gun3D[] = []; private taken = -9; private rackedAt = 0; private studio: Studio; private samples: Gun3D[] = []; private dummy: Soldier | null = null; private place: World | null = null; private hoarded: (() => void) | null = null; private glide = 0
  private word: Word | null = null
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
    this.place = world
    // Of the three banners in the map Redline's stays rolled up.
    world.group.traverse(o => { if (o.userData.cloth) { const { geometry: g } = o as THREE.Mesh; g.setDrawRange(0, (g.index!.count / 3) * 2) } })
    if (!this.hero) {
      this.hero = this.hire(settings.look, settings.gun, settings.kit)
      this.group.add(this.stand, this.mat)
      const { sun, sunColor } = world.map
      this.motes = new Motes(sun, new THREE.Color(...sunColor).multiplyScalar(0.5)); this.group.add(this.motes.points)
      this.hung.position.set(1.35, 4.62, -3.88); this.group.add(this.hung)
      void Promise.all([model('front_rope'), model('front_lantern')]).then(([rope, lamp]) => { if (off.aborted || !this.hero) return; lamp.position.y = -2.5; this.hung.add(rope, lamp) })
      await Promise.race([this.hero.man.wear(settings.look), new Promise(r => { setTimeout(r, 2500); off.addEventListener('abort', r) })])
    }
    if (off.aborted) return
    void word('RANKED').then(w => { if (this.on && !this.word) this.word = w; else w.map.dispose() })
    this.view.scene.add(this.group); this.on = true; this.jump(); this.show()
  }
  /** Before a match: everybody and everything here gives its place on the graphics card back. */
  close() {
    this.clear(); this.shots.clear(); this.hoarded?.(); this.on = false; this.view.scene.remove(this.group); shared.flares.value = 0; const k = this.view.look; k.focus = k.grey = k.bare = k.word = 0; this.view.written(null); this.word?.map.dispose(); this.word = null
    for (const m of [this.hero, ...this.guests.values()]) m?.man.dispose()
    free(this.hung); this.dummy?.dispose(); for (const g of this.racked) g.dispose(); this.gun?.dispose(); this.motes?.dispose(); this.item(null)
    this.hero = this.dummy = this.gun = this.motes = null; this.racked = []; this.guests.clear(); this.gunKey = ''; this.stand.clear(); this.hung.clear(); this.group.clear()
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
      box.setFromObject(up, true); up.position.set(-4.11, 0.15 - box.min.y, -1.45 + 0.9 - i * 0.27)
      this.group.add(up)
    }))
  }
  /** Puts on what the settings say now. */
  dress() {
    for (const g of this.samples) g.skin.color.set(settings.look.gun)
    this.studio.again()
    this.carry()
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
  /** Small pictures are kept while the gun room stands: a page that is drawn again has them at once. */
  private shots = new Map<string, HTMLCanvasElement>()
  /** Guns with one part on them, seen where that part sits, one in each canvas. All in one plain grey, so what is told apart is the part. */
  parts(all: { canvas: HTMLCanvasElement; gun: number; slot: number; part: number }[]) {
    this.clear()
    if (!this.place) return
    const guns = new Map<number, Promise<Gun3D>>(), key = (x: { gun: number; slot: number; part: number }) => `${x.gun}:${x.slot}:${x.part}`
    const list = all.filter(x => { const had = this.shots.get(key(x)); if (had) paste(had, x.canvas); return !had })
    void this.studio.open(list.map(x => ({ canvas: x.canvas, make: async () => {
      if (!guns.has(x.gun)) guns.set(x.gun, gun3D(x.gun, GREY, 1, 1).then(g => { g.root.position.copy(BENCH); return g }))
      const g = await guns.get(x.gun)!; await fitKit(g, withPart(0, x.slot, x.part), 1)
      const [high, y, z] = CUTS[x.slot], at = g.at[SHOWS[x.slot][0]]!.clone().add(BENCH).add(new THREE.Vector3(0, y, z)), far = 1.4
      return { thing: g.root, at, eye: at.clone().add(new THREE.Vector3(-far, 0.28, -0.42)), fov: (Math.atan(high / 2 / far) * 360) / Math.PI, bright: 3.4, once: true, size: [320, 200], done: () => this.shots.set(key(x), paste(x.canvas, document.createElement('canvas'))) }
    } })), this.place).then(() => { for (const g of guns.values()) void g.then(g => g.dispose()); if (this.on && this.building) void this.arm().then(() => this.hoard()).catch(() => {}) })
  }
  /** Your soldier once more, changed in one thing for each canvas. */
  fittings(key: Fit, list: HTMLCanvasElement[]) {
    this.clear()
    if (!this.place) return
    if (!this.dummy) { const d = (this.dummy = new Soldier(settings.look, false, true)); d.root.position.copy(BOOTH); d.doing.win = 0; d.doing.calm = 1 }
    // The pictures stay as long as the rest of the soldier does, so one can go back and forth between shelves.
    const worn = JSON.stringify({ ...settings.look, [key]: 0 }), kept = (i: number) => `${key}:${i}:${worn}`, due = list.flatMap((canvas, i) => { const had = this.shots.get(kept(i)); if (had) paste(had, canvas); return had ? [] : [{ canvas, i }] })
    const man = this.dummy, [high, far, fov, side] = FIT[key], at = new THREE.Vector3(0, high, 0).add(BOOTH), eye = new THREE.Vector3(Math.sin(side) * far, 0.05, -Math.cos(side) * far).add(at), bare = key === 'face' || key === 'mask' ? { head: 0 } : {}
    void this.studio.open(due.map(({ canvas, i }) => ({ canvas, make: async () => {
      await man.wear({ ...settings.look, ...bare, ...(key === 'face' || key === 'head' ? { mask: 0 } : {}), [key]: i })
      // A move is shown a good second in, when it says what it is.
      if (key === 'win') { man.doing.win = -1; man.update(0.1, eye); man.doing.win = i }
      for (let k = 0; k < 12; k++) man.update(0.1, eye)
      man.root.traverse(o => o.layers.set(1))
      return { thing: man.root, eye, at, fov, once: true, done: () => this.shots.set(kept(i), paste(canvas, document.createElement('canvas'))) }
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
    this.still = 9; this.show(); this.carry(); if (this.bench) void this.arm(); if (!this.building) this.hoarded?.()
  }
  /** Whether the gun on the bench is what we look at. */
  private get bench() { return this.shot === 'gun' || this.shot === 'class' || this.shot === 'sight' }
  /** Whether something small is close before the camera, not a soldier. */
  private get tight() { return this.bench || this.shot === 'gear' }
  /** Whether a class is being built. Its gun waits on the bench even while one looks at something else. */
  private get building() { return this.shot === 'class' || this.shot === 'kit' || this.shot === 'gear' }
  /** Which way your soldier, or the gun, turns to face the camera of this shot. */
  private facing() {
    const s = SHOTS[this.shot]
    return this.tight ? 0 : Math.atan2(SPOT.x - s.eye[0], SPOT.z - s.eye[2]) + this.turn
  }
  /** Goes to the shot at once. */
  private jump() { const s = SHOTS[this.shot]; this.eye.set(...s.eye); this.at.set(...s.at); this.fov = s.fov; this.want = this.spin = this.facing(); this.view.cut = true }
  private show() {
    const home = this.shot === 'home' || this.shot === 'side'
    if (this.hero) this.hero.man.root.visible = this.hero.here
    for (const m of this.guests.values()) m.man.root.visible = home && m.here
  }
  /** Whoever is in our party stands beside us. */
  party(l: LobbyState | null) {
    const others = l?.people.filter(p => p.id !== l.you).slice(0, SQUAD.length) ?? [], here = new Set(others.map(p => p.id))
    for (const [id, m] of this.guests) if (!here.has(id)) { m.man.dispose(); this.guests.delete(id) }
    for (const p of others) { const m = this.guests.get(p.id); if (m) this.dressMan(m, p.look, p.gun, p.kit); else this.guests.set(p.id, this.hire(p.look, p.gun, p.kit)) }
    ;[...this.guests.values()].forEach((m, i) => m.man.root.position.set(SQUAD[i][0], 0, SQUAD[i][1]))
    this.show()
  }
  /** While classes are built, all guns and the parts stay at hand, so the next one lies there at once. Those of the classes come first. */
  private async hoard() {
    if (this.hoarded) return
    const look = { ...settings.look, camos: settings.camos }; let over = false, free = () => {}
    this.hoarded = () => { over = true; this.hoarded = null; leave('kit', false); free() }
    stay('kit', false); void bring('kit', false).catch(() => {})
    // What is thrown has two small sheets between all of it. They go first, or they would wait behind those of the guns.
    const small = [equipment('frag'), equipment('stun')]; await Promise.all(small.map(e => e.ready)).catch(() => {}); for (const e of small) e.dispose()
    if (over) return
    free = await stock(MAINS.map(id => ({ gun: look.gun, gunCamo: camoOf(id, look) })), settings.classes.list.map(c => c.gun), Promise.resolve()); if (over) free()
  }
  /** Which gun lies on the bench: -1 for the one chosen. The pistol is in every loadout, so it is only looked at. */
  shows = -1
  /** Lays this gun there with this kit on it, whatever is in hand. Without them it is the one in hand again. */
  lay(gun = -1, kit = -1) { if (gun === this.shows && kit === this.trying) return; this.shows = gun; this.trying = kit; if (this.bench || (this.building && this.gun)) void this.arm(); this.carry() }
  /** Your soldier has the same gun in the hands while a class is built, else the one of the class in hand. */
  private carry() { const mine = this.shot !== 'kit' || this.shows < 0; if (this.hero) this.dressMan(this.hero, { ...settings.look }, mine ? settings.gun : this.shows, mine ? settings.kit : Math.max(0, this.trying)) }
  /** Stands what is thrown, or the needle, on the bench, as many as one carries. What was there stays until the new one can be drawn. */
  item(kind: Kind | null, n = 1) {
    const key = kind ? `${kind}${n}` : ''; if (key === this.laid) return
    this.laid = key
    const all = kind ? Array.from({ length: n }, () => equipment(kind)) : []
    void Promise.all(all.map(e => e.ready)).then(() => {
      if (this.laid !== key) { for (const e of all) e.dispose(); return }
      for (const e of this.gear) { this.mat.remove(e); e.dispose() }
      this.gear = all
      all.forEach((e, i) => { e.position.set(0, -new THREE.Box3().setFromObject(e, true).min.y, (i - (n - 1) / 2) * APART); e.rotation.y = i * 2.2; this.mat.add(e) })
      if (kind && this.shot === 'gear') this.play('arm')
    }).catch(() => { if (this.laid === key) this.laid = '' })
  }
  /** Comes closer to one place of a kit, or looks at all of the gun again (-1). */
  regard(slot: number) { if (slot !== this.seen) this.glide = this.time + 1.4; this.seen = slot }
  /** Puts the gun on the bench. The one before stays until the new one can be drawn. */
  private async arm() {
    if (!this.on) return
    const id = this.shows < 0 ? settings.gun : this.shows, look = { ...settings.look, camos: settings.camos }, key = `${id}:${look.gun}:${camoOf(id, look)}`
    const kit = () => (this.trying >= 0 ? this.trying : this.shows >= 0 && this.shows !== settings.gun ? 0 : settings.kit)
    if (key === this.gunKey) { const g = this.gun; if (g?.id === id && kit() !== this.worn) { this.worn = kit(); await fitKit(g, this.worn, 0) } return }
    this.gunKey = key
    // Another gun: this one goes at once, so the name never stands beside the wrong one.
    if (this.gun && this.gun.id !== id) this.gun.root.visible = false
    // The light one is at hand and lies there until the whole one has come, which can take seconds the first time.
    const whole = this.made(id, look, key, kit, 0).catch(() => null)
    if (!(await Promise.race([whole, new Promise(r => setTimeout(r, 80))]))) this.put(await this.made(id, look, key, kit, 1), key)
    this.put(await whole, key)
    if (this.gun && this.gunKey === key && this.worn !== kit()) void this.arm()
  }
  /** One for the bench, light or whole, with its kit on and ready to be drawn. The kit may change while we wait for it. */
  private async made(id: number, look: Look & { camos: number[] }, key: string, kit: () => number, detail: number) {
    const g = await gun3D(id, look, 0, detail), b = new THREE.Box3().setFromObject(g.root, true); let on = -1
    while (this.gunKey === key && on !== kit()) await fitKit(g, (on = kit()), 0)
    if (this.gunKey === key && !detail) await this.view.learn(g.root, new AbortController().signal, breath)
    g.root.position.sub(b.getCenter(new THREE.Vector3())); return { g, on, long: b.max.z - b.min.z }
  }
  /** Lays it there in place of the one before, unless another is wanted by now. */
  private put(x: { g: Gun3D; on: number; long: number } | null, key: string) {
    if (!x) return
    if (this.gunKey !== key) { x.g.dispose(); return }
    const was = this.gun, { g } = x; this.gun = g; this.worn = x.on; this.stand.add(g.root)
    if (was) { this.stand.remove(was.root); was.dispose() }
    this.long = Math.max(0.6, x.long)
    if (was?.id !== g.id) { this.taken = this.time; this.rackedAt = this.bench ? 0 : 2; if (this.bench) this.play('raise') }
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
  /** The room is black and white everywhere. On the first page and behind the lists the people in it are too; where one dresses or builds something, that has its colours. */
  private print(k: number, aspect: number) {
    const look = this.view.look, home = this.shot === 'home', bare = home || this.shot === 'side', far = this.view.look.focus || this.eye.distanceTo(this.at)
    look.grey += (1 - look.grey) * (look.grey ? k : 1); look.bare += ((bare ? 1 : 0) - look.bare) * k; look.room += ((bare ? 5.6 : this.tight ? far + 0.45 : far + 0.7) - look.room) * k; look.word += ((home && this.word ? 1 : 0) - look.word) * (home ? k * 0.5 : Math.min(1, k * 4))
    const w = this.word; if (!w) return
    // It moves a little against the soldier when the camera sways: so it stands behind, not on the glass.
    const high = 0.185, wide = (high * w.wide) / aspect; this.view.written(w.map, 0.527 + this.lean.x * 0.006, 0.655 + this.lean.y * -0.004, wide, high)
  }
  frame(dt: number) {
    if (!this.on) return
    this.time += dt; shared.time.value = this.time
    const [, , rx, ry] = sticks(), cam = this.view.camera, s = SHOTS[this.shot], gun = this.tight, gear = this.shot === 'gear', part = this.shot === 'class' && this.gun ? SHOWS[this.seen] : undefined
    // Let go of it and it runs out slowly.
    if (rx) { this.want += rx * dt * 3.4; this.speed = rx * 3 } else if (!this.drag) { this.want += this.speed * dt; this.speed *= Math.exp(-dt * 3.2) }
    if (ry) this.closer(-ry * dt * 1.8)
    // Left alone, the gun of a class turns by itself, to and fro, so every part of it comes into view.
    this.still = rx || this.drag ? 0 : this.still + dt
    if ((this.shot === 'class' || gear) && this.still > 2.5) { const round = Math.round(this.want / (2 * Math.PI)) * 2 * Math.PI, to = part ? part[1] + Math.sin(this.time * 0.6) * 0.1 : Math.sin(this.time * 0.42) * 0.55; this.want += (round + to - this.want) * near(part ? 5 : 1.6, dt) }
    this.spin += (this.want - this.spin) * near(gun ? 9 : 6, dt)
    this.lean.x += (this.pointer.x - this.lean.x) * near(3, dt); this.lean.y += (this.pointer.y - this.lean.y) * near(3, dt)
    const k = near(4, dt), at = new THREE.Vector3(...s.at), to = new THREE.Vector3(...s.eye)
    // Every gun fills the same part of the screen, however long it is. That of a class lies in the space beside the lists and above the numbers, and so does the part of it one looks at.
    if (this.shot === 'sight') { if (this.gun) to.copy(this.gun.at.eye).add(this.gun.root.position).add(BENCH).add(new THREE.Vector3(0, 0.03, 0.2)); at.copy(to).z -= 1 } else if (gun) {
      const mine = this.shot === 'class' || gear, half = gear ? 0.21 : this.long * (mine ? 1.26 : 1) * (part ? part[2] : 1), far = half / Math.tan((s.fov * Math.PI) / 360), spot = new THREE.Vector3()
      if (part) spot.copy(this.gun!.at[part[0]]!).add(this.gun!.root.position).applyEuler(this.stand.rotation).add(this.stand.position).sub(BENCH)
      if (gear) at.copy(MAT).y += 0.065; else at.copy(BENCH).add(spot)
      to.copy(at).addScaledVector(BESIDE, far); at.addScaledVector(new THREE.Vector3(BESIDE.z, 0, -BESIDE.x).normalize(), -half * (mine ? 0.505 : ASIDE)); at.y -= mine ? half * (part ? part[3] : gear ? 0.17 : 0.1) : 0.03
    }
    const side = new THREE.Vector3().subVectors(at, to).normalize().cross(new THREE.Vector3(0, 1, 0))
    if (s.aside) { const high = to.distanceTo(at) * Math.tan((upright(s.fov) * Math.PI) / 360); at.addScaledVector(side, -s.aside[0] * high * cam.aspect); at.y -= s.aside[1] * high }
    // So close behind a sight the eye may only stir a little, or the mark leaves the glass.
    const sway = this.shot === 'sight' ? 0.06 : 1
    to.lerp(at, sway < 1 ? 0 : this.zoom * 0.42).addScaledVector(side, (this.lean.x * (gun ? 0.07 : 0.17) + Math.sin(this.time * 0.23) * 0.05) * sway); to.y += (-this.lean.y * 0.07 + Math.sin(this.time * 0.31) * 0.025) * sway
    this.eye.lerp(to, k); this.at.lerp(at, k); this.fov += (s.fov - this.fov) * k
    cam.position.copy(this.eye); cam.lookAt(this.at); this.view.setFov(this.fov)
    if (this.hero) {
      const h = this.hero.man
      h.root.position.copy(SPOT); if (!gun) h.root.rotation.y = this.spin
      h.doing.win = this.time < this.pose.until ? this.pose.move : -1; this.heard.frame(h.doing.win, h.rig.pos)
    }
    ;[...this.guests.values()].forEach((m, i) => { m.man.root.rotation.y = Math.atan2(SQUAD[i][0] - s.eye[0], SQUAD[i][1] - s.eye[2]) + SQUAD[i][2] })
    for (const m of [this.hero, ...this.guests.values()]) if (m?.man.root.visible) m.man.update(dt, cam.position)
    // The gun lies in its stand until it is turned: then it comes up.
    const up = this.flourish() ** 2.2, spin = gun ? this.spin + up * 1.5 : 0, lift = Math.min(1, Math.abs(Math.sin(spin / 2)) * 5)
    this.stand.position.copy(BENCH); this.stand.position.y += 0.03 + lift * 0.13; this.stand.rotation.set(0, spin, up * 0.25)
    this.stand.visible = !gear; this.mat.visible = gear; this.mat.position.copy(MAT); this.mat.rotation.y = spin
    this.view.look.focus = this.shot === 'sight' ? 0 : gun ? this.eye.distanceTo(gear ? MAT : BENCH) : this.eye.distanceTo(new THREE.Vector3(SPOT.x, 1.4, SPOT.z))
    this.hung.rotation.set(Math.sin(this.time * 1.35) * 0.035 + Math.sin(this.time * 0.41) * 0.02, this.time * 0.02, Math.cos(this.time * 1.21) * 0.02)
    this.lamps(s.key ?? 1); this.print(near(5, dt), cam.aspect)
    this.studio.frame()
    this.motes?.update(this.time, this.view.renderSize.height, cam.fov)
  }
}
