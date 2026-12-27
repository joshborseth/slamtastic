/** The short way to the card. For every single thing it draws three.js asks some forty questions and works out all numbers of its material again, only to find that nothing has changed: a third of what a picture costs the page. A material that has gone that way once is remembered here with what was found, and from then on only what can change is told: where the thing stands, and what is different from the thing before. Whatever has changed after all, or was never seen, goes the long way, which is always right. */
import * as THREE from 'three'
import { Gate, hands, mendNumbers, type Holder, type One, type Pictures, type Program } from './numbers.ts'
import type { Runs } from './pack.ts'

type GL = WebGL2RenderingContext
/** What three.js knows of a material. */
type Known = { currentProgram?: Program; uniforms: Record<string, Holder>; uniformsList?: One[] | null; needsLights?: boolean; lightsStateVersion?: number }
/** A shape as one program reads it, and how often it had been thrown away by then: what was bound for it is gone with it. */
type Shape = { way: Way; vao: WebGLVertexArrayObject | null; age: { n: number }; n: number; index: THREE.BufferAttribute | null; kind: number; wide: number; names: string[]; from: unknown[] }
/** Light is the same for all that one program draws in one go. */
const LIGHT = /^(ambientLightColor|lightProbe|ltc_[12]|(directional|spot|point|hemisphere|rectArea)(Light|Shadow)\w*)$/

type Dyed = THREE.MeshStandardMaterial & { uniformsNeedUpdate?: boolean; /** One for things with bones, one for all others. */ ways?: [Way | null, Way | null]; learnt?: number }
/** The numbers of a material somebody might change without a word. */
const facts = (m: Dyed) => [m.color?.r, m.color?.g, m.color?.b, m.opacity, m.emissive?.r, m.emissive?.g, m.emissive?.b, m.emissiveIntensity, m.roughness, m.metalness, m.map]
const same = (m: Dyed, f: unknown[]) => { const { color: c, emissive: e } = m; return (!c || (c.r === f[0] && c.g === f[1] && c.b === f[2])) && m.opacity === f[3] && (!e || (e.r === f[4] && e.g === f[5] && e.b === f[6] && m.emissiveIntensity === f[7])) && m.roughness === f[8] && m.metalness === f[9] && m.map === f[10] }

const ages = new WeakMap<THREE.BufferGeometry, { n: number }>()
const ageOf = (g: THREE.BufferGeometry) => { let a = ages.get(g); if (!a) { const age = (a = { n: 0 }); ages.set(g, age); g.addEventListener('dispose', () => { age.n++ }) } return a }

/** What everything needs that one program draws. */
class Line {
  /** The drawing in which it was told about the light and the eye. */
  frame = -1; eye: THREE.Camera | null = null
  /** The drawing in which it was told where the world begins, for all that stands there. */
  still = -1; readonly map: Record<string, One | undefined>; readonly model?: One; readonly view?: One; readonly normal?: One; readonly receive?: One; readonly bones?: One; readonly bind?: One; readonly unbind?: One
  constructor(readonly program: Program, readonly gate: Gate) {
    const m = (this.map = program.getUniforms().map); this.model = m.modelMatrix; this.view = m.modelViewMatrix; this.normal = m.normalMatrix; this.receive = m.receiveShadow; this.bones = m.boneTexture; this.bind = m.bindMatrix; this.unbind = m.bindMatrixInverse
  }
}
class Way {
  readonly version: number; readonly env: unknown; readonly strength: number; readonly fog: unknown; readonly lit: boolean; readonly lights: number; readonly facts: unknown[] | null
  readonly shapes = new WeakMap<THREE.BufferGeometry, Shape>(); readonly light: [One, Holder][] = []; readonly own: [One, Holder][] = []
  constructor(readonly line: Line, readonly era: number, known: Known, m: Dyed, scene: THREE.Scene, nowhere: THREE.Scene) {
    this.version = m.version; this.env = scene.environment; this.strength = scene.environmentIntensity; this.fog = scene.fog; this.lit = !!known.needsLights; this.lights = known.lightsStateVersion ?? -1;
    // A shader of our own holds its numbers itself, and a shadow has none, unless it has holes.
    this.facts = (m as unknown as THREE.ShaderMaterial).isShaderMaterial || (scene === nowhere && !m.alphaTest) ? null : facts(m)
    for (const u of known.uniformsList!) if (!(u instanceof Gate)) (LIGHT.test(u.id) ? this.light : this.own).push([u, known.uniforms[u.id]])
  }
}

