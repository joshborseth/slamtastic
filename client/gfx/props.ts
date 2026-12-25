/** The things that stand in a map: loads their shapes, draws every kind in one go, and puts simpler shapes far away. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GameMap, Move, Prop } from '../../shared/map.ts'
import { LIGHT_WIDTH, linear, MATERIALS, type Patches } from '../../shared/mesh.ts'
import { PROPS, type PropInfo } from '../../shared/props.ts'
import { breath } from './breath.ts'
import { keep } from './free.ts'
import { grained, lit, surface, texture, type From } from './materials.ts'
import { Copies, Heap, Pack, packed, type Run } from './pack.ts'
import { outside, type cover } from './roof.ts'
import { veil } from './thrift.ts'
import { sway, swayDepth } from './wind.ts'
import { again } from '../file.ts'

/** What tools/props.py leaves of a material. */
type Look = { map?: string; nor?: string; arm?: string; ao?: string; glow?: string; color: number[]; metal: number; rough: number; light?: number[]; alpha?: boolean; double?: boolean }
type Part = { geo: THREE.BufferGeometry; name: string; look: Look }
type Shape = { near: Part[]; far: Part[] }

const gltf = new GLTFLoader()
const shapes = new Map<string, Promise<Shape>>()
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
      out[top.name.startsWith('far') ? 'far' : 'near'].push({ geo: keep(geo), name: mat.name, look: { color: [1, 1, 1], metal: 0, rough: 0.8, ...(mat.userData as Partial<Look>) } })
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
  if (own && MATERIALS[own]) { const key = `${own}|${shape}`; let m = skins.get(key); if (!m) { m = surface(own, light, from, true); skins.set(key, many ? packed(m, dyed) : m) } return m }
  const key = `${JSON.stringify(p.look)}${wind}${grain}|${shape}`, k = p.look
  let m = skins.get(key)
  if (m) return m
  const pic = (id?: string, color = false, slope = false) => id ? texture(`/props/t/${id}.webp`, color, true, { flip: false, slope, keep }) : null
  m = new THREE.MeshStandardMaterial({
    map: pic(k.map, true), normalMap: pic(k.nor, false, true), roughnessMap: pic(k.arm), metalnessMap: pic(k.arm), aoMap: k.ao && k.ao === k.arm ? pic(k.ao) : null, roughness: k.rough, metalness: k.metal,
    color: new THREE.Color(...(k.color as [number, number, number])), vertexColors: painted, side: k.double || k.alpha ? THREE.DoubleSide : THREE.FrontSide, lightMap: light,
  })
  if (k.light) { m.emissive.setRGB(...(k.light as [number, number, number])); m.emissiveMap = pic(k.glow, true) }
  if (k.alpha) { m.alphaTest = 0.4; m.alphaToCoverage = true }
  // Some plants have every leaf cut out as a shape. Theirs are leaves all the same.
  const leaf = !!k.alpha || (!!wind && /leaf|leaves/i.test(p.name)), [stone, size] = grain?.split(':') ?? [], coat = stone ? grained(stone, size === 'far') : undefined, bend = sway(wind, leaf, light ? [['vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;', 'vLightMapUv = aPatch.xy + LIGHTMAP_UV * aPatch.zw;']] : [])
  lit(m, from, { key: `prop${wind ?? ''}${leaf ? 'leaf' : ''}${light ? 'mapped' : ''}${coat?.key ?? ''}`, vertex: bend.vertex, fragment: [...bend.fragment, ...(coat?.fragment ?? [])], uniforms: { ...bend.uniforms, ...coat?.uniforms } })
  if (many) packed(m, dyed)
  skins.set(key, m)
  return m
}

/** One of a prop, to hold or to move about. */
export async function model(name: string) {
  const s = await shape(name), g = new THREE.Group()
  for (const p of s.near) { const m = new THREE.Mesh(p.geo, skin(p, false, null)); m.castShadow = m.receiveShadow = true; g.add(m) }
  return g
}

/** All copies of one prop: `first` is where they begin among all of them. `seen` and `cast` are their places in the list, for the eye and for the shadows of what moves. */
type Kind = { list: Prop[]; info?: PropInfo; first: number; seen: Run; cast: Run; simple: boolean; from: number; gone: number; moves: boolean; live: boolean }

/** From how many metres on a prop hides what is behind it. */
const BIG = 3, RIGHT = [1, 0, 0]
/** Smaller than this next to its distance and nobody can see it: a pixel and a half. */
const SPECK = 0.0012

