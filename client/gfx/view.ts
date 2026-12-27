/** The picture: draws the world, then the hands on top, then what light does in air and in corners, movement, glow, film, and what being hurt does to the eyes. */
import * as THREE from 'three'
import { AIRY, deep, eyes } from './air.ts'
import { sighted, upright } from './angle.ts'
import { DEFAULT_FIT, renderDimensions } from './auto.ts'
import { breath } from './breath.ts'
import { compose, Lens, glassReady } from './lens.ts'
import { setAnisotropy, shared } from './materials.ts'
import { Motion, WAY } from './motion.ts'
import { asset } from '../file.ts'
import { byMaterial, byProgram, mendNumbers } from './numbers.ts'
import { Pace } from './pace.ts'
import { compile, compiled, HELD, linked, Painter, probeTargets, Stage } from './passes.ts'
import type { Pack } from './pack.ts'
import { quick, type Quick } from './quick.ts'
import { Shade } from './shade.ts'
import { sheets } from './soldier/sheets.ts'
import { press } from './squeeze.ts'
import { settings } from '../settings.ts'
import { walk } from './walk.ts'
import type { World } from './world.ts'

export type Quality = 'competitive' | 'balanced' | 'cinematic'
/** `falls` is how much rain or snow there is. `turns` and `steps` are how finely corners are looked at, `shafts` how many places along each ray ask whether the sun gets there, `mirror` how many steps a ray takes to find what a pool mirrors. */
export const QUALITY = {
  competitive: { samples: 2, scale: 1, shadow: 2048, glow: 5, turns: 1, steps: 3, shafts: 6, mirror: 12, motion: 0, slim: true, props: true, grain: 0, falls: 0.5, frames: 144 },
  balanced: { samples: 4, scale: 1, shadow: 4096, glow: 6, turns: 2, steps: 3, shafts: 10, mirror: 18, motion: 1, slim: true, props: true, grain: 0.014, falls: 1, frames: 100 },
  cinematic: { samples: 4, scale: 1.25, shadow: 4096, glow: 7, turns: 3, steps: 4, shafts: 18, mirror: 28, motion: 1.25, slim: false, props: true, grain: 0.02, falls: 1.5, frames: 60 },
} as const

