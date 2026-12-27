/** Many copies of many shapes in few calls. All shapes of a place lie in one heap, where each copy stands and how it is lit lies in one picture, and a short list says which copies to draw. So a material is set up once a frame, however many things are made of it. */
import * as THREE from 'three'
import { breath } from './breath.ts'
import { common } from './numbers.ts'
import { told } from './sun.ts'

/** Copies in a row of the picture, and what each has there: three rows of its place, its tint and how much sky it sees, its patch of the light map, its own light. */
const ROW = 64, TEXELS = 8, LIST = 1024
const copies = common({ uCopies: { value: null as THREE.DataTexture | null }, uList: { value: null as THREE.DataTexture | null } })
const HEAD = /* glsl */ `
  #define USE_INSTANCING
  #define USE_INSTANCING_COLOR
  uniform highp sampler2D uCopies; uniform highp usampler2D uList; uniform int uFrom;
  mat4 instanceMatrix; vec3 instanceColor; vec4 aPatch, aLit0, aLit1, aLit2; float aSky;
  void copy() {
    int k = uFrom + gl_InstanceID, n = int( texelFetch( uList, ivec2( k % ${LIST}, k / ${LIST} ), 0 ).r ); ivec2 at = ivec2( ( n % ${ROW} ) * ${TEXELS}, n / ${ROW} );
    vec4 a = texelFetch( uCopies, at, 0 ), b = texelFetch( uCopies, at + ivec2( 1, 0 ), 0 ), c = texelFetch( uCopies, at + ivec2( 2, 0 ), 0 ), t = texelFetch( uCopies, at + ivec2( 3, 0 ), 0 );
    instanceMatrix = mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0 ); instanceColor = t.rgb; aSky = t.a;
    aPatch = texelFetch( uCopies, at + ivec2( 4, 0 ), 0 ); aLit0 = texelFetch( uCopies, at + ivec2( 5, 0 ), 0 ); aLit1 = texelFetch( uCopies, at + ivec2( 6, 0 ), 0 ); aLit2 = texelFetch( uCopies, at + ivec2( 7, 0 ), 0 );
  }
`
/** Teaches a material to draw packs, and nothing else. `tinted` is for shapes without paint of their own. */
export function packed<T extends THREE.Material>(m: T, tinted = false): T {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, copies)
    s.vertexShader = HEAD + s.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, '$& copy();')
    if (tinted) s.fragmentShader = `#define USE_COLOR\n${s.fragmentShader}`
  }
  m.customProgramCacheKey = () => `packed${tinted}|${key.call(m)}`
  // Whoever draws the whole scene with one plain material would draw every copy in the same spot.
  m.allowOverride = false
  return m
}

/** Puts one kind of number of all corners of a shape into the heap, from corner `at` on, `wide` to each. `whole` is what stands for one there. Nearly always they come as the heap wants them, and then in one piece. */
export function fill(to: Float32Array | Int8Array | Uint8Array | Uint16Array, at: number, wide: number, from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, whole = 0) {
  const data = (from as THREE.InterleavedBufferAttribute).data as THREE.InterleavedBuffer | undefined, array = data?.array ?? (from as THREE.BufferAttribute).array, { count, itemSize, normalized } = from
  if ((data ? data.stride : itemSize) === wide && !(data && (from as THREE.InterleavedBufferAttribute).offset) && array.constructor === to.constructor && normalized === whole > 0) return to.set(array.subarray(0, count * wide) as never, at * wide)
  for (let i = 0; i < count; i++) for (let c = 0; c < Math.min(wide, itemSize); c++) { const x = from.getComponent(i, c); to[(at + i) * wide + c] = whole ? Math.round(x * whole) : x }
}

/** Where a shape lies in the heap. */
export type Shape = { start: number; count: number }
/** One heap for all shapes, with the same numbers for every corner. What a shape does not have is filled in. */
export class Heap {
  readonly geo = new THREE.InstancedBufferGeometry()
  private shapes = new Map<THREE.BufferGeometry, Shape>(); private corners = 0; private ends = 0
  add(g: THREE.BufferGeometry) {
    let s = this.shapes.get(g)
    if (!s) { const count = g.index?.count ?? g.attributes.position.count; this.shapes.set(g, (s = { start: this.ends, count })); this.ends += count; this.corners += g.attributes.position.count }
    return s
  }
  /** Puts them all together, one after the other. */
  async close() {
    const n = this.corners, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), uv1 = new Uint16Array(n * 2), color = new Uint8Array(n * 4).fill(255), idx = new Uint32Array(this.ends); let v = 0
    for (const [g, { start }] of this.shapes) {
      await breath()
      const { position, normal, uv: u, uv1: u1, color: c } = g.attributes, m = position.count, list = g.index?.array
      fill(pos, v, 3, position); fill(nor, v, 4, normal, 127); if (u) fill(uv, v, 2, u); if (u1) fill(uv1, v, 2, u1, 65535); if (c) fill(color, v, 4, c, 255)
      if (list) for (let i = 0; i < list.length; i++) idx[start + i] = v + list[i]; else for (let i = 0; i < m; i++) idx[start + i] = v + i
      v += m
    }
    const { geo } = this
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2, true)); geo.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1))
    geo.instanceCount = 0
  }
}