export class Props {
  readonly group = new THREE.Group()
  /** Meshes whose shadows never change. */
  readonly still: THREE.Mesh[] = []
  private kinds: Kind[] = []; private copies!: Copies; private heap = new Heap()
  /** Middle and reach of every copy, and which shape it wears: 0 the fine one, 1 the simple one, 2 none. */
  private round = new Float32Array(0); private lod = new Uint8Array(0); private moving = 0
  private frustum = new THREE.Frustum(); private view = new THREE.Matrix4()
  private trash: { dispose(): void }[] = []
  private o = new THREE.Object3D(); private off = new THREE.Vector3()

  /** `probe` gives twelve numbers of light for a prop without a patch: for each colour the mean and which way it leans. `open` says how much of the sky it sees. */
  constructor(private map: GameMap, private mesh: Patches, private light: THREE.Texture | null, private probe: (index: number, p: Prop, info?: PropInfo) => ArrayLike<number>, private open: (index: number) => number) {}

  /** The shapes of everything that stands in a place. */
  static fetch(map: GameMap) { return Promise.all([...new Set(map.props.map(p => p.name))].map(shape)) }
  /** One of everything that the props of a place are painted with. */
  static async *samples(map: GameMap, mesh: Patches, light: THREE.Texture, lies: typeof cover.of) {
    const known = new Set<string>(), heap = new Heap(), dot = new THREE.BufferGeometry()
    for (const k of ['position', 'normal']) dot.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3))
    heap.add(dot); await heap.close()
    for (const [i, { name, tint }] of map.props.entries()) {
      const mapped = mesh.props.has(i), key = `${name}${mapped}${tint !== undefined}`; if (known.has(key)) continue
      known.add(key); const { near, far } = await shape(name), info = PROPS[name]
      for (const p of [...near, ...far]) {
        const m = outside(lies, () => skin(p, mapped || 'own', mapped ? light : null, info, true, tint !== undefined)); if (known.has(m.uuid)) continue
        known.add(m.uuid); const o = new Pack(heap, m); o.customDepthMaterial = swayDepth(info?.wind, p.look.alpha ? m.map : null); yield o
      }
    }
  }
  /** In pieces, so that the page goes on meanwhile. */
  async load(off: AbortSignal, lies: typeof cover.of) {
    const kinds = new Map<string, number[]>(), here = new Set(this.map.props.map(p => p.name))
    // The last place's shapes and pictures go. Its materials are only forgotten: their programs stay compiled for the next one like them.
    skins.clear(); for (const k of shapes.keys()) if (!here.has(k)) shapes.delete(k)
    this.map.props.forEach((p, i) => {
      const k = `${p.name}|${this.light && this.mesh.props.has(i) ? 'map' : ''}|${p.move ? 'moves' : ''}`
      kinds.set(k, [...(kinds.get(k) ?? []), i])
    })
    const all = await Promise.all([...kinds].map(async ([key, which]) => { const [name, mapped, moves] = key.split('|'); return { name, mapped, moves: !!moves, which, src: await shape(name) } }))
    // What moves comes first, so its places go to the card in one piece.
    all.sort((a, b) => +b.moves - +a.moves)
    const many = this.map.props.length; let first = 0, listed = 0
    this.round = new Float32Array(many * 4); this.lod = new Uint8Array(many)
    const packs = new Map<string, Pack>(), run = (size: number): Run => ({ from: (listed += size) - size, size, fine: size, simple: 0 })
    for (const { name, mapped, moves, which, src } of all) {
      await breath(); off.throwIfAborted()
      const info = PROPS[name], list = which.map(i => this.map.props[i]), wide = info ? Math.max(...info.max.map((v, i) => v - info.min[i])) : 1, live = moves || info?.wind === 'tree', seen = run(which.length)
      const kind: Kind = { list, info, first, seen, cast: live ? run(which.length) : seen, simple: src.far.length > 0, from: info?.near ?? 9 + wide * 7, gone: info?.gone ?? Infinity, moves, live }
      this.kinds.push(kind); first += which.length; if (moves) this.moving = first
      const light = mapped ? this.light : null, tinted = list.some(p => p.tint !== undefined)
      for (const [parts, simple] of [[src.near, false], [src.far, true]] as const) for (const p of parts) {
        const m = outside(lies, () => skin(p, light ? true : 'own', light, info, true, tinted)), draw = { shape: this.heap.add(p.geo), seen, cast: kind.cast, simple }, key = `${m.uuid}${live}`
        let pack = packs.get(key)
        if (!pack) {
          packs.set(key, (pack = new Pack(this.heap, m))); pack.customDepthMaterial = swayDepth(info?.wind, p.look.alpha ? m.map : null)
          // Crowns move in the wind, and their shadows with them.
          if (!live) this.still.push(pack)
          this.group.add(pack); if (light) this.trash.push(m)
        }
        pack.draws.push(draw)
        // What is big enough to hide something is there before anything is painted.
        const [, broad, long] = p.geo.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b)
        if (!light || long < BIG || broad < BIG / 2 || moves || info?.wind || p.look.alpha) continue
        let ahead = packs.get('ahead'); if (!ahead) { packs.set('ahead', (ahead = new Pack(this.heap, AHEAD))); ahead.renderOrder = -1000; ahead.castShadow = ahead.receiveShadow = false; ahead.name = 'ahead'; this.group.add(ahead) }
        ahead.draws.push(draw)
      }
    }
    await this.heap.close(); this.copies = new Copies(many, listed); this.trash.push(this.heap.geo, this.copies)
    for (const [n, { which, src, mapped }] of all.entries()) { which.forEach((i, k) => this.write(this.kinds[n], this.kinds[n].first + k, i, src, !!mapped)); await breath() }
    off.throwIfAborted()
  }
  /** Writes down where a copy stands and how it is lit. */
  private write(k: Kind, at: number, i: number, src: Shape, mapped: boolean) {
    const p = this.map.props[i], { copies } = this, m = this.place(p), box = new THREE.Box3(), ball = new THREE.Sphere(), [r, g, b] = linear(p.tint ?? 0xffffff)
    copies.place(at, m); copies.put(at, 3, [r, g, b, mapped ? 0 : this.open(i)])
    if (mapped) { const w = this.mesh.props.get(i)!; copies.put(at, 4, [(w.x + 0.5) / LIGHT_WIDTH, (w.y + 0.5) / this.mesh.height, (w.w - 1) / LIGHT_WIDTH, (w.h - 1) / this.mesh.height]) }
    else copies.put(at, 5, this.probe(i, p, k.info))
    for (const s of [...src.near, ...src.far]) box.union(s.geo.boundingBox!)
    box.getBoundingSphere(ball); const long = ball.center.length(), size = p.size * Math.max(1, ...(p.stretch ?? [])); ball.applyMatrix4(m)
    // Room for what the wind and its own way do to it.
    const more = p.move ? long * size + (p.move.kind === 'swing' || p.move.kind === 'spin' ? 0 : p.move.far) : k.info?.wind === 'tree' ? 0.6 : k.info?.wind ? 0.3 : 0
    this.round.set([ball.center.x, ball.center.y, ball.center.z, ball.radius + more], at * 4)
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

  /** Everything at once, and as if it were close by: for the shadows that are drawn only once. The next picture sees to itself. */
  whole() {
    const { list } = this.copies
    for (const k of this.kinds) for (const r of [k.seen, k.cast]) { for (let i = 0; i < r.size; i++) list[r.from + i] = k.first + i; r.fine = r.size; r.simple = 0 }
    this.copies.listed()
  }
  /** Once a frame: moves what moves, and lists what the eye can see. */
  update(time: number, camera: THREE.Camera) {
    const { copies, round, lod, moving, frustum: { planes } } = this, { list } = copies
    for (const k of this.kinds) if (k.moves) k.list.forEach((p, i) => copies.place(k.first + i, this.moved(p, p.move!, time)))
    copies.moved(moving)
    camera.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { x: ex, y: ey, z: ez } = camera.position, tiny = (SPECK * 1.3) / camera.projectionMatrix.elements[5]
    for (const { list: props, first, seen, cast, simple, from, gone, live } of this.kinds) {
      let a = 0, b = 0, c = 0, d = 0; const top = seen.from + seen.size - 1, end = cast.from + cast.size - 1
      for (let i = 0; i < props.length; i++) {
        const n = first + i, p = props[i], was = lod[n], far = Math.hypot(p.at[0] - ex, p.at[1] - ey, p.at[2] - ez)
        // Coming back takes a step more than going, or whoever walks up and down one line would see it change all the time.
        const is = (lod[n] = far > gone * (was === 2 ? 0.96 : 1) ? 2 : simple && far > from * p.size * (was === 1 ? 0.94 : 1) ? 1 : 0)
        if (is === 2) continue
        if (live) { if (is) list[end - d++] = n; else list[cast.from + c++] = n }
        const x = round[n * 4], y = round[n * 4 + 1], z = round[n * 4 + 2], r = round[n * 4 + 3]
        if (r < far * tiny) continue
        // The last side is the far end, behind the haze.
        let out = false; for (let q = 0; q < 5 && !out; q++) { const { normal: v, constant } = planes[q]; out = v.x * x + v.y * y + v.z * z + constant < -r }
        if (out) continue
        if (is) list[top - b++] = n; else list[seen.from + a++] = n
      }
      seen.fine = a; seen.simple = b; if (live) { cast.fine = c; cast.simple = d }
    }
    copies.listed()
  }
  dispose() { for (const t of this.trash) t.dispose() }
}
const AHEAD = packed(veil.clone())
