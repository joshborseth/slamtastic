/** Where the booth looks from: out of somebody's eyes, over their shoulder, on wings, from a place on a tripod, or from right above. */
import type { Game } from '../game.ts'
import type { Other } from '../match/people.ts'
import { clamp, mix, part, turnBy, V } from '../match/util.ts'
import type { Keys } from './keys.ts'
import type { Place } from './spots.ts'

export type Kind = 'eyes' | 'shoulder' | 'free' | 'spot' | 'above'
/** How high above the floor the camera from above cuts everything off: roofs go, walls stay. */
const CUT = 4.4, LENS = 24, CLOSE = 0.06
const none = new V(), way = new V(), to = new V(), side = new V(), LOW = -1.5, UPPER = 1.5
export class Views {
  kind: Kind = 'eyes'
  /** Whom we are with. */
  seat = -1
  place: Place | null = null
  /** The camera on wings keeps whoever we are with in the picture. */
  tied = false
  /** Metres a second on wings, how many degrees the picture spans, and how far behind a shoulder we are. */
  pace = 8; across = 80; far = 2.6
  private yaw = 0; private pitch = 0; private move = new V(); private at = new V(); private round = 0; private tilt = 0; private hold = 0; private behind = 0; private down = 0; private sway = 0; private near = 1; private inside = false
  /** What the camera from above looks at, and how many metres of the place it shows from top to bottom. */
  readonly over = { x: 0, z: 0, high: 60 }; private want = { x: 0, z: 0, high: 60 }; readonly whole: number
  /** The floor most of the fighting is on. */
  readonly floor: number
  constructor(private g: Game, private keys: Keys) {
    const l = g.map.spots.filter(s => s.kind === 2 || s.kind === 1).map(s => s.at[1]).sort((a, b) => a - b); this.floor = l[l.length >> 1] ?? 0
    const [x0, z0, x1, z1] = g.map.bounds, w = this.want; w.x = this.over.x = (x0 + x1) / 2; w.z = this.over.z = (z0 + z1) / 2; this.whole = w.high = this.over.high = Math.max(z1 - z0 + 6, (x1 - x0 + 6) / (16 / 9))
  }
  private get o(): Other | undefined { return this.g.people.get(this.seat) }
  /** Whose body is not drawn, because we look out of it. */
  get hidden() { return this.inside ? this.seat : -1 }
  /** Whether the pointer has something to turn. A coach looks where the player looks. */
  get turns() { return !this.g.coach && (this.kind === 'free' || this.kind === 'shoulder' || this.kind === 'spot') }

  take(kind: Kind, seat = this.seat) {
    const same = kind === this.kind && seat === this.seat, cam = this.g.view.camera; if (same && kind !== 'spot') return
    if (kind === 'free' && this.kind !== 'free') { this.at.copy(cam.position); way.set(0, 0, -1).applyQuaternion(cam.quaternion); this.yaw = Math.atan2(-way.x, -way.z); this.pitch = Math.asin(clamp(way.y, -1, 1)); this.move.set(0, 0, 0); this.across = 80 }
    else if (kind !== 'free' || seat === this.seat) this.g.view.cut = true
    if (kind === 'shoulder' && this.kind !== 'shoulder') { this.round = this.tilt = 0; this.across = 80 }
    this.kind = kind; this.seat = seat; this.near = 1; const o = this.o; if (o) { this.behind = o.yaw; this.down = o.man.doing.pitch }
    this.leave()
  }
  /** Stands a camera on its place. */
  stand(p: Place) { this.place = p; this.sway = 0; this.tilt = 0; this.yaw = p.yaw; this.pitch = p.pitch; this.across = p.across; this.kind = 'spot'; this.leave(); this.g.view.cut = true }
  /** Where the camera is now, as a place to come back to. */
  here(name: string): Place { const p = this.g.view.camera.position; way.set(0, 0, -1).applyQuaternion(this.g.view.camera.quaternion); return { name, at: [p.x, p.y, p.z], yaw: Math.atan2(-way.x, -way.z), pitch: Math.asin(clamp(way.y, -1, 1)), across: this.across, own: true } }
  private leave() { if (this.inside) { this.inside = false; this.g.pov.leave() } }
  /** After a leap in time nothing is on its way any more. */
  still() { const o = this.o; if (o) { this.behind = o.yaw; this.down = o.man.doing.pitch } this.leave() }

