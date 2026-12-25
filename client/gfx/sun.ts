/** The sun's shadows. What never moves is drawn into them once and copied each frame, so only people, crowns and other moving things cost anything. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'

/** A picture of depth and nothing else. Three.js always gives one a colour picture too, which at this size takes as much of the card as the depth, and nobody looks at it: it goes back at once. */
function depthOnly(size: number, renderer: THREE.WebGLRenderer) {
  const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType), t = new THREE.WebGLRenderTarget(size, size, { depthTexture, format: THREE.RedFormat, generateMipmaps: false })
  depthTexture.compareFunction = THREE.LessEqualCompare; depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter
  renderer.initRenderTarget(t)
  const gl = renderer.getContext() as WebGL2RenderingContext, own = renderer.properties, state = renderer.state as unknown as { bindFramebuffer(target: number, f: WebGLFramebuffer | null): void }
  state.bindFramebuffer(gl.FRAMEBUFFER, (own.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
  gl.deleteTexture((own.get(t.texture) as { __webglTexture: WebGLTexture }).__webglTexture)
  state.bindFramebuffer(gl.FRAMEBUFFER, null)
  return t
}

/** Three.js turns its few looks at the shadow by another angle for every pixel, which shows as a fine grain. Four looks between the texels, weighted right, give an even edge three texels wide. */
const chunk = THREE.ShaderChunk as Record<string, string>
chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(/float radius = shadowRadius \* texelSize\.x;[\s\S]*?\) \* 0\.2;/, /* glsl */ `
  vec2 spot = shadowCoord.xy * shadowMapSize + 0.5, base = floor( spot ), f = spot - base; base = ( base - 0.5 ) * texelSize;
  vec2 w0 = 3.0 - 2.0 * f, w1 = 1.0 + 2.0 * f, a = ( ( 2.0 - f ) / w0 - 1.0 ) * texelSize, b = ( f / w1 + 1.0 ) * texelSize;
  shadow = ( w0.x * w0.y * texture( shadowMap, vec3( base + a, shadowCoord.z ) ) + w1.x * w0.y * texture( shadowMap, vec3( base + vec2( b.x, a.y ), shadowCoord.z ) )
    + w0.x * w1.y * texture( shadowMap, vec3( base + vec2( a.x, b.y ), shadowCoord.z ) ) + w1.x * w1.y * texture( shadowMap, vec3( base + b, shadowCoord.z ) ) ) / 16.0;`)

const MANY = 96
/** Squares of the shadow map: left, bottom, right and top of each, in texels. */
class Spots {
  many = 0; full = false
  private at = new Int32Array(4 * MANY)
  add(x0: number, y0: number, x1: number, y1: number) {
    const { at } = this; let i = 0
    for (; i < this.many * 4; i += 4) if (at[i] <= x0 && at[i + 1] <= y0 && at[i + 2] >= x1 && at[i + 3] >= y1) return
    if (this.many === MANY) { this.full = true; return }
    at[i] = x0; at[i + 1] = y0; at[i + 2] = x1; at[i + 3] = y1; this.many++
  }
  clear() { this.many = 0; this.full = false }
  /** One around several that lie close together, for as long as that is no more to mend. Says how much of the map they are. */
  join(size: number) {
    const { at } = this, area = (x0: number, y0: number, x1: number, y1: number) => (x1 - x0) * (y1 - y0), own = (i: number) => area(at[i], at[i + 1], at[i + 2], at[i + 3])
    for (let i = 0; i < this.many * 4; i += 4) for (let k = i + 4; k < this.many * 4; k += 4) {
      const x0 = Math.min(at[i], at[k]), y0 = Math.min(at[i + 1], at[k + 1]), x1 = Math.max(at[i + 2], at[k + 2]), y1 = Math.max(at[i + 3], at[k + 3])
      if (area(x0, y0, x1, y1) > own(i) + own(k)) continue
      at.set([x0, y0, x1, y1], i); at.copyWithin(k, --this.many * 4, this.many * 4 + 4); i = -4; break
    }
    let all = 0; for (let i = 0; i < this.many * 4; i += 4) all += own(i)
    return all / size / size
  }
  each(f: (x0: number, y0: number, x1: number, y1: number) => void) { const { at } = this; for (let i = 0; i < this.many * 4; i += 4) f(at[i], at[i + 1], at[i + 2], at[i + 3]) }
}
const ball = new THREE.Sphere()
/** The sun that shines just now. It hears of everything that is drawn into its shadows. */
let sunny: Sun | null = null
THREE.Object3D.prototype.onBeforeShadow = function (this: THREE.Object3D) { const o = this as THREE.SkinnedMesh; sunny?.touch(o.frustumCulled ? o.boundingSphere ?? o.geometry.boundingSphere : null, o.matrixWorld) }
/** For what draws many things at once: one of them, with a ball around it, threw its shadow here. */
export const threw = (own: THREE.Sphere, at: THREE.Matrix4) => sunny?.touch(own, at)
/** The `onBeforeShadow` of what is always moving in the same places, or belongs to something that tells for it. */
export const told = () => {}

export class Sun {
  readonly sun: THREE.DirectionalLight
  private kept?: THREE.WebGLRenderTarget
  /** What `settle` was given, to do it again when the map gets another size. */
  private still?: Parameters<Sun['settle']>
  private copying = false
  /** Where something threw its shadow in the last picture, and where something always does: only there the map has to be mended before the next one. `lost` is when nobody knows. */
  private spots = new Spots(); private always = new Spots(); private lost = false

