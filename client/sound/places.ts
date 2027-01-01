/** What a place sounds like when nobody shoots: a bed all round us, things that stand somewhere and hum, and things that happen now and then. */
import * as THREE from 'three'
import type { GameMap, Prop } from '../../shared/map.ts'
import { PROPS } from '../../shared/props.ts'
import { breath } from '../gfx/breath.ts'
import { turn } from '../gfx/hot.ts'
import { shared } from '../gfx/materials.ts'
import { Player } from './long.ts'
import { level, times } from './mix.ts'
import type { Bank, Long } from './pack.ts'
import type { At, Space } from './space.ts'

/** Happens every so many seconds, so many metres away, or somewhere on the things in `on`. */
type Stray = { name: string; every: readonly [number, number]; far?: readonly [number, number]; up?: readonly [number, number]; on?: Block[]; next?: number; /** Seconds until it is due, for what is seen as well. */ due?: () => number }
/** A piece of the map: its middle, how far it reaches from there, and how it is turned. */
type Block = At & { w: number; d: number; yaw: number }
type Scene = { packs: string[]; out?: [name: string, dB: number][]; in?: [name: string, dB: number][]; strays: Stray[]; hums?: [name: string, at: readonly [number, number, number]][] }
type Hum = { set(gain: number, at?: At, rate?: number): void; stop(): void }
type Host = { play(name: string, o: { at?: At; gain?: number; delay?: number }): void; hum(name: string): Hum }
/** So far to each side of a point. */
const spot = (x: number, y: number, z: number, w = 0, d = 0): Block => ({ x, y, z, w, d, yaw: 0 })

