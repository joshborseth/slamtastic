/** What the browser game's hands do in many situations, written down for godot/tests/hands/test_referee.gd. Run through `bun tools/godot/hands.ts --referee`. */
import * as THREE from 'three'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { HandsState } from '../../client/gfx/hands.ts'
import { Gun, GunWords, THROW } from '../../shared/layout.ts'

const STEP = 1 / 60, GUNS = [0, 1, 2, 4], GAP: Record<number, number> = { 0: 0.08, 1: 0.068, 2: 1.15, 4: 0.14 }
/** The swing of each gun's recoil: drift, lean and wave of core/guns.blood. */
const SWING: Record<number, [number, number, number]> = { 0: [-1, 0, 0.3], 1: [1, 0.18, 0.42], 2: [-1, 0, 0.32], 4: [-1, 0, 0.32] }
const calm: HandsState = { gun: 0, ads: 0, sprint: 0, speed: 0, ground: true, slide: false, carry: false, work: 0, reload: -1, empty: false, melee: -1, nade: -1, swap: -1, shot: 9, turnX: 0, turnY: 0, low: 0, up: 0, side: 0, ahead: 0, mantle: -1, item: 'frag', cook: -1, stun: 0, bob: 1, beat: 0, cut: false }
type Fired = 'hop' | 'landed' | 'slid' | 'cancelled' | 'struck' | 'begin'
/** At each moment the state, and what happened since the last one. */
type Story = { name: string; long: number; at: (t: number, gun: number) => Partial<HandsState>; on?: [number, Fired, ...number[]][]; guns?: number[] }
const part = (t: number, from: number, long: number) => (t >= from && t < from + long ? (t - from) / long : -1), walk = (t: number, speed: number) => ({ speed, ahead: speed, beat: t * speed * 0.72 * Math.PI })
const STORIES: Story[] = [
  { name: 'rest', long: 1, at: t => ({ turnX: t > 0.3 && t < 0.5 ? 0.05 : 0, turnY: t > 0.6 ? -0.02 : 0 }) },
  { name: 'aim', long: 0.9, at: t => ({ ads: t < 0.5 ? Math.min(1, t / 0.24) : Math.max(0, 1 - (t - 0.5) / 0.19), turnX: 0.01 }) },
  { name: 'fire', long: 0.8, at: (t, g) => ({ shot: t < 0.5 || g === 2 ? t % GAP[g] : t - 0.5 }) },
  { name: 'aimfire', long: 1.3, at: (t, g) => ({ ads: 1, shot: t < 0.3 ? 9 : (t - 0.3) % GAP[g] }) },
  { name: 'dry', long: 0.5, at: t => ({ shot: t + 0.05, empty: true }) },
  { name: 'reload', long: 2.1, at: t => ({ reload: part(t, 0.1, 1.8) }) },
  { name: 'empty', long: 2.1, at: t => ({ reload: part(t, 0.1, 1.8), empty: true }) },
  { name: 'broken', long: 0.9, at: t => ({ reload: t < 0.5 ? t / 1.8 : -1, ads: t < 0.5 ? 0 : Math.min(1, (t - 0.5) / 0.24) }), guns: [0, 4] },
  { name: 'walk', long: 1, at: t => ({ ...walk(t, 5.3), side: 2 }) },
  { name: 'sprint', long: 1.2, at: t => ({ ...walk(t, 7.3), sprint: t < 0.8 ? Math.min(1, t / 0.12) : Math.max(0, 1 - (t - 0.8) / 0.175) }) },
  { name: 'dash', long: 1.3, at: t => (t < 0.5 ? { ...walk(t, 7.3), sprint: Math.min(1, t / 0.12) } : t < 0.8 ? { ...walk(0.5, 8.6), slide: true, low: 1, sprint: Math.max(0, 1 - (t - 0.5) / 0.12) } : { ...walk(t, 7.3), sprint: Math.min(1, (t - 0.8) / 0.12) }), on: [[0.5, 'slid', 1], [0.8, 'cancelled', 1]] },
  { name: 'slideaim', long: 0.7, at: t => ({ slide: true, low: 1, speed: 8, ads: Math.min(1, t / 0.24) }), on: [[0, 'slid', 1]], guns: [0, 2] },
  { name: 'jump', long: 1, at: t => (t < 0.1 || t > 0.6 ? {} : { ground: false, up: 5 - (t - 0.1) * 20 }), on: [[0.1, 'hop'], [0.6, 'landed', 7]] },
  { name: 'hurt', long: 0.6, at: () => ({}), on: [[0.05, 'struck', 0.7, 0.6]], guns: [0] },
  { name: 'stun', long: 0.8, at: t => ({ stun: Math.min(1, (0.8 - t) * 2) }), guns: [1] },
  { name: 'begin', long: 1.5, at: () => ({}), on: [[0, 'begin']] },
  { name: 'frag', long: 1.3, at: t => ({ item: 'frag', cook: t < 0.6 ? t : -1, nade: part(t, 0.6, THROW) }) },
  { name: 'stunned', long: 0.8, at: t => ({ item: 'stun', nade: part(t, 0.05, THROW) }) },
  { name: 'blow', long: 1.5, at: t => ({ melee: t < 0.75 ? part(t, 0.05, 0.62) : part(t, 0.8, 0.62) }) },
  { name: 'mantle', long: 0.6, at: t => ({ mantle: part(t, 0.05, 0.4) }), guns: [0, 4] },
  { name: 'work', long: 1.2, at: t => ({ work: t < 0.9 ? 0.01 + t / 5 : 0 }), guns: [0, 4] },
]
export async function referee(hands: any, look: any, out: string) {
  const cam = new THREE.PerspectiveCamera(), round = (x: number) => +x.toFixed(5), v = (p: THREE.Vector3) => p.toArray().map(round), q = (p: THREE.Quaternion) => (p.toArray() as number[]).map(round), all: object[] = []
  const swings = (g: number) => { const w = new Float32Array(GunWords), [d, l, a] = SWING[g]; w[Gun.drift] = d; w[Gun.lean] = l; w[Gun.wave] = a; return w }
  const seen = () => ({
    hold: [v(hands.hold.position), q(hands.hold.quaternion)], head: [hands.sway.head.pitch, hands.sway.head.roll, hands.sway.head.y].map(round), gun: hands.held.gun.id, shown: hands.hold.visible,
    arms: (['R', 'L'] as const).map(s => { const l = hands.arms.limbs[s]; return [v(l.hand.position), q(l.hand.quaternion), v(l.fore.position), q(l.fore.quaternion), v(l.arm.position), q(l.arm.quaternion), round(l.arm.scale.z), ...[0, 4, 8, 15].map(i => q(l.digits[i].quaternion))] }),
    parts: Object.fromEntries(Object.entries<any>(hands.held.gun.parts).filter(([n]) => !/^(body|iron|glass)/.test(n)).map(([n, o]) => [n, [v(o.position), q(o.quaternion)]])),
    thing: hands.things.visible ? [v(hands.things.position), q(hands.things.quaternion)] : null, knife: hands.blade.root.visible ? [v(hands.blade.root.position), q(hands.blade.root.quaternion)] : null, device: hands.box.root.visible ? [v(hands.box.root.position), q(hands.box.root.quaternion)] : null,
  })
  for (const gun of GUNS) for (const story of STORIES) {
    if (story.guns && !story.guns.includes(gun)) continue
    await fresh(hands, look)
    for (let i = 0; i < 40; i++) hands.update(STEP, { ...calm, gun }, look, cam)
    hands.cuts = 0
    const steps: object[] = [], n = Math.round(story.long / STEP); let last: any = { ...calm, gun }, shot = 9, next = 0
    const on = [...(story.on ?? [])]
    for (let i = 0; i < n; i++) {
      const t = i * STEP, s: any = { ...calm, gun, ...story.at(t, gun) }, did: unknown[] = []
      for (const k of Object.keys(s)) if (typeof s[k] === 'number') s[k] = +s[k].toFixed(6)
      if (s.shot < shot && s.shot < 0.05) { hands.fired(s.ads, swings(gun)); did.push(['fired', s.ads]) } shot = s.shot
      while (on.length && on[0][0] <= t + 1e-9) { const [, what, ...rest] = on.shift()!; hands[what](...rest); did.push([what, ...rest]) }
      hands.update(STEP, s, look, cam)
      const step: any = { s: Object.fromEntries(Object.entries(s).filter(([k, x]) => last[k] !== x)) }; last = s; if (did.length) step.did = did
      if (++next % 9 === 0 || i === n - 1) step.see = seen()
      steps.push(step)
    }
    all.push({ name: story.name, gun, steps })
  }
  // And from one gun to the other: put away, brought up, and the knife and a half-way change of mind.
  await fresh(hands, look); for (let i = 0; i < 40; i++) hands.update(STEP, { ...calm }, look, cam)
  const steps: object[] = []; let last: any = { ...calm }
  for (let i = 0; i < 90; i++) { const t = i * STEP, s: any = { ...calm, gun: t < 0.1 ? 0 : t < 0.7 ? 4 : 0, swap: +(t < 0.1 ? -1 : t < 0.7 ? part(t, 0.1, 0.25) : part(t, 0.7, 0.42)).toFixed(6) }; hands.update(STEP, s, look, cam); const step: any = { s: Object.fromEntries(Object.entries(s).filter(([k, x]) => last[k] !== x)) }; last = s; if (i % 5 === 4) step.see = seen(); steps.push(step) }
  all.push({ name: 'swap', gun: 0, steps })
  mkdirSync(out, { recursive: true }); writeFileSync(`${out}/referee.json`, `{"stories":[\n${all.map(s => JSON.stringify(s)).join(',\n')}\n]}\n`); console.log('referee', all.length, 'stories')
}
/** Hands that have done nothing yet. What they hold is as it was, for bringing it takes long. */
async function fresh(hands: any, look: any) {
  const { Hands } = await import('../../client/gfx/hands.ts'), n: any = new Hands(look); for (let i = 0; i < 200 && !n.arms; i++) await new Promise(r => setTimeout(r, 1))
  const guns = hands.guns, poses = hands.poses, blade = hands.blade, wanted = hands.wanted; for (const k of Object.keys(n)) hands[k] = n[k]; hands.guns = guns; hands.poses = poses; hands.blade = blade; hands.wanted = wanted
  for (const h of guns.values()) for (const p of Object.values<any>(h.gun.parts)) { p.position.set(0, 0, 0); p.quaternion.identity() }
}