THREE.DefaultLoadingManager.setURLModifier(asset)

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(75, 1, 0.06, 900)
  /** Sees only what the player holds, with a longer lens so it does not stretch. */
  readonly near = new THREE.PerspectiveCamera(56, 1, 0.01, 12)
  /** What the eyes feel, each from 0 to 1. `dying` is being close to it, `gone` is being dead, `dazed` a stun, `slow` is slow motion, `cine` a filmed moment, `aim` looking down the sights,
   *  `water` having the head under it, `drops` rain on the lens. `focus` is how many metres away things are sharp when the rest should be soft, 0 is everything. */
  readonly look = { hurt: 0, dying: 0, flash: 0, exposure: 1, dark: 0, blur: 0, gone: 0, dazed: 0, slow: 0, cine: 0, aim: 0, water: 0, drops: 0, focus: 0, /** The menus in black and white: how much of its colour the room has lost, and how much whoever stands in it, how far away the room begins, and how plain the word on it is. */ grey: 0, bare: 0, room: 5, word: 0 }
  /** The word behind the soldier, and where it stands on the picture: its middle, and how wide and high it is. */
  written(what: THREE.Texture | null, x = 0.5, y = 0.5, w = 1, h = 1) { const u = this.lens.print.uniforms; u.uWord.value = what; u.uWordAt.value.set(x, y, w, h) }
  /** Set for one frame when the camera jumps to another place, so nothing smears from there to here. */
  cut = false
  /** Draws a small picture of how far heat and shock push the picture aside, red across and green up, as parts of its size. */
  warps: { draw(r: THREE.WebGLRenderer, eye: THREE.Camera, w: number, h: number): THREE.Texture | null; warm(r: THREE.WebGLRenderer, eye: THREE.Camera): Promise<unknown> } | null = null
  /** Draws what lies over the finished picture, straight to the screen. */
  over: ((r: THREE.WebGLRenderer) => void) | null = null
  private warp: THREE.Texture | null = null
  quality: Quality = 'balanced'
  /** Active 3D render dimensions, separate from the full-resolution canvas used by the HUD. */
  readonly renderSize = { width: 1, height: 1 }
  private fit: { maxDpr: number; maxPixels: number; sharedMemory: boolean } = { ...DEFAULT_FIT }
  readonly pace = new Pace()
  /** Whether what is settled goes to the card the short way. */
  readonly quick: Quick
  handsOn = true
  /** The card has thrown everything away: another program took it, it ran full, or the machine slept. Nothing is drawn until it is back, and `onBack` has to build the place anew. */
  lost = false; onLost: (() => void) | null = null; onBack: (() => void) | null = null
  /** How strongly fast turns smear, as the player likes it. */
  motion = 0.2
  /** How light the player wants the picture, 1 as it was made. */
  bright = 1
  /** Everyone who can be seen. Movement never smears them. */
  people: readonly THREE.Object3D[] = []
  /** Something the camera flies along with. It is not smeared either: only the world rushes past. */
  beside: THREE.Object3D | null = null
  private place: World | null = null
  private painter!: Painter; private stage!: Stage; private shade!: Shade; private moving!: Motion; private lens!: Lens
  private mix = compose(WAY)
  private last = 0; private sunAt = new THREE.Vector3(); private back = new THREE.Vector3(); private focus = new THREE.Vector3()
  /** Drawn before everything see-through, to take the depth of what is solid. */
  private mark = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false }))

  /** Where the solid props are drawn, among all that is solid. */
  private shelf = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }))

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.autoClear = false; this.renderer.setOpaqueSort(byProgram)
    this.renderer.info.autoReset = false
    // Asked of every program, that would make the page wait for the card each time. `compiled` looks after it.
    this.renderer.debug.checkShaderErrors = false
    this.quick = quick(this.renderer); this.painter = new Painter(this.renderer)
    probeTargets(this.renderer)
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()))
    this.near.layers.set(1)
    press.start(this.renderer); sheets.start(this.renderer); this.pace.start(this.renderer.getContext() as WebGL2RenderingContext)
    this.mark.frustumCulled = false; this.mark.renderOrder = -1e6; this.mark.onBeforeRender = () => this.stage.takeDepth()
    this.shelf.frustumCulled = this.shelf.visible = false; this.shelf.geometry.setDrawRange(0, 0); this.shelf.onBeforeRender = (_r, _s, cam) => this.quick.many(this.place!.shelf.children as Pack[], cam, this.scene)
    this.scene.add(this.mark, this.shelf)
    // They throw their shadows like everybody else.
    const { shadowMap } = this.renderer, cast = shadowMap.render
    shadowMap.render = (lights, scene, cam) => { const own = this.shelf.visible ? this.place!.shelf : null; if (own) own.visible = true; cast.call(shadowMap, lights, scene, cam); if (own) own.visible = false }
    // Somebody who pulls at the window gets the picture stretched until they stop, and then one of the right size.
    let pulled = 0; addEventListener('resize', () => { clearTimeout(pulled); pulled = window.setTimeout(() => this.resize(), 80) })
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.onLost?.() })
    // Three.js brings itself back first, because it listened first.
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; probeTargets(this.renderer); press.start(this.renderer); sheets.start(this.renderer); this.pace.start(this.renderer.getContext() as WebGL2RenderingContext); this.place = null; this.resize(); this.onBack?.() })
    this.setQuality(this.quality)
  }
  /** Sets quality and picture-size ceiling together, resizing only if something actually changed. */
  configure(q: Quality, fit: { maxDpr: number; maxPixels: number; sharedMemory: boolean }) {
    const same = q === this.quality && this.fit.maxDpr === fit.maxDpr && this.fit.maxPixels === fit.maxPixels && this.fit.sharedMemory === fit.sharedMemory
    if (same) return
    this.fit = { ...fit }; this.setQuality(q)
  }
  get sharedMemory() { return this.fit.sharedMemory }
  /** Shadow map resolution: shared-memory laptops stay at 2048 to save 50 MB of memory and 48 MB/frame of copies; discrete cards keep the quality's full size. */
  get shadowSize() { const s = QUALITY[this.quality].shadow; return this.fit.sharedMemory ? Math.min(s, 2048) : s }
  setQuality(q: Quality) { this.quality = q; this.pace.reset(); this.place?.shade.fit(this.shadowSize); this.resize() }
  resize() {
    const q = QUALITY[this.quality], maxSide = this.renderer.capabilities.maxTextureSize || 4096
    const { screenW, screenH, renderW: w, renderH: h } = renderDimensions(innerWidth, innerHeight, devicePixelRatio || 1, q.scale, this.fit.maxDpr, this.fit.maxPixels, maxSide)
    this.renderSize.width = w; this.renderSize.height = h
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(screenW, screenH, false)
    const old = [this.shade, this.moving, this.lens]; this.stage?.dispose()
    this.stage = new Stage(this.renderer, w, h, q.samples, q.slim); this.shade = new Shade(w, h, q); this.moving = new Motion(w, h, q.motion > 0); this.lens = new Lens(w, h, q.glow)
    deep.uDeep.value = this.stage.pic.depthTexture; deep.uShot.value = this.stage.pic.texture
    this.camera.aspect = this.near.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix(); this.near.updateProjectionMatrix()
    this.settle()
    // The new passes take over the programs of the old ones, so those go last. What is new for this quality is built now and not with the next picture.
    if (this.place) this.films()
    for (const x of old) x?.dispose()
  }
  /** A field of view across the screen, as players set it, for a 16:9 screen. */
  setFov(across: number, zoom = 1) {
    const up = upright(across, zoom); sighted(up)
    if (Math.abs(this.camera.fov - up) > 0.01) { this.camera.fov = up; this.camera.updateProjectionMatrix() }
  }
  /** Tells the picture where it is: its air, light, weather and colours. Null while there is no place. */
  world(w: World | null) { this.place = w; this.mark.visible = w?.map.water !== undefined; this.settle() }
  /** Has the card build what the whole picture goes through, which is the same everywhere. */
  films() { const { shade, moving, lens, painter: p } = this; p.warm([...shade.all, ...moving.all, this.mix, ...lens.all], shade.out); p.warm(lens.last, null) }
  /** Compiles everything in the scene as it will really be drawn, and waits for its pictures, so nothing stops or stays black during a match. With `off` it ends at once: what comes next does not wait for what nobody will see. */
  async warm(off?: AbortSignal) {
    const gone = new Promise<void>(r => off?.addEventListener('abort', () => r(), { once: true }))
    await Promise.race([gone, Promise.all([press.settled(), glassReady()])]); if (off?.aborted) return
    this.films(); let made = new Set<THREE.Material>()
    await Promise.race([gone, Promise.all([this.compile(this.scene, off).then(m => this.compiled(made = m, off)), this.warps?.warm(this.renderer, this.camera)]).catch(() => {})])
    if (off?.aborted) return
    mendNumbers(this.renderer, made); this.place?.shelf.children.sort((a, b) => byMaterial((a as Pack).material, (b as Pack).material))
  }
  /** The two halves of it, for a part of the scene: what the card can begin with, and the wait until it is done. */
  compile(of: THREE.Object3D, off?: AbortSignal) { return compile(this.renderer, this.scene, this.camera, of, () => this.stage.aimAt(), off) }
  /** Has the card build the programs of things nobody sees yet, one after the other. Drawn later, they are there. A program can hold the picture for a tenth of a second: `rest` ends when that hurts least. */
  async learn(of: THREE.Object3D, off: AbortSignal, rest: () => Promise<unknown>) {
    const things: THREE.Object3D[] = []; of.traverse(o => { if ((o as THREE.Mesh).material) things.push(o) })
    for (const o of things) {
      await rest(); off.throwIfAborted()
      await linked(this.renderer, [...await this.compile({ traverse: (f: (o: THREE.Object3D) => void) => f(o) } as THREE.Object3D, off)])
    }
  }
  /** One whole picture that nobody sees, and what only some pictures need besides: the smear of a fast turn, the softness down the sights. A card is through with a program only when it is first used, and that must not be in the middle of a match. */
  once() {
    const { painter: p, stage, shade, moving, lens } = this; this.handsOn = true; this.draw(0); this.handsOn = false
    moving.draw(p, stage, shade); lens.focus(p, stage.w, stage.h, shade.near2.texture, this.focus)
  }
  compiled(made: Iterable<THREE.Material>, off?: AbortSignal) { return compiled(this.renderer, made, off) }
  /** Draws what hangs on `of` once, shown or not, a few things at a time. The first time a shape is drawn it goes to the card, and that must not all fall into one frame. Only while nothing else is drawn. */
  async rehearse(of: THREE.Object3D, off?: AbortSignal) {
    const was = new Map<THREE.Object3D, readonly [number, boolean]>(), mine: THREE.Object3D[] = [], eye = new THREE.OrthographicCamera(-400, 400, 400, -400, -600, 600)
    this.scene.traverse(o => { if ((o as THREE.Mesh).material) { was.set(o, [o.layers.mask, o.visible]); o.layers.mask = 0 } })
    of.traverse(o => { if (was.has(o)) { mine.push(o); o.visible = true } })
    eye.rotation.x = -Math.PI / 2; eye.updateMatrixWorld()
    try {
      for (let i = 0; i < mine.length && !off?.aborted; i += 4) {
        const few = mine.slice(i, i + 4); for (const o of few) o.layers.mask = 1
        this.stage.aimAt(); this.renderer.render(this.scene, eye); this.renderer.setRenderTarget(null)
        for (const o of few) o.layers.mask = 0
        await breath()
      }
    } finally { for (const [o, [mask, visible]] of was) { o.layers.mask = mask; o.visible = visible } }
  }
  private settle() { this.shade.world(this.place, shared.probes, shared); this.lens.grade(this.place?.film) }

  draw(time: number) {
    if (this.lost) return
    const r = this.renderer, { stage, shade, moving, lens, painter: p, camera: cam, look: k, place } = this, q = QUALITY[this.quality], dt = Math.min(0.1, Math.max(0, time - this.last)); this.last = time
    this.pace.begin(performance.now())
    if (place) { place.fixed.visible = true; place.update(dt, time, cam) }
    stage.part(this.pace.part)
    // Rain hangs in the air in slow motion.
    place?.falls.update(dt * (1 - k.slow * 0.8), cam, q.falls, stage.h); place?.halos.update(stage.w, stage.h)
    deep.uDeepIn.value.set(1 / stage.width, 1 / stage.height, cam.near, cam.far); deep.uDeepTo.value.set(stage.w / stage.width, stage.h / stage.height)
    eyes.uEyes.value = lens.seen; eyes.uEyesAt.value = k.exposure
    r.info.reset()
    this.solid()
    // Nothing that is held or hangs in the air is among what stands still.
    if (place) place.fixed.visible = false
    if (this.handsOn) this.held()
    stage.finish()
    shade.draw(p, stage, place, cam, this.near)
    if (this.cut) { moving.forget(); lens.fresh = true; this.cut = false }
    // Films smear more, but nobody should have to guess what they show. As the player finds it, a fast turn leaves a hint of it near the edges and no more: what one looks for must stay to be seen. Down the sights nothing does.
    const wish = this.motion ? Math.max(this.motion, k.cine * 0.3) : 0
    moving.watch(cam, dt, wish * q.motion * 0.04 * (1 - k.aim), 0.2 * wish * wish, Math.max(k.cine * 0.5, Math.min(1, Math.max(0, wish * 2 - 1))))
    if (moving.on) moving.draw(p, stage, shade)
    this.join(); this.air()
    this.warp = this.warps?.draw(r, cam, stage.w, stage.h) ?? null
    if (place) place.fixed.visible = true
    lens.glow(p, stage.w, stage.h, dt); lens.even(p, stage.w, stage.h)
    // Under a scope or in a fight nothing far away may go soft. Only filmed moments and menus have a focus.
    this.focus.set(k.focus, k.focus > 0 ? 0.55 + k.cine * 0.35 : 0, q.motion ? k.aim * 0.7 : 0)
    if (this.focus.y + this.focus.z > 0.01) lens.focus(p, stage.w, stage.h, shade.near2.texture, this.focus); else this.focus.setScalar(0)
    this.feel(); lens.bright(this.bright)
    const ratio = stage.w / Math.max(1, r.domElement.width), sharp = ratio < 0.98 ? Math.min(0.18, 0.09 + (1 - ratio) * 0.22) : 0.09
    lens.finish(p, stage.w, stage.h, shade.near2.texture, stage.pic.depthTexture!, time, sharp, q.grain)
    this.over?.(r); this.pace.end(performance.now())
  }
  private solid() {
    this.renderer.shadowMap.needsUpdate = true
    this.stage.begin()
    const own = this.place?.shelf; if (own) { own.visible = false; this.shelf.visible = true }
    // Once a picture, and not again for the hands and the smoke.
    this.scene.matrixWorldAutoUpdate = false; walk(this.scene)
    this.renderer.render(this.scene, this.camera)
    if (own) { own.visible = true; this.shelf.visible = false }
  }
  private held() {
    const gl = this.renderer.getContext(), env = this.scene.background
    this.near.position.copy(this.camera.position); this.near.quaternion.copy(this.camera.quaternion)
    gl.depthRange(0, HELD)
    this.renderer.render(this.scene, this.near)
    gl.depthRange(0, 1)
    this.scene.background = env
  }
  /** Smoke, fire and sparks (layer 2), over the joined picture, so they cover dark corners and smear too: they need no edges of their own, and are far cheaper this way. They look up the depth themselves. */
  private air() {
    this.renderer.setRenderTarget(this.lens.whole)
    this.camera.layers.set(AIRY)
    this.renderer.render(this.scene, this.camera)
    this.camera.layers.set(0)
  }
  /** Light in the air, dark in the corners and movement, over the picture. */
  private join() {
    const { stage, shade, moving, camera: cam, near } = this, u = this.mix.uniforms, out = shade.out
    u.uTex.value = stage.pic.texture; u.uDeep.value = stage.pic.depthTexture; u.uShade.value = out.texture; u.uNear2.value = shade.near2.texture; u.uMoved.value = moving.out?.texture ?? stage.pic.texture
    u.uSize2.value.set(shade.w, shade.h); u.uPart2.value.set(shade.w / out.width, shade.h / out.height); u.uTexel2.value.set(0.5 / out.width, 0.5 / out.height)
    u.uEnds.value.set(cam.near, cam.far, near.near, near.far); u.uMoves.value = moving.on ? 1 : 0
    u.uBefore.value.copy(moving.before); u.uRays.value.copy(moving.rays); u.uOpen.value.copy(moving.open); u.uEyeTo.value = cam.matrixWorld
    let n = 0; if (moving.on) for (const o of this.beside ? [this.beside, ...this.people] : this.people) if (o.visible && n < 8) (u.uMen.value as THREE.Vector3[])[n++].copy(o.position)
    u.uMany.value = n
    this.painter.draw(this.mix, this.lens.whole, stage.w, stage.h)
  }
  private feel() {
    const u = this.lens.print.uniforms, k = this.look, cam = this.camera
    u.uExposure.value = k.exposure; u.uHurt.value = k.hurt; u.uNearDeath.value = k.dying; u.uFlash.value = settings.dimFlashes ? Math.min(0.05, k.flash * 0.2) : k.flash; u.uDark.value = k.dark; u.uBlur.value = k.blur
    u.uWarp.value = this.warp; u.uWarps.value = this.warp ? 1 : 0; u.uCine.value = k.cine; u.uGone.value = k.gone; u.uDazed.value = k.dazed; u.uSlow.value = k.slow; u.uWater.value = k.water; u.uDrops.value = Math.max(k.drops, this.place?.falls.drops ?? 0); u.uAspect.value = cam.aspect; u.uFocus.value.copy(this.focus)
    u.uGrey.value.set(k.grey, k.bare, k.word, 0); u.uSplit.value.set(k.room, k.room * 1.25)
    if (!this.place) { u.uSunAt.value.set(0, 0, 0); return }
    const dir = this.sunAt.set(...this.place.map.sun).normalize(), ahead = -dir.dot(this.back.setFromMatrixColumn(cam.matrixWorld, 2))
    dir.multiplyScalar(500).add(cam.position).project(cam)
    u.uSunAt.value.set(dir.x * 0.5 + 0.5, dir.y * 0.5 + 0.5, ahead > 0 ? 1 : 0); u.uSunC.value.setRGB(...this.place.map.sunColor).multiplyScalar(0.4)
  }
}
export { AIRY, Pace }