const SCENES: Record<string, (m: GameMap) => Scene> = {
  stormbreak: m => ({
    packs: ['coast', 'reef', 'odds'], out: [['surf', 0], ['seawind', m.weather === 'rain' ? 2 : 0]], in: [['surf', -14]],
    strays: [{ name: 'gull', every: m.weather === 'rain' || m.storm ? [25, 60] : [4, 13], far: [22, 70], up: [8, 24] }, { name: 'mast', every: [7, 20], far: [18, 36], up: [4, 10] }, { name: 'bell', every: [45, 110], far: [30, 45], up: [8, 14] }],
  }),
  drydock: () => ({
    packs: ['coast', 'docks', 'iron', 'odds'], out: [['harbour', 0], ['seawind', 0]], in: [['harbour', -10]],
    strays: [{ name: 'clang', every: [6, 17], far: [26, 60], up: [0, 8] }, { name: 'horn', every: [50, 120], far: [90, 140], up: [2, 10] }],
  }),
  foundry: () => ({
    packs: ['iron', 'forge', 'odds'], out: [['works', -4]], in: [['works', 1]],
    strays: [{ name: 'clang', every: [5, 14], far: [18, 45], up: [0, 7] }, { name: 'press', every: [7, 16], far: [25, 45] }, { name: 'steam', every: [9, 24], far: [10, 28], up: [1, 7] }, { name: 'chain', every: [14, 40], far: [10, 28], up: [4, 9] }],
  }),
  medina: m => ({
    packs: ['coast', 'reef', 'odds'], out: [['surf', -3], ['seawind', m.sky === 'noon' ? -3 : -1]], in: [['surf', -15]],
    // The fountain on the square, the oven of the bakery, and the bell in the clock tower.
    hums: [['lap', [0, 1.8, -0.6]], ['furnace', [19.3, 2.1, -12.4]]],
    strays: [{ name: 'gull', every: [6, 18], far: [24, 65], up: [10, 26] }, { name: 'bell', every: [55, 120], on: [spot(5.7, 16, -10.3)] }, { name: 'spit', every: [3, 9], on: [spot(19.3, 2.1, -12.4)] }],
  }),
  halden: m => {
    const storm = !!m.of
    return {
      packs: ['alps', 'odds'],
      out: [['alpwind', storm ? 2 : -5]], in: [['draught', storm ? 0 : -3]],
      hums: [['furnace', [-2, 1.8, 16.4]], ['genset', [16.9, 1.6, 15.5]]],
      strays: [
        { name: 'howl', every: storm ? [5, 14] : [18, 45], far: [14, 40], up: [4, 14] },
        { name: 'wire', every: storm ? [4, 12] : [12, 30], far: [12, 34], up: [4, 9] },
        { name: 'slip', every: storm ? [20, 50] : [28, 70], far: [16, 40], up: [2, 5] },
        { name: 'spit', every: [2, 7], on: [spot(-2, 1.8, 16.4)] },
        { name: 'creak', every: [5, 16], on: [spot(16, 7.5, 17), spot(-16, 1.5, -16, 4, 4)] },
        { name: 'drip', every: [1.5, 5], on: [spot(0, -2.2, 0, 4, 14)] },
        ...(storm ? [{ name: 'flap', every: [6, 18] as const, far: [14, 34] as const, up: [3, 9] as const }] : [{ name: 'bell', every: [60, 140] as const, far: [50, 100] as const, up: [6, 14] as const }]),
      ],
    }
  },
  lowtown: m => {
    const dawn = !!m.of
    return {
      packs: dawn ? ['city', 'odds', 'field'] : ['city', 'odds'],
      out: [['street', dawn ? -6 : 0]], in: [['street', dawn ? -13 : -8]],
      hums: [['hiss', [-14.9, 1.4, -3.4]], ['hiss', [-15, 1.4, 3.4]], ['sizzle', [1.6, 1.1, -0.3]], ['fan', [-18.2, 0.6, -12]], ['genset', [-20.2, 1, -16.6]], ['hiss', [20.3, 1, -16.6]], ['fan', [20.3, 1.4, -16.6]], ['lamp', [3.7, 2.4, -18.7]]],
      strays: [
        { name: 'train', every: [48, 74], on: [spot(0, 9, 1.9, 12, 0), spot(0, 9, -1.9, 12, 0)] },
        { name: 'drip', every: [2, 6], on: [spot(0, 1.6, 15, 10, 5)] },
        ...(dawn ? [{ name: 'bird', every: [5, 14] as const, far: [18, 50] as const, up: [4, 14] as const }, { name: 'drip', every: [2, 7] as const, far: [4, 14] as const, up: [-1, 1] as const }] : []),
      ],
    }
  },
  crosswind: () => ({
    packs: ['field', 'odds'], out: [['meadow', 0]], in: [['meadow', -9]], hums: [['genset', [-20.4, 0.8, 25.4]]],
    strays: [{ name: 'bird', every: [6, 16], far: [20, 60], up: [3, 14] }, { name: 'creak', every: [9, 26], on: [spot(0, 7, 18.7, 13, 6)] }],
  }),
  range: () => ({ packs: ['field'], out: [['meadow', 0]], in: [['meadow', -9]], strays: [{ name: 'bird', every: [4, 12], far: [14, 45], up: [3, 12] }] }),
}
/** The packs of sound a place is made of. */
export const packsOf = (m: GameMap) => [...new Set([...(SCENES[m.of ?? m.id]?.(m).packs ?? []), ...(m.weather === 'rain' || m.storm ? ['storm'] : [])])]
/** Things on a map that sound, by the name of what stands there, so many metres above its foot. With `every` it is heard now and then, else all the time. */
const THINGS: [what: RegExp, name: string, up: number, every?: readonly [number, number]][] = [
  [/^(genset|generator|compressor)$/, 'genset', 0.6], [/^(furnace|ladle|pool|runner4)$/, 'furnace', 0.5], [/^(furnace|ladle|pool)$/, 'spit', 0.8, [1.5, 6]], [/^palm_/, 'palms', 5], [/highbay|striplight|lt_(transformer|cabs|pushers|claw)/, 'lamp', 0], [/^(vending|cooler)$/, 'lamp', 1.2], [/^(fan|lt_(washers|dryers|vent|aircon))$/, 'fan', 1], [/^lt_kitchen$/, 'hiss', 1], [/^chains$/, 'chain', 1.5, [12, 34]], [/^welder$/, 'weld', 0.6, [3, 10]], [/^welder$/, 'grind', 1, [14, 34]],
  [/moorings|^gang$|sb_(pier|wreck|boathouse|stilthouse)/, 'creak', 1, [6, 18]], [/shipside|sb_(pier|wreck|boathouse)/, 'groan', 0, [8, 22]], [/^buoy$/, 'bell', 1, [14, 40]], [/^pipes$|vent|boiler/, 'steam', 1, [12, 30]],
  [/tarp|camptent|flag/, 'flap', 1.5, [5, 16]], [/^gantry$/, 'winch', 0, [16, 40]], [/^gantry$/, 'chain', -1, [9, 26]], [/^gulls$/, 'gull', 0, [5, 15]],
]
/** The sound of a train is loudest so many seconds in. */
const SWELL = 3.6
const between = (r: readonly [number, number]) => r[0] + Math.random() * (r[1] - r[0]), o = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3()
function block(p: Prop, up: number): Block {
  const i = PROPS[p.name], yaw = p.yaw ?? 0, k = p.size ?? 1; if (!i) return { x: p.at[0], y: p.at[1] + up, z: p.at[2], w: 0, d: 0, yaw }
  const x = ((i.min[0] + i.max[0]) / 2) * k, z = ((i.min[2] + i.max[2]) / 2) * k
  return { x: p.at[0] + x * Math.cos(yaw) + z * Math.sin(yaw), y: p.at[1] + i.min[1] * k + up, z: p.at[2] + z * Math.cos(yaw) - x * Math.sin(yaw), w: ((i.max[0] - i.min[0]) / 2) * k, d: ((i.max[2] - i.min[2]) / 2) * k, yaw }
}

