/** Makes Benny: `bun tools/benny.ts` writes public/guns/benny.bin. He is a real cat, a big fluffy one, so nothing here is taken from a kit:
 *  his body is a few smooth lumps with a skin pulled over them, dyed as his is. The skin knows how long the fur on it is and which way it lies, and tufts are planted where it is long.
 *  All lengths are centimetres of the real cat. He faces -z, and what he lies on is at y = 0. client/gfx/benny.ts reads the file. */
export type P = [number, number, number]
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => Math.hypot(...a), unit = (a: P): P => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, k: number) => a + (b - a) * k, ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// ---- Shapes ----
type Field = (p: P) => number
const ball = (c: P, r: P): Field => p => { const q: P = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], k = len(q), g = len([q[0] / r[0], q[1] / r[1], q[2] / r[2]]); return g < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g }
const limb = (a: P, b: P, ra: number, rb: number): Field => p => { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d)); return len(sub(p, add(a, d, t))) - mix(ra, rb, t) }
const blend = (k: number, ...f: Field[]): Field => p => { let d = f[0](p); for (let i = 1; i < f.length; i++) { const e = f[i](p), h = clamp(0.5 + (0.5 * (e - d)) / k); d = mix(e, d, h) - k * h * (1 - h) } return d }
const carve = (k: number, f: Field, away: Field): Field => p => { const a = f(p), b = -away(p), h = clamp(0.5 - (0.5 * (b - a)) / k); return mix(b, a, h) + k * h * (1 - h) }
const both = (f: (side: 1 | -1) => Field[]) => [...f(1), ...f(-1)]

const HEAD: P = [0, 19, -17], at = (x: number, y: number, z: number): P => [HEAD[0] + x, HEAD[1] + y, HEAD[2] + z]
/** His eyes: their middles beside the middle of the head, and how big they are. */
const EYE: P = [2.45, 0.62, -3.75]
const EAR = { foot: [3.5, 3.0, 0.5] as P, tip: [5.3, 7.7, 0.9] as P }
const TAIL: P[] = [[0, 8.5, 14.5], [1.6, 12.5, 19.5], [4.2, 18, 22], [7.4, 24, 22.2], [10.2, 29.5, 20], [11.6, 34, 16.2], [11.2, 37, 12]]
const BONES: { name: string; parent: number; at: P }[] = [
  { name: 'hips', parent: -1, at: [0, 7, 9] }, { name: 'chest', parent: 0, at: [0, 8, 1] }, { name: 'head', parent: 1, at: [0, 15.5, -12.5] }, { name: 'jaw', parent: 2, at: at(0, -2.3, -1.2) },
  { name: 'earL', parent: 2, at: at(-3.4, 3, 0.4) }, { name: 'earR', parent: 2, at: at(3.4, 3, 0.4) }, { name: 'pawL', parent: 1, at: [-4.6, 6, -8.5] }, { name: 'pawR', parent: 1, at: [4.6, 6, -8.5] },
  ...TAIL.slice(0, 6).map((p, i) => ({ name: `tail${i}`, parent: i ? 7 + i : 0, at: p })),
]
const bone = (n: string) => BONES.findIndex(b => b.name === n)

const skull = blend(1.3,
  ball(at(0, 0.7, 0), [4.9, 4.3, 5]), ball(at(0, 2.4, -1.5), [3.6, 2.4, 3.4]), ...both(s => [ball(at(2.9 * s, -1.3, -1.1), [2.7, 2.6, 3])]),
  limb(at(0, 1.7, -3.8), at(0, -0.6, -5.7), 1.15, 0.95), ...both(s => [ball(at(1.15 * s, -1.95, -4.9), [1.5, 1.15, 1.6])]))
