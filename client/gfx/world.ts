/** Builds a map for the eye: surfaces, props, sky, sun, water, signs. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { probeGrid } from '../../shared/mesh.ts'
import { ask } from '../helper.ts'
import { setAir } from './air.ts'
import { breath } from './breath.ts'
import { cloths, hang } from './cloth.ts'
import { decals } from './decals.ts'
import { filmOf } from './film.ts'
import { lamps } from './lamps.ts'
import { life } from './life.ts'
import { readLight } from './light.ts'
import { newRound, shared, surface, sweep, texture } from './materials.ts'
import { plants } from './plants.ts'
import { Props } from './props.ts'
import { press } from './squeeze.ts'
import { look } from './sight.ts'
import { Sun } from './sun.ts'
import { wallsAhead } from './thrift.ts'
import { loadSky, type Sky } from './sky.ts'
import { ground, soils } from './terrain.ts'
import { Halos } from './halos.ts'
import { outside, wetUniforms } from './roof.ts'
import { chart, water } from './water.ts'
import type { View } from './view.ts'
import { Falls } from './weather.ts'
export { model } from './props.ts'

export type World = {
  map: GameMap; film: THREE.Data3DTexture; group: THREE.Group; sun: THREE.DirectionalLight; shade: Sun; sky: Sky; falls: Falls; halos: Halos
  /** Walls, ground, props and plants: only the first drawing of a frame has to look through them. */
  fixed: THREE.Group
  /** Those of them that three.js need not draw: solid props, by what they are made of. */
  shelf: THREE.Group
  /** Something broke the surface of the water: 1 is somebody falling in, 0.2 a bullet. */
  splash(at: { x: number; z: number }, power: number): void
  /** Once a frame, before drawing: wind, water, everything that moves on its own. */
  update(dt: number, time: number, camera: THREE.Camera): void
  dispose(): void
}

/** The place asked for ahead, if any: its walls are being worked out before anybody goes there. */
let early: { id: string; got: ReturnType<typeof building> } | null = null
const building = (id: string) => ask('place', id)
export const placeAhead = (id: string) => { if (early?.id !== id) { const now = (early = { id, got: building(id) }); now.got.catch(() => { if (early === now) early = null }) } }

export type Plan = Awaited<ReturnType<typeof building>>
/** One of everything a place is painted with, for `view.learn`. Its pictures come along: they are on the card when somebody goes there. Without `of` it is the place asked for ahead. */
export async function* samples(of?: Plan): AsyncGenerator<THREE.Object3D> {
  if (!of && !early) return
  const { map, mesh } = of ?? await early!.got, lies = liesIn(map), light = new THREE.DataTexture(new Uint8Array(4), 1, 1), dot = new THREE.BufferGeometry(); light.channel = 1
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 3], ['aFace', 4]] as const) dot.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n))
  try {
    for (const name of mesh.groups.keys()) { const m = new THREE.Mesh(dot, outside(lies, () => surface(name, light))); m.castShadow = m.receiveShadow = true; yield m }
    yield* Props.samples(map, mesh, light, lies)
  } finally { light.dispose(); dot.dispose() }
}
const liesIn = (map: GameMap) => map.weather === 'rain' ? 'wet' : /snow|frost|blizzard/.test(map.weather ?? '') ? 'snowy' : ''

