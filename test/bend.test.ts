/** Bodies as the page bends them, held against what a bullet meets in core/fight.blood. */
import { expect, test } from 'bun:test'
import { join } from 'node:path'

const real = globalThis.fetch
globalThis.fetch = (async (u: string) => new Response(Bun.file(join(import.meta.dir, '../public', u.split('?')[0])))) as unknown as typeof fetch
const { I, ready, Rig, still } = await import('../client/gfx/soldier/rig.ts'); await ready
globalThis.fetch = real

test('whoever turns round in a full run is not bent out from under their own hit box', () => {
  const rig = new Rig(), s = still(), v = { x: 0, z: -6.6 }; s.sprint = 1; s.flat = true
  let seat = 0
  for (let n = 0; n < 150; n++) {
    // Half a circle within eight steps, while the legs need twenty to get going the other way.
    const yaw = Math.PI * Math.min(1, Math.max(0, (n - 60) / 8)); if (n > 60) v.z = Math.min(6.6, v.z + 0.66)
    rig.yaw = yaw; s.forward = -v.x * Math.sin(yaw) - v.z * Math.cos(yaw); s.side = v.x * Math.cos(yaw) - v.z * Math.sin(yaw); rig.update(1 / 60, s, null)
    if (n > 40) seat = Math.max(seat, Math.hypot(rig.pos[I.hips].x, rig.pos[I.hips].z))
  }
  // The post of the trunk is 0.33 thick, and there are some 8 cm of them behind the hips.
  expect(seat).toBeGreaterThan(0.1); expect(seat).toBeLessThan(0.27)
})
