/** Outlines of everybody, through any wall: whoever looks on may know where all eight are. Bodies are drawn once more, flat and small of detail, and the edge of what comes out is drawn over the finished picture. */
import * as THREE from 'three'
import { deep } from '../gfx/air.ts'
import { HELD } from '../gfx/passes.ts'
import type { View } from '../gfx/view.ts'
import { OURS, THEIRS } from '../hud/ink.ts'
import type { Other } from '../match/people.ts'

const BODY_V = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying float vFar;
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vFar = - mvPosition.z;
}`
// Red and green say whose side it is, blue whether something stands before it.
const BODY_F = /* glsl */ `
varying float vFar; uniform vec2 uSide, uSize; uniform sampler2D uDeep; uniform vec4 uDeepIn; uniform vec2 uDeepTo;
void main() {
  float d = textureLod( uDeep, gl_FragCoord.xy / uSize * uDeepTo, 0.0 ).r; if ( d < ${HELD.toFixed(3)} ) discard;
  float n = uDeepIn.z, f = uDeepIn.w, far = n * f / ( f - d * ( f - n ) );
  gl_FragColor = vec4( uSide, step( far + 0.35 + 0.01 * far, vFar ), 1.0 );
}`
const EDGE_V = 'out vec2 vUv; in vec2 position; void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4( position, 0.0, 1.0 ); }'
const EDGE_F = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uMask; uniform vec2 uTexel; uniform vec3 uOurs, uTheirs; uniform float uThick, uPart;
void main() {
  vec4 mid = textureLod( uMask, vUv, 0.0 ), sum = vec4( 0.0 ); float most = mid.a;
  for ( int i = 0; i < 8; i++ ) { float a = float( i ) * 0.7853982; vec4 t = textureLod( uMask, vUv + vec2( cos( a ), sin( a ) ) * uTexel * uThick, 0.0 ); sum += t; most = max( most, t.a ); }
  if ( most < 0.01 ) discard;
  vec4 all = sum + mid * 2.0; vec3 c = mix( uTheirs, uOurs, all.r / max( all.r + all.g, 0.001 ) ); float hid = all.b / max( all.a, 0.001 ), edge = clamp( ( most - mid.a ) * 1.4, 0.0, 1.0 );
  float a = max( edge * mix( 0.5, 0.95, hid ), mid.a * hid * 0.2 ) * uPart; color = vec4( c * a, a );
}`
export class Xray {
  on = true
  private size = new THREE.Vector2(); private mask = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })
  private sides = [[1, 0], [0, 1]].map(([x, y]) => new THREE.ShaderMaterial({ vertexShader: BODY_V, fragmentShader: BODY_F, uniforms: { ...deep, uSide: { value: new THREE.Vector2(x, y) }, uSize: { value: this.size } } }))
  private edge = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: EDGE_V, fragmentShader: EDGE_F, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uMask: { value: this.mask.texture }, uTexel: { value: new THREE.Vector2() }, uOurs: { value: new THREE.Color() }, uTheirs: { value: new THREE.Color() }, uThick: { value: 2 }, uPart: { value: 1 } } })
  private sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.edge); private eye = new THREE.Camera(); private shown = 0; private was = 0
  constructor(private view: View) { this.sheet.frustumCulled = false }
  /** Over the finished picture, before any letters. */
  draw(r: THREE.WebGLRenderer, people: Iterable<Other>, hidden: number, front: number) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.was) / 1000); this.was = now; this.shown += ((this.on ? 1 : 0) - this.shown) * (1 - Math.exp(-dt * 14)); if (this.shown < 0.02) return
    const { width: w, height: h } = r.domElement, u = this.edge.uniforms, cam = this.view.camera
    if (this.size.x !== w || this.size.y !== h) { this.size.set(w, h); this.mask.setSize(w, h); u.uTexel.value.set(1 / w, 1 / h) }
    r.setRenderTarget(this.mask); r.setClearColor(0, 0); r.clear(); let any = false
    for (const o of people) {
      if (o.seat === hidden || o.gone || o.man.dead || !o.seen?.alive) continue
      // Of whoever stands in the camera one would see a few lines without a sense.
      const { x, y, z } = o.man.root.position, eye = cam.position; if (Math.hypot(eye.x - x, eye.z - z) < 0.9 && eye.y > y - 0.3 && eye.y < y + 2.3) continue
      const mesh = o.man.root.children.find((c): c is THREE.SkinnedMesh => (c as THREE.SkinnedMesh).isSkinnedMesh); if (!mesh?.visible) continue
      const own = mesh.material, seen = o.man.root.visible; o.man.root.visible = true; mesh.material = this.sides[o.seen.team ^ front]; r.render(mesh, cam); mesh.material = own; o.man.root.visible = seen; any = true
    }
    r.setRenderTarget(null); if (!any) return
    const light = (c: THREE.Color, n: number) => c.setRGB(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); light(u.uOurs.value, OURS); light(u.uTheirs.value, THEIRS)
    u.uThick.value = Math.max(1.5, h / 620); u.uPart.value = this.shown; r.render(this.sheet, this.eye)
  }
  dispose() { this.mask.dispose(); this.edge.dispose(); this.sheet.geometry.dispose(); for (const m of this.sides) m.dispose() }
}
