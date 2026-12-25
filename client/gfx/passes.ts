/** What the passes over the finished picture share: a way to draw one, and the stage the world is drawn on. */
import * as THREE from 'three'
import { breath } from './breath.ts'
import { spread } from './spread.ts'
import { press } from './squeeze.ts'

type Uniforms = Record<string, THREE.IUniform>
/** One triangle over the whole picture, made of nothing but its corners' numbers. */
export const OVER = 'vUv = vec2( ( gl_VertexID << 1 ) & 2, gl_VertexID & 2 ); gl_Position = vec4( vUv * 2.0 - 1.0, 0.0, 1.0 );'
const QUAD = `varying vec2 vUv; void main() { ${OVER} }`
/** A shader for the whole picture. `vUv` runs from 0 to 1 over the part that is drawn. */
export const pass = (fragmentShader: string, uniforms: Uniforms, more: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...more })

/** Slim colours have no alpha and half the size of full ones: enough for light, and twice as quick to fill. */
export const SLIM = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, internalFormat: 'R11F_G11F_B10F' } as const
export const FULL = { format: THREE.RGBAFormat, type: THREE.HalfFloatType } as const
const BYTE = { format: THREE.RGBAFormat, type: THREE.UnsignedByteType } as const

export type TargetCaps = { r32f: boolean; r16f: boolean; slim: boolean; half: boolean; rgHalf: boolean; msaaSlim: number; msaaHalf: number; msaaByte: number }
const FULL_CAPS: TargetCaps = { r32f: true, r16f: true, slim: true, half: true, rgHalf: true, msaaSlim: 4, msaaHalf: 4, msaaByte: 4 }
const capsByGl = new WeakMap<WebGL2RenderingContext, TargetCaps>()
let activeCaps: TargetCaps = FULL_CAPS

/** Probes float render-target and MSAA completeness once per context so Safari/mobile cards without float MSAA fall back cleanly instead of drawing black. */
export function probeTargets(r: THREE.WebGLRenderer): TargetCaps {
  const gl = r.getContext() as WebGL2RenderingContext, cached = capsByGl.get(gl)
  if (cached) return (activeCaps = cached)
  const hasFloat = !!gl.getExtension('EXT_color_buffer_float'), hasHalf = hasFloat || !!gl.getExtension('EXT_color_buffer_half_float')
  const maxS = Math.min(4, r.capabilities.maxSamples || 0), fb = gl.createFramebuffer()
  const clearErr = () => { while (gl.getError() !== gl.NO_ERROR) {} }
  const canTex = (internal: number, format: number, type: number) => {
    if (!fb) return false
    const tex = gl.createTexture()
    clearErr()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, type, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const ok = gl.getError() === gl.NO_ERROR && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
    gl.deleteTexture(tex); clearErr()
    return ok
  }
  const maxMsaa = (internal: number) => {
    if (!fb) return 0
    for (const s of maxS >= 4 ? [4, 2, 0] : maxS >= 2 ? [2, 0] : [0]) {
      const c = gl.createRenderbuffer(), d = gl.createRenderbuffer()
      clearErr()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.bindRenderbuffer(gl.RENDERBUFFER, c)
      if (s > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, internal, 4, 4); else gl.renderbufferStorage(gl.RENDERBUFFER, internal, 4, 4)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c)
      gl.bindRenderbuffer(gl.RENDERBUFFER, d)
      if (s > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, 4, 4); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 4, 4)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
      const ok = gl.getError() === gl.NO_ERROR && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, null)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null)
      gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); clearErr()
      if (ok) return s
    }
    return -1
  }
  const slim = hasFloat && canTex(gl.R11F_G11F_B10F, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV)
  const half = hasHalf && canTex(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)
  const rgHalf = hasHalf && canTex(gl.RG16F, gl.RG, gl.HALF_FLOAT)
  const r32f = hasFloat && canTex(gl.R32F, gl.RED, gl.FLOAT)
  const r16f = hasHalf && canTex(gl.R16F, gl.RED, gl.HALF_FLOAT)
  const msaaSlim = slim ? maxMsaa(gl.R11F_G11F_B10F) : -1
  const msaaHalf = half ? maxMsaa(gl.RGBA16F) : -1
  const msaaByte = Math.max(0, maxMsaa(gl.RGBA8))
  gl.bindTexture(gl.TEXTURE_2D, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  if (fb) gl.deleteFramebuffer(fb)
  r.state.bindFramebuffer(gl.FRAMEBUFFER, null)
  const caps: TargetCaps = { r32f, r16f, slim, half, rgHalf, msaaSlim, msaaHalf, msaaByte }
  capsByGl.set(gl, caps)
  return (activeCaps = caps)
}

