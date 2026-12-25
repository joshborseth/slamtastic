import { expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { glare } from '../client/gfx/glint.ts'

test('a scope shines at whoever it is turned to, from far enough', () => {
  const glass = new Vector3(0, 1.6, 0), eye = (z: number, x = 0) => new Vector3(x, 1.6, z)
  expect(glare(glass, 0, 0, eye(-40))).toBeCloseTo(1)
  const near = glare(glass, 0, 0, eye(-40, 2)), wide = glare(glass, 0, 0, eye(-40, 6))
  expect(near).toBeGreaterThan(wide); expect(wide).toBeGreaterThan(0)
  expect(glare(glass, 0, 0, eye(-40, 12))).toBe(0)
  expect(glare(glass, 0, 0, eye(40))).toBe(0)
  expect(glare(glass, 0, 0, eye(-12))).toBe(0)
})