  /** Before anybody is put where they are: whether we are still inside of somebody. */
  before() { const o = this.o, up = !!o?.seen?.alive && !o.man.dead; if (this.kind === 'eyes' && o && up && !this.inside) { this.inside = true; this.g.pov.enter(o); this.g.view.cut = true } else if (this.inside && !up) { this.leave(); this.round = 0; this.tilt = 0; this.near = 1; this.g.view.cut = true } }
  /** `dt` is how much of the match went by, `real` how long that took. */
  frame(dt: number, real: number) {
    const g = this.g, { turn, go, wheel } = this.keys, o = this.o; this.keys.wheel = 0
    if (this.kind !== 'above') this.lens(CLOSE)
    if (this.inside && o) { g.pov.frame(dt, o); return }
    g.view.handsOn = false; g.fx.hold(null); g.eyes.scoped = false; g.eyes.lens(0)
    if (this.kind === 'above') { this.above(real, wheel); return }
    if (this.kind === 'free') this.fly(real, wheel)
    else if (this.kind === 'spot' && this.place) this.look(real, wheel)
    else if (o) { if (this.kind === 'shoulder' && this.turns) { this.far = clamp(this.far * 1.12 ** -wheel, 1.3, 7); this.round += turn.yaw; this.tilt = clamp(this.tilt + turn.pitch, -1.2, 1.1) } this.follow(o, real) }
    g.view.setFov(this.across); if (go.x || go.y || go.z) this.hold = 0
  }
  /** Behind them, a little to the right. Whoever fell is looked at from above their back. */
  private follow(o: Other, dt: number) {
    const g = this.g, cam = g.view.camera, dead = o.man.dead, d = o.man.doing, dying = this.kind === 'eyes'
    if (!dead) { this.behind += turnBy(this.behind, o.yaw) * part(dt, 11); this.down = mix(this.down, d.pitch * 0.75, part(dt, 9)) } else { this.behind += dt * 0.16; this.down = mix(this.down, -0.42, part(dt, 3)) }
    const yaw = this.behind + this.round, pitch = clamp(this.down + this.tilt, -1.3, 1.2), far = dying ? 3 : this.far, right = dead ? 0 : 0.52 * Math.cos(this.round) * Math.min(1, far / 2)
    if (dead) { o.man.headTop(to); to.add(o.man.chest(way)).multiplyScalar(0.5); to.y += 0.35 } else to.copy(o.man.root.position).setY(o.man.root.position.y + d.h * 0.9 + 0.05)
    side.set(Math.cos(yaw), 0, -Math.sin(yaw)); if (right) { const free = g.cast(to, way.copy(side).multiplyScalar(Math.sign(right)), Math.abs(right) + 0.25, none) - 0.25; to.addScaledVector(side, clamp(free, 0, Math.abs(right)) * Math.sign(right)) }
    way.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const free = clamp((g.cast(to, way, far + 0.3, none) - 0.3) / far, 0.12, 1); this.near = free < this.near ? free : mix(this.near, free, part(dt, 5))
    cam.position.copy(to).addScaledVector(way, far * this.near); cam.position.y += 0.1 * this.near; cam.rotation.set(pitch, yaw, 0, 'YXZ')
  }
  /** Wings: they get going and come to rest softly, and the wheel says how fast they are. */
  private fly(dt: number, wheel: number) {
    const cam = this.g.view.camera, { go, turn, fast, slow } = this.keys; this.pace = clamp(this.pace * 1.18 ** wheel, 1, 60)
    this.yaw += turn.yaw; this.pitch = clamp(this.pitch + turn.pitch, LOW, UPPER)
    const o = this.tied ? this.o : undefined
    if (o) { to.copy(o.man.root.position).setY(o.man.root.position.y + 1.1).sub(this.at); this.yaw += turnBy(this.yaw, Math.atan2(-to.x, -to.z)) * part(dt, 5); this.pitch = mix(this.pitch, Math.atan2(to.y, Math.hypot(to.x, to.z)), part(dt, 5)) }
    const k = this.pace * (fast ? 2.6 : slow ? 0.3 : 1), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), flat = Math.cos(this.pitch)
    way.set(go.x * cos - go.z * sin * flat, go.y + go.z * Math.sin(this.pitch), -go.x * sin - go.z * cos * flat); const l = way.length(); if (l > 1) way.multiplyScalar(1 / l)
    this.move.lerp(way.multiplyScalar(k), part(dt, l ? 5.5 : 4)); this.at.addScaledVector(this.move, dt)
    const [x0, z0, x1, z1] = this.g.map.bounds; this.at.set(clamp(this.at.x, x0 - 25, x1 + 25), clamp(this.at.y, -6, 70), clamp(this.at.z, z0 - 25, z1 + 25))
    // The hand of whoever looks is not the picture: that comes after it, a twentieth of a second late.
    const e = cam.rotation; cam.position.copy(this.at); if (e.order !== 'YXZ') e.set(this.pitch, this.yaw, 0, 'YXZ')
    e.set(mix(e.x, this.pitch, part(dt, 24)), e.y + turnBy(e.y, this.yaw) * part(dt, 24), 0)
  }
  /** Straight down through a long lens, with everything over the heads cut away. */
  private above(dt: number, wheel: number) {
    const cam = this.g.view.camera, { over, want } = this, { go, fast } = this.keys, [x0, z0, x1, z1] = this.g.map.bounds
    want.high = clamp(want.high * 1.15 ** -wheel, 14, this.whole); const k = want.high * (fast ? 1.6 : 0.7) * dt; want.x = clamp(want.x + go.x * k, x0, x1); want.z = clamp(want.z - go.z * k, z0, z1)
    for (const n of ['x', 'z', 'high'] as const) over[n] = mix(over[n], want[n], part(dt, 9))
    const up = over.high / 2 / Math.tan((LENS * Math.PI) / 360); cam.position.set(over.x, up, over.z); cam.rotation.set(-Math.PI / 2, 0, 0, 'YXZ'); this.lens(up - this.floor - CUT, LENS)
  }
  /** Where on the floor a point of the picture from above is. */
  ground(px: number, py: number, w: number, h: number): [number, number] { const cam = this.g.view.camera, k = (2 * Math.tan((cam.fov * Math.PI) / 360) * (cam.position.y - this.floor)) / h; return [cam.position.x + (px - w / 2) * k, cam.position.z + (py - h / 2) * k] }
  /** From where on things are drawn, and for the camera from above its lens. */
  private lens(near: number, fov = 0) { const cam = this.g.view.camera; if (cam.near === near && (!fov || cam.fov === fov)) return; cam.near = near; if (fov) cam.fov = fov; cam.updateProjectionMatrix() }
  dispose() { this.leave(); this.lens(CLOSE) }
  /** On its tripod a camera turns a little toward whoever we are with. */
  private look(dt: number, wheel: number) {
    const p = this.place!, cam = this.g.view.camera, o = this.o, { turn } = this.keys; this.across = clamp(this.across * 1.06 ** -wheel, 25, 110); this.yaw += turn.yaw; this.pitch = clamp(this.pitch + turn.pitch, LOW, UPPER)
    let sway = 0, tilt = 0
    if (o?.seen?.alive && !o.gone) { to.copy(o.man.root.position).setY(o.man.root.position.y + 1).sub(way.set(...p.at)); const a = turnBy(this.yaw, Math.atan2(-to.x, -to.z)); if (Math.abs(a) < 1) { sway = clamp(a, -0.42, 0.42); tilt = clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)) - this.pitch, -0.2, 0.16) } }
    this.sway = mix(this.sway, sway, part(dt, 1.6)); this.hold = mix(this.hold, tilt, part(dt, 1.6))
    cam.position.set(...p.at); cam.rotation.set(this.pitch + this.hold, this.yaw + this.sway, 0, 'YXZ')
  }
}
