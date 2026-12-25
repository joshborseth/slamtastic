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

export class Sun {
  readonly sun: THREE.DirectionalLight
  private kept?: THREE.WebGLRenderTarget
  private copying = false

  constructor(map: GameMap, size: number, private renderer: THREE.WebGLRenderer) {
    const sun = (this.sun = new THREE.DirectionalLight(new THREE.Color(...map.sunColor), 1))
    const dir = new THREE.Vector3(...map.sun).normalize(), [bx0, bz0, bx1, bz1] = map.bounds, mid = new THREE.Vector3((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2)
    sun.position.copy(mid).addScaledVector(dir, 90); sun.target.position.copy(mid)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(size); sun.shadow.map = depthOnly(size, renderer)
    const r = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 2, cam = sun.shadow.camera
    cam.left = -r; cam.right = r; cam.top = r * 0.86; cam.bottom = -r * 0.86; cam.near = 1; cam.far = 190; cam.updateProjectionMatrix()
    // As far as those looks reach, whatever the slope.
    sun.shadow.bias = 0; sun.shadow.normalBias = (r * 2 / size) * 1.7
    // It must light every layer: Three.js looks up each material's program anew whenever the number of lights changes from one drawing of the scene to the next, which cost half of the page's work.
    sun.layers.enableAll()
    // Three.js has just cleared the shadow map when it asks for this. The moment to put back what stands still.
    const own = sun.shadow.updateMatrices.bind(sun.shadow)
    sun.shadow.updateMatrices = light => { own(light); if (this.copying) this.copy(this.kept!, sun.shadow.map as THREE.WebGLRenderTarget) }
  }

  private copy(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) {
    const { renderer } = this, gl = renderer.getContext() as WebGL2RenderingContext, fb = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    const state = renderer.state as unknown as { bindFramebuffer(target: number, f: WebGLFramebuffer | null): void }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(from)); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(to))
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  }

  /** Draws the shadows of `still` once and for all. They cast none of their own after this. */
  settle(scene: THREE.Scene, still: THREE.Object3D[]) {
    const { renderer } = this, away: THREE.Object3D[] = [], keep = new Set(still)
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
    this.copying = true
  }
  dispose() { this.sun.shadow.map?.depthTexture?.dispose(); this.sun.shadow.map?.dispose(); this.kept?.depthTexture?.dispose(); this.kept?.dispose() }
}
