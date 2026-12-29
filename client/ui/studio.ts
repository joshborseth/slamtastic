/** Small live pictures for the tiles in the locker and the class editor: the thing itself, drawn in the light of the gun room and copied into a canvas of the page. */
import * as THREE from 'three'
import { FILM } from '../gfx/film.ts'
import { shared } from '../gfx/materials.ts'
import { FULL, Painter, pass, probeTargets } from '../gfx/passes.ts'
import type { View } from '../gfx/view.ts'
import type { World } from '../gfx/world.ts'

/** What is on one picture. `live` ones move, the others are drawn once. `once` is a thing that several pictures share: each is drawn as soon as it is made. `bright` turns the lamps up for dark things. `size` is for pictures that are kept, whatever canvas they were made for. `done` is told when it has been drawn, and `gone` gives back what it took. */
export type Subject = { thing: THREE.Object3D; eye: THREE.Vector3; at: THREE.Vector3; fov: number; bright?: number; live?: boolean; once?: boolean; size?: [number, number]; done?: () => void; gone?: () => void }
type Tile = { canvas: HTMLCanvasElement; make: () => Promise<Subject>; ink: CanvasRenderingContext2D; subject: Subject | null; due: boolean; drawn?: () => void }
/** How many are drawn in one frame, how big one may get, and the sheet they are drawn on, which is the most for those that say their own size. */
const AT_ONCE = 3, MOST = 320, SHEET = [640, 400] as const
/** Where the lamps stand as seen from the camera, in parts of its distance, then their strength and colour. */
const LAMPS = [[-0.75, 0.7, 0.8, 5, 1, 0.93, 0.84], [0.8, 0.6, -0.8, 7, 0.6, 0.8, 1]]

const print = pass(/* glsl */ `uniform sampler2D uTex; uniform vec4 uCut; uniform float uExposure; ${FILM}
  void main() { vec4 c = textureLod( uTex, uCut.xy + vUv * uCut.zw, 0.0 ); gl_FragColor = vec4( film( c.rgb * uExposure ), c.a ); }`,
{ uTex: { value: null }, uFilm: { value: null }, uExposure: { value: 1 }, uCut: { value: new THREE.Vector4(0, 0, 1, 1) } }, { blending: THREE.NoBlending })

export class Studio {
  private tiles: Tile[] = []; private next = 0; private group = new THREE.Group(); private painter: Painter; private paper: THREE.WebGLRenderTarget | null = null
  private cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20); private light = new THREE.Vector3()
  constructor(private view: View) { this.painter = new Painter(view.renderer); this.cam.layers.set(1); this.group.visible = false }
  /** Fills these canvases from now on, in this order. Things in the pictures live on layer 1, where the room itself cannot be seen. */
  async open(list: { canvas: HTMLCanvasElement; make: () => Promise<Subject> }[], place: World) {
    this.close()
    print.uniforms.uFilm.value = place.film; print.uniforms.uExposure.value = place.map.exposure
    this.view.scene.add(this.group)
    const mine: Tile[] = (this.tiles = list.map(x => ({ ...x, ink: x.canvas.getContext('2d')!, subject: null, due: true })))
    // One after the other: the first ones are seen at once, and no frame has to make them all.
    for (const t of mine) {
      // One that cannot be made stays empty, and the rest still come.
      const s = await t.make().catch(() => null)
      if (this.tiles !== mine) { s?.gone?.(); return }
      if (!s) { t.due = false; continue }
      s.thing.visible = false; this.group.add(s.thing); t.subject = s
      if (s.once) { await new Promise<void>(r => { t.drawn = r }); if (t.subject) { t.subject = null; if (s.gone) { this.group.remove(s.thing); s.gone() } } }
    }
  }
  close() {
    for (const t of this.tiles) { t.subject?.gone?.(); t.subject = null; t.drawn?.() }
    this.tiles = []; this.group.clear(); this.view.scene.remove(this.group)
    this.paper?.dispose(); this.paper = null
    print.uniforms.uTex.value = print.uniforms.uFilm.value = null
  }
  /** True while locker tiles are still rendering or hold an animated camo. */
  get busy() { return this.tiles.some(t => t.due || t.subject?.live) }
  /** They have changed: draws them all again. */
  again() { for (const t of this.tiles) t.due = true }
  /** Before the big picture is drawn, which then covers the corner used here. */
  frame() {
    const r = this.view.renderer, screen = r.domElement
    for (let k = this.tiles.length, left = AT_ONCE; k > 0 && left > 0; k--) {
      const t = this.tiles[this.next %= this.tiles.length], s = t.subject; this.next++
      if (!s || !(t.due || s.live)) continue
      const box = t.canvas.getBoundingClientRect(), frame = t.canvas.closest('.shelf')?.getBoundingClientRect()
      if (box.width < 4 || (!s.once && frame && (box.bottom < frame.top || box.top > frame.bottom))) continue
      const sharp = Math.min(devicePixelRatio, 2), [w, h] = (s.size ?? [box.width * sharp, box.height * sharp]).map((n, i) => Math.min(s.size ? SHEET[i] : MOST, i ? screen.height : screen.width, Math.round(n)))
      if (t.canvas.width !== w || t.canvas.height !== h) { t.canvas.width = w; t.canvas.height = h }
      this.shoot(s, w, h)
      t.ink.clearRect(0, 0, w, h); t.ink.drawImage(screen, 0, screen.height - h, w, h, 0, 0, w, h)
      t.due = false; t.canvas.classList.add('done'); left--; s.done?.(); t.drawn?.()
    }
  }
  private shoot(s: Subject, w: number, h: number) {
    const r = this.view.renderer, { cam, light } = this
    const caps = probeTargets(r), paper = (this.paper ??= new THREE.WebGLRenderTarget(...SHEET, { ...(caps.half ? FULL : {}), samples: Math.min(4, caps.half ? Math.max(0, caps.msaaHalf) : caps.msaaByte) }))
    cam.position.copy(s.eye); cam.lookAt(s.at); cam.fov = s.fov; cam.aspect = w / h; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    // Its own lamps, the same for every picture: a warm one over the shoulder, a cold one behind.
    const at = shared.flareAt.value, tint = shared.flareTint.value, was = [at.slice(), tint.slice(), shared.flares.value] as const, far = s.eye.distanceTo(s.at)
    LAMPS.forEach(([x, y, z, k, ...color], i) => { light.set(x, y, z).multiplyScalar(far).applyQuaternion(cam.quaternion).add(s.at); const reach = 4 * far, power = k * far * far * (s.bright ?? 1); at.set([light.x, light.y, light.z, reach], i * 4); tint.set([...color.map(c => c * power), 1], i * 4) })
    shared.flares.value = LAMPS.length
    s.thing.visible = this.group.visible = true; this.group.updateMatrixWorld(true)
    paper.viewport.set(0, 0, w, h); r.setRenderTarget(paper); r.setClearColor(0, 0); r.clear(); r.render(this.view.scene, cam)
    s.thing.visible = this.group.visible = false
    at.set(was[0]); tint.set(was[1]); shared.flares.value = was[2]
    print.uniforms.uTex.value = paper.texture; print.uniforms.uCut.value.set(0, 0, w / SHEET[0], h / SHEET[1])
    r.setViewport(0, 0, w, h); this.painter.draw(print, null); r.setViewport(0, 0, r.domElement.width, r.domElement.height)
  }
}
