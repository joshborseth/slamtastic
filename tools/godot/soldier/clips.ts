/** What the soldiers do, as clips: runs the browser game's rig through everything (client/gfx/soldier/rig.ts) and writes down the turn of every joint, thirty times a second. godot/actors/soldier/make_clips.gd makes an AnimationLibrary of it.
 *
 *  Legs and upper body are kept apart, as the game mixes them.
 *  - `legs/…`: hips, legs, and two things for the back, which Brace (godot/actors/soldier/brace.gd) makes into a back: on `waist` what a stride does to the chest beyond its middle, and on `ribs` how far the chest is bent forward for these legs. Loops are one stride, from one fall of the right foot to the next, in one second: whoever plays them says how long a stride takes.
 *  - `<gun>/…`: everything from the shoulders up, as if the chest were upright: shoulders, arms, fingers, neck and head hang on `chest`, which is turned here as it would be without that lean.
 *  - `fall/…`: the whole body.
 *  Clips that go by a number and not by time (the pitch of a look, how far a reload is) run from 0 to 1. */
import { ROOT, seed, WORK } from './shim.ts'
import * as THREE from 'three'
const at = (f: string) => import(`${ROOT}/${f}`)
const { Rig, still, ready, I } = await at('client/gfx/soldier/rig.ts'), { Fall } = await at('client/gfx/soldier/fall.ts'), { NAMES, PARENT, REST } = await at('client/gfx/soldier/bones.ts'), { gun3D } = await at('client/gfx/guns.ts'), { guard } = await at('client/gfx/soldier/guard.ts'), { plain } = await at('shared/look.ts')
await ready
type Q = THREE.Quaternion; type V = THREE.Vector3
const Quat = THREE.Quaternion, Vec = THREE.Vector3, GUNS: [string, number][] = [['ripsaw', 0], ['hornet', 1], ['verdict', 2], ['sidekick', 4]]
/** Which part of it is asked for: `legs`, one of the guns, or `fall`. They do not need each other, so build.sh has them made side by side. */
const PART = process.argv[2] ?? '', SOME = GUNS.filter(([n]) => n === PART)
const held: Record<string, any> = {}; for (const [n, id] of GUNS) if (n === 'ripsaw' || n === PART) held[n] = await gun3D(id, plain())
const LEGS = ['hips', 'legR', 'shinR', 'footR', 'toeR', 'legL', 'shinL', 'footL', 'toeL'], UPPER = (NAMES as string[]).filter(n => /^(neck|head|clav|arm|fore|hand|thumb|index|middle|ring|pinky)/.test(n)), ALL = (NAMES as string[]).filter(n => !/^(eye|lid|jaw|pit)/.test(n))
/** A clip: what each track holds for each frame. `t` is a turn, `p` a place, `n` a number. */
type Clip = { name: string; long: number; loop: boolean; frames: number; tracks: Record<string, number[]> }
const clips: Clip[] = []
const keep = (c: Clip, k: string, v: number[]) => { (c.tracks[k] ??= []).push(...v.map(x => +x.toFixed(5))) }
const turn = (c: Clip, k: string, q: Q) => { const a = c.tracks[k], l = a?.length, v = [q.x, q.y, q.z, q.w]; if (l && a[l - 4] * v[0] + a[l - 3] * v[1] + a[l - 2] * v[2] + a[l - 1] * v[3] < 0) v.forEach((x, i) => (v[i] = -x)); keep(c, k, v) }
const inv = (q: Q) => q.clone().invert(), local = (r: any, b: string) => { const i = I[b], p = PARENT[i]; return p < 0 ? r.rot[i].clone() : inv(r.rot[p]).multiply(r.rot[i]) }
const pitchOf = (q: Q) => new THREE.Euler().setFromQuaternion(q, 'YXZ').x