export class Places {
  private beds: { want: number; inside: boolean; what: Long; to: AudioNode; player: Player | null }[] = []; private strays: Stray[] = []; private hums: { at: At; hum: Hum; far: number; /** How loud just now, for what comes and goes. */ now?: () => number }[] = []
  private map: GameMap | null = null; private scene: Scene | null = null; private shore: Block[] = []; private dull: BiquadFilterNode | null = null; private at = 0
  constructor(private bank: Bank, private space: Space, private host: Host) {}

  /** Leaves the last place and fetches what the next one sounds like. It begins with the first frame after that. */
  async enter(map: GameMap | null) {
    if (map === this.map) return
    this.leave(); this.map = map; const scene = map && SCENES[map.of ?? map.id]?.(map); if (!scene) return
    if (map.weather === 'rain') {
      scene.out = [['rain', 0], ...(scene.out ?? [])]; scene.in = [['roof', 0], ...(scene.in ?? [])]
      scene.strays.push({ name: 'drip', every: [0.15, 0.8], far: [1.5, 9], up: [-1.4, 0.4] }, { name: 'gust', every: [10, 26], far: [10, 20], up: [2, 6] })
    }
    const packs = packsOf(map); this.bank.keep([...packs, 'score']); await Promise.all(packs.map(p => this.bank.load(p)))
    // Some thousand looks at the ground are too many for the picture in which the match begins.
    const shore: Block[] = []; for (const _ of this.find(map, shore)) { await breath(); if (this.map !== map) return }
    if (this.map === map) { this.scene = scene; this.shore = shore }
  }
  private leave() {
    for (const b of this.beds) b.player?.stop(1.2)
    for (const h of this.hums) h.hum.stop()
    this.beds = []; this.hums = []; this.strays = []; this.scene = null; this.shore = []
  }
  private begin(map: GameMap, scene: Scene, ctx: AudioContext, bus: GainNode) {
    if (!this.dull) { this.dull = ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.Q.value = 0.3; this.dull.connect(bus) }
    for (const inside of [false, true]) for (const [name, dB] of (inside ? scene.in : scene.out) ?? []) {
      const what = this.bank.piecewise(name); if (what) this.beds.push({ want: level(name).loud + dB, inside, what, to: inside ? bus : this.dull, player: null })
    }
    this.strays = [...scene.strays]; const named = new Map<string, At[]>()
    // Two of a kind next to each other are one sound.
    const hum = (name: string, at: At, now?: () => number) => { if (!this.bank.has(name)) return; const same = named.get(name) ?? []; if (same.some(b => Math.hypot(at.x - b.x, at.z - b.z) < 7)) return; same.push(at); named.set(name, same); this.hums.push({ at, hum: this.host.hum(name), far: level(name).far, now }) }
    for (const [name, at] of scene.hums ?? []) hum(name, spot(...at))
    for (const [what, name, up, every] of THINGS) {
      const on = map.props.filter(p => what.test(p.name)).map(p => block(p, up)); if (!on.length || !this.bank.has(name)) continue
      if (every) this.strays.push({ name, every, on }); else for (const at of on) hum(name, at)
    }
    // A train is heard when it is seen: loudest as its middle goes over ours.
    const trains = map.props.filter(p => /train/.test(p.name) && p.move?.kind === 'sail'); if (trains.length) this.strays = this.strays.filter(s => s.name !== 'train')
    for (const p of trains) {
      const m = p.move!, [x, , z] = m.along ?? [1, 0, 0], over = -(p.at[0] * x + p.at[2] * z) / m.far, due = () => ((((over - shared.time.value / m.every - (m.from ?? 0)) % 1) + 1) % 1) * m.every - SWELL
      this.strays.push({ name: 'train', every: [m.every, m.every], on: [spot(p.at[0] * (1 - x * x), p.at[1], p.at[2] * (1 - z * z))], due: () => (due() < 0.5 ? due() + m.every : due()) })
    }
    // What the picture throws out in bursts is heard in the same ones.
    for (const l of map.life ?? []) if (l.kind === 'sparks' || l.kind === 'steam') {
      const every = l.every, from = turn(l), beat = () => ((shared.time.value / every! + from) % 1) * every!
      hum(l.kind === 'sparks' ? 'sizzle' : 'hiss', spot(...l.at), !every ? undefined : l.kind === 'sparks' ? () => (beat() < every * 0.55 ? 0.5 + Math.random() * 0.5 : 0) : () => (beat() < 1.8 ? 1 : 0))
    }
    for (const c of map.cloths ?? []) this.strays.push({ name: 'flap', every: [6, 22], on: [spot(c.at[0], c.at[1] - c.h / 2, c.at[2])] })
    for (const s of map.solids) if (/glow|molten/.test(s.mat) && s.b[0] - s.a[0] + s.b[2] - s.a[2] > 1.5) { const at = spot((s.a[0] + s.b[0]) / 2, s.b[1], (s.a[2] + s.b[2]) / 2); hum('furnace', at); this.strays.push({ name: 'spit', every: [1.5, 6], on: [at] }) }
    for (const p of map.plants ?? []) if (/palm/.test(p.name)) hum('palms', spot(p.at[0], p.at[1] + 5, p.at[2]))
    const { shore } = this; for (const at of shore) hum('lap', at)
    if (shore.length && this.bank.has('breaker_wave')) this.strays.push({ name: 'breaker_wave', every: [5, 12], on: shore })
    for (const s of this.strays) s.next = ctx.currentTime + (s.due?.() ?? Math.random() * s.every[1])
  }
  /** Where land meets water, as a handful of places well apart, a row of the map at a time. */
  private *find(m: GameMap, out: Block[]) {
    const { cast } = this.space, w = m.water, [x0, z0, x1, z1] = m.bounds, step = 3; if (!cast || w === undefined) return
    const from = w + 3, wet = (x: number, z: number) => cast(o.set(x, from, z), d.set(0, -1, 0), 12, n) > 3.4
    for (let x = x0 - 6; x <= x1 + 6; x += step, yield) for (let z = z0 - 6; z <= z1 + 6; z += step) {
      if (wet(x, z) || !(wet(x + step, z) || wet(x - step, z) || wet(x, z + step) || wet(x, z - step)) || out.some(a => Math.hypot(a.x - x, a.z - z) < 13)) continue
      out.push({ x, y: w + 0.2, z, w: 3, d: 3, yaw: 0 })
    }
  }

