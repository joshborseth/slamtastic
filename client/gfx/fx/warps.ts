/** Air that bends what one sees through it: heat over fire and hot steel, and the pressure of a blast. A small picture of its own, which the lens looks up. */
import * as THREE from 'three'
import { compile, compiled, sheet } from '../passes.ts'
import { Bits } from './bits.ts'

const WIDE = 480, HIGH = 270
export class Warps {
  private shrink = { value: new THREE.Vector2(1, 1) }
  readonly bits = new Bits(96, 'push', { uShrink: this.shrink }); private scene = new THREE.Scene(); private out: THREE.WebGLRenderTarget | null = null
  constructor() { this.bits.mesh.layers.set(0); this.scene.matrixWorldAutoUpdate = false; this.scene.add(this.bits.mesh) }
  /** Null while nothing shimmers. `w` and `h` are how much of the depth picture is in use. */
  draw(r: THREE.WebGLRenderer, eye: THREE.Camera, w: number, h: number) {
    if (!this.bits.mesh.visible) return null
    this.out ??= sheet(WIDE, HIGH, { format: THREE.RGFormat, type: THREE.HalfFloatType }); this.shrink.value.set(w / WIDE, h / HIGH)
    r.setRenderTarget(this.out); r.clear(); r.render(this.scene, eye); return this.out.texture
  }
  async warm(r: THREE.WebGLRenderer, eye: THREE.Camera) { await compiled(r, await compile(r, this.scene, eye)) }
  dispose() { this.out?.dispose() }
}