/** A rig that stands quite still unless told otherwise: nothing in it is left to chance, so that loops close. */
function man(gun = 'ripsaw', style = 0) {
  const r: any = new Rig(), g = held[gun]; r.style = style; r.butt = new THREE.Box3().setFromObject(g.parts.body).max.z; r.guard = guard(g)
  const d = still(); d.gun = g.id; const at = new Vec()
  const calm = () => { r.breath = 0; r.wander = 0; r.weight.at = r.weight.v = 0; r.weight.to = 0; r.weight.next = 99; r.shrug.next = 99; r.shrug.k = 1; r.look.next = 99; r.look.ty = r.look.tp = 0; r.blink.at = 99; r.blink.k = 0 }
  return { r, d, step(dt: number) { calm(); r.update(dt, d, g) }, /** Goes on with its own speed. */ go(dt: number) { at.x += d.side * dt; at.z -= d.forward * dt; r.home.copy(at); calm(); r.update(dt, d, g) }, settle(n = 240) { for (let i = 0; i < n; i++) this.go(1 / 120) } }
}
type Man = ReturnType<typeof man>
const chest = (m: Man): Q => m.r.rot[I.chest].clone()
const upright = (() => { const m = man(); m.settle(); return pitchOf(chest(m)) })()
const tilt = (x: number) => new Quat().setFromAxisAngle(new Vec(1, 0, 0), x)

/** Bends the knees as hinges. The rig finds the turn of thigh and shin from the way the knee points, and where a shin lies along that way, as in a deep crouched stride, it jumps half round. Hip, knee and ankle lie in one plane, and what stands on it is always there. */
const X = new Vec(1, 0, 0), restOf = (b: string) => new Vec(...(REST as any)[I[b]]), out = (a: string, b: string) => restOf(b).sub(restOf(a)).normalize()
const hinged = (dir: V, d: V, axis: V) => { const f = (x: V, y: V) => { const z = new Vec().crossVectors(x, y).normalize(); return new Quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new Vec().crossVectors(z, x), z)) }; return f(d, axis).multiply(inv(f(dir, X))) }
/** `low`: bent down their hips hang a hand over their heels, and a foot lifted as high as in an upright stride would fold the leg shut and throw the knee up to the chest. So it is lifted half as far, and the knee stays ahead. */
function knees(r: any, low = false) {
  for (const s of ['R', 'L']) {
    const [hip, knee, foot] = ['leg', 'shin', 'foot'].map(b => (r.pos[I[b + s]] as V).clone()), pole = r.bent[`leg${s}`].pole.clone()
    if (low) {
      const lift = Math.max(0, foot.y - 0.125); foot.y -= lift * 0.5; r.rot[I[`foot${s}`]].slerp(new Quat(), Math.min(1, lift / 0.06) * 0.85)
      const a = knee.distanceTo(hip), b = restOf(`shin${s}`).distanceTo(restOf(`foot${s}`)), to = foot.clone().sub(hip), d = Math.min(to.length(), (a + b) * 0.998), k = (a * a - b * b + d * d) / (2 * d); to.normalize(); foot.copy(hip).addScaledVector(to, d)
      pole.set(s === 'R' ? 0.3 : -0.3, 0.3, -1); pole.addScaledVector(to, -pole.dot(to)).normalize(); knee.copy(hip).addScaledVector(to, k).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - k * k)))
    }
    const axis = new Vec().crossVectors(foot.clone().sub(hip).normalize(), pole).normalize()
    r.rot[I[`leg${s}`]].copy(hinged(out(`leg${s}`, `shin${s}`), knee.clone().sub(hip).normalize(), axis)); r.rot[I[`shin${s}`]].copy(hinged(out(`shin${s}`, `foot${s}`), foot.clone().sub(knee).normalize(), axis))
  }
}

