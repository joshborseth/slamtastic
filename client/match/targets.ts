/** The steel targets of the range: they stand up, take their hits, fall over and slide along their rails. The rules see the same body in them as in a player. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Happening, Seen } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { chip, sparks } from '../gfx/fx/impacts.ts'
import { FRONT, pick, SOFT } from '../gfx/fx/kit.ts'
import { lit, surface } from '../gfx/materials.ts'
import { clamp, mix, part, turnBy, V } from './util.ts'

const THICK = 0.016, HINGE = 0.12, MARKS = 24
/** Paint: the last number says how much of it is still on the steel. */
const WHITE = [0.78, 0.77, 0.72, 0.47], SIGNAL = [0.82, 0.11, 0.02, 0.46], GREY = [0.12, 0.14, 0.155, 0.45], DARK = [0.035, 0.05, 0.065, 0.46], BLACK = [0.045, 0.047, 0.05, 0.45], YELLOW = [0.9, 0.62, 0.05, 0.4], BARE = [0.4, 0.4, 0.4, 0.02]
/** The outline of each plate, right half, from its lower end up. It is the outline the rules know: head, trunk, legs. */
const HEAD: [number, number][] = [[0.085, 1.4], [0.12, 1.45], [0.2, 1.5], [0.225, 1.6], [0.19, 1.74], [0.1, 1.83]], TRUNK: [number, number][] = [[0.235, 0.8], [0.29, 1.02], [0.33, 1.26], [0.3, 1.36], [0.16, 1.392]], LEGS: [number, number][] = [[0.16, 0.16], [0.21, 0.42], [0.235, 0.788]]

const q = new THREE.Quaternion(), out = new V(), back = new V(), at = new V(), m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new V(1, 1, 1), Z = new V(0, 0, 1)

function painted(g: THREE.BufferGeometry, c: number[], scale = 1.4) {
  const n = g.attributes.position.count, p = g.attributes.position, uv = new Float32Array(n * 2), nor = g.attributes.normal
  // The texture lies flat on whichever way a face looks.
  for (let i = 0; i < n; i++) { const x = Math.abs(nor.getX(i)), y = Math.abs(nor.getY(i)), z = Math.abs(nor.getZ(i)); uv[i * 2] = (x > z && x > y ? p.getZ(i) : p.getX(i)) * scale; uv[i * 2 + 1] = (y > z && y > x ? p.getZ(i) : p.getY(i)) * scale }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 4))
  return g.index ? g.toNonIndexed() : g
}
function plate(half: [number, number][], c: number[]) {
  const s = new THREE.Shape(); half.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); for (const [x, y] of [...half].reverse()) s.lineTo(-x, y)
  return painted(new THREE.ExtrudeGeometry(s, { depth: THICK, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }).translate(0, 0, -THICK / 2), c)
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number[]) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
const rod = (r: number, l: number, x: number, y: number, z: number, c: number[], flat = false) => { const g = new THREE.CylinderGeometry(r, r, l, 14); if (flat) g.rotateZ(Math.PI / 2); return painted(g.translate(x, y, z), c) }
/** A ring painted on the front, just off the steel. */
const ring = (a: number, b: number, y: number, c: number[]) => painted(new THREE.RingGeometry(a, b, 40).translate(0, y, THICK / 2 + 0.0045), c)