/** `on` is there to compare the two. `many` draws what stands still where the world begins, all of a list and in its order: three.js need not walk past it, sort it and work out where it is. */
export type Quick = { on: boolean; many(list: readonly Runs[], cam: THREE.Camera, scene: THREE.Scene): void }
/** Teaches a renderer the short way. */
export function quick(r: THREE.WebGLRenderer) {
  const gl = r.getContext() as GL, long = r.renderBufferDirect, bind = gl.bindVertexArray.bind(gl), eye = new THREE.Vector3(), nowhere = new THREE.Scene(), lines = new WeakMap<Program, Line>(), view = new THREE.Matrix4(), normal = new THREE.Matrix3(), origin = new THREE.Matrix4(), way: Quick = { on: true, many: () => {} }
  // Before it sends a part of a picture, three.js asks the card where in memory it reads, and waits until the card is through with everything it was given: 0.1 to 0.3 s in the middle of a match. Told, it knows by itself, until its state is put back.
  const tell = () => { const { state } = r, { reset } = state, zero = () => { for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) state.pixelStorei(k, 0) }; state.reset = () => { reset(); zero() }; zero(); return state }
  let state = tell(), { info } = r
  // Three.js does not learn what is bound behind its back: before it goes on, everything lies again as it left it.
  let theirs: WebGLVertexArrayObject | null = null, bound: WebGLVertexArrayObject | null = null, strayed = false
  gl.bindVertexArray = v => { theirs = bound = v; bind(v) }
  let frame = -1, first = true, canvas = false, lights = -1, last: Way | null = null, era = 0
  // A card that was lost comes back empty, and three.js with it: whatever was learnt until then is of things that are gone.
  r.domElement.addEventListener('webglcontextrestored', () => { era++; state = tell(); info = r.info; theirs = bound = last = null; strayed = false; frame = -1; hands.drop() })

  const learn = (scene: THREE.Scene, geo: THREE.BufferGeometry, m: Dyed, o: THREE.Mesh) => {
    const known = r.properties.get(m) as Known, { currentProgram: program, uniformsList: list } = known; if (known.needsLights) lights = known.lightsStateVersion!
    // Nobody got to those before that three.js makes itself for the shadows, or that came in the middle of a match, as somebody's gun does.
    if (program && !canvas && !(list?.[0] instanceof Gate) && !(m as unknown as THREE.ShaderMaterial).isShaderMaterial) { mendNumbers(r, [m]); return }
    const gate = list?.[0] as unknown; if (!program || !(gate instanceof Gate) || canvas) return
    // Painted twice, back and front, it is another material each time.
    if (!o.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh || Array.isArray(o.material) || m.wireframe || (m.transparent && !m.forceSinglePass && (o.material as THREE.Material).side !== THREE.FrontSide) || geo.morphAttributes.position || geo.morphAttributes.normal || geo.morphAttributes.color) return
    const bones = (o as THREE.SkinnedMesh).isSkinnedMesh ? 1 : 0; let w = m.ways?.[bones]
    if (!w || w.line.program !== program || !holds(w, scene, m)) {
      let line = lines.get(program); if (!line) lines.set(program, (line = new Line(program, gate)))
      if (!m.ways) m.addEventListener('dispose', () => { m.ways = [null, null] })
      m.ways ??= [null, null]
      // What changes again and again is quicker the long way.
      if ((m.learnt = (m.learnt ?? 0) + 1) > 24) { m.ways[0] = m.ways[1] = null; return }
      m.ways[bones] = w = new Way(line, era, known, m, scene, nowhere)
    }
    const index = geo.index, names = Object.keys(program.getAttributes()).filter(n => geo.attributes[n]), { array } = index ?? { array: null }
    if (index && !(array instanceof Uint32Array || array instanceof Uint16Array)) return
    const age = ageOf(geo); w.shapes.set(geo, { way: w, vao: theirs, age, n: age.n, index, kind: array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, wide: array?.BYTES_PER_ELEMENT ?? 0, names, from: names.map(n => geo.attributes[n]) })
  }
  const holds = (w: Way, scene: THREE.Scene, m: Dyed) => w.era === era && w.version === m.version && w.env === scene.environment && w.strength === scene.environmentIntensity && w.fog === scene.fog && (!w.lit || w.lights === lights) && (!w.facts || same(m, w.facts))
  const whole = (s: Shape, geo: THREE.BufferGeometry) => { if (s.index !== geo.index || s.age.n !== s.n) return false; const { names, from } = s, all = geo.attributes; for (let i = 0; i < names.length; i++) if (all[names[i]] !== from[i]) return false; return true }

  /** What was found out about a thing the last time, if it may go the short way now. The first of each drawing goes the long way, and the first that is lit: they show whether the light is still what it was. */
  const found = (scene: THREE.Scene, geo: THREE.BufferGeometry, m: Dyed, bones: 0 | 1) => {
    if (info.render.frame !== frame) { frame = info.render.frame; first = true; lights = -1; last = null; canvas = r.getRenderTarget() === null }
    const w = m.ways?.[bones], s = w?.shapes.get(geo)
    return first || !w || !s || !hands.pictures || !way.on || canvas || !holds(w, scene, m) || !whole(s, geo) || m.uniformsNeedUpdate ? null : s
  }
  const slow = (cam: THREE.Camera, place: THREE.Scene | null, geo: THREE.BufferGeometry, m: Dyed, o: THREE.Object3D, group: THREE.GeometryGroup | null) => {
    if (strayed) { strayed = false; state.useProgram(null as never); if (bound !== theirs) bind((bound = theirs)) }
    first = false; last = null; long.call(r, cam, place as THREE.Scene, geo, m, o, group as THREE.GeometryGroup)
    const line = lines.get((r.properties.get(m) as Known).currentProgram!); if (line) line.still = -1
    if (!group && way.on) learn(place ?? nowhere, geo, m, o as THREE.Mesh)
  }
  /** The program, what it has not heard yet in this drawing, and what the material is made of. */
  const begin = (w: Way, cam: THREE.Camera, pictures: Pictures) => {
    const { line } = w; strayed = true; state.useProgram(line.program.program as never); pictures.resetTextureUnits!()
    if (line.frame !== frame || line.eye !== cam) {
      line.frame = frame; line.eye = cam; const { map } = line
      map.projectionMatrix?.setValue(gl, cam.projectionMatrix as never, pictures); map.viewMatrix?.setValue(gl, cam.matrixWorldInverse as never, pictures); map.cameraPosition?.setValue(gl, eye.setFromMatrixPosition(cam.matrixWorld) as never, pictures)
      map.isOrthographic?.setValue(gl, ((cam as THREE.OrthographicCamera).isOrthographicCamera === true) as never, pictures); map.toneMappingExposure?.setValue(gl, r.toneMappingExposure as never, pictures)
      if (w.lit && hands.shadows) map.directionalShadowMap?.setValue(gl, hands.shadows as never, pictures)
      for (const [u, h] of w.light) u.setValue(gl, h.value as never, pictures)
    }
    if (last !== w) { last = w; line.gate.setValue(gl, 0 as never, pictures); const { own } = w; for (let i = 0; i < own.length; i++) own[i][0].setValue(gl, own[i][1].value as never, pictures) }
    return line
  }

  r.renderBufferDirect = (cam, place, geo, material, thing, group) => {
    // Shadows are drawn without a scene.
    const m = material as Dyed, o = thing as THREE.SkinnedMesh, s = found((place ?? nowhere) as THREE.Scene, geo, m, o.isSkinnedMesh ? 1 : 0)
    if (!s || group || (o.isSkinnedMesh && !o.skeleton?.boneTexture)) return slow(cam, place as THREE.Scene, geo, m, o, group)
    const pictures = hands.pictures!, line = begin(s.way, cam, pictures); line.still = -1
    if (o.isSkinnedMesh) { line.bind?.setValue(gl, o.bindMatrix as never, pictures); line.unbind?.setValue(gl, o.bindMatrixInverse as never, pictures); line.bones?.setValue(gl, o.skeleton.boneTexture as never, pictures) }
    line.receive?.setValue(gl, o.receiveShadow as never, pictures)
    line.view?.setValue(gl, o.modelViewMatrix as never, pictures); line.normal?.setValue(gl, o.normalMatrix as never, pictures); line.model?.setValue(gl, o.matrixWorld as never, pictures)
    state.setMaterial(m, o.matrixWorld.determinantAffine() < 0, 0)
    if (bound !== s.vao) bind((bound = s.vao))
    const { drawRange } = geo, total = s.index ? s.index.count : geo.attributes.position?.count ?? Infinity, from = Math.max(0, drawRange.start), many = Math.min(total, drawRange.start + drawRange.count) - from; if (many <= 0 || many === Infinity) return
    const { isInstancedBufferGeometry, instanceCount, _maxInstanceCount: most = Infinity } = geo as THREE.InstancedBufferGeometry & { _maxInstanceCount?: number }, copies = isInstancedBufferGeometry ? Math.min(instanceCount, most) : 1; if (!copies) return
    if (isInstancedBufferGeometry) { if (s.index) gl.drawElementsInstanced(gl.TRIANGLES, many, s.kind, from * s.wide, copies); else gl.drawArraysInstanced(gl.TRIANGLES, from, many, copies) }
    else if (s.index) gl.drawElements(gl.TRIANGLES, many, s.kind, from * s.wide); else gl.drawArrays(gl.TRIANGLES, from, many)
    info.update(many, gl.TRIANGLES, copies)
  }
  way.many = (list, cam, scene) => {
    const pictures = hands.pictures!; view.copy(cam.matrixWorldInverse); normal.getNormalMatrix(view)
    for (let i = 0; i < list.length; i++) {
      const o = list[i]; if (!o.visible) continue
      const m = o.material as Dyed, s = found(scene, o.geometry, m, 0)
      if (!s) { o.modelViewMatrix.copy(view); o.normalMatrix.copy(normal); slow(cam, scene, o.geometry, m, o, null); o.onAfterRender(r, scene, cam, o.geometry, m, null as never); continue }
      const line = begin(s.way, cam, pictures)
      if (line.still !== frame) { line.still = frame; line.view?.setValue(gl, view as never, pictures); line.normal?.setValue(gl, normal as never, pictures); line.model?.setValue(gl, origin as never, pictures) }
      line.receive?.setValue(gl, o.receiveShadow as never, pictures); state.setMaterial(m, false, 0)
      if (bound !== s.vao) bind((bound = s.vao))
      o.go(r, line.map.uFrom, false)
    }
  }
  return way
}
