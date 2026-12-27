/** The things that stand in a map: loads their shapes, draws every kind in one go, and puts simpler shapes far away. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GameMap, Move, Prop } from '../../shared/map.ts'
import { LIGHT_WIDTH, linear, MATERIALS, type Patches } from '../../shared/mesh.ts'
import { LINED, PROPS, type PropInfo } from '../../shared/props.ts'
import { breath } from './breath.ts'
import { keep } from './free.ts'
import { grained, lit, surface, texture, TINTED, used, type From } from './materials.ts'
import { Copies, Heap, Pack, packed, type Run } from './pack.ts'
import { outside, type cover } from './roof.ts'
import { eye, sees } from './sight.ts'
import { threw } from './sun.ts'
import { veil } from './thrift.ts'
import { sway, swayDepth } from './wind.ts'
import { again } from '../file.ts'

/** What tools/props.py leaves of a material. */
type Look = { map?: string; nor?: string; arm?: string; ao?: string; glow?: string; color: number[]; metal: number; rough: number; light?: number[]; alpha?: boolean; double?: boolean }
type Part = { geo: THREE.BufferGeometry; name: string; look: Look; /** Has a back of its own. */ lined: boolean }
type Shape = { near: Part[]; far: Part[] }

const gltf = new GLTFLoader()
const shapes = new Map<string, Promise<Shape>>(), pinned = new Set<string>()
function shape(name: string) {
  let p = shapes.get(name)
  if (!p) shapes.set(name, (p = again(() => gltf.loadAsync(`/props/${name}.glb`)).then(async g => {
    await breath()
    const out: Shape = { near: [], far: [] }
    g.scene.updateWorldMatrix(true, true)
    g.scene.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material, geo = m.geometry, from = geo.attributes.position, flat = new Float32Array(from.count * 3), e = m.matrixWorld.elements
      for (let i = 0, k = 0; i < from.count; i++) { const x = from.getX(i), y = from.getY(i), z = from.getZ(i); flat[k++] = e[0] * x + e[4] * y + e[8] * z + e[12]; flat[k++] = e[1] * x + e[5] * y + e[9] * z + e[13]; flat[k++] = e[2] * x + e[6] * y + e[10] * z + e[14] }
      geo.setAttribute('position', new THREE.BufferAttribute(flat, 3))
      if (geo.attributes._paint) { geo.setAttribute('color', geo.attributes._paint); geo.deleteAttribute('_paint') }
      geo.computeBoundingSphere(); geo.computeBoundingBox()
      let top: THREE.Object3D = m
      while (top.parent && top.parent !== g.scene) top = top.parent
      out[top.name.startsWith('far') ? 'far' : 'near'].push({ geo: keep(geo), name: mat.name, lined: LINED.has(`${name} ${mat.name}`), look: { color: [1, 1, 1], metal: 0, rough: 0.8, ...(mat.userData as Partial<Look>) } })
    })
    return out
  }).catch(e => { shapes.delete(name); throw e })))
  return p
}

