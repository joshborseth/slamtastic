/** The things that stand in a map: loads their shapes, draws every kind in one go, and puts simpler shapes far away. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GameMap, Move, Prop } from '../../shared/map.ts'
import { LIGHT_WIDTH, linear, MATERIALS, type Patches } from '../../shared/mesh.ts'
import { PROPS, type PropInfo } from '../../shared/props.ts'
import { grained, lit, surface, texture, type From } from './materials.ts'
import { propsAhead } from './thrift.ts'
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
  if (!p) shapes.set(name, (p = again(() => gltf.loadAsync(`/props/${name}.glb`)).then(g => {
    const out: Shape = { near: [], far: [] }
    g.scene.updateWorldMatrix(true, true)
    g.scene.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material, geo = m.geometry, flat = new Float32Array(geo.attributes.position.count * 3), v = new THREE.Vector3()
      for (let i = 0; i < flat.length / 3; i++) v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(flat, i * 3)
      geo.setAttribute('position', new THREE.BufferAttribute(flat, 3))
      if (geo.attributes._paint) { geo.setAttribute('color', geo.attributes._paint); geo.deleteAttribute('_paint') }
      geo.computeBoundingSphere(); geo.computeBoundingBox()
      let top: THREE.Object3D = m
      while (top.parent && top.parent !== g.scene) top = top.parent
      out[top.name.startsWith('far') ? 'far' : 'near'].push({ geo, name: mat.name, look: { color: [1, 1, 1], metal: 0, rough: 0.8, ...(mat.userData as Partial<Look>) } })
    })
    return out
  }).catch(e => { shapes.delete(name); throw e })))
  return p
}

const skins = new Map<string, THREE.MeshStandardMaterial>()
/** Props of one set share their pictures, and with them their material: one that stays spares the card's driver a hundred new numbers for every draw. But one for tinted things and one for others, or Three.js looks for its program again each time. */
function skin(p: Part, from: From, light: THREE.Texture | null, { wind, grain }: Partial<PropInfo> = {}, keep = false, tinted = false) {
  const own = /^(?:@|tex:)(\w+)$/.exec(p.name)?.[1], painted = !!p.geo.attributes.color
  const shape = `${from}${light?.uuid}${tinted}${p.geo.attributes.color?.itemSize}${Object.keys(p.geo.attributes).sort()}`
  if (own && MATERIALS[own]) { const key = `${own}|${shape}`, m = skins.get(key) ?? surface(own, light, from, true); skins.set(key, m); return m }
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
  skins.set(key, m)
  return m
}

/** One of a prop, to hold or to move about. */
export async function model(name: string) {
  const s = await shape(name), g = new THREE.Group()
  for (const p of s.near) { const m = new THREE.Mesh(p.geo, skin(p, false, null, {}, true)); m.castShadow = m.receiveShadow = true; g.add(m) }
  return g
}

/** Numbers that go with each copy: its place, its colour, its light. */
type Column = { name: string; size: number; all: Float32Array; near: THREE.InstancedBufferAttribute; far?: THREE.InstancedBufferAttribute }
/** `lod` says which shape each copy wears, `at` who stands in each of the two lists, `slot` where in it. */
type Kind = { list: Prop[]; info?: PropInfo; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; cols: Column[]; from: number; gone: number; moves: boolean; lod: Uint8Array; at: [number[], number[]]; slot: Uint16Array }

/** From how many metres on a prop hides what is behind it. */
const BIG = 3, RIGHT = [1, 0, 0]

export class Props {
  readonly group = new THREE.Group()
  /** Meshes whose shadows never change. */
  readonly still: THREE.Mesh[] = []
  private kinds: Kind[] = []
  private eye = new THREE.Vector3(1e9, 0, 0)
  private trash: { dispose(): void }[] = []
  private o = new THREE.Object3D(); private off = new THREE.Vector3()