const socket = (s: number) => ball(at(EYE[0] * s, EYE[1], EYE[2] - 0.35), [1.36, 1.28, 1.6])
const brow = blend(0.5, skull, ...both(s => [ball(at(2.3 * s, 2.0, -3.75), [1.5, 0.5, 0.75]), ball(at(2.75 * s, -0.95, -3.7), [1.5, 0.5, 0.8])]))
const mouth = ball(at(0, -2.95, -4.2), [1.3, 0.5, 2.1])
const headF = carve(0.18, carve(0.25, carve(0.25, brow, socket(1)), socket(-1)), mouth)
const jawF = carve(0.2, blend(0.6, ball(at(0, -3.0, -3.3), [1.7, 0.85, 2.6]), ball(at(0, -2.95, -4.95), [0.85, 0.6, 0.72])), ball(at(0, -2.3, -4.1), [1.1, 0.5, 1.7]))
const tongueF = ball(at(0, -2.62, -3.6), [0.75, 0.22, 1.7])
const noseF = carve(0.1, carve(0.1, blend(0.35, ball(at(0, -0.72, -6.42), [1.0, 0.4, 0.5]), ball(at(0, -1.12, -6.5), [0.42, 0.45, 0.42]), limb(at(0, -1.3, -6.5), at(0, -1.95, -6.35), 0.16, 0.08)), limb(at(0.62, -0.98, -7.2), at(0.42, -0.82, -6.1), 0.17, 0.12)), limb(at(-0.62, -0.98, -7.2), at(-0.42, -0.82, -6.1), 0.17, 0.12))
/** An ear is a leaf: a cone cut open to the front. */
const earF = (s: number): Field => {
  const a = at(EAR.foot[0] * s, EAR.foot[1], EAR.foot[2]), b = at(EAR.tip[0] * s, EAR.tip[1], EAR.tip[2]), out = limb(a, b, 2.35, 0.28), hollow = limb(add(a, [0.05 * s, 0.5, -1.15]), add(b, [-0.05 * s, -0.7, -0.42]), 2.1, 0.12)
  return carve(0.15, p => Math.max(out(p), Math.abs((p[2] - a[2]) + (p[0] * s - EAR.foot[0]) * 0.35) - 1.6), hollow)
}
const legs = (s: number): Field => blend(0.7, limb([4.6 * s, 7, -8.5], [4.9 * s, 2.4, -7.5], 2.2, 1.7), limb([4.9 * s, 2.2, -7.5], [3.5 * s, 1.6, -17], 1.7, 1.35), ball([3.3 * s, 1.5, -19.2], [1.85, 1.35, 2.2]), ...[-1.2, -0.42, 0.42, 1.2].map((x, i) => ball([3.3 * s + x, 1.15, -20.8 + (i % 3 ? 0 : 0.5)], [0.52, 0.72, 0.85])))
const bodyF = blend(2.6, ball([0, 8.2, 4], [6.6, 6.0, 12]), ball([0, 9, -7], [5.6, 6.4, 6.2]), limb([0, 11, -8.5], [0, 17.5, -14], 4.6, 3.9), /* the ruff, which is mostly air */ ball([0, 12.2, -12.4], [6.6, 6.2, 4.7]), ...both(s => [ball([4.2 * s, 6.4, 9.5], [3, 4.8, 5.6])]))
/** A hind leg, folded: the thigh, the shank back to the heel, and a long foot that lies forward along the side of the arm and holds on to it. */
const hind = (s: number): Field => blend(1.1, ball([5.3 * s, 5.4, 8.6], [2.9, 4.9, 5.6]), limb([6.2 * s, 2.6, 6], [6.5 * s, 0.6, 13], 1.9, 1.35), limb([6.5 * s, 0.4, 13], [6.6 * s, -1.0, 3.4], 1.3, 1.3), ball([6.6 * s, -1.3, 1.6], [1.8, 1.35, 2.3]), ...[-1.15, -0.4, 0.4, 1.15].map((x, i) => ball([6.6 * s + x, -1.7, 0.1 + (i % 3 ? 0 : 0.45)], [0.5, 0.72, 0.85])))
const tailF = blend(1, ...TAIL.slice(1).map((p, i) => limb(TAIL[i], p, 1.5 - i * 0.1, 1.4 - i * 0.12)))

