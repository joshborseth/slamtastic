/** What the passes over the finished picture share: a way to draw one, and the stage the world is drawn on. */
import * as THREE from 'three'

type Uniforms = Record<string, THREE.IUniform>
const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'
/** A shader for the whole picture. `vUv` runs from 0 to 1 over the part that is drawn. */
export const pass = (fragmentShader: string, uniforms: Uniforms, more: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...more })

/** Slim colours have no alpha and half the size of full ones: enough for light, and twice as quick to fill. */
export const SLIM = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, internalFormat: 'R11F_G11F_B10F' } as const
export const FULL = { format: THREE.RGBAFormat, type: THREE.HalfFloatType } as const
export const sheet = (w: number, h: number, kind: THREE.RenderTargetOptions = SLIM) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { depthBuffer: false, ...kind })

export class Painter {
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor(readonly renderer: THREE.WebGLRenderer) { this.quad.frustumCulled = false }
  /** Runs a pass over the lower left `w` by `h` pixels of a target, or all of it. */
  draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, w = 0, h = 0) {
    if (to && w) to.viewport.set(0, 0, w, h)
    this.quad.material = m
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quad, this.flat)
  }
  /** Compiles passes ahead of time. They need a target: a program for the screen is another one. */
  warm(all: THREE.ShaderMaterial[], to: THREE.WebGLRenderTarget | null) {
    this.renderer.setRenderTarget(to)
    for (const m of all) { this.quad.material = m; this.renderer.compile(this.quad, this.flat) }
    this.renderer.setRenderTarget(null)
  }
}

/** Compiles a scene and waits for it. Three.js has this too (`compileAsync`), but its wait never ends once something is thrown away meanwhile, by changing clothes for one. */
export async function compiled(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera) {
  const props = (r as unknown as { properties: { get(m: THREE.Material): { currentProgram?: { isReady(): boolean } } } }).properties
  for (let left = [...r.compile(scene, eye)]; left.length; left = left.filter(m => props.get(m).currentProgram?.isReady() === false)) await new Promise(r => setTimeout(r, 10))
}

/** Things in the hands are drawn into this nearest sliver of the depth, so they never sink into a wall and every pass can tell them apart. Nothing of the world is ever this near. */
export const HELD = 0.02

/** Where the world is drawn with several samples a pixel. `pic` gets the finished colour, and the depth twice: before see-through things are drawn, so they can melt into the world, and at the end. */
export class Stage {
  readonly pic: THREE.WebGLRenderTarget
  private aim: THREE.WebGLRenderTarget; private many: WebGLFramebuffer; private one: WebGLFramebuffer; private color: WebGLRenderbuffer; private depth: WebGLRenderbuffer
  private gl: WebGL2RenderingContext
  w: number; h: number
  constructor(private r: THREE.WebGLRenderer, readonly width: number, readonly height: number, samples: number, slim: boolean) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), state = r.state
    this.w = width; this.h = height
    this.pic = new THREE.WebGLRenderTarget(width, height, { ...(slim ? SLIM : FULL), depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType) })
    r.initRenderTarget(this.pic)
    this.one = (r.properties.get(this.pic) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    this.many = gl.createFramebuffer(); this.color = gl.createRenderbuffer(); this.depth = gl.createRenderbuffer()
    const n = Math.min(samples, r.capabilities.maxSamples)
    state.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    for (const [b, kind, spot] of [[this.color, slim ? gl.R11F_G11F_B10F : gl.RGBA16F, gl.COLOR_ATTACHMENT0], [this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, kind, width, height); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, b)
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null); state.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.aim = new THREE.WebGLRenderTarget(width, height, slim ? SLIM : FULL); (r as unknown as { setRenderTargetFramebuffer(t: THREE.WebGLRenderTarget, f: WebGLFramebuffer): void }).setRenderTargetFramebuffer(this.aim, this.many)
  }
  /** Draws only so many pixels of it until told otherwise. */
  part(k: number) { this.w = Math.max(2, Math.round(this.width * k)); this.h = Math.max(2, Math.round(this.height * k)); this.aim.viewport.set(0, 0, this.w, this.h) }
  aimAt() { this.r.setRenderTarget(this.aim) }
  begin() { this.aimAt(); this.r.clear() }
  /** Called while the world is being drawn, or after it. `color` also takes the picture so far, for water to look through. */
  takeDepth(color = false) { this.take(this.gl.DEPTH_BUFFER_BIT | (color ? this.gl.COLOR_BUFFER_BIT : 0)) }
  finish() {
    this.take(this.gl.DEPTH_BUFFER_BIT | this.gl.COLOR_BUFFER_BIT)
    this.gl.invalidateFramebuffer(this.gl.FRAMEBUFFER, [this.gl.COLOR_ATTACHMENT0, this.gl.DEPTH_ATTACHMENT])
  }
  private take(what: number) {
    const gl = this.gl, state = this.r.state
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, this.many); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.one)
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, what, gl.NEAREST)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); state.bindFramebuffer(gl.FRAMEBUFFER, this.many)
  }
  dispose() {
    this.pic.depthTexture?.dispose(); this.pic.dispose()
    this.gl.deleteFramebuffer(this.many); this.gl.deleteRenderbuffer(this.color); this.gl.deleteRenderbuffer(this.depth)
  }
}
