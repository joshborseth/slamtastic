/** The course: out through the gate, along the walls, over the hill, down the rope and back, as fast as one can. Every target left standing costs time. */
import * as THREE from 'three'
import { groundAt } from '../../shared/map.ts'
import { shared } from '../gfx/materials.ts'
import type { Run, Trainer } from './trainer.ts'
import { V } from './util.ts'

/** Where the way out crosses into the yard: the line of the start, and of the end. */
export const START = { x: 23.4, z0: 3, z1: 9 } as const
const GATES = [['Walls', 36, 1.6, -1], ['Hill', 50, 1.5, -10], ['Tower', 31, 6.6, -38], ['Pool', 51, 1.2, -35], ['Humps', 33, 1.4, -20], ['Home', 25, 1.5, 6]] as const
/** Where the seven targets stand while the course is on. */
const PLACES = [[44, 7.5], [57, -4], [43.5, -25], [36.5, -42.6], [58.6, -40.5], [28, -29], [29.5, -4.5]] as const
export const PAR = 26, LATE = 2, WIDE = 2.1

/** A hoop of light. */
class Hoop {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; heat = 0
  constructor(readonly name: string, readonly at: V, yaw: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.time, uHeat: { value: 0 }, uTint: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 p; void main() { p = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `varying vec2 p; uniform float uTime, uHeat; uniform vec3 uTint;
        void main() {
          float r = length( p ), a = atan( p.y, p.x ), rim = smoothstep( 0.035, 0.0, abs( r - 0.86 ) ) + 0.35 * exp( -abs( r - 0.86 ) * 16.0 );
          // Eight arrows run inward around the hoop.
          float dash = smoothstep( 0.32, 0.36, abs( fract( a * 8.0 / 6.2831853 + 0.5 ) - 0.5 ) * 2.0 ), inner = smoothstep( 0.02, 0.0, abs( r - 0.7 + 0.03 * sin( uTime * 5.0 ) ) ) * ( 1.0 - dash );
          float film = smoothstep( 0.86, 0.2, r ) * 0.045 * step( r, 0.86 );
          float k = ( rim * 1.5 + inner * 0.9 + film ) * smoothstep( 1.0, 0.96, r );
          gl_FragColor = vec4( uTint * k * uHeat, 1.0 );
        }`,
    }))
    this.mesh.position.copy(at); this.mesh.rotation.y = yaw; this.mesh.scale.setScalar(WIDE * 2 / 0.86); this.mesh.renderOrder = 8
  }
  /** `turn` is 0 for the next one, 1 for the one after it, more for later ones. */
  show(turn: number, dt: number) {
    const want = turn === 0 ? 3.2 : turn === 1 ? 0.5 : 0, u = this.mesh.material.uniforms; this.heat += (want - this.heat) * (1 - Math.exp(-dt * 9)); this.mesh.visible = this.heat > 0.02
    u.uHeat.value = this.heat; (u.uTint.value as THREE.Color).setRGB(1, turn === 0 ? 0.72 : 0.85, turn === 0 ? 0.08 : 0.7)
  }
}

/** The hoops, and where the targets go. They are there from the beginning, so nothing has to be made in the middle of a run. */
export class Yard {
  readonly hoops: Hoop[]; readonly group = new THREE.Group(); readonly places: { at: [number, number, number]; size: [number, number, number] }[]
  constructor(ground: NonNullable<Parameters<typeof groundAt>[0]>) {
    const high = (x: number, z: number) => groundAt(ground, x, z)?.y ?? 0
    this.hoops = GATES.map(([name, x, up, z], i) => { const before = i ? GATES[i - 1] : ['', START.x, 0, 6] as const, next = GATES[i + 1] ?? ['', START.x - 9, 0, 6], y = name === 'Tower' ? up : high(x, z) + up; return new Hoop(name, new V(x, y, z), Math.atan2(next[1] - before[1], next[3] - before[3])) })
    this.group.add(...this.hoops.map(h => h.mesh)); for (const h of this.hoops) h.mesh.visible = false
    this.places = PLACES.map(([x, z]) => ({ at: [x, Math.max(-0.2, high(x, z)), z], size: [0, 1, 0] }))
  }
  dispose() { for (const h of this.hoops) { h.mesh.geometry.dispose(); h.mesh.material.dispose() } }
}

export class Course implements Run {
  readonly name = 'Course'; readonly many = GATES.length; readonly what = 'gates'
  time = 0; done = 0; extra = 0
  private left = new Set<number>()
  constructor(private t: Trainer, private yard: Yard) { t.clear(); yard.places.forEach((p, i) => { this.left.add(i + 1); t.stand(i + 1, p) }) }
  frame(dt: number) {
    const { t, yard } = this, f = t.g.self.f, me = new V(f[0], f[1] + 1, f[2]), next = yard.hoops[this.done]
    yard.hoops.forEach((h, i) => h.show(i < this.done ? 9 : i - this.done, dt))
    if (next && me.distanceTo(next.at) < (this.done === 0 ? WIDE + 0.9 : WIDE)) {
      this.done++; t.g.sound.play(this.done === this.many ? 'zone' : 'objective'); t.g.fx.burst(next.at, new THREE.Color(1, 0.7, 0.1), 1.1); t.g.input.shake(0.2, 0.5, 90)
      if (this.done === this.many) { this.extra = this.left.size * LATE; t.finish() }
    }
    if (this.time > 150) t.stop('Out of time')
  }
  fell(seat: number) { this.left.delete(seat) }
  get standing() { return this.left.size }
  mark() { const h = this.yard.hoops[this.done]; return h ? { at: h.at, label: h.name } : null }
  over() { for (const h of this.yard.hoops) h.heat = Math.min(h.heat, 0) }
}