/** One frame of the legs. `mean` is where the chest is in the middle of the stride. */
function legs(c: Clip, m: Man, mean: Q) {
  const { r } = m; keep(c, 'hips:p', r.pos[0].toArray()); for (const b of LEGS) turn(c, `${b}:t`, local(r, b))
  turn(c, 'waist:t', chest(m).multiply(inv(mean))); turn(c, 'ribs:t', tilt(pitchOf(mean) - upright))
}
const middle = (l: Q[]) => { const s = l[0].clone(), o = [0, 0, 0, 0]; for (const q of l) { const k = q.dot(s) < 0 ? -1 : 1; o[0] += q.x * k; o[1] += q.y * k; o[2] += q.z * k; o[3] += q.w * k } return new Quat(...(o as [number, number, number, number])).normalize() }
function pose(name: string, set: (m: Man) => void, style = 0) { const m = man('ripsaw', style); set(m); m.settle(); knees(m.r); const c: Clip = { name: `legs/${name}`, long: 1, loop: true, frames: 2, tracks: {} }, q = chest(m); legs(c, m, q); legs(c, m, q); clips.push(c) }
/** One stride at a steady pace, from one fall of the right foot to the next. */
const strides: Record<string, number> = {}
/** When the right foot comes down in it and for how long it stays there, and the same for the left, in parts of the stride: godot/actors/soldier/feet.gd keeps them on the ground for that long. */
const beats: Record<string, number[]> = {}
function stride(name: string, set: (m: Man) => void, FRAMES = 24) {
  const m = man(); set(m); m.settle(480)
  const speed = Math.hypot(m.d.forward, m.d.side), fine = 1 / 960, { feet } = m.r
  const fall = () => { let was = feet.R.down, t = 0; for (let i = 0; i < 9600; i++) { m.go(fine); t += fine; if (!was && feet.R.down) return t; was = feet.R.down } throw new Error(`${name}: the right foot never comes down`) }
  fall(); const long = fall(), sub = Math.max(1, Math.round(long / FRAMES * 480)), dt = long / FRAMES / sub, snaps: any[] = [], turns = { R: [feet.R.down], L: [feet.L.down] }
  for (let f = 0; f < FRAMES; f++) { knees(m.r, name.startsWith('low')); snaps.push({ pos: m.r.pos.map((p: V) => p.clone()), rot: m.r.rot.map((q: Q) => q.clone()), foot: [feet.R.down, feet.L.down] }); for (let i = 0; i < sub; i++) { m.go(dt); for (const d of ['R', 'L'] as const) turns[d].push(feet[d].down) } }
  beats[name] = (['R', 'L'] as const).flatMap(d => { const l = turns[d].slice(0, -1), n = l.length, on = l.findIndex((v, i) => v && !l[(i + n - 1) % n]), long = l.filter(Boolean).length; return [+(Math.max(on, 0) / n).toFixed(4), +(long / n).toFixed(4)] })
  const c: Clip = { name: `legs/${name}`, long: 1, loop: true, frames: FRAMES + 1, tracks: {} }, mean = middle(snaps.map(s => s.rot[I.chest])), was = { pos: m.r.pos, rot: m.r.rot }
  for (let f = 0; f <= FRAMES; f++) { Object.assign(m.r, { pos: snaps[f % FRAMES].pos, rot: snaps[f % FRAMES].rot }); legs(c, m, mean) } Object.assign(m.r, was)
  strides[name] = +(speed * long).toFixed(4); clips.push(c)
}
/** Which ways the legs go, in degrees from straight ahead to the right. Going back they face the other way and run in reverse, and between the two nothing can be mixed: the hips are turned against each other. So both reach past the side, `a` ahead and `b` back, and soldier.gd changes from the one to the other. The same numbers stand there. */
const AHEAD = [0, 45, 90, 111], BACK = [82, 110, 135, 180], LOW_AHEAD = [0, 22, 45, 68, 90, 111], LOW_BACK = [82, 100, 120, 140, 160, 180]
const both = (l: number[], of: number) => [...new Set(l.flatMap(a => [a, of - a]))].filter(a => a !== 360)
if (PART === 'legs') {
for (let s = 0; s < 4; s++) pose(`stand${s}`, () => {}, s)
pose('kneel', m => { m.d.h = 1.12 })
for (const [family, angles, low] of [['a', both(AHEAD, 0), both(LOW_AHEAD, 0)], ['b', both(BACK, 360), both(LOW_BACK, 360)]] as const) {
  const go = (name: string, a: number, speed: number, more: (m: Man) => void = () => {}) => stride(`${name}_${family}${a}`, m => { more(m); m.r.way = family === 'a' ? 1 : -1; m.d.side = speed * Math.sin(a * Math.PI / 180); m.d.forward = speed * Math.cos(a * Math.PI / 180) })
  for (const a of angles) { go('walk', a, 2.4); go('run', a, 4.8); if (Math.abs(a) < 50) go('sprint', a, 6.5, m => { m.d.sprint = 1 }) }
  // Legs that are folded up mix badly: the foot would drag. So there are more ways to go bent low.
  for (const a of low) go('low', a, 2.6, m => { m.d.h = 1.12 })
}
pose('slide', m => { m.d.slide = true; m.d.h = 1.12; m.d.forward = 7 })
{ // In the air, by how fast they go up: 0 is falling at 6 m/s, 1 is going up as fast.
  const c: Clip = { name: 'legs/air', long: 1, loop: false, frames: 13, tracks: {} }
  for (let f = 0; f < c.frames; f++) { const m = man(); m.d.ground = false; m.d.forward = 3; m.d.up = -6 + f; m.settle(); knees(m.r); legs(c, m, chest(m)) }
  clips.push(c)
}
}

