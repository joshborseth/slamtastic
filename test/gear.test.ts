import { expect, test } from 'bun:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { pinned } from '../client/gfx/fx/gear.ts'
import type { Kit } from '../client/gfx/fx/kit.ts'

test('a semtex on somebody shines red from the first to the last moment of every beep, and goes out', () => {
  const seen: number[][] = [], kit = { eye: new PerspectiveCamera(), glow: { add() {} }, flares: { add: (_: Vector3, ...rgb: number[]) => seen.push(rgb) } } as unknown as Kit
  for (let age = 0; age < 0.16; age += 0.005) pinned(kit, age)
  expect(seen.length).toBeGreaterThan(20)
  for (const [r, g, b] of seen) { expect(r).toBeGreaterThan(g * 5); expect(r).toBeGreaterThan(b * 5) }
  expect(Math.max(...seen.at(-1)!.slice(0, 3))).toBeLessThan(seen[0][0] / 10)
})
