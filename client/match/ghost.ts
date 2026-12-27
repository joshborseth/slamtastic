/** Somebody made of light who runs our best race beside us: the tape of it, played again by the rules, one step for each of ours. */
import * as THREE from 'three'
import type { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import { Bench } from '../../shared/practice/bench.ts'
import type { Card } from '../../shared/practice/drill.ts'
import { Player, type Tape } from '../../shared/practice/tape.ts'
import { shared } from '../gfx/materials.ts'
import { Soldier } from '../gfx/soldier.ts'
import type { Look } from '../settings.ts'
import { clamp, DOWN, mix, turnTo, V } from './util.ts'
import type { Cast } from '../gfx/soldier.ts'

const P = L.Player
const LIGHT = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.time, uTint: { value: new THREE.Color() }, uLit: { value: 0 } },
  vertexShader: /* glsl */ `#include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN, vV; varying float vY;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      vN = normalize( normalMatrix * objectNormal ); vV = normalize( -mvPosition.xyz ); vY = transformed.y;
    }`,
  fragmentShader: /* glsl */ `varying vec3 vN, vV; varying float vY; uniform float uTime, uLit; uniform vec3 uTint;
    void main() {
      float rim = pow( 1.0 - abs( dot( normalize( vN ), vV ) ), 1.6 ), scan = 0.7 + 0.3 * smoothstep( 0.2, 0.8, fract( vY * 22.0 - uTime * 1.4 ) );
      gl_FragColor = vec4( uTint * ( 0.07 + rim * 0.95 ) * scan * uLit, 1.0 );
    }`,
})
type Pose = { x: number; y: number; z: number; yaw: number; h: number }

export class Ghost {
  readonly man: Soldier; private light = LIGHT(); private run: Player | null = null; private bench: Bench | null = null; private a: Pose | null = null; private b: Pose | null = null; private foot = new V()
  constructor(look: Look, tint: number, cast: Cast) {
    this.man = new Soldier(look); (this.light.uniforms.uTint.value as THREE.Color).set(tint); this.man.root.visible = false; this.dress()
    this.man.rig.feet.floor = (x, y, z, n) => { const t = cast(this.foot.set(x, y + 0.5, z), DOWN as V, 1, n); return t < 1 && t > 0.02 ? y + 0.5 - t : null }
  }
  get ready() { return Promise.all([this.man.ready, this.man.arm(0)]).then(() => this.dress()) }
  /** Whatever it wears or holds is made of the same light, and throws no shadow. */
  private dress() { this.man.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.material !== this.light) m.material = this.light; m.castShadow = false } }) }
  /** It waits at the start with us. */
  begin(core: Core, map: GameMap, tape: Tape, card: Card) { this.end(); this.run = new Player((this.bench ??= new Bench(core, map, tape.load)), tape, card); this.step(); this.a = this.b; void this.man.arm(tape.load.gun).then(() => this.dress()) }
  get drill() { return this.run?.drill ?? null }
  /** One step of its race for one of ours. */
  step() {
    const r = this.run; if (!r) return; r.go(1); const { bench } = r, f = (k: number) => bench.f(0, k)
    this.a = this.b; this.b = { x: f(P.x), y: f(P.y), z: f(P.z), yaw: f(P.yaw), h: f(P.height) }
    const d = this.man.doing, sin = Math.sin(this.b.yaw), cos = Math.cos(this.b.yaw), vx = f(P.vx), vz = f(P.vz)
    d.forward = -vx * sin - vz * cos; d.side = vx * cos - vz * sin; d.up = f(P.vy); d.ground = bench.u(0, P.ground) === 1; d.slide = f(P.slide_t) > 0; d.sprint = clamp(f(P.sprint)); d.flat = f(P.sprint) > 1.05; d.pitch = f(P.pitch); d.ads = f(P.ads)
  }
  /** `k` is how far the picture is between the last two steps. It fades where it would stand in our own eyes. */
  frame(k: number, dt: number, eye: V) {
    const { a, b, man } = this; if (!this.run || !a || !b) { man.root.visible = false; return }
    man.root.position.set(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k)); man.root.rotation.y = turnTo(a.yaw, b.yaw, k); man.doing.h = mix(a.h, b.h, k)
    const far = Math.hypot(eye.x - man.root.position.x, eye.z - man.root.position.z), lit = clamp((far - 0.7) / 1.6) * (this.run.done ? 0 : 1); this.light.uniforms.uLit.value = lit; man.root.visible = lit > 0.01; if (man.root.visible) man.update(dt, eye)
  }
  end() { this.run = null; this.a = this.b = null; this.man.root.visible = false }
  dispose() { this.end(); this.man.dispose(); this.light.dispose() }
}