  constructor(map: GameMap, size: number, private renderer: THREE.WebGLRenderer) {
    const sun = (this.sun = new THREE.DirectionalLight(new THREE.Color(...map.sunColor), 1))
    const dir = new THREE.Vector3(...map.sun).normalize(), [bx0, bz0, bx1, bz1] = map.bounds, mid = new THREE.Vector3((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2)
    sun.position.copy(mid).addScaledVector(dir, 90); sun.target.position.copy(mid)
    sun.castShadow = true
    const r = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 2, cam = sun.shadow.camera
    cam.left = -r; cam.right = r; cam.top = r * 0.86; cam.bottom = -r * 0.86; cam.near = 1; cam.far = 190; cam.updateProjectionMatrix()
    this.size(size)
    // It must light every layer: Three.js looks up each material's program anew whenever the number of lights changes from one drawing of the scene to the next, which cost half of the page's work.
    sun.layers.enableAll()
    // Three.js asks for this just before it draws the first shadow. The moment to put back what stands still.
    const own = sun.shadow.updateMatrices.bind(sun.shadow)
    sun.shadow.updateMatrices = light => { own(light); if (this.copying) this.mend() }
  }

  private size(n: number) {
    const s = this.sun.shadow, cam = s.camera; s.mapSize.setScalar(n); s.map = depthOnly(n, this.renderer)
    // As far as those looks reach, whatever the slope.
    s.bias = 0; s.normalBias = ((cam.right - cam.left) / n) * 1.7
  }
  /** Another size, for another quality. */
  fit(n: number) { if (n === this.sun.shadow.mapSize.x || !this.still) return; this.drop(); this.size(n); this.always.clear(); this.settle(...this.still) }
  private copy(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, ...only: Spots[]) {
    const { renderer } = this, gl = renderer.getContext() as WebGL2RenderingContext, fb = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    const state = renderer.state as unknown as { bindFramebuffer(target: number, f: WebGLFramebuffer | null): void }, put = (x0: number, y0: number, x1: number, y1: number) => gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(from)); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(to))
    if (only.length) for (const s of only) s.each(put); else put(0, 0, from.width, from.height)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  }
  /** What moved over the map goes, and the shadows of what stands still are whole again. */
  private mend() {
    const { spots, always, kept } = this, map = this.sun.shadow.map as THREE.WebGLRenderTarget
    this.renderer.state.setScissorTest(false)
    if (this.lost || spots.full || always.full) this.copy(kept!, map); else this.copy(kept!, map, always, spots)
    this.lost = false; spots.clear()
  }
  /** The square of the map that something of this size can throw a shadow on. */
  private spot(to: Spots, { center: c, radius: r }: THREE.Sphere) {
    const cam = this.sun.shadow.camera, size = this.sun.shadow.mapSize.x, m = cam.matrixWorldInverse.elements, w = size / (cam.right - cam.left), h = size / (cam.top - cam.bottom), end = (n: number) => Math.max(0, Math.min(size, n))
    const x = (m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12] - cam.left) * w, y = (m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13] - cam.bottom) * h, x0 = end(Math.floor(x - r * w) - 2), x1 = end(Math.ceil(x + r * w) + 2), y0 = end(Math.floor(y - r * h) - 2), y1 = end(Math.ceil(y + r * h) + 2)
    if (x1 > x0 && y1 > y0) to.add(x0, y0, x1, y1)
  }
  /** Something drew its shadow. Without a ball around it nobody knows how far it reaches. */
  touch(own: THREE.Sphere | null, at: THREE.Matrix4) { if (own) this.spot(this.spots, ball.copy(own).applyMatrix4(at)); else this.lost = true }

  /** Draws the shadows of `still` once and for all. They cast none of their own after this. `restless` says where things always move. */
  settle(scene: THREE.Scene, still: THREE.Object3D[], restless: THREE.Sphere[]) {
    const { renderer } = this, away: THREE.Object3D[] = [], keep = new Set(still); this.still = [scene, still, restless]
    scene.traverse(o => { if (o.castShadow && !(o as THREE.Light).isLight && !keep.has(o)) { o.castShadow = false; away.push(o) } })
    for (const o of still) o.castShadow = true
    this.copying = false
    const tiny = new THREE.WebGLRenderTarget(4, 4), eye = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2), was = renderer.getRenderTarget()
    eye.position.set(0, -500, 0); eye.updateMatrixWorld(true)
    renderer.shadowMap.needsUpdate = true
    renderer.setRenderTarget(tiny); renderer.render(scene, eye); renderer.setRenderTarget(was); tiny.dispose()
    for (const o of away) o.castShadow = true
    this.kept ??= depthOnly(this.sun.shadow.mapSize.x, renderer)
    this.copy(this.sun.shadow.map as THREE.WebGLRenderTarget, this.kept)
    for (const o of still) o.castShadow = false
    for (const b of restless) this.spot(this.always, b)
    if (this.always.join(this.sun.shadow.mapSize.x) > 0.5) this.always.full = true
    // From here on Three.js clears nothing: it finds the map as the last picture left it.
    const map = this.sun.shadow.map as THREE.WebGLRenderTarget; map.scissorTest = true; map.scissor.set(0, 0, 0, 0)
    this.copying = this.lost = true; sunny = this
  }
  private drop() { for (const t of [this.sun.shadow.map, this.kept]) { t?.depthTexture?.dispose(); t?.dispose() } this.kept = undefined }
  dispose() { if (sunny === this) sunny = null; this.drop() }
}
