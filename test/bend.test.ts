/** Bodies as the page bends them, held against what a bullet meets in core/fight.blood. */
import { expect, test } from 'bun:test'
import { join } from 'node:path'

const real = globalThis.fetch
globalThis.fetch = (async (u: string) => new Response(Bun.file(join(import.meta.dir, '../public', u.split('?')[0])))) as unknown as typeof fetch
const { I, ready, Rig, still } = await import('../client/gfx/soldier/rig.ts'); await ready
globalThis.fetch = real

test('whoever turns round in a full run is not bent out from under their own hit box', () => {
  let seat = 0
  // Every soldier starts somewhere else in the stride.
  for (let who = 0; who < 24; who++) {
    const rig = new Rig(), s = still(), v = { x: 0, z: -6.6 }; s.sprint = 1; s.flat = true; rig.style = who % 4
    for (let n = 0; n < 150; n++) {
      // Half a circle within eight steps, while the legs need twenty to get going the other way.
      const yaw = Math.PI * Math.min(1, Math.max(0, (n - 60) / 8)); if (n > 60) v.z = Math.min(6.6, v.z + 0.66)
      rig.yaw = yaw; s.forward = -v.x * Math.sin(yaw) - v.z * Math.cos(yaw); s.side = v.x * Math.cos(yaw) - v.z * Math.sin(yaw); rig.update(1 / 60, s, null)
      if (n > 40) seat = Math.max(seat, Math.hypot(rig.pos[I.hips].x, rig.pos[I.hips].z))
    }
  }
  // The post of the trunk is 0.33 thick, and there are some 8 cm of them behind the hips.
  expect(seat).toBeGreaterThan(0.1); expect(seat).toBeLessThan(0.27)
})

test('who turns on the spot brings the gun round at once and the hips after it', () => {
  const rig = new Rig(), s = still(), side = () => 2 * Math.atan2(rig.rot[I.hips].y, rig.rot[I.hips].w)
  const go = (n: number) => { for (let i = 0; i < n; i++) rig.update(1 / 60, s, null) }
  go(120); const before = side(); rig.yaw = 0.6; go(4); const behind = side()
  // Seen from the chest the hips are still where they were. A moment later they have followed, but for what the weight going from leg to leg turns them.
  expect(behind - before).toBeLessThan(-0.3); expect(behind - before).toBeGreaterThan(-0.75)
  go(150); expect(Math.abs(side() - before)).toBeLessThan(0.3)
})
test('four seats stand in four ways, and all keep the head where it is hit', () => {
  const heads: number[] = [], backs = new Set<string>()
  for (let style = 0; style < 4; style++) { const rig = new Rig(), s = still(); rig.style = style; for (let i = 0; i < 120; i++) rig.update(1 / 60, s, null); const h = rig.pos[I.head]; heads.push(Math.hypot(h.x, h.z)); backs.add(rig.rot[I.chest].y.toFixed(2)) }
  expect(Math.max(...heads)).toBeLessThan(0.16); expect(backs.size).toBeGreaterThan(2)
})
test('the knees of a standing soldier are over their feet, seen from the front', () => {
  for (let style = 0; style < 4; style++) for (const ads of [0, 1]) for (const gun of [0, 4]) {
    const rig = new Rig(), s = still(); rig.style = style; s.ads = ads; s.gun = gun; for (let i = 0; i < 120; i++) rig.update(1 / 60, s, null)
    // The feet are apart, and no knee has fallen in from the line its foot points along.
    const { pos } = rig; expect(pos[I.footR].x - pos[I.footL].x).toBeGreaterThan(0.17)
    for (const [d, side] of [['R', 1], ['L', -1]] as const) { const toes = pos[I[`toe${d}`]].clone().sub(pos[I[`foot${d}`]]).setY(0).normalize(), knee = pos[I[`shin${d}`]].clone().sub(pos[I[`foot${d}`]]); expect(side * (knee.z * toes.x - knee.x * toes.z)).toBeGreaterThan(-0.05) }
  }
})
test('a crouched soldier kneels: the right knee on the ground and not across the middle, the left one up over its foot', () => {
  for (let style = 0; style < 4; style++) for (const ads of [0, 1]) {
    const rig = new Rig(), s = still(); rig.style = style; s.ads = ads; s.h = 1.12; for (let i = 0; i < 150; i++) rig.update(1 / 60, s, null)
    const r = rig.pos[I.shinR], l = rig.pos[I.shinL]; expect(r.y).toBeLessThan(0.1); expect(r.y).toBeGreaterThan(0.05); expect(r.x - rig.pos[I.legR].x).toBeGreaterThan(-0.02); expect(l.y).toBeGreaterThan(0.35); expect(l.x).toBeLessThan(rig.pos[I.footL].x)
  }
})