/** Which copies of a kind are drawn: the fine ones from the front of its stretch of the list, the simple ones from the end. */
export type Run = { from: number; size: number; fine: number; simple: number }
export type Draw = { shape: Shape; seen: Run; cast: Run; simple: boolean }

type From = { setValue(gl: WebGL2RenderingContext, v: never, textures?: unknown): void }
type Located = { currentProgram?: { getUniforms(): { map: Record<string, From | undefined> } } }
const fromOf = (r: THREE.WebGLRenderer, m: THREE.Material) => (r.properties.get(m) as Located).currentProgram?.getUniforms().map.uFrom
/** A mesh that is set up once and then draws several shapes, each from its own place in a list: `uFrom` tells the shader where. The geometry's `instanceCount` is 0, so that Three.js sets everything up and draws nothing. */
export abstract class Runs extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material> {
  private gl!: WebGL2RenderingContext; private info!: THREE.WebGLInfo; private from!: From
  constructor(geo: THREE.InstancedBufferGeometry, m: THREE.Material) {
    super(geo, m); this.frustumCulled = this.matrixAutoUpdate = false; this.onBeforeShadow = told
    this.onAfterRender = (r, _s, _c, _g, m) => this.go(r, fromOf(r, m), false); this.onAfterShadow = (r, _o, _c, _l, _g, m) => this.go(r, fromOf(r, m), true)
  }
  /** Draws them all, once everything is set up. */
  go(r: THREE.WebGLRenderer, from: From | undefined, shadow: boolean) {
    if (!from) return
    this.gl = r.getContext() as WebGL2RenderingContext; this.info = r.info; this.from = from; this.runs(shadow)
  }
  /** Calls `run` for everything there is to draw. */
  protected abstract runs(shadow: boolean): void
  protected run(s: Shape, from: number, many: number) {
    const { gl } = this; this.from.setValue(gl, from as never)
    gl.drawElementsInstanced(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, s.start * 4, many); this.info.update(s.count, gl.TRIANGLES, many)
  }
}
/** Everything one material draws. */
export class Pack extends Runs {
  readonly draws: Draw[] = []
  constructor(heap: Heap, m: THREE.Material) { super(heap.geo, m); this.castShadow = this.receiveShadow = true }
  /** Nothing is set up for a material nothing in sight is made of. */
  look(all = false) { this.visible = all || this.draws.some(d => (d.simple ? d.seen.simple + d.cast.simple : d.seen.fine + d.cast.fine) > 0) }
  protected runs(shadow: boolean) {
    for (const d of this.draws) { const run = shadow ? d.cast : d.seen, n = d.simple ? run.simple : run.fine; if (n) this.run(d.shape, d.simple ? run.from + run.size - n : run.from, n) }
  }
}

/** The picture of all copies, and the list. */
export class Copies {
  readonly at: Float32Array; readonly list: Uint16Array
  private pic: THREE.DataTexture; private order: THREE.DataTexture
  constructor(many: number, listed: number) {
    const rows = Math.max(1, Math.ceil(many / ROW)), lines = Math.max(1, Math.ceil(listed / LIST))
    this.at = new Float32Array(rows * ROW * TEXELS * 4); this.list = new Uint16Array(lines * LIST)
    this.pic = new THREE.DataTexture(this.at, ROW * TEXELS, rows, THREE.RGBAFormat, THREE.FloatType); this.order = new THREE.DataTexture(this.list, LIST, lines, THREE.RedIntegerFormat, THREE.UnsignedShortType)
    this.order.internalFormat = 'R16UI'; this.order.unpackAlignment = 2; this.pic.needsUpdate = this.order.needsUpdate = true
    copies.uCopies.value = this.pic; copies.uList.value = this.order
  }
  place(i: number, m: THREE.Matrix4) { const e = m.elements, o = i * TEXELS * 4, a = this.at; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) a[o + r * 4 + c] = e[c * 4 + r] }
  where(i: number, to: THREE.Matrix4) { const o = i * TEXELS * 4, a = this.at, e = to.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = a[o + r * 4 + c]; return to }
  /** Numbers from the fourth texel on. */
  put(i: number, texel: number, v: ArrayLike<number>, from = 0) { for (let k = 0; k < v.length; k++) this.at[(i * TEXELS + texel) * 4 + from + k] = v[k] }
  /** The first so many copies have moved. */
  moved(many: number) { for (let r = 0; r * ROW < many; r++) this.pic.addUpdateRange(r * ROW * TEXELS * 4, ROW * TEXELS * 4); if (many) this.pic.needsUpdate = true }
  listed() { this.order.needsUpdate = true }
  dispose() { this.pic.dispose(); this.order.dispose() }
}