/** One frame of everything above the chest. `lean` is how far the chest was bent for the legs it stood on. */
function upper(c: Clip, m: Man, lean: number) {
  const { r } = m, aim = tilt(-lean).multiply(chest(m)), base = inv(aim); turn(c, 'chest:t', aim)
  for (const b of UPPER) turn(c, `${b}:t`, b === 'neck' || b === 'clavR' || b === 'clavL' ? base.clone().multiply(r.rot[I[b]]) : local(r, b))
  const hand = inv(r.rot[I.handR]); turn(c, 'gun:t', hand.clone().multiply(r.gunRot)); keep(c, 'gun:p', r.gunAt.clone().sub(r.pos[I.handR]).applyQuaternion(hand).toArray())
}
const PITCH = 1.5
for (const [gun] of SOME) {
  // Looking from straight down to straight up, from the hip and along the sights.
  for (const ads of [0, 1]) {
    const c: Clip = { name: `${gun}/${ads ? 'aim' : 'hold'}`, long: 1, loop: false, frames: 21, tracks: {} }
    for (let f = 0; f < c.frames; f++) { const m = man(gun); m.d.ads = ads; m.d.pitch = PITCH * (f / 10 - 1); m.settle(); upper(c, m, 0) }
    clips.push(c)
  }
  { // At a sprint, one stride long: the gun across the body, swinging with the legs.
    const m = man(gun); m.d.sprint = 1; m.d.forward = 6.5; m.settle(480); const { feet } = m.r, snaps: any[] = []
    const fall = () => { let was = feet.R.down, t = 0; for (;;) { m.go(1 / 960); t += 1 / 960; if (!was && feet.R.down) return t; was = feet.R.down } }
    fall(); const long = fall(), sub = Math.round(long / 24 * 480), c: Clip = { name: `${gun}/sprint`, long: 1, loop: true, frames: 25, tracks: {} }
    for (let f = 0; f < 24; f++) { snaps.push({ pos: m.r.pos.map((p: V) => p.clone()), rot: m.r.rot.map((q: Q) => q.clone()), gunAt: m.r.gunAt.clone(), gunRot: m.r.gunRot.clone() }); for (let i = 0; i < sub; i++) m.go(long / 24 / sub) }
    const mean = middle(snaps.map(s => s.rot[I.chest])), lean = pitchOf(mean) - upright
    for (let f = 0; f <= 24; f++) { const s = snaps[f % 24], back = s.rot[I.chest].clone(), off = mean.clone().multiply(inv(back)); // what the stride does to the chest is in the legs' clip already
      for (const b of [...UPPER, 'chest']) s.now ??= {}, (s.now[b] = off.clone().multiply(s.rot[I[b]])); const rot = s.rot.map((q: Q) => q.clone()); for (const b in s.now) rot[I[b]] = s.now[b]
      upper(c, { r: { rot, pos: s.pos.map((p: V) => p.clone().sub(s.pos[I.chest]).applyQuaternion(off).add(s.pos[I.chest])), gunAt: s.gunAt.clone().sub(s.pos[I.chest]).applyQuaternion(off).add(s.pos[I.chest]), gunRot: off.clone().multiply(s.gunRot) } } as any, lean) }
    clips.push(c)
  }
  // What the hands do, by how far they are with it.
  const act = (name: string, key: 'reload' | 'nade' | 'melee' | 'swap', long: number, more: (m: Man) => void = () => {}) => {
    const m = man(gun); more(m); m.settle(); const FR = Math.max(8, Math.round(long * 30)), c: Clip = { name: `${gun}/${name}`, long: 1, loop: false, frames: FR + 1, tracks: {} }
    for (let f = 0; f <= FR; f++) { if (f) for (let i = 0; i < 8; i++) { m.d[key] = Math.min(1, (f - 1 + (i + 1) / 8) / FR); m.step(long / FR / 8) } else { m.d[key] = 0; m.step(0.0001) } upper(c, m, 0) }
    clips.push(c)
  }
  const RELOAD: Record<string, number> = { ripsaw: 1.9, hornet: 1.6, verdict: 2.6, sidekick: 1.25 }
  act('reload', 'reload', RELOAD[gun]); act('blow', 'melee', 0.62); act('throw', 'nade', 0.55); act('lob', 'nade', 0.55, m => { m.d.tac = true }); act('swap', 'swap', 0.42)
  const hold = (name: string, set: (m: Man) => void, frames = 2, long = 1, beat?: (m: Man, t: number) => void) => {
    const m = man(gun); set(m); m.settle(); const c: Clip = { name: `${gun}/${name}`, long, loop: true, frames, tracks: {} }
    for (let f = 0; f < frames; f++) { if (beat) { for (let i = 0; i < 12; i++) { const calm = m.step; void calm; m.r.style = 0; beat(m, (f / (frames - 1)) * long) } } upper(c, m, 0) }
    clips.push(c)
  }
  hold('cook', m => { m.d.cook = true }); hold('daze', m => { m.d.stun = true }); hold('climb', m => { m.d.ledge = 0.95; m.d.ground = false })
  // To arm the bomb the right hand types. Its beat is the breath of the rig, which stands still here unless it is moved by hand.
  for (const [name, cut] of [['arm', false], ['cut', true]] as const) {
    const m = man(gun); m.d.work = true; m.d.cut = cut; m.d.h = 1.12; m.settle(); const beat = cut ? 2.3 : 11, long = (2 * Math.PI / beat) * (cut ? 1 : 3), FR = Math.round(long * 30), c: Clip = { name: `${gun}/${name}`, long, loop: true, frames: FR + 1, tracks: {} }
    const lean = pitchOf(chest(m)) - upright
    for (let f = 0; f <= FR; f++) { const t = ((f % FR) / FR) * long; for (let i = 0; i < 30; i++) { m.r.fresh = false; m.step(0.0001); m.r.breath = t; m.r.update(1 / 60, m.d, held[gun]) } upper(c, m, lean) }
    clips.push(c)
  }
}