function safeKind(kind: THREE.RenderTargetOptions): THREE.RenderTargetOptions {
  const c = activeCaps
  if (kind.internalFormat === 'R11F_G11F_B10F') return c.slim ? kind : { ...kind, ...(c.half ? FULL : BYTE), internalFormat: undefined }
  if (kind.format === THREE.RedFormat && kind.type === THREE.FloatType) return c.r32f ? kind : { ...kind, type: c.r16f ? THREE.HalfFloatType : THREE.UnsignedByteType }
  if (kind.format === THREE.RGFormat && kind.type === THREE.HalfFloatType) return c.rgHalf ? kind : { ...kind, type: THREE.UnsignedByteType }
  if (kind.type === THREE.HalfFloatType) return c.half ? kind : { ...kind, type: THREE.UnsignedByteType }
  return kind
}
export const sheet = (w: number, h: number, kind: THREE.RenderTargetOptions = SLIM) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { depthBuffer: false, ...safeKind(kind) })

type Uniform = { id: string; setValue(gl: WebGL2RenderingContext, v: unknown, textures: Pictures): void }
type Known = { currentProgram?: { program: WebGLProgram }; uniformsList?: Uniform[] | null; uniforms: Uniforms; __version: number; outputColorSpace: string }
/** Puts the pictures of a pass in place. This is all Three.js asks of whoever does that. */
class Pictures {
  private n = 0; private gl: WebGL2RenderingContext
  constructor(private r: THREE.WebGLRenderer) { this.gl = r.getContext() as WebGL2RenderingContext }
  start() { this.n = 0 }
  allocateTextureUnit() { return this.n++ }
  isReversedDepthBuffer() { return false }
  private put(kind: number, t: THREE.Texture, unit: number) {
    const known = this.r.properties.get(t) as { __webglTexture?: WebGLTexture | null; __version?: number }
    if (!t.isRenderTargetTexture && !(t as THREE.ExternalTexture).isExternalTexture && t.version > 0 && known.__version !== t.version) this.r.initTexture(t)
    this.r.state.bindTexture(kind, (t as THREE.ExternalTexture).isExternalTexture ? (t as THREE.ExternalTexture).sourceTexture as WebGLTexture : known.__webglTexture ?? null!, this.gl.TEXTURE0 + unit)
  }
  setTexture2D(t: THREE.Texture, unit: number) { this.put(this.gl.TEXTURE_2D, t, unit) }
  setTexture3D(t: THREE.Texture, unit: number) { this.put(this.gl.TEXTURE_3D, t, unit) }
}