/** `of` is the name of a place, or a map that has none. `off` ends it at its next stop, and nothing of it stays. `step` hears how much of the work is done, 0 to 1. `lit` is told when the scene has its sky, its air and its sun: what the card builds from then on is what will be drawn here. */
export async function loadWorld(of: string | GameMap, view: View, off: AbortSignal, step: (n: number) => void = () => {}, lit: (p: Plan) => void = () => {}): Promise<World> {
  const group = new THREE.Group(), trash: Trash = [], dispose = () => { view.scene.remove(group); for (const t of trash) t.dispose() }
  try { return { ...(await raise(of, view, off, step, lit, group, trash)), group, dispose } } catch (e) { dispose(); throw e }
}
type Trash = { dispose(): void }[]
async function raise(of: string | GameMap, view: View, off: AbortSignal, step: (n: number) => void, lit: (p: Plan) => void, group: THREE.Group, trash: Trash) {
  const { renderer, scene } = view, fixed = new THREE.Group()
  /** Waits for something. */
  const live = async <T>(p: Promise<T>) => { const x = await p; off.throwIfAborted(); return x }
  /** Waits for files, but no longer than anybody wants them. */
  const gone = new Promise<never>((_, no) => off.addEventListener('abort', () => no(off.reason), { once: true })), here = <T>(p: Promise<T>) => live(Promise.race([p, gone]))
  gone.catch(() => {})
  /** Starts something that is needed later. It clears up after itself when nobody wants it any more. */
  const soon = <T extends { dispose(): void } | null>(p: Promise<T>) => { p.then(x => { if (off.aborted) x?.dispose(); else if (x) trash.push(x) }, () => {}); return p }
  // The letters on walls and floors are painted once: their type has to be there first.
  const type = document.fonts.load('800 40px "Barlow Condensed"').catch(() => [])
  const got = await here(typeof of !== 'string' ? ask('mesh', of).then(mesh => ({ map: of, mesh })) : early?.id === of ? early.got : building(of)), { map, mesh } = got
  early = null
  // Everything that has to be fetched is asked for now.
  const film = soon(filmOf(map)), sky = soon(loadSky(map, renderer)), soil = soon(map.ground ? soils(renderer, map.ground.layers) : Promise.resolve(null)), shapes = Props.fetch(map)
  shapes.catch(() => {})
  const read = readLight(map, mesh); read.catch(() => {})
  const hung = hang(map)
  // The sky is small and comes first: with it the card can begin to build programs while all the rest is still on its way.
  const above = await here(sky)
  setAir(map, above.low)
  scene.environment = above.env
  scene.environmentIntensity = map.skyPower
  // Only switches haze on. What it looks like is in air.ts.
  scene.fog = new THREE.Fog(0, 1, map.hazeFar)
  group.add(above.dome)
  const shade = new Sun(map, view.shadowSize, renderer), { sun } = shade
  group.add(sun, sun.target); trash.push(shade)
  scene.add(group); lit(got)
  const baked = await here(read); await type
  const { light } = baked
  shared.lean.value = baked.lean
  if (light) trash.push(light, baked.lean!)
  baked.probes.forEach((t, c) => { shared.probes[c].value?.dispose(); shared.probes[c].value = t })
  const [nx, ny, nz] = baked.count
  const grid = probeGrid(map)
  shared.origin.value.set(...grid.o); shared.step.value.set(...grid.step); shared.count.value.set(nx, ny, nz)
  shared.sun.value.set(...map.sun).normalize()
  shared.glow.value.setRGB(map.sunColor[0] / 6, map.sunColor[1] / 6, map.sunColor[2] / 6)

  step(0.1); newRound()
  const lies = liesIn(map), out = <T>(make: () => T) => outside(lies, make); wetUniforms.uPools.value = texture('/tex/clouds.webp')
  const still: THREE.Object3D[] = []
  for (const [name, g] of mesh.groups) {
    await live(breath())
    const geo = new THREE.BufferGeometry()
    for (const [as, list, size] of [['position', g.pos, 3], ['normal', g.nor, 3], ['uv', g.uv, 2], ['uv1', g.uv2, 2], ['color', g.col, 3], ['aFace', g.face, 4]] as const) geo.setAttribute(as, new THREE.BufferAttribute(list, size))
    geo.setIndex(new THREE.BufferAttribute(g.idx, 1))
    const m = new THREE.Mesh(geo, out(() => surface(name, light)))
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    fixed.add(m); still.push(m)
    trash.push(geo, m.material as THREE.Material)
  }
  await live(breath())
  const front = wallsAhead([...mesh.groups.values()]); fixed.add(front); group.add(fixed); trash.push(front.geometry)
  // First whatever needs nothing but the light, while the shapes and pictures of the props are still on their way.
  const depths = map.water !== undefined ? await live(chart(map)) : null, sea = depths && out(() => water(map, depths))
  if (sea) { sea.sky(above.low[1].clone().multiplyScalar(Math.PI * 0.8)); group.add(sea.mesh); trash.push(sea) }
  step(0.2); await live(breath())
  const grass = out(() => plants(map, mesh, light))
  if (grass) { fixed.add(grass.group); trash.push(grass) } await live(breath())
  const cloth = await here(cloths(hung, out))
  if (cloth) { group.add(cloth.mesh); trash.push(cloth) }
  await live(breath())
  const lights = out(() => lamps(map))
  group.add(lights.group); trash.push(lights)
  const flat = await decals(map, mesh, light, out)
  group.add(flat.group); trash.push(flat); await live(breath())
  const alive = life(map)
  group.add(alive.group); trash.push(alive)
  if (map.ground) { const own = (await here(soil))!, g = out(() => ground(map, map.ground!, mesh, light, own)); fixed.add(g.mesh); still.push(g.mesh); trash.push(g) }
  step(0.3)
  const first = await live(view.compile(group, off))

  const props = new Props(map, mesh, light, baked.own, baked.open)
  await here(shapes); step(0.35); await props.load(off, lies); sweep()
  fixed.add(props.group); still.push(...props.still); trash.push(props)
  step(0.5); scene.updateMatrixWorld(true)
  // The card compiles while the pictures come. Shadows and roofs are looked at once, and leaves need theirs for that.
  const [made] = await live(Promise.all([view.compile(props.group, off), press.settled(n => step(0.5 + n * 0.3))]))
  await live(view.compiled([...first, ...made], off)); step(0.85)
  props.whole(); await live(view.rehearse(group, off)); step(0.92); shade.settle(scene, still, [...props.swaying, ...(cloth?.reach ?? [])]); step(0.95); await live(breath())
  // Nothing of these ever moves again, so nobody has to ask each of their parts, every frame, where it is.
  for (const g of [fixed, lights.group, flat.group]) g.updateMatrixWorld = () => {}
  const falls = new Falls(map, sun, still, scene, renderer, texture('/tex/clouds.webp'))
  const halos = new Halos(map)
  group.add(falls.group, halos.mesh); trash.push(falls, halos)
  const colours = await live(film)
  step(1)
  return {
    map, film: colours, fixed, shelf: props.shelf, sun, shade, sky: above, falls, halos,
    splash(at: { x: number; z: number }, power: number) { sea?.splash(at.x, at.z, power, shared.time.value) },
    update(_dt: number, time: number, camera: THREE.Camera) { look(camera); above.update(time); props.update(time); grass?.update(); sea?.update(camera as THREE.PerspectiveCamera, time) },
  }
}