// ---- Colours, by hand, from him ----
const hex = (h: string): P => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as P
const toward = (c: P, to: string | P, k: number): P => { const t = typeof to === 'string' ? hex(to) : to; return [mix(c[0], t[0], clamp(k)), mix(c[1], t[1], clamp(k)), mix(c[2], t[2], clamp(k))] }
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
const noise = (p: P, f: number) => { const q = p.map(v => v * f), i = q.map(Math.floor), t = q.map((v, k) => { const u = v - i[k]; return u * u * (3 - 2 * u) }); let r = 0; for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2]; r += hash(i[0] + o[0], i[1] + o[1], i[2] + o[2]) * o.reduce((k, b, j) => k * (b ? t[j] : 1 - t[j]), 1) } return r }
/** How near (u, v) is to a stroke of a brush through these points, 1 on it and 0 beyond `wide`. */
const stroke = (u: number, v: number, pts: [number, number][], wide: number, soft = 0.45) => { let d = 9; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], x = b[0] - a[0], y = b[1] - a[1], t = clamp(((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y)); d = Math.min(d, Math.hypot(u - a[0] - x * t, v - a[1] - y * t)) } return 1 - ramp(d, wide * (1 - soft), wide * (1 + soft)) }
type Coat = { c: P; /** How long the hair is, which way it lies, how much it stands up, how wide it is, and how much of the magic shows in it. */ long: number; way: P; up: number; wide: number; glow: number; /** Tufts to 100 square centimetres. */ thick: number; /** How long the short fur between the tufts is. */ short: number }
/** Colours of the face, seen from the front: `u` from the middle outward, `v` up from the middle of the head. */
function face(p: P): { c: P; mark: number } {
  const x = p[0] - HEAD[0], u = Math.abs(x), v = p[1] - HEAD[1], z = p[2] - HEAD[2], wob = (noise(p, 0.9) - 0.5) * 0.5, front = 1 - ramp(z, -2.2, 1.2)
  let c = hex('#a69c90'), mark = 0; c = toward(c, '#6f655b', ramp(noise(p, 2.6), 0.45, 0.8) * 0.55); c = toward(c, '#c9c0b4', ramp(noise(add(p, [9, 3, 7]), 2.2), 0.5, 0.85) * 0.5)
  const grain = mix(0.45, 1, ramp(noise(p, 3.1), 0.3, 0.6)), dark = (k: number, to = '#463d36') => { k *= grain; c = toward(c, to, k); mark = Math.max(mark, k) }
  // The crown and back of the head: grey, going over into the fawn of his back.
  c = toward(c, '#968775', (1 - front) * 0.7)
  // The M: a dark blaze up the middle, a pale streak, a dark one over the inner corner of the eye, another pale one.
  const w = v + wob * 0.6
  dark(stroke(u, w, [[0, 1.9], [0.25, 3.2], [0.35, 5.2]], 0.62) * 0.9 * mix(0.5, 1, front)); c = toward(c, '#cdc4b8', stroke(u, w, [[0.95, 1.5], [1.15, 2.8], [1.0, 3.9], [1.5, 4.7]], 0.34) * 0.85 * front)
  dark(stroke(u, w, [[1.75, 2.35], [1.85, 3.2], [1.6, 4.0], [1.75, 5.0]], 0.38) * 0.88 * front); c = toward(c, '#cfc6ba', stroke(u, w, [[2.35, 2.3], [2.55, 3.3], [2.4, 4.4]], 0.3) * 0.7 * front); dark(stroke(u, w, [[3.0, 2.9], [3.3, 3.8], [3.0, 4.8]], 0.26) * 0.55 * front)
  c = toward(c, '#7f7468', stroke(u, v, [[0, 0.6], [0, 1.9]], 0.75) * 0.75 * front)
  // Round the eyes: cream, wide below and outside.
  const ex = (u - EYE[0]) / 1.28, ey = (v - EYE[1]) / 1.2, er = Math.hypot(ex, ey), below = ramp(-ey, -0.75, 0.25), out = ramp(ex, 0.1, 0.9)
  c = toward(c, '#efe6d8', front * (1 - ramp(er, 1.42 + below * 0.28 + out * 0.15, 1.7 + below * 0.42 + out * 0.3)) * mix(0.55, 1, Math.max(below, out * 0.6)))
  // Dark lines: from the outer corner over the cheek, one under it, and the smudge below the eye.
  dark(stroke(u, v + wob * 0.4, [[3.9, 0.85], [4.6, 0.55], [5.4, -0.6], [5.7, -1.8]], 0.3) * 0.85 * ramp(z, -4.6, -3.2)); dark(stroke(u, v + wob * 0.5, [[2.1, -1.85], [3.1, -1.75], [4.1, -1.1], [4.5, -0.55]], 0.5) * 0.7, '#4c433b'); dark(stroke(u, v + wob * 0.5, [[3.5, -2.9], [4.6, -2.5], [5.4, -2.3]], 0.3) * 0.45, '#5b5047')
  // The nose is tawny from between the eyes down, and dark lines run down beside it from the eyes.
  c = toward(c, '#a77f50', stroke(u, v, [[0, 0.2], [0, -0.7]], 0.95, 0.4) * 0.95 * front); c = toward(c, '#8f6638', stroke(u, v, [[0, -0.35], [0, -0.7]], 0.55, 0.6) * 0.5 * front); c = toward(c, '#c9a679', stroke(u, v, [[1.05, -0.9], [1.6, -1.35]], 0.42) * 0.8 * front)
  dark(stroke(u, v, [[1.42, 0.2], [1.3, -0.45], [1.5, -0.95]], 0.22) * 0.92 * front, '#2f2621')
  // The muzzle and the chin are white, with little dark dots in rows where the whiskers grow.
  c = toward(c, '#f3ede3', (1 - ramp(Math.hypot((u - 1.0) / 1.75, (v + 2.35) / 1.12), 0.72, 1.12)) * ramp(-z, 2.6, 3.8)); c = toward(c, '#f3eee6', ramp(-v, 2.7, 3.3) * (1 - ramp(u, 2.0, 3.4)) * front)
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) c = toward(c, '#7a6a5c', (1 - ramp(Math.hypot(u - 1.15 - k * 0.38, v + 1.65 + r * 0.42 + k * 0.05), 0.06, 0.15)) * 0.7 * front)
  // The jowls grow pale toward the ruff.
  c = toward(c, '#bdb1a3', ramp(u, 4.2, 5.4) * 0.6); c = toward(c, '#d9cfc2', ramp(-v, 1.0, 3.0) * 0.9 * (1 - (1 - ramp(u, 2, 3)) * front))
  dark(front * (1 - ramp(er, 1.0, 1.2)), '#241c19'); if (er < 1.2) mark = 0
  return { c, mark }
}
const NOSE = at(0, -0.4, -6.4)
const lying = (d: P, n: P): P => unit(add(d, n, -dot(d, n)))
function headCoat(p: P, n: P): Coat {
  const { c, mark } = face(p), q = sub(p, HEAD), u = Math.abs(q[0]), back = ramp(q[2], -2.4, 1.5), low = ramp(-q[1], 1.2, 3.6), jowl = ramp(u, 3.2, 5) * ramp(-q[1], -1.5, 1.5)
  const e: P = [(u - EYE[0]) * Math.sign(q[0] || 1), q[1] - EYE[1], 0], er = Math.hypot(e[0] / 1.28, e[1] / 1.2), round = 1 - ramp(er, 1.2, 2.1)
  const s = Math.sign(q[0] || 1), muzzle = ramp(-q[2], 3.4, 4.4) * ramp(-q[1], 0.9, 1.6)
  const way = lying(add(add(sub(p, NOSE), [0, -2.2 * jowl - 1.2 * low, 3 * back], 1), unit(e), round * 5 * (q[2] < -2 ? 1 : 0)), n)
  const bare = er < 1.16 && q[2] < -2.2 ? 0 : (Math.hypot(u / 1.12, (q[1] + 0.85) / 0.62) < 1 && q[2] < -5.4) || mouth(p) < 0.12 ? 0 : 1
  return { c, way: muzzle > 0.5 ? lying([s * 0.8, -0.55, 0.5], n) : way, long: mix(mix(0.5, 0.85, ramp(-q[2], 4.6, 2)), 2.2, back) + jowl * 1.5 + low * jowl * 1.7 - round * 0.2, up: mix(0.24, 0.36, back) + jowl * 0.08, wide: mix(1.0, 1.15, jowl), glow: mark * 0.8, thick: bare * Math.max(back * 210, jowl * 260), short: bare * (mix(0.42, 0.8, ramp(-q[2], 4.8, 1.5)) + back * 0.3) }
}
const BACK = '#a18a74', SIDE = '#cfbda8', BELLY = '#ece3d7', WHITE = '#f5f1ea'
function bodyCoat(p: P, n: P): Coat {
  const [x, y, z] = p, u = Math.abs(x), high = ramp(n[1], 0.1, 0.95), front = ramp(-z, 6.5, 12), neck = ramp(-z, 6, 11) * ramp(y, 9, 13)
  let c = toward(hex(SIDE), BACK, high * 0.85), mark = 0; c = toward(c, BELLY, ramp(-n[1], -0.1, 0.6)); c = toward(c, '#bba48e', ramp(noise(p, 0.55), 0.45, 0.8) * 0.4); c = toward(c, '#e2d5c5', ramp(noise(add(p, [5, 9, 1]), 0.8), 0.55, 0.85) * 0.45)
  // Dark strokes over the shoulders, thin ones, and darker fur along the back toward the tail.
  const lines = Math.pow(clamp(Math.sin(z * 1.15 + u * 0.55 + noise(p, 0.5) * 4) * 0.5 + 0.5), 7) * ramp(noise(add(p, [3, 1, 4]), 0.7), 0.42, 0.62); c = toward(c, '#4e4138', (mark = lines * high * 0.8 * (1 - front))); c = toward(c, '#7d695a', ramp(z, 9, 15) * high * 0.7)
  // The great white ruff in front, all the way round under the chin.
  const bib = Math.max(ramp(-n[2], -0.05, 0.5) * ramp(-z, 5, 8.5), neck * ramp(-n[1], -0.55, 0.05) * 0.9, ramp(-z, 10, 12.2) * (1 - ramp(y, 16.5, 19))); c = toward(c, WHITE, bib); c = toward(c, '#968775', neck * high * (1 - bib) * 0.8)
  // Low down, and where his legs are, it is short, or nobody would see that he has any.
  const foot = Math.max(1 - ramp(y, 1.6, 5), 1 - ramp(hind(1)([u, y, z]), 0.2, 2.2))
  const way = lying(add(add([0, -0.55, 0.85], [0, -1.6, -0.2], bib), [Math.sign(x) * 0.5, -0.4, 0.15], 0.4), n)
  return { c, way, long: mix(mix(4.2, 3.2, high), 5.4, bib) * mix(1, 0.35, foot) * mix(1, 0.75, neck * high), up: mix(0.3, 0.2, bib), wide: mix(1.8, 2.0, bib), glow: mark * 0.9, thick: mix(135, 210, Math.max(bib, high * 0.8)) * mix(1, 0.4, foot), short: mix(mix(1.6, 2.4, bib), 0.6, foot) }
}
function legCoat(p: P, n: P): Coat {
  const mitt = ramp(-p[2], 16.2, 17.4), bars = ramp(Math.sin(p[2] * 2.1 + p[1] * 0.8), 0.2, 0.8); let c = toward(hex('#6d5f54'), '#3d332d', bars * 0.75); c = toward(c, '#a39282', ramp(noise(p, 1.3), 0.5, 0.8) * 0.35); c = toward(c, SIDE, ramp(p[1], 4, 7)); c = toward(c, WHITE, mitt)
  return { c, way: lying([0, -0.35, -1], n), long: mix(1.7, 0.75, mitt), up: 0.24, wide: 0.9, glow: bars * (1 - mitt) * 0.8 * (1 - ramp(p[1], 3, 6)), thick: mix(120, 0, mitt), short: mix(0.8, 0.5, mitt) }
}
function hindCoat(p: P, n: P): Coat {
  const [x, y, z] = p, mitt = 1 - ramp(z, 3.2, 4.6) - ramp(y, 0.8, 1.8), low = 1 - ramp(y, 1.4, 4.2), high = ramp(n[1], 0.1, 0.95), bars = ramp(Math.sin(z * 1.5 - y * 1.1 + noise(p, 0.6) * 3), 0.35, 0.85)
  let c = toward(hex(SIDE), BACK, high * 0.8); c = toward(c, '#bba48e', ramp(noise(p, 0.55), 0.45, 0.8) * 0.4); c = toward(c, '#5a4a3f', bars * 0.5 * ramp(y, 1, 3)); c = toward(c, '#6d5f54', low * 0.85); c = toward(c, '#3d332d', low * bars * 0.7); c = toward(c, WHITE, mitt)
  const way = lying(low > 0.5 ? [0, -0.1, z > 11 ? 0.4 : -1] : [Math.sign(x) * 0.15, -0.75, 0.7], n)
  return { c, way, long: mix(2.7, 1.2, low), up: 0.24, wide: mix(1.7, 0.9, low), glow: bars * 0.7 * (1 - clamp(mitt)), thick: mix(150, 110, low) * (1 - clamp(mitt)), short: mix(1.3, 0.5, low) }
}
function earCoat(s: number) {
  const a = at(EAR.foot[0] * s, EAR.foot[1], EAR.foot[2]), b = at(EAR.tip[0] * s, EAR.tip[1], EAR.tip[2]), d = sub(b, a)
  return (p: P, n: P): Coat => {
    const t = clamp(dot(sub(p, a), d) / dot(d, d)), inside = n[2] < -0.25 && earIn(s, p) ? 1 : 0, tip = ramp(t, 0.55, 1)
    let c = toward(hex('#7d7066'), '#3a302a', tip * 0.9); if (inside) c = toward(hex('#c79f90'), '#9a7a6c', tip)
    return inside ? { c: toward(hex('#efe5d6'), '#cbbba8', tip), way: lying(unit(add(d, [-s * 5.5, 1, -3], 0.55)), n), long: 3.4 * (1 - t * 0.7), up: 0.55, wide: 0.8, glow: 0, thick: 230 * (1 - tip), short: 0.25 } : { c, way: lying(d, n), long: mix(1.15, 0.6, t), up: 0.2, wide: 0.6, glow: tip * 0.8, thick: 0, short: 0.5 }
  }
}
const earIn = (s: number, p: P) => { const a = at(EAR.foot[0] * s, EAR.foot[1], EAR.foot[2]), b = at(EAR.tip[0] * s, EAR.tip[1], EAR.tip[2]); return limb(add(a, [0.05 * s, 0.5, -1.15]), add(b, [-0.05 * s, -0.7, -0.42]), 2.1, 0.12)(p) < 0.12 }
/** How far along the tail this is, 0 to 6. */
const along = (p: P) => { let best = 99, r = 0; for (let i = 1; i < TAIL.length; i++) { const d = sub(TAIL[i], TAIL[i - 1]), t = clamp(dot(sub(p, TAIL[i - 1]), d) / dot(d, d)), e = len(sub(p, add(TAIL[i - 1], d, t))); if (e < best) { best = e; r = i - 1 + t } } return r }
function tailCoat(p: P, n: P): Coat {
  const t = along(p), i = Math.min(5, Math.floor(t)), d = unit(sub(TAIL[i + 1], TAIL[i])), under = ramp(-n[1] + n[2] * 0.3, -0.1, 0.7) * (1 - ramp(t, 1.5, 4))
  let c = toward(hex('#8a7667'), '#2c2320', ramp(t, 0.1, 2.0)); c = toward(c, '#a08c7c', under * 0.75); c = toward(c, '#4b3d36', ramp(noise(p, 1.1), 0.5, 0.8) * 0.4)
  return { c, way: lying(add(d, [0, -0.35, 0]), n), long: mix(4.2, 7.4, ramp(t, 0.2, 2)) * mix(1, 0.8, ramp(t, 5, 6)), up: 0.46, wide: 2.1, glow: ramp(t, 3.6, 5.8), thick: 250, short: 1.2 }
}