export class Painter {
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3))); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private pictures: Pictures
  constructor(readonly renderer: THREE.WebGLRenderer) { this.quad.frustumCulled = this.quad.matrixAutoUpdate = this.flat.matrixAutoUpdate = false; this.pictures = new Pictures(renderer) }
  /** Runs a pass over the lower left `w` by `h` pixels of a target, or all of it. The first time Three.js does it, with all its care for scenes and cameras. After that it is one call, and there are twenty-odd passes a frame. */
  draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, w = 0, h = 0) {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, known = r.properties.get(m) as Known
    if (to && w) to.viewport.set(0, 0, w, h)
    r.setRenderTarget(to)
    if (!known.uniformsList || known.__version !== m.version || known.outputColorSpace !== (to ? THREE.ColorManagement.workingColorSpace : r.outputColorSpace)) { this.quad.material = m; r.render(this.quad, this.flat); return }
    r.state.useProgram(known.currentProgram!.program); r.state.setMaterial(m, false, 0); this.pictures.start()
    for (const u of known.uniformsList) u.setValue(gl, known.uniforms[u.id].value, this.pictures)
    gl.drawArrays(gl.TRIANGLES, 0, 3); r.info.update(3, gl.TRIANGLES, 1)
  }
  /** Compiles passes ahead of time. They need a target: a program for the screen is another one. */
  warm(all: THREE.ShaderMaterial[], to: THREE.WebGLRenderTarget | null) {
    this.renderer.setRenderTarget(to)
    for (const m of all) { this.quad.material = m; this.renderer.compile(this.quad, this.flat) }
    this.renderer.setRenderTarget(null)
  }
}

type Program = { program?: WebGLProgram; name: string; isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown }
type Kept = { get(m: THREE.Material): { programs?: Map<string, Program>; uniforms?: Uniforms } }
const TURNED = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide] as const, plain = new Map<string, THREE.MeshDepthMaterial>()
let compiling = 0
/** True while shaders are being compiled or linked in the background. */
export const isCompiling = () => compiling > 0
/** What a thing is for the sun: the same shape in the material that three.js will draw its shadow with. */
function shadow(o: THREE.Mesh) {
  const skin = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial, { map, alphaMap, alphaToCoverage: soft } = skin, side = skin.shadowSide ?? TURNED[skin.side], alphaTest = soft ? 0.5 : skin.alphaTest, key = `${side} ${alphaTest ? [!!map, !!alphaMap] : ''}`
  let m = o.customDepthMaterial as THREE.MeshDepthMaterial | undefined ?? plain.get(key); if (!m) plain.set(key, (m = new THREE.MeshDepthMaterial()))
  if (o.customDepthMaterial || alphaTest) Object.assign(m, { map, alphaMap, alphaTest }); m.side = side
  return Object.create(o, { material: { value: m } }) as THREE.Object3D
}
/** Has the card compile what hangs on `of`, as it will be drawn in `scene`, with its shadows. A few things at a time, so the page goes on meanwhile. `aim` sets what will be drawn on. Says which materials those are, for `compiled`. */
export async function compile(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera, of: THREE.Object3D = scene, aim = () => {}, off?: AbortSignal) {
  compiling++
  try {
    const things: THREE.Mesh[] = [], made = new Set<THREE.Material>()
    of.traverse(o => { if ((o as THREE.Mesh).material) things.push(o as THREE.Mesh) })
    for (let i = 0; i < things.length && !off?.aborted; i += 8) {
      const few = things.slice(i, i + 8), all = [...few, ...few.filter(o => o.castShadow).map(shadow)]
      spread.hold(); aim(); for (const m of r.compile({ traverse: (f: (o: THREE.Object3D) => void) => all.forEach(f), traverseVisible() {} } as unknown as THREE.Object3D, eye, scene)) made.add(m); r.setRenderTarget(null)
      for (const m of plain.values()) { m.map = null; m.alphaMap = null }
      await breath()
    }
    return made
  } finally { compiling-- }
}
const programs = (r: THREE.WebGLRenderer, list: THREE.Material[]) => { const kept = (r as unknown as { properties: Kept }).properties; return new Set(list.flatMap(m => [...(kept.get(m).programs?.values() ?? [])])) }
/** The card has built the programs of these. It says so without making anybody wait. */
export async function linked(r: THREE.WebGLRenderer, list: THREE.Material[], off?: AbortSignal) {
  compiling++
  try { for (const p of programs(r, list)) while (!off?.aborted && p.program && p.isReady() === false) await new Promise(r => setTimeout(r, 10)) } finally { compiling-- }
}
/** Waits until these are compiled and all their pictures are on the card.
 *  Three.js has something like it (`compileAsync`), but its wait never ends once something is thrown away meanwhile, by changing clothes for one. */
