/** What soldiers have in a fist besides a gun: a grenade with its pin out, a can, a needle, the set that arms the bomb, and the cutter that ends it. */
import * as THREE from 'three'
import { retire } from '../free.ts'
import { machine, shapeOf, type Machine } from '../things/kit.ts'

export type Thing = 'frag' | 'can' | 'needle' | 'set' | 'cutter'
const BLACK = 0x17191a, STEEL = 0x8d9497
/** Each stands in the fist: x goes along the fingers, y past the thumb, z out of the palm. */
const MADE: Record<Thing, (m: Machine) => void> = {
  frag: m => m.add(new THREE.CapsuleGeometry(0.031, 0.026, 6, 14), 0x3b4236, { metal: 0.35, rough: 0.6 }).tube(0.015, 0.013, 0.03, STEEL, { at: [0, 0.052, 0], metal: 0.8, rough: 0.4 }, 10).box(0.013, 0.075, 0.006, STEEL, { at: [0.024, 0.036, 0], turn: [0, 0, 0.18], metal: 0.8, rough: 0.4 }),
  can: m => m.tube(0.029, 0.029, 0.115, 0x50574c, { at: [0, 0.008, 0], metal: 0.4, rough: 0.5 }, 16).tube(0.0298, 0.0298, 0.014, 0xc9ccc4, { at: [0, 0.03, 0], rough: 0.6 }, 16).tube(0.014, 0.012, 0.026, STEEL, { at: [0, 0.077, 0], metal: 0.8, rough: 0.4 }, 10).box(0.012, 0.085, 0.006, STEEL, { at: [0.032, 0.045, 0], metal: 0.8, rough: 0.4 }),
  needle: m => m.tube(0.0125, 0.0125, 0.13, 0xd6d8d2, { rough: 0.45 }, 12).tube(0.0135, 0.0135, 0.034, 0x2f8a4a, { at: [0, 0.052, 0], rough: 0.5 }, 12).tube(0.0045, 0.009, 0.03, BLACK, { at: [0, -0.078, 0], rough: 0.5 }, 10),
  set: m => m.box(0.18, 0.1, 0.03, 0x2c3134, { at: [0.02, 0, 0], rough: 0.6 }).box(0.066, 0.084, 0.006, 0x220500, { at: [0.058, 0, 0.016], glow: 0.7 }).box(0.08, 0.08, 0.008, 0x53595e, { at: [-0.025, 0, 0.015], rough: 0.7 }).tube(0.004, 0.003, 0.12, BLACK, { at: [0.165, 0.034, 0], turn: [0, 0, -Math.PI / 2], rough: 0.7 }, 8),
  cutter: m => { for (const s of [-1, 1]) m.box(0.014, 0.12, 0.016, 0x9c1f16, { at: [s * 0.017, -0.02, 0], turn: [0, 0, s * 0.12], rough: 0.5 }).box(0.012, 0.05, 0.012, STEEL, { at: [s * 0.007, 0.068, 0], turn: [0, 0, s * 0.1], metal: 0.9, rough: 0.35 }) },
}
const LAMP = { value: new THREE.Color(1, 0.3, 0.05) }
/** Puts all of them together, one with every step, or whoever first pulls a pin would hold up the picture they do it in. */
export function* fists() { for (const what of Object.keys(MADE) as Thing[]) { shapeOf(`fist-${what}`, MADE[what]); yield } }
export class Fist {
  readonly root = new THREE.Group()
  private made: Partial<Record<Thing, THREE.Mesh>> = {}; private now: Thing | null = null
  /** Shows this one, or nothing. */
  show(what: Thing | null) {
    if (what === this.now) return
    if (this.now) this.made[this.now]!.visible = false
    this.now = what; if (!what) return
    let m = this.made[what]; if (!m) { m = this.made[what] = machine(`fist-${what}`, LAMP, 0, MADE[what]); m.castShadow = false; this.root.add(m) }
    m.visible = true
  }
  dispose() { retire(Object.values(this.made).map(m => m.material as THREE.Material)) }
}