  frame(ctx: AudioContext, bus: GainNode, ear: At) {
    const now = ctx.currentTime; if (now - this.at < 0.12 || !this.map || !this.scene || ctx.state !== 'running') return
    if (!this.strays.length) this.begin(this.map, this.scene, ctx, bus)
    this.at = now; const { roof } = this.space
    this.dull?.frequency.setTargetAtTime(20000 * Math.pow(0.05, roof), now, 0.3)
    for (const b of this.beds) {
      const k = b.inside ? roof : 1 - 0.7 * roof
      if (k < 0.01) { b.player?.stop(0.6); b.player = null } else if (k > 0.04) b.player ??= new Player(ctx, b.what, b.to, true, now - Math.random() * b.what.secs)
      b.player?.gain.gain.setTargetAtTime(times(b.want - b.what.loud + Math.sin(now * 0.23 + b.what.loud) * 1.2) * k, now, 0.4)
    }
    // Only the nearest few hum at once.
    const near = this.hums.map(h => ({ h, d: Math.hypot(h.at.x - ear.x, h.at.y - ear.y, h.at.z - ear.z) })).sort((a, b) => a.d - b.d)
    near.forEach(({ h, d }, i) => { if (i < 7 && d < h.far) h.hum.set(h.now?.() ?? 1, h.at); else h.hum.set(0) })
    for (const s of this.strays) {
      if (now < s.next!) continue
      s.next = now + (s.due?.() ?? between(s.every)); let at: At
      if (s.on) { const b = s.on[Math.floor(Math.random() * s.on.length)], x = (Math.random() * 2 - 1) * b.w, z = (Math.random() * 2 - 1) * b.d; at = { x: b.x + x * Math.cos(b.yaw) + z * Math.sin(b.yaw), y: b.y, z: b.z + z * Math.cos(b.yaw) - x * Math.sin(b.yaw) } } else { const a = Math.random() * Math.PI * 2, r = between(s.far!); at = { x: ear.x + Math.cos(a) * r, y: ear.y + (s.up ? between(s.up) : 1), z: ear.z + Math.sin(a) * r } }
      this.host.play(s.name, { at, gain: s.due ? 1 : 0.6 + Math.random() * 0.5 })
    }
  }
  /** Lightning struck `far` metres away: light first, thunder after. */
  thunder(far: number, ear: At, dir?: At) {
    const l = Math.hypot(dir?.x ?? 0, dir?.z ?? 1) || 1, at = { x: ear.x + ((dir?.x ?? 0) / l) * 50, y: ear.y + 30, z: ear.z + ((dir?.z ?? 1) / l) * 50 }, close = far < 900
    this.host.play(close ? 'thunder_near' : 'thunder_far', { at, delay: Math.min(6, far / 343), gain: close ? 1 : Math.max(0.35, 1.2 - far / 5000) })
  }
}