export async function compiled(r: THREE.WebGLRenderer, made: Iterable<THREE.Material>, off?: AbortSignal) {
  compiling++
  try {
    const kept = (r as unknown as { properties: Kept }).properties, list = [...new Set(made)], gl = r.getContext()
    // Asking a program for its inputs makes the page wait until the card is through with all it was given. So the pictures come first, and nobody asks before the card is idle.
    await press.settled()
    await linked(r, list, off); if (off?.aborted) return; await press.caught()
    for (const p of programs(r, list)) if (p.program && !off?.aborted) {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS) && !gl.isContextLost()) console.error(`${p.name} does not compile: ${gl.getProgramInfoLog(p.program)} ${gl.getAttachedShaders(p.program)?.map(s => gl.getShaderInfoLog(s)).join(' ')}`)
      p.getUniforms(); p.getAttributes(); await breath()
    }
    for (const m of list) for (const t of [...Object.values(m), ...Object.values(kept.get(m).uniforms ?? {}).map(u => u?.value)]) {
      if (off?.aborted) return
      if (t instanceof THREE.Texture && t.version && t.image && !(t instanceof THREE.ExternalTexture || t instanceof THREE.DepthTexture || t.isRenderTargetTexture)) { r.initTexture(t); await breath() }
    }
  } finally { compiling-- }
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
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), state = r.state, caps = probeTargets(r)
    this.w = width; this.h = height
    // Fallback chain: R11F MSAA -> RGBA16F MSAA -> non-MSAA float -> RGBA8.
    let opts: THREE.RenderTargetOptions = BYTE, colorFmt: number = gl.RGBA8, n = Math.min(samples, caps.msaaByte)
    if (slim && caps.slim && caps.msaaSlim >= 0 && (samples === 0 || caps.msaaSlim > 0 || caps.msaaHalf <= 0)) {
      opts = SLIM; colorFmt = gl.R11F_G11F_B10F; n = Math.min(samples, caps.msaaSlim)
    } else if (caps.half && caps.msaaHalf >= 0) {
      opts = FULL; colorFmt = gl.RGBA16F; n = Math.min(samples, caps.msaaHalf)
    }
    this.pic = new THREE.WebGLRenderTarget(width, height, { ...opts, depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType) })
    r.initRenderTarget(this.pic)
    this.one = (r.properties.get(this.pic) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    this.many = gl.createFramebuffer(); this.color = gl.createRenderbuffer(); this.depth = gl.createRenderbuffer()
    state.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    for (const [b, kind, spot] of [[this.color, colorFmt, gl.COLOR_ATTACHMENT0], [this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b)
      if (n > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, kind, width, height); else gl.renderbufferStorage(gl.RENDERBUFFER, kind, width, height)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, b)
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null); state.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.aim = new THREE.WebGLRenderTarget(width, height, opts); (r as unknown as { setRenderTargetFramebuffer(t: THREE.WebGLRenderTarget, f: WebGLFramebuffer): void }).setRenderTargetFramebuffer(this.aim, this.many)
  }
  /** Draws only so many pixels of it until told otherwise. */
  part(k: number) { this.w = Math.max(2, Math.round(this.width * k)); this.h = Math.max(2, Math.round(this.height * k)); this.aim.viewport.set(0, 0, this.w, this.h) }
  aimAt() { this.r.setRenderTarget(this.aim) }
  begin() { this.aimAt(); this.r.clear() }
  /** Takes the picture so far and its depth while the world is being drawn, for water to look through. */
  takeDepth() { this.take(this.gl.DEPTH_BUFFER_BIT | this.gl.COLOR_BUFFER_BIT) }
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
    this.aim.dispose(); this.pic.depthTexture?.dispose(); this.pic.dispose()
    this.gl.deleteFramebuffer(this.many); this.gl.deleteRenderbuffer(this.color); this.gl.deleteRenderbuffer(this.depth)
  }
}