const skins = new Map<string, THREE.MeshStandardMaterial>()
/** Props of one set share their pictures, and with them their material: everything of one material is set up once. `many` is for the copies that stand in a map, else it is for one thing to hold. A tint without paint under it has to be told to the shader. */
function skin(p: Part, from: From, light: THREE.Texture | null, { wind, grain }: Partial<PropInfo> = {}, many = false, tinted = false) {
  const own = /^(?:@|tex:)(\w+)$/.exec(p.name)?.[1], painted = !!p.geo.attributes.color, dyed = tinted && !painted, keep = !many
  const shape = `${from}${light?.uuid}${many}${dyed}${painted}`
  // Much of it is a sheet or a hull one can get behind: planks, tarpaulins, roofs. Their shadows are those of the far side, as with everything that has but one.
  if (own && MATERIALS[own]) { const key = `${own}|${p.lined}|${shape}`; let m = skins.get(key); if (!m) { m = surface(own, light, from, true); if (!p.lined) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide } skins.set(key, many ? packed(m, dyed) : m) } return m }
  const key = `${JSON.stringify(p.look)}${p.name === 'plain' && !p.lined}${wind}${grain}|${shape}`, k = p.look
  let m = skins.get(key)
  if (m) return m
  const pic = (id?: string, color = false, slope = false) => id ? texture(`/props/t/${id}.webp`, color, true, { flip: false, slope, keep }) : null
  m = new THREE.MeshStandardMaterial({
    map: pic(k.map, true), normalMap: pic(k.nor, false, true), roughnessMap: pic(k.arm), metalnessMap: pic(k.arm), aoMap: k.ao && k.ao === k.arm ? pic(k.ao) : null, roughness: k.rough, metalness: k.metal,
    color: new THREE.Color(...(k.color as [number, number, number])), vertexColors: painted, side: k.double || k.alpha || (p.name === 'plain' && !p.lined) ? THREE.DoubleSide : THREE.FrontSide, lightMap: light,
  })
  if (k.light) { m.emissive.setRGB(...(k.light as [number, number, number])); m.emissiveMap = pic(k.glow, true) }
  if (k.alpha) { m.alphaTest = 0.4; m.alphaToCoverage = true }
  // Some plants have every leaf cut out as a shape. Theirs are leaves all the same.
  const leaf = !!k.alpha || (!!wind && /leaf|leaves/i.test(p.name)), [stone, size] = grain?.split(':') ?? [], coat = stone ? grained(stone, size === 'far') : many && p.name === 'plain' ? used() : undefined, bend = sway(wind, leaf, light ? [['vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;', 'vLightMapUv = aPatch.xy + LIGHTMAP_UV * aPatch.zw;']] : [])
  lit(m, from, { key: `prop${painted ? 'painted' : ''}${wind ?? ''}${leaf ? 'leaf' : ''}${light ? 'mapped' : ''}${coat?.key ?? ''}`, vertex: [...bend.vertex, ...(coat?.vertex ?? []), ...(painted ? [TINTED] : [])], fragment: [...bend.fragment, ...(coat?.fragment ?? [])], uniforms: { ...bend.uniforms, ...coat?.uniforms } })
  if (many) packed(m, dyed)
  skins.set(key, m)
  return m
}

/** One of a prop, to hold or to move about. */
export async function model(name: string) {
  pinned.add(name)
  const s = await shape(name), g = new THREE.Group()
  for (const p of s.near) { const m = new THREE.Mesh(p.geo, skin(p, false, null)); m.castShadow = m.receiveShadow = true; g.add(m) }
  return g
}

/** All copies of one prop: `first` is where they begin among all of them. `seen` and `cast` are their places in the list, for the eye and for the shadows of what moves. */
type Kind = { list: Prop[]; info?: PropInfo; first: number; seen: Run; cast: Run; simple: boolean; moves: boolean; live: boolean }

/** How many numbers `round` has for each copy. */
const NUMBERS = 9
/** From how many metres on a prop hides what is behind it. */
const BIG = 3, RIGHT = [1, 0, 0]
/** What reaches out less than this part of the picture's height is not seen by anybody: it is less than a pixel. */
const SPECK = 0.0008

export class Props {
  readonly group = new THREE.Group()
  /** Everything solid, by what it is made of: the view draws it by itself. */
  readonly shelf = new THREE.Group()
  /** Meshes whose shadows never change. */
  readonly still: THREE.Mesh[] = []
  private kinds: Kind[] = []; private copies!: Copies; private heap = new Heap()
  /** Of every copy the middle, the reach, where it stands, and from how many metres on it is simple and gone. */
  private round = new Float32Array(0)
  /** Which shape each wears: 0 the fine one, 1 the simple one, 2 none. */
  private lod = new Uint8Array(0); private moving = 0
  /** Around each that moves, before it is put anywhere. */
  private balls: THREE.Sphere[] = []
  private packs: Pack[] = []; private trash: { dispose(): void }[] = []
  private o = new THREE.Object3D(); private off = new THREE.Vector3()