// Ways to go down. The weights of fall.ts are let go on a level floor, struck from five sides, and for each the chance that looks best is kept.
const floor = (o: V, d: V, max: number, n: V) => { n.set(0, 1, 0); if (d.y >= -1e-6) return max; const t = -o.y / d.y; return t < 0 ? 0 : Math.min(max, t) }
const DOWN: { name: string; way: [number, number]; push: number; cause: string; run?: number; seed: number }[] = [
  { name: 'back', way: [0.1, 1], push: 3, cause: 'shot', seed: 11 }, { name: 'ahead', way: [0, -1], push: 3, cause: 'shot', seed: 5 }, { name: 'left', way: [-1, 0.1], push: 3, cause: 'shot', seed: 23 }, { name: 'right', way: [1, 0.1], push: 3, cause: 'shot', seed: 31 },
  { name: 'head', way: [0.1, 1], push: 3, cause: 'head', seed: 3 }, { name: 'blast', way: [0, 1], push: 5, cause: 'blast', seed: 9 }, { name: 'run', way: [0, 1], push: 2, cause: 'shot', run: 5, seed: 17 },
]
const SEEDS = process.env.SEEDS ? JSON.parse(process.env.SEEDS) : {}
/** Joints that are weights of their own there, and so not quite where their bone would hold them. */
const LOOSE = /^(chest|head|arm|fore|hand|leg|shin|foot)/
if (PART === 'fall') for (const f of DOWN) {
  seed(SEEDS[f.name] ?? f.seed); const m = man(); m.d.forward = f.run ?? 0; m.settle(); const root = new THREE.Object3D(), { r } = m
  const way = new Vec(f.way[0], 0, f.way[1]).normalize(), high = f.cause === 'head' ? 1.62 : 1.25, push = way.clone().multiplyScalar(f.push).setY(f.cause === 'blast' ? 4 : 1)
  root.updateMatrixWorld(); const fall = new Fall(r, root, new Vec(0, 0, -(f.run ?? 0)), floor, { at: new Vec(way.x * -0.15, high, way.z * -0.15), way: push.clone().normalize(), push: push.length(), cause: f.cause })
  const c: Clip = { name: `fall/${f.name}`, long: 0, loop: false, frames: 0, tracks: {} }, start = root.position.clone()
  for (let n = 0; n < 120; n++) {
    fall.step(n ? 1 / 30 : 0); fall.pose(r, root); c.frames++
    const base = root.position.clone().sub(start); keep(c, 'hips:p', base.toArray()); for (const b of ALL) { turn(c, `${b}:t`, local(r, b)); const i = I[b], up = PARENT[i]; if (up >= 0 && LOOSE.test(b)) keep(c, `${b}:p`, r.pos[i].clone().sub(r.pos[up]).applyQuaternion(inv(r.rot[up])).toArray()) }
    const hand = inv(r.rot[I.handR]); turn(c, 'gun:t', hand.clone().multiply(r.gunRot)); keep(c, 'gun:p', r.gunAt.clone().sub(r.pos[I.handR]).applyQuaternion(hand).toArray())
    if (fall.laid && n > 20) break
  }
  c.long = (c.frames - 1) / 30; clips.push(c); console.log(`fall ${f.name}: ${c.long.toFixed(2)} s, comes to lie at ${c.tracks['hips:p'].slice(-3).join(' ')}`)
}