// ---- The skin: one net of squares through every lump ----
type Skin = { p: P[]; n: P[]; t: number[] }
function net(f: Field, lo: P, hi: P, cell: number): Skin {
  const N = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k), v = new Float32Array(N[0] * N[1] * N[2]), id = new Int32Array(v.length).fill(-1), p: P[] = [], n: P[] = [], t: number[] = []
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) v[at(i, j, k)] = f([lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell])
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map(b => v[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]); if (c.every(x => x > 0) || c.every(x => x <= 0)) continue
    let m = 0; const s: P = [0, 0, 0]
    for (let b = 0; b < 8; b++) for (const e of [1, 2, 4]) if (!(b & e) && c[b] > 0 !== c[b | e] > 0) { const w = c[b] / (c[b] - c[b | e]); s[0] += (b & 1) + (e === 1 ? w : 0); s[1] += ((b >> 1) & 1) + (e === 2 ? w : 0); s[2] += (b >> 2) + (e === 4 ? w : 0); m++ }
    const q: P = [lo[0] + (i + s[0] / m) * cell, lo[1] + (j + s[1] / m) * cell, lo[2] + (k + s[2] / m) * cell]; id[at(i, j, k)] = p.length; p.push(q); n.push(slope(f, q, cell * 0.4))
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (Math.min(a, b, c, d) < 0) return; t.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])) }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const o = v[at(i, j, k)] > 0
    if (o !== v[at(i + 1, j, k)] > 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], o)
    if (o !== v[at(i, j + 1, k)] > 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], o)
    if (o !== v[at(i, j, k + 1)] > 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], o)
  }
  return { p, n, t }
}
const slope = (f: Field, p: P, h: number): P => unit([0, 1, 2].map(i => { const a = [...p] as P, b = [...p] as P; a[i] += h; b[i] -= h; return f(a) - f(b) }) as P)

