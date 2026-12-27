/** A bullet that goes through a board leaves a hole on both sides, and flies on from there. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { Rounds } from '../client/match/rounds.ts'
import * as L from '../shared/layout.ts'

const V = THREE.Vector3, BOARD = 3
/** Boards ten centimetres thick stand across the way at z = -5 and at z = -20. */
const cast = (o: THREE.Vector3, d: THREE.Vector3, max: number, n: THREE.Vector3) => {
  let t = 1e9; for (const z of [-5, -5.1, -20, -20.1]) { const k = (z - o.z) / d.z; if (k >= 0 && k < t) { t = k; n.set(0, 0, -Math.sign(d.z)) } }
  return t < max ? t : 1e9
}
function range() {
  const marks: { z: number; n: number }[] = [], lines: number[][] = [], near: number[] = [], eye = new V(0.5, 1.5, -12)
  const g = { cast, map: {}, replay: { quiet: false }, view: { camera: { position: eye } }, rules: { matOf: (v: number) => (v === BOARD ? 'planks' : ''), tintOf: () => 0xffffff }, sound: { wall() {}, bullet: (_: unknown, d: number) => near.push(d) },
    fx: { impact: (at: THREE.Vector3, n: THREE.Vector3) => marks.push({ z: at.z, n: n.z }), tracer: (a: THREE.Vector3, b: THREE.Vector3) => lines.push([a.z, b.z]), whip() {} } }
  return { rounds: new Rounds(g as never), marks, lines, near }
}
const muzzle = new V(0.1, 1.45, -0.6), at = (z: number) => new V(0, 1.5, z), N = new V(0, 0, 1)

test('through a board and into the next', () => {
  const { rounds, marks, lines, near } = range()
  rounds.fly(true, 2, 0, BOARD, muzzle, at(-5), N, true, false); expect(near[0]).toBeGreaterThan(6)
  rounds.fly(false, 2, 0, BOARD, muzzle, at(-20), N, true, false)
  expect(marks.map(m => [+m.z.toFixed(2), m.n])).toEqual([[-5, 1], [-5.1, -1], [-20, 1]])
  expect(lines).toEqual([[-0.6, -5], [-5, -20]]); expect(near[1]).toBeCloseTo(0.5)
})
test('through somebody: no hole in the air', () => {
  const { rounds, marks, lines } = range()
  rounds.fly(true, 2, 0, L.ON_BODY + 4, muzzle, at(-3), new V(), true, false); rounds.fly(false, 2, 0, BOARD, muzzle, at(-5), N, true, false)
  expect(marks.length).toBe(1); expect(lines[1]).toEqual([-3, -5])
})
test('the pellets of a load all leave the muzzle', () => {
  const { rounds, lines } = range()
  rounds.fly(true, 2, 5, BOARD, muzzle, at(-5), N, true, false); rounds.fly(false, 2, 5, BOARD, muzzle, new V(0.4, 1.7, -5), N, true, false)
  expect(lines).toEqual([[-0.6, -5], [-0.6, -5]])
})