const at3 = (v: V) => v.toArray().map(x => +x.toFixed(4))
const guns = Object.fromEntries(SOME.map(([n, id]) => [n, { id, at: Object.fromEntries(Object.entries(held[n].at).map(([k, v]) => [k, at3(v as V)])) }]))
await Bun.write(`${WORK}/out/clips_${PART}.json`, JSON.stringify({ strides, beats, upright, pitch: PITCH, guns, clips }))
console.log(`${clips.length} clips, ${clips.reduce((n, c) => n + c.frames, 0)} frames`); if (PART === 'legs') console.log(strides)

// The guns themselves, as they are far from the eye, on one picture (pictures.py): what moves is a mesh of its own, all else is the body.
const { Glb, used } = await import('./glb.ts')
const QUARTER: Record<string, [number, number, number, number]> = { ripsaw: [0, 0, 0.5, 0.5], hornet: [0.5, 0, 0.5, 0.5], verdict: [0, 0.5, 0.5, 0.5], sidekick: [0.5, 0.5, 480 / 1024, 288 / 1024] }, PLAIN = [0.8, 0.9]
for (const [name] of SOME) {
  const g = held[name], glb = new Glb(), [qx, qy, qw, qh] = QUARTER[name], lists: Record<string, { p: number[]; n: number[]; u: number[] }> = {}; g.root.updateMatrixWorld(true)
  g.root.traverse((o: any) => {
    if (!o.isMesh || o.name === 'shell' || o.material.transparent || o.name === 'lens' || o.name === 'pane') return
    const to = (lists[o.name === 'mag' ? 'mag' : 'body'] ??= { p: [], n: [], u: [] }), A = o.geometry.attributes, ix = o.geometry.index?.array ?? Uint32Array.from({ length: A.position.count }, (_, i) => i), plainly = o.name.startsWith('iron') || o.name === 'glass' || !A.uv
    const k = used(Array.from(ix as ArrayLike<number>).filter((_, i, l) => { const t = i - (i % 3); return l[t] !== l[t + 1] && l[t + 1] !== l[t + 2] && l[t] !== l[t + 2] })), v = new Vec(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld)
    for (const i of k.index) { const c = k.from[i]; v.fromBufferAttribute(A.position, c).applyMatrix4(o.matrixWorld); to.p.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, c).applyMatrix3(nm).normalize(); to.n.push(v.x, v.y, v.z); to.u.push(...(plainly ? PLAIN : [qx + A.uv.getX(c) * qw, qy + A.uv.getY(c) * qh])) }
  })
  for (const [part, { p, n, u }] of Object.entries(lists)) {
    // The same corner only once.
    const map = new Map<string, number>(), P: number[] = [], N: number[] = [], U: number[] = [], index: number[] = []
    for (let i = 0; i < p.length / 3; i++) { const key = [...p.slice(i * 3, i * 3 + 3), ...n.slice(i * 3, i * 3 + 3), ...u.slice(i * 2, i * 2 + 2)].map(x => x.toFixed(4)).join(); let k = map.get(key); if (k === undefined) { map.set(key, (k = P.length / 3)); P.push(...p.slice(i * 3, i * 3 + 3)); N.push(...n.slice(i * 3, i * 3 + 3)); U.push(...u.slice(i * 2, i * 2 + 2)) } index.push(k) }
    glb.json.meshes.push({ name: part, primitives: [{ attributes: { POSITION: glb.add(new Float32Array(P), 'VEC3', { bounds: true }), NORMAL: glb.add(new Float32Array(N), 'VEC3'), TEXCOORD_0: glb.add(new Float32Array(U), 'VEC2') }, indices: glb.add(new Uint32Array(index), 'SCALAR') }] })
    glb.json.scenes[0].nodes.push(glb.node({ name: part, mesh: glb.json.meshes.length - 1 })); console.log(`${name} ${part}: ${P.length / 3} corners, ${index.length / 3} triangles`)
  }
  await glb.save(`${WORK}/out/${name}.glb`)
}
process.exit(0)