/** Which two bones a place goes with, and how much with the first. */
type Hang = (p: P) => [number, number, number]
const [CHEST, HEADB, JAW, T0] = [bone('chest'), bone('head'), bone('jaw'), bone('tail0')]
const PARTS: { name: string; f: Field; lo: P; hi: P; cell: number; coat: (p: P, n: P) => Coat; hang: Hang; /** What shows where no hair is. */ skin?: (p: P, c: P) => P }[] = [
  { name: 'body', f: bodyF, lo: [-11, -1, -20], hi: [11, 24, 19], cell: 1.05, coat: bodyCoat, hang: p => { const up = ramp(p[1] - p[2] * 0.6, 17.5, 25); return up > 0 ? [HEADB, CHEST, up] : [CHEST, 0, 1 - ramp(p[2], -4, 8)] } },
  { name: 'head', f: headF, lo: at(-6.6, -5.6, -7.6), hi: at(6.6, 6.2, 6), cell: 0.45, coat: headCoat, hang: () => [HEADB, HEADB, 1], skin: (p, c) => (mouth(p) < 0.1 ? hex('#5a2620') : c) },
  { name: 'jaw', f: jawF, lo: at(-2.4, -5, -7), hi: at(2.4, -1.6, -0.4), cell: 0.4, coat: (p, n) => ({ c: hex('#f3eee6'), way: lying([p[0] * 0.3, -0.9, 0.35], n), long: 2.2, up: 0.4, wide: 1.0, glow: 0, thick: 0, short: n[1] > 0.35 ? 0 : 0.9 }), hang: () => [JAW, JAW, 1], skin: (p, c) => (p[1] - HEAD[1] > -2.6 && p[2] - HEAD[2] > -5.3 && Math.abs(p[0]) < 1.2 ? hex('#6b2f2a') : c) },
  { name: 'tongue', f: tongueF, lo: at(-1.2, -3.6, -6.2), hi: at(1.2, -2.3, -1.6), cell: 0.3, coat: () => ({ c: hex('#d1807e'), way: [0, 0, 1], long: 0, up: 0, wide: 0, glow: 0, thick: 0, short: 0 }), hang: () => [JAW, JAW, 1] },
  { name: 'nose', f: noseF, lo: at(-1.4, -2.3, -7.4), hi: at(1.4, 0, -5.6), cell: 0.14, coat: p => { const u = Math.abs(p[0]), v = p[1] - HEAD[1], rim = Math.max(1 - ramp(Math.hypot(u - 0.56, v + 0.95), 0.16, 0.3), ramp(u, 0.72, 0.95), ramp(-v, 1.3, 1.5), ramp(v, -0.52, -0.38)); return { c: toward(hex('#985944'), '#2a1b18', rim * 0.92), way: [0, 0, 1], long: 0, up: 0, wide: 0, glow: 0, thick: 0, short: 0 } }, hang: () => [HEADB, HEADB, 1] },
  ...[-1, 1].map(s => ({ name: `ear${s}`, f: earF(s), lo: at(s * 4.3 - 3.6, 1.6, -3), hi: at(s * 4.3 + 3.6, 9, 3.6), cell: 0.48, coat: earCoat(s), hang: (p => [s < 0 ? bone('earL') : bone('earR'), HEADB, ramp(p[1] - HEAD[1], 2.6, 4.4)]) as Hang, skin: (p: P, c: P): P => (earIn(s, p) ? toward(hex('#c99c8e'), '#8d6a5e', ramp(p[1] - HEAD[1], 4, 7.5)) : c) })),
  ...[-1, 1].map(s => ({ name: `leg${s}`, f: legs(s), lo: [s * 4.2 - 3.2, -0.5, -22.6] as P, hi: [s * 4.2 + 3.2, 10, -4.8] as P, cell: 0.72, coat: legCoat, hang: (p => [s < 0 ? bone('pawL') : bone('pawR'), CHEST, 1 - ramp(p[1], 5, 8)]) as Hang })),
  ...[-1, 1].map(s => ({ name: `hind${s}`, f: hind(s), lo: [s * 5.6 - 3.9, -3.6, -1.8] as P, hi: [s * 5.6 + 3.9, 11, 15.6] as P, cell: 0.7, coat: hindCoat, hang: (() => [0, 0, 1]) as Hang })),
  { name: 'tail', f: tailF, lo: [-2.5, 6, 9.5], hi: [14, 39.5, 24.5], cell: 0.95, coat: tailCoat, hang: p => { const t = along(p), i = Math.min(5, Math.floor(t)), k = t - i; return k < 0.5 && i ? [T0 + i, T0 + i - 1, 0.5 + k] : k >= 0.5 && i < 5 ? [T0 + i, T0 + i + 1, 1.5 - k] : [T0 + i, T0 + i, 1] } },
]

