/** What a shutter and a lens do to a moving picture: turning fast smears the world along the way, and what is out of focus goes soft. The gun in the hands stays sharp. */
import * as THREE from 'three'
import { retire } from './free.ts'
import { pass, sheet, type Painter, type Stage } from './passes.ts'
import type { Shade } from './shade.ts'

/** `way(uv, metres)`: how far a spot moves over the picture while the shutter is open. */
export const WAY = /* glsl */ `
  uniform mat4 uBefore; uniform vec4 uRays; uniform vec3 uOpen;
  vec2 way( vec2 uv, float z ) {
    // Turning counts in full. Walking past things counts less, or running would blur every wall.
    vec4 q = uBefore * vec4( ( uv * 2.0 - 1.0 ) * uRays.xy, - 1.0, uOpen.y / z );
    vec2 v = ( uv - ( q.xy / q.w * 0.5 + 0.5 ) ) * uOpen.x; float l = length( v * vec2( uRays.z, 1.0 ) );
    // Where one looks for people it stays clear, unless the player or a film wants it all.
    return v * min( 1.0, uRays.w / max( l, 1e-5 ) ) * mix( smoothstep( 0.36, 1.1, length( uv - 0.5 ) * 2.0 ), 1.0, uOpen.z );
  }`
const TAPS = 9
/** Two rounds: the second fills the gaps the first one left, so a few taps do the work of many. */
const smear = (first: boolean) => pass(/* glsl */ `uniform sampler2D uTex, uShade; uniform highp sampler2D uNear2; uniform vec2 uPart, uPart2, uTexel, uSize2;
  ${WAY}
  void main() {
    float z = texelFetch( uNear2, ivec2( gl_FragCoord.xy ), 0 ).r; vec2 v = way( vUv, abs( z ) )${first ? '' : ' / float( ' + TAPS + ' )'};
    // Less than a third of a pixel is never looked at.
    if ( length( v * uSize2 ) < 0.3 ) { ${first ? 'vec4 s = textureLod( uShade, min( vUv * uPart2, uPart2 - uTexel ), 0.0 ); gl_FragColor = vec4( min( textureLod( uTex, min( vUv * uPart, uPart - uTexel ), 0.0 ).rgb * s.a + s.rgb, vec3( 24.0 ) ), 1.0 )' : 'gl_FragColor = vec4( textureLod( uTex, min( vUv * uPart, uPart - uTexel ), 0.0 ).rgb, 1.0 )'}; return; }
    vec3 c = vec3( 0.0 ); float n = 0.0;
    for ( int i = 0; i < ${TAPS}; i ++ ) {
      vec2 at = clamp( vUv + v * ( ( float( i ) + 0.5 ) / float( ${TAPS} ) - 0.5 ), vec2( 0.0 ), vec2( 1.0 ) );
      float w = texelFetch( uNear2, ivec2( min( at * uSize2, uSize2 - 1.0 ) ), 0 ).r < 0.0 ? 0.0001 : 1.0;
      ${first ? 'vec4 s = textureLod( uShade, min( at * uPart2, uPart2 - uTexel ), 0.0 ); c += min( textureLod( uTex, min( at * uPart, uPart - uTexel ), 0.0 ).rgb * s.a + s.rgb, vec3( 24.0 ) ) * w;' : 'c += textureLod( uTex, min( at * uPart, uPart - uTexel ), 0.0 ).rgb * w;'} n += w;
    }
    gl_FragColor = vec4( c / n, 1.0 );
  }`, { uTex: { value: null }, uShade: { value: null }, uNear2: { value: null }, uPart: { value: new THREE.Vector2() }, uPart2: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uSize2: { value: new THREE.Vector2() }, uBefore: { value: new THREE.Matrix4() }, uRays: { value: new THREE.Vector4() }, uOpen: { value: new THREE.Vector3() } })

export class Motion {
  readonly out: THREE.WebGLRenderTarget | null
  private mid: THREE.WebGLRenderTarget | null; private one = smear(true); private two = smear(false)
  private last = new THREE.Matrix4(); private lastAt = new THREE.Vector3(); private lastTurn = new THREE.Quaternion(); private rel = new THREE.Matrix4(); private at = new THREE.Vector3(); private turn = new THREE.Quaternion(); private known = false
  readonly rays = new THREE.Vector4(); readonly open = new THREE.Vector3(); readonly before = new THREE.Matrix4()
  /** Whether anything moved enough to be worth it in this picture. */
  on = false
  constructor(w: number, h: number, enabled = true) { this.mid = enabled ? sheet(w >> 1, h >> 1) : null; this.out = enabled ? sheet(w >> 1, h >> 1) : null }
  get all() { return this.out ? [this.one, this.two] : [] }
  /** Works out how the eye moved. `shutter` is how long it stays open, in seconds, `most` how far anything smears at most, as part of the picture's height, `all` how much of that the middle of the picture gets. */
  watch(cam: THREE.PerspectiveCamera, dt: number, shutter: number, most: number, all: number) {
    this.at.setFromMatrixPosition(cam.matrixWorld); this.turn.setFromRotationMatrix(cam.matrixWorld)
    const jump = this.at.distanceTo(this.lastAt), angle = this.turn.angleTo(this.lastTurn)
    // A cut to another place is no movement.
    const real = this.known && dt > 0.0005 && dt < 0.1 && jump < 60 * dt + 0.2 && angle < 1
    this.on = false
    if (real && shutter > 0 && this.out) {
      // From what the eye sees now to where the same spot was a frame ago.
      this.rel.copy(this.last).multiply(cam.matrixWorld)
      this.before.multiplyMatrices(cam.projectionMatrix, this.rel)
      const t = Math.tan((cam.fov * Math.PI) / 360)
      this.rays.set(t * cam.aspect, t, cam.aspect, most); this.open.set(shutter / dt, 0.4, all)
      this.on = ((angle / t) * 0.5 + (jump * 0.4) / 2.5) * this.open.x > 0.0016
    }
    this.last.copy(cam.matrixWorldInverse); this.lastAt.copy(this.at); this.lastTurn.copy(this.turn); this.known = true
  }
  /** The eye is somewhere else now, and did not move there. */
  forget() { this.known = false }
  draw(p: Painter, stage: Stage, shade: Shade) {
    if (!this.mid || !this.out) return
    const from = [stage.pic, this.mid], to = [this.mid, this.out], w = shade.w, h = shade.h
    for (const [i, m] of [this.one, this.two].entries()) {
      const u = m.uniforms, t = from[i], pw = i ? w : stage.w, ph = i ? h : stage.h
      u.uTex.value = t.texture; u.uNear2.value = shade.near2.texture; u.uShade.value = shade.out.texture
      u.uPart.value.set(pw / t.width, ph / t.height); u.uPart2.value.set(w / shade.out.width, h / shade.out.height); u.uTexel.value.set(0.5 / t.width, 0.5 / t.height); u.uSize2.value.set(w, h)
      u.uBefore.value.copy(this.before); u.uRays.value.copy(this.rays); u.uOpen.value.copy(this.open)
      p.draw(m, to[i], w, h)
    }
  }
  dispose() { this.mid?.dispose(); this.out?.dispose(); retire([this.one, this.two]) }
}