  /** `probe` gives twelve numbers of light for a prop without a patch: for each colour the mean and which way it leans. `open` says how much of the sky it sees. */
  constructor(private map: GameMap, private mesh: Patches, private light: THREE.Texture | null, private probe: (index: number, p: Prop, info?: PropInfo) => ArrayLike<number>, private open: (index: number) => number) {}

  async load() {
    const kinds = new Map<string, number[]>(), here = new Set(this.map.props.map(p => p.name))
    // The last place's shapes and pictures go. Its materials are only forgotten: their programs stay compiled for the next one like them.
    skins.clear(); for (const k of shapes.keys()) if (!here.has(k)) shapes.delete(k)
    this.map.props.forEach((p, i) => {
      const k = `${p.name}|${this.light && this.mesh.props.has(i) ? 'map' : ''}|${p.move ? 'moves' : ''}`
      kinds.set(k, [...(kinds.get(k) ?? []), i])
    })
    await Promise.all([...kinds].map(async ([key, which]) => {
      const [name, mapped, moves] = key.split('|'), src = await shape(name), info = PROPS[name], n = which.length, list = which.map(i => this.map.props[i])
      const light = mapped ? this.light : null, cols: Column[] = []
      const col = (name: string, size: number, fill: (i: number, k: number) => ArrayLike<number>) => {
        const all = new Float32Array(n * size)
        which.forEach((i, k) => all.set(fill(i, k), k * size))
        cols.push({ name, size, all, near: new THREE.InstancedBufferAttribute(all.slice(), size), far: src.far.length || info?.gone ? new THREE.InstancedBufferAttribute(new Float32Array(n * size), size) : undefined })
      }
      col('matrix', 16, i => this.place(this.map.props[i]).toArray())
      if (list.some(p => p.tint !== undefined)) col('tint', 3, i => linear(this.map.props[i].tint ?? 0xffffff))
      if (light) col('aPatch', 4, i => { const p = this.mesh.props.get(i)!; return [(p.x + 0.5) / LIGHT_WIDTH, (p.y + 0.5) / this.mesh.height, (p.w - 1) / LIGHT_WIDTH, (p.h - 1) / this.mesh.height] })
      else { col('aSky', 1, i => [this.open(i)]); const sh = which.map(i => this.probe(i, this.map.props[i], info)); for (let c = 0; c < 3; c++) col(`aLit${c}`, 4, (_, k) => Array.prototype.slice.call(sh[k], c * 4, c * 4 + 4)) }
      const make = (parts: Part[], far: boolean) => parts.flatMap(p => {
        const geo = new THREE.BufferGeometry()
        for (const [k, a] of Object.entries(p.geo.attributes)) geo.setAttribute(k, a)
        geo.setIndex(p.geo.index); geo.boundingBox = p.geo.boundingBox; geo.boundingSphere = p.geo.boundingSphere
        const m = new THREE.InstancedMesh(geo, skin(p, light ? true : 'own', light, info, false, cols.some(c => c.name === 'tint')), 0)
        for (const c of cols) { const a = (far ? c.far : c.near)!; if (c.name === 'matrix') m.instanceMatrix = a; else if (c.name === 'tint') m.instanceColor = a; else geo.setAttribute(c.name, a) }
        m.name = name; m.matrixAutoUpdate = false; m.count = far ? 0 : n; m.castShadow = m.receiveShadow = true
        m.boundingSphere = this.around(list, p.geo)
        if (moves) m.boundingSphere.radius += Math.max(...list.map(p => (p.move!.kind === 'swing' || p.move!.kind === 'spin' ? 0 : p.move!.far)))
        m.customDepthMaterial = swayDepth(info?.wind, p.look.alpha ? (m.material as THREE.MeshStandardMaterial).map : null)
        // Crowns move in the wind, and their shadows with them.
        if (!moves && info?.wind !== 'tree') this.still.push(m)
        this.group.add(m); this.trash.push(m, geo)
        if (light) this.trash.push(m.material as THREE.Material)
        // What is big enough to hide something is there before anything is painted.
        const [, broad, long] = p.geo.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b)
        if (!light || long < BIG || broad < BIG / 2 || moves || info?.wind || p.look.alpha) return m
        const a = propsAhead(geo); a.instanceMatrix = m.instanceMatrix; a.count = m.count; a.boundingSphere = m.boundingSphere; a.matrixAutoUpdate = false
        this.group.add(a); this.trash.push(a)
        return [m, a]
      })
      const wide = info ? Math.max(...info.max.map((v, i) => v - info.min[i])) : 1
      this.kinds.push({ list, info, near: make(src.near, false), far: src.far.length ? make(src.far, true) : [], cols, from: info?.near ?? 9 + wide * 7, gone: info?.gone ?? Infinity, moves: !!moves, lod: new Uint8Array(n), at: [list.map((_, i) => i), []], slot: Uint16Array.from(list, (_, i) => i) })
    }))
  }

  private around(list: Prop[], geo: THREE.BufferGeometry) {
    const box = new THREE.Box3(), one = new THREE.Box3()
    for (const p of list) box.union(one.copy(geo.boundingBox!).applyMatrix4(this.place(p)))
    return box.getBoundingSphere(new THREE.Sphere())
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

  /** Everything close by at once: for the shadows that are drawn only once. */
  whole(on: boolean) {
    if (on) for (const k of this.kinds) this.share(k, () => 0)
    this.eye.x = 1e9
  }
  /** Tells each copy which shape it wears: 0 the fine one, 1 the simple one, 2 none. Whoever changes takes the last place there, and the last of those left behind fills the gap, so only what changed is sent to the card. */
  private share(k: Kind, far: (p: Prop, now: number) => number) {
    let news = false
    for (let i = 0; i < k.list.length; i++) {
      const was = k.lod[i], f = far(k.list[i], was)
      if (f === was) continue
      news = true
      if (was < 2) { const from = k.at[was], hole = k.slot[i], last = from.pop()!; if (last !== i) { from[hole] = last; k.slot[last] = hole; this.write(k, last, was, hole) } }
      if (f < 2) { k.slot[i] = k.at[f].push(i) - 1; this.write(k, i, f, k.slot[i]) }
      k.lod[i] = f
    }
    if (!news) return
    for (const m of k.near) { m.count = k.at[0].length; m.visible = m.count > 0 }
    for (const m of k.far) { m.count = k.at[1].length; m.visible = m.count > 0 }
  }
  /** Copies the numbers of prop `i` into its place in one of the two lists. */
  private write(k: Kind, i: number, far: number, slot: number) {
    for (const c of k.cols) {
      const to = far && c.far ? c.far : c.near, out = to.array as Float32Array, n = c.size
      for (let j = 0, x = i * n, y = slot * n; j < n; j++) out[y + j] = c.all[x + j]
      to.addUpdateRange(slot * n, n); to.needsUpdate = true
    }
  }
  update(time: number, camera: THREE.Camera) {
    for (const k of this.kinds) if (k.moves) {
      const c = k.cols[0], out = c.near.array as Float32Array
      for (let i = 0; i < k.list.length; i++) { const p = k.list[i], e = this.moved(p, p.move!, time).elements, y = k.slot[i] * 16; for (let j = 0; j < 16; j++) out[y + j] = e[j] }
      c.near.needsUpdate = true
    }
    if (camera.position.distanceToSquared(this.eye) < 0.6) return
    this.eye.copy(camera.position)
    const e = this.eye
    for (const k of this.kinds) if (!k.moves && (k.far.length || k.gone < Infinity)) this.share(k, (p, now) => {
      const d = Math.hypot(p.at[0] - e.x, p.at[1] - e.y, p.at[2] - e.z), from = k.from * p.size
      // Coming back takes a step more than going, or walking up and down one line would send the same things again and again.
      return d > k.gone * (now === 2 ? 0.96 : 1) ? 2 : k.far.length && d > from * (now === 1 ? 0.94 : 1) ? 1 : 0
    })
  }
  dispose() { for (const t of this.trash) t.dispose() }
}