// Those with short fur come first: only they are drawn many times over.
const short = (n: string) => +!/^(head|jaw|ear|leg|body|hind)/.test(n); PARTS.sort((a, b) => short(a.name) - short(b.name))
let seed = 7; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
type Tuft = { p: P; n: P; way: P; c: P; long: number; wide: number; up: number; glow: number; hang: [number, number, number] }
const tufts: Tuft[] = [], skins: { p: P[]; n: P[]; c: P[]; t: number[]; hang: [number, number, number][]; way: P[]; fur: [number, number][]; shine: number; name: string }[] = []
for (const part of PARTS) {
  const s = net(part.f, part.lo, part.hi, part.cell), coats = s.p.map((p, i) => part.coat(p, s.n[i]))
  skins.push({ p: s.p, n: s.n, t: s.t, c: s.p.map((p, i) => { return part.skin ? part.skin(p, coats[i].c) : coats[i].c }), hang: s.p.map(part.hang), way: coats.map(c => c.way), fur: coats.map(c => [c.short, c.glow]), shine: part.name === 'nose' || part.name === 'tongue' ? 1 : 0, name: part.name })
  let n = 0
  for (let t = 0; t < s.t.length; t += 3) {
    const [a, b, c] = [s.p[s.t[t]], s.p[s.t[t + 1]], s.p[s.t[t + 2]]], e = sub(b, a), g = sub(c, a), area = len([e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]) / 2, thick = coats[s.t[t]].thick
    for (let want = area * thick / 100; want > rand(); want--) {
      let k = rand(), m = rand(); if (k + m > 1) { k = 1 - k; m = 1 - m }
      const p = add(add(a, e, k), g, m), normal = slope(part.f, p, 0.12), coat = part.coat(p, normal); if (!coat.thick || !coat.long) continue
      const wild = unit(add(coat.way, [rand() - 0.5, rand() - 0.5, rand() - 0.5], 0.4)), tone = 0.94 + rand() * 0.12; n++
      tufts.push({ p: add(p, normal, -0.04), n: normal, way: lying(wild, normal), c: coat.c.map(v => clamp(v * tone, 0, 255)) as P, long: coat.long * (0.68 + rand() * 0.55), wide: coat.wide * (0.75 + rand() * 0.5), up: clamp(coat.up + (rand() - 0.5) * 0.16), glow: coat.glow, hang: part.hang(p) })
    }
  }
  console.log(part.name, s.p.length, 'corners', n, 'tufts')
}
for (let i = tufts.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [tufts[i], tufts[j]] = [tufts[j], tufts[i]] }
// Whiskers come first, so that he keeps them however few of his tufts are drawn. They are too thin to be tufts, and the client knows them by that.
const whisker = (p: P, way: P, long: number) => tufts.unshift({ p, n: unit([p[0], 0.1, -1]), way: unit(way), c: hex('#fbf8f2'), long, wide: 0.055, up: 0.12, glow: 0, hang: [HEADB, HEADB, 1] })
for (const s of [-1, 1]) {
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) whisker(at(s * (1.35 + k * 0.4), -1.7 - r * 0.42, -6.15 + k * 0.38), [s * 1, 0.12 - r * 0.24 + (k - 1.5) * 0.05, 0.05 + k * 0.12 + r * 0.05], 6.5 + rand() * 3 - r * 0.6)
  for (let k = 0; k < 3; k++) whisker(at(s * (2.0 + k * 0.35), 2.35, -3.9), [s * (0.45 + k * 0.2), 1, -0.25], 4 + rand())
}