/** What stands on the hinge: three plates on a spine, front to +z. The hinge is at the bottom of it. */
const figure = () => mergeGeometries([
  plate(HEAD, SIGNAL), plate(TRUNK, DARK), plate(LEGS, GREY), ring(0.055, 0.07, 1.62, WHITE), ring(0.0, 0.05, 1.18, SIGNAL), ring(0.11, 0.135, 1.18, WHITE), ring(0.2, 0.212, 1.18, WHITE),
  box(0.05, 1.5, 0.03, 0, 0.86, -0.028, BLACK), box(0.24, 0.05, 0.02, 0, 1.55, -0.02, BLACK), box(0.44, 0.05, 0.02, 0, 1.24, -0.02, BLACK), box(0.34, 0.05, 0.02, 0, 0.9, -0.02, BLACK), box(0.34, 0.05, 0.02, 0, 0.6, -0.02, BLACK),
  ...[[0.07, 1.55], [-0.07, 1.55], [0.17, 1.24], [-0.17, 1.24], [0.13, 0.9], [-0.13, 0.9], [0.13, 0.6], [-0.13, 0.6]].map(([x, y]) => painted(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 6).rotateX(Math.PI / 2).translate(x, y, THICK / 2 + 0.006), BARE)),
  box(0.12, 0.12, 0.05, 0, 0.14, -0.01, BLACK), rod(0.024, 0.34, 0, HINGE, 0, BARE, true),
].map(g => { g.translate(0, -HINGE, 0); return g }))!
/** What it stands on: a turntable with the motor in it. */
const foot = () => mergeGeometries([
  painted(new THREE.CylinderGeometry(0.3, 0.33, 0.05, 28).translate(0, 0.03, 0), GREY), painted(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24).translate(0, 0.065, 0), BLACK),
  box(0.035, 0.13, 0.13, 0.15, 0.115, 0, YELLOW), box(0.035, 0.13, 0.13, -0.15, 0.115, 0, YELLOW), box(0.15, 0.1, 0.17, 0.235, 0.1, -0.06, BLACK), rod(0.035, 0.1, 0.235, 0.15, -0.06, BARE, true), box(0.05, 0.04, 0.02, 0.235, 0.105, 0.028, SIGNAL),
])!
/** A splash of lead: bright steel where it struck, grey thrown outward. */
function splash() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.translate(32, 32)
  for (let i = 0; i < 26; i++) { const a = i * 2.4, l = 12 + ((i * 37) % 19); x.strokeStyle = `rgba(52,54,58,${0.35 + ((i * 13) % 5) / 9})`; x.lineWidth = 1 + (i % 3); x.beginPath(); x.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.stroke() }
  const g = x.createRadialGradient(0, 0, 1, 0, 0, 13); g.addColorStop(0, 'rgba(206,208,212,1)'); g.addColorStop(0.45, 'rgba(150,152,158,1)'); g.addColorStop(0.7, 'rgba(58,60,64,.95)'); g.addColorStop(1, 'rgba(50,52,56,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export class Target {
  readonly root = new THREE.Group(); readonly figure = new THREE.Group(); readonly marks: THREE.InstancedMesh
  seen: Seen | null = null; readonly at = new V(); readonly last = new V()
  /** 0 stands, 1 lies on its back. `spin` is how fast that changes, `rock` how the plate still swings from the last hit. */
  private down = 1; private spin = 0; private rock = 0; private rockV = 0; private twist = 0; private twistV = 0; private told = true
  constructor(readonly seat: number, parts: { figure: THREE.BufferGeometry; foot: THREE.BufferGeometry; steel: THREE.Material; spot: THREE.Material; quad: THREE.BufferGeometry }, private g: Game) {
    const body = new THREE.Mesh(parts.figure, parts.steel), base = new THREE.Mesh(parts.foot, parts.steel)
    this.marks = new THREE.InstancedMesh(parts.quad, parts.spot, MARKS); this.marks.count = 0; this.marks.frustumCulled = false
    for (const m of [body, base]) m.castShadow = m.receiveShadow = true; this.marks.receiveShadow = true
    this.figure.position.y = HINGE; this.figure.add(body, this.marks); this.root.add(base, this.figure)
  }
  private n = 0
  show(s: Seen, x: number, y: number, z: number, dt: number) {
    const eye = this.g.view.camera.position, stands = s.alive
    this.last.copy(this.at); this.seen = s; this.at.set(x, y, z); this.root.position.copy(this.at)
    // It keeps its face to whoever shoots at it.
    if (stands) this.root.rotation.y += turnBy(this.root.rotation.y, Math.atan2(eye.x - x, eye.z - z)) * part(dt, 7)
    if (stands) { this.spin = 0; this.down += (0 - this.down) * part(dt, 26); if (this.down < 0.02) this.down = 0; if (this.told && this.down < 0.3) { this.told = false; this.rockV -= 5 } }
    else {
      // It tips over its hinge, faster and faster, and bounces once off the stop.
      this.spin += (3 + this.down * 34) * dt; this.down += this.spin * dt
      if (this.down > 1) { this.down = 1; if (!this.told) { this.told = true; this.g.sound.play('plates', { at: this.at, rate: 0.62, gain: 0.7 }); this.g.fx.land(this.at, 'sand', 0.5) } this.spin = this.spin > 1.2 ? -this.spin * 0.24 : 0 }
    }
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(0.008, left); this.rockV += (-this.rock * 900 - this.rockV * 9) * h; this.rock += this.rockV * h; this.twistV += (-this.twist * 1300 - this.twistV * 10) * h; this.twist += this.twistV * h }
    this.figure.rotation.set(-this.down * 1.52 - Math.max(-0.03, this.rock), this.twist, 0)
  }
  /** Struck at a place on its outline, from `way`. */
  struck(p: V, way: V, power: number, zone: number) {
    const { figure } = this, kit = this.g.fx.kit; figure.updateWorldMatrix(true, false); figure.getWorldQuaternion(q)
    // The rules hit a round body. The mark goes where the same shot meets the flat plate in the middle of it.
    out.copy(Z).applyQuaternion(q); figure.getWorldPosition(back); const slope = way.dot(out), far = Math.abs(slope) > 0.2 ? back.clone().sub(p).dot(out) / slope : 0
    at.copy(p).addScaledVector(way, clamp(far, -0.1, 0.6)); const local = figure.worldToLocal(at.clone()); local.y = clamp(local.y, 0.1, 1.68); const wide = (zone === 2 ? 0.19 : zone === 1 ? 0.27 : 0.18); local.x = clamp(local.x, -wide, wide)
    local.z = THICK / 2 + 0.006 + (this.n % MARKS) * 0.00012; const size = (0.075 + Math.random() * 0.035) * power
    m4.compose(local, turn.setFromAxisAngle(Z, Math.random() * 6.3), one.set(size, size, size)); this.marks.setMatrixAt(this.n % MARKS, m4); this.n++; this.marks.count = Math.min(MARKS, this.n); this.marks.instanceMatrix.needsUpdate = true
    this.rockV += (local.y / 1.4) * 9 * power; this.twistV += local.x * -46 * power
    at.copy(figure.localToWorld(local)).addScaledVector(out, 0.02); back.copy(way).addScaledVector(out, -2 * way.dot(out)); const fly = back.addScaledVector(out, 0.8).normalize(), floor = this.at.y + 0.02
    sparks(kit, at, fly, kit.some(at, 11 * power), 8, 3, floor)
    kit.glow.add(at, 0, 0, 0, { life: 0.06, a: 0.2, b: 0.34, pic: pick(FRONT, 4), r: 11, g: 6.2, bl: 2.2, k: 0.9, soft: 0.02 }); kit.glow.add(at, 0, 0, 0, { life: 0.1, a: 0.42, b: 0.6, pic: SOFT, r: 3, g: 1.3, bl: 0.35, k: 0.6, soft: 0.15 })
    const paint = zone === 2 ? SIGNAL : zone === 1 ? DARK : GREY; for (let i = kit.some(at, 5); i > 0; i--) chip(kit, 'flake', at, fly.x * (1 + Math.random() * 3), fly.y * 2 + Math.random() * 2.5, fly.z * (1 + Math.random() * 3), [paint[0], paint[1], paint[2]], floor, 0.7)
    this.g.sound.play('plates', { at: p, rate: zone === 2 ? 1.22 : zone === 1 ? 1 : 0.88 })
  }
  /** The last shot threw it over. */
  fall(speed: number) { this.spin = speed; this.told = false }
  /** Fresh paint. */
  rise() { this.n = 0; this.marks.count = 0; this.g.sound.play('steel', { at: this.at, rate: 0.6, gain: 0.35 }) }
  get up() { return !!this.seen?.alive }
}