  /** `probe` gives twelve numbers of light for a prop without a patch: for each colour the mean and which way it leans. `open` says how much of the sky it sees. */
  constructor(private map: GameMap, private mesh: Patches, private light: THREE.Texture | null, private probe: (p: Prop, info?: PropInfo) => ArrayLike<number>, private open: (p: Prop) => number) {}

  /** The shapes of everything that stands in a place. */
  static fetch(map: GameMap) { return Promise.all([...new Set(map.props.map(p => p.name))].map(shape)) }
  /** One of everything that the props of a place are painted with. */
  static async *samples(map: GameMap, mesh: Patches, light: THREE.Texture, lies: typeof cover.of) {
    const known = new Set<string>(), heap = new Heap(), dot = new THREE.BufferGeometry()
    for (const k of ['position', 'normal']) dot.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3))
    try {
      heap.add(dot); await heap.close()
      for (const [i, { name, tint }] of map.props.entries()) {
        const mapped = mesh.props.has(i), key = `${name}${mapped}${tint !== undefined}`; if (known.has(key)) continue
        known.add(key); const { near, far } = await shape(name), info = PROPS[name]
        for (const p of [...near, ...far]) {
          const m = outside(lies, () => skin(p, mapped || 'own', mapped ? light : null, info, true, tint !== undefined)); if (known.has(m.uuid)) continue
          known.add(m.uuid); const o = new Pack(heap, m); o.customDepthMaterial = swayDepth(info?.wind, p.look.alpha ? m.map : null); yield o
        }
      }
    } finally { dot.dispose(); heap.geo.dispose() }
  }
  /** In pieces, so that the page goes on meanwhile. */
  async load(off: AbortSignal, lies: typeof cover.of) {
    const kinds = new Map<string, number[]>(), here = new Set(this.map.props.map(p => p.name))
    // The last place's shapes and pictures go. Its materials are only forgotten: their programs stay compiled for the next one like them.
    skins.clear()
    for (const [k, p] of shapes) if (!here.has(k) && !pinned.has(k)) {
      shapes.delete(k)
      void p.then(s => { for (const x of [...s.near, ...s.far]) x.geo.dispose() }, () => {})
    }
    // The shadow of a tree or a buoy moves only where somebody can stand in it. Of those beyond the walls it is drawn once.
    const [x0, z0, x1, z1] = this.map.bounds, near = (p: Prop) => p.at[0] > x0 && p.at[0] < x1 && p.at[2] > z0 && p.at[2] < z1, live = (p: Prop) => p.move?.kind === 'sail' || p.move?.kind === 'slide' || (p.move || PROPS[p.name]?.wind === 'tree') && near(p)
    this.map.props.forEach((p, i) => {
      const k = `${p.name}|${this.light && this.mesh.props.has(i) ? 'map' : ''}|${p.move ? 'moves' : ''}|${live(p) ? 'live' : ''}`
      kinds.set(k, [...(kinds.get(k) ?? []), i])
    })
    const all = await Promise.all([...kinds].map(async ([key, which]) => { const [name, mapped, moves, live] = key.split('|'); return { name, mapped, moves: !!moves, live: !!live, which, src: await shape(name) } }))
    // What moves comes first, so its places go to the card in one piece.
    all.sort((a, b) => +b.moves - +a.moves)
    const many = this.map.props.length; let first = 0, listed = 0, told = 0
    this.round = new Float32Array(many * NUMBERS); this.lod = new Uint8Array(many)
    const packs = new Map<string, Pack>(), run = (size: number): Run => ({ from: (listed += size) - size, size, fine: size, simple: 0 })
    for (const { name, mapped, moves, live, which, src } of all) {
      await breath(); off.throwIfAborted()
      const info = PROPS[name], list = which.map(i => this.map.props[i]), wide = info ? Math.max(...info.max.map((v, i) => v - info.min[i])) : 1, seen = run(which.length)
      const kind: Kind = { list, info, first, seen, cast: live ? run(which.length) : seen, simple: src.far.length > 0, moves, live }, near = info?.near ?? 9 + wide * 7
      list.forEach((p, i) => this.round.set([...p.at, near * p.size, info?.gone ?? Infinity], (first + i) * NUMBERS + 4))
      this.kinds.push(kind); first += which.length; if (moves) this.moving = first
      const light = mapped ? this.light : null, tinted = list.some(p => p.tint !== undefined)
      for (const [parts, simple] of [[src.near, false], [src.far, true]] as const) for (const p of parts) {
        const m = outside(lies, () => skin(p, light ? true : 'own', light, info, true, tinted)), draw = { shape: this.heap.add(p.geo), seen, cast: kind.cast, simple }, key = `${m.uuid}${live}`
        let pack = packs.get(key)
        if (!pack) {
          packs.set(key, (pack = new Pack(this.heap, m))); pack.customDepthMaterial = swayDepth(info?.wind, p.look.alpha ? m.map : null)
          if (!live) this.still.push(pack); else if (moves && !told++) pack.onBeforeShadow = () => this.tell()
          const to = m.transparent ? this.group : this.shelf; to.add(pack); if (light) this.trash.push(m)
        }
        pack.draws.push(draw)
        // What is big enough to hide something is there before anything is painted.
        const [, broad, long] = p.geo.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b)
        if (!light || long < BIG || broad < BIG / 2 || moves || info?.wind || p.look.alpha) continue
        let ahead = packs.get('ahead'); if (!ahead) { packs.set('ahead', (ahead = new Pack(this.heap, AHEAD))); ahead.renderOrder = -1000; ahead.castShadow = ahead.receiveShadow = false; ahead.name = 'ahead'; this.group.add(ahead) }
        ahead.draws.push(draw)
      }
    }
    this.group.add(this.shelf); this.packs = [...packs.values()]; await this.heap.close(); this.copies = new Copies(many, listed); this.trash.push(this.heap.geo, this.copies)
    for (const [n, { which, src, mapped }] of all.entries()) { which.forEach((i, k) => this.write(this.kinds[n], this.kinds[n].first + k, i, src, !!mapped)); await breath() }
    off.throwIfAborted()
  }
  /** Writes down where a copy stands and how it is lit. */
  private write(k: Kind, at: number, i: number, src: Shape, mapped: boolean) {
    const p = this.map.props[i], { copies } = this, m = this.place(p), box = new THREE.Box3(), ball = new THREE.Sphere(), [r, g, b] = linear(p.tint ?? 0xffffff)
    copies.place(at, m); copies.put(at, 3, [r, g, b, mapped ? 0 : this.open(p)])
    if (mapped) { const w = this.mesh.props.get(i)!; copies.put(at, 4, [(w.x + 0.5) / LIGHT_WIDTH, (w.y + 0.5) / this.mesh.height, (w.w - 1) / LIGHT_WIDTH, (w.h - 1) / this.mesh.height]) }
    else copies.put(at, 5, this.probe(p, k.info))
    for (const s of [...src.near, ...src.far]) box.union(s.geo.boundingBox!)
    box.getBoundingSphere(ball); if (p.move) this.balls[at] = ball.clone(); const long = ball.center.length(), size = p.size * Math.max(1, ...(p.stretch ?? [])); ball.applyMatrix4(m)
    // Room for what the wind and its own way do to it.
    const more = p.move ? long * size + (p.move.kind === 'swing' || p.move.kind === 'spin' ? 0 : p.move.far) : k.info?.wind === 'tree' ? 0.6 : k.info?.wind ? 0.3 : 0
    this.round.set([ball.center.x, ball.center.y, ball.center.z, ball.radius + more], at * NUMBERS)
  }

  /** Lent until the next call. */
  private place(p: Prop, off?: THREE.Vector3, turn = 0, lean = 0) {
    const o = this.o
    o.position.set(...p.at)
    if (off) o.position.add(off)
    o.rotation.set((p.tilt?.[0] ?? 0) + lean, p.yaw, (p.tilt?.[1] ?? 0) + lean * 0.4, 'YXZ'); if (turn) o.rotateY(turn)
    o.scale.setScalar(p.size)
    if (p.stretch) { o.scale.x *= p.stretch[0]; o.scale.y *= p.stretch[1]; o.scale.z *= p.stretch[2] }
    o.updateMatrix()
    return o.matrix
  }
  private moved(p: Prop, m: Move, time: number) {
    const t = time / m.every + (m.from ?? 0), wave = Math.sin(t * Math.PI * 2), off = this.off.set(0, 0, 0)
    if (m.kind === 'bob') { off.y = wave * m.far; return this.place(p, off, Math.sin(t * 2.3) * 0.04, Math.sin(t * Math.PI * 2 + 1.3) * 0.035) }
    if (m.kind === 'swing') return this.place(p, undefined, 0, wave * m.far)
    if (m.kind === 'spin') return this.place(p, undefined, t * Math.PI * 2)
    return this.place(p, off.fromArray(m.along ?? RIGHT).normalize().multiplyScalar(m.kind === 'sail' ? (t % 1) * m.far : (0.5 - Math.cos(t * Math.PI * 2) / 2) * m.far))
  }

  /** What moves has thrown its shadow. */
  private tell() { for (const k of this.kinds) if (k.moves && k.live) for (let i = 0; i < k.list.length; i++) threw(this.balls[k.first + i], this.copies.where(k.first + i, this.o.matrix)) }
  /** Where trees sway, and their shadows with them. */
  get swaying() { return this.kinds.filter(k => k.live && !k.moves).flatMap(k => k.list.map((_, i) => { const o = (k.first + i) * NUMBERS, r = this.round; return new THREE.Sphere(new THREE.Vector3(r[o], r[o + 1], r[o + 2]), r[o + 3]) })) }
  /** Everything at once, and as if it were close by: for the shadows that are drawn only once. The next picture sees to itself. */
  whole() {
    const { list } = this.copies
    for (const k of this.kinds) for (const r of [k.seen, k.cast]) { for (let i = 0; i < r.size; i++) list[r.from + i] = k.first + i; r.fine = r.size; r.simple = 0 }
    this.copies.listed(); for (const p of this.packs) p.look(true)
  }
  /** Once a frame: moves what moves, and lists what the eye can see. */
  update(time: number) {
    const { copies, round, lod, moving } = this, { list } = copies, tiny = SPECK / eye.zoom
    for (const k of this.kinds) if (k.moves) for (let i = 0; i < k.list.length; i++) copies.place(k.first + i, this.moved(k.list[i], k.list[i].move!, time))
    copies.moved(moving)
    for (const { first, seen, cast, simple, live } of this.kinds) {
      let a = 0, b = 0, c = 0, d = 0; const top = seen.from + seen.size - 1, end = cast.from + cast.size - 1
      for (let n = first; n < first + seen.size; n++) {
        const o = n * NUMBERS, was = lod[n], x = round[o + 4] - eye.x, y = round[o + 5] - eye.y, z = round[o + 6] - eye.z, far = Math.sqrt(x * x + y * y + z * z)
        // Coming back takes a step more than going, or whoever walks up and down one line would see it change all the time.
        const is = (lod[n] = far > round[o + 8] * (was === 2 ? 0.96 : 1) ? 2 : simple && far > round[o + 7] * (was === 1 ? 0.94 : 1) ? 1 : 0)
        if (is === 2) continue
        if (live) { if (is) list[end - d++] = n; else list[cast.from + c++] = n }
        if (round[o + 3] < far * tiny || !sees(round[o], round[o + 1], round[o + 2], round[o + 3])) continue
        if (is) list[top - b++] = n; else list[seen.from + a++] = n
      }
      seen.fine = a; seen.simple = b; if (live) { cast.fine = c; cast.simple = d }
    }
    copies.listed(); for (const p of this.packs) p.look()
  }
  dispose() { for (const t of this.trash) t.dispose() }
}
const AHEAD = packed(veil.clone())