// ---- The file: sizes, bones, then the skin and the tufts, each kind of number on its own. The client counts the same way. ----
const verts = skins.reduce((n, s) => n + s.p.length, 0), tris = skins.reduce((n, s) => n + s.t.length, 0), SIZE = 700 // steps to the centimetre
// His face as a picture, seen from the front: the net is far too coarse for his stripes.
const WIDE = 192, HIGH = 176, FACE = 6.8, picture: P[] = []
for (let j = 0; j < HIGH; j++) for (let i = 0; i < WIDE; i++) {
  const x = ((i + 0.5) / WIDE - 0.5) * 2 * FACE, y = ((j + 0.5) / HIGH - 0.5) * 2 * FACE * HIGH / WIDE; let z = -8; for (let n = 0; n < 60 && z < 1; n++) z += Math.max(0.02, headF(at(x, y, z)) * 0.7)
  const p = at(x, y, Math.min(z, 1)); picture.push(mouth(p) < 0.1 ? hex('#5a2620') : face(p).c)
}
const parts: Uint8Array[] = [], put = (a: ArrayBufferView) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); parts.push(b); if (b.length % 4) parts.push(new Uint8Array(4 - (b.length % 4))) }
const places = (all: P[]) => Int16Array.from(all.flatMap(p => p.map(v => Math.round(v * SIZE)))), turned = (all: P[]) => Int8Array.from(all.flatMap(n => n.map(v => Math.round(v * 127)))), dyed = (all: P[]) => Uint8Array.from(all.flatMap(c => c.map(v => Math.round(clamp(v, 0, 255))))), hung = (all: [number, number, number][]) => Uint8Array.from(all.flatMap(([a, b, k]) => [a, b, Math.round(k * 255)]))
put(Uint32Array.of(0x4e4e4542, verts, tris, tufts.length, BONES.length, skins.filter(s => !short(s.name)).reduce((n, s) => n + s.t.length, 0), WIDE, HIGH)); put(Float32Array.from(BONES.flatMap(b => [b.parent, ...b.at])))
put(places(skins.flatMap(s => s.p))); put(turned(skins.flatMap(s => s.n))); put(dyed(skins.flatMap(s => s.c))); put(hung(skins.flatMap(s => s.hang))); put(turned(skins.flatMap(s => s.way))); put(Uint8Array.from(skins.flatMap(s => s.fur.flatMap(([l, g]) => [clamp(l * 100, 0, 255), g * 255, s.shine * 255, s.name === 'head' ? 255 : 0]))))
let from = 0; const corners: number[] = []; for (const s of skins) { for (const i of s.t) corners.push(i + from); from += s.p.length } put(Uint32Array.from(corners))
put(places(tufts.map(h => h.p))); put(turned(tufts.map(h => h.n))); put(turned(tufts.map(h => h.way))); put(dyed(tufts.map(h => h.c))); put(hung(tufts.map(h => h.hang))); put(Uint8Array.from(tufts.flatMap(h => [clamp(h.long * 24, 0, 255), clamp(h.wide * 60, 1, 255), h.up * 255, h.glow * 255])))
put(dyed(picture))
await Bun.write(process.argv[2] ?? 'public/guns/benny.bin', new Blob(parts as BlobPart[]))
console.log(verts, 'corners', tris / 3, 'triangles', tufts.length, 'tufts', Math.round(parts.reduce((n, b) => n + b.length, 0) / 1024), 'KB')