export class Targets {
  readonly list: Target[] = []; private byseat = new Map<number, Target>(); private rails: THREE.InstancedMesh; private parts
  constructor(private g: Game) {
    const steel = surface('worn', null, false), spot = lit(new THREE.MeshStandardMaterial({ map: splash(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.45, metalness: 0.5 }))
    this.parts = { figure: figure(), foot: foot(), steel, spot, quad: new THREE.PlaneGeometry(1, 1) }
    const spots = g.map.spots.filter(s => s.kind === 7)
    spots.forEach((s, i) => { const t = new Target(i + 1, this.parts, g); t.at.set(...s.at); t.root.position.copy(t.at); this.list.push(t); this.byseat.set(t.seat, t); g.group.add(t.root) })
    // The ones that move run on a pair of rails.
    const rail = mergeGeometries([box(1, 0.022, 0.05, 0, 0.011, 0.12, BARE), box(1, 0.022, 0.05, 0, 0.011, -0.12, BARE)])!, run = spots.filter(s => s.size[0] > 0)
    this.rails = new THREE.InstancedMesh(rail, steel, run.length); run.forEach((s, i) => this.rails.setMatrixAt(i, m4.makeScale(s.size[0] * 2 + 0.7, 1, 1).setPosition(...s.at))); this.rails.receiveShadow = true; g.group.add(this.rails)
  }
  get(seat: number) { return this.byseat.get(seat) }
  show(s: Seen, before: Seen, k: number, dt: number) {
    const t = this.byseat.get(s.seat); if (!t) return
    const p = Math.abs(before.x - s.x) + Math.abs(before.z - s.z) > 3 ? s : before; t.show(s, mix(p.x, s.x, k), mix(p.y, s.y, k), mix(p.z, s.z, k), dt)
  }
  /** A drill sets up its own: the others are out of sight meanwhile. */
  only(seen: readonly Seen[]) { for (const t of this.list) if (!(t.root.visible = seen.some(s => s.dummy && s.seat === t.seat))) t.seen = null }
  /** Steel answers in its own way. */
  hit(e: Happening, how: number) {
    const t = this.byseat.get(e.b); if (!t) return false
    const p = new V(e.x, e.y, e.z), way = p.clone().sub(this.g.view.camera.position).normalize()
    if (!e.told) t.struck(p, way, how === 2 || how === 5 ? 1.5 : 1, e.nx); if (e.ny === 1) t.fall(how === 2 || how === 5 ? 6 : 2.5)
    return true
  }
  dispose() { for (const t of this.list) { t.root.removeFromParent(); t.marks.dispose() } this.rails.removeFromParent(); this.rails.geometry.dispose(); this.rails.dispose(); const p = this.parts; p.figure.dispose(); p.foot.dispose(); p.quad.dispose(); (p.spot as THREE.MeshStandardMaterial).map?.dispose(); p.spot.dispose(); p.steel.dispose() }
}
