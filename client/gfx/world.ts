/** Builds a map for the eye: surfaces, props, sky, sun, water, signs. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { probeGrid } from '../../shared/mesh.ts'
import { ask } from '../helper.ts'
import { setAir } from './air.ts'
import { cloths } from './cloth.ts'
import { decals } from './decals.ts'
import { filmOf } from './film.ts'
import { lamps } from './lamps.ts'
import { life } from './life.ts'
import { readLight } from './light.ts'
import { newRound, shared, surface, sweep, texture } from './materials.ts'
import { plants } from './plants.ts'
import { Props } from './props.ts'
import { ropes } from './ropes.ts'
import { press } from './squeeze.ts'
import { Sun } from './sun.ts'
import { wallsAhead } from './thrift.ts'
import { loadSky, type Sky } from './sky.ts'
import { ground } from './terrain.ts'
import { Halos } from './halos.ts'
import { cover, wetUniforms } from './roof.ts'
import { water } from './water.ts'
import { Falls } from './weather.ts'
export { model } from './props.ts'

export type World = {
  map: GameMap; film: THREE.Data3DTexture; group: THREE.Group; sun: THREE.DirectionalLight; sky: Sky; falls: Falls; halos: Halos
  /** Walls, ground, props and plants: only the first drawing of a frame has to look through them. */
  fixed: THREE.Group
  /** Something broke the surface of the water: 1 is somebody falling in, 0.2 a bullet. */
  splash(at: { x: number; z: number }, power: number): void
  /** Once a frame, before drawing: wind, water, everything that moves on its own. */
  update(dt: number, time: number, camera: THREE.Camera): void
  dispose(): void
}

/** `of` is the name of a place, or a map that has none. */
export async function loadWorld(of: string | GameMap, renderer: THREE.WebGLRenderer, scene: THREE.Scene, shadowSize: number, step: (n: number, what: string) => void): Promise<World> {
  const group = new THREE.Group(), fixed = new THREE.Group(), trash: { dispose(): void }[] = []
  step(0.05, 'Loading light')
  // The letters on walls and floors are painted once: their type has to be there first.
  const { map, mesh } = typeof of === 'string' ? await ask('place', of) : { map: of, mesh: await ask('mesh', of) }
  const [baked, film] = await Promise.all([readLight(map, mesh), filmOf(map), document.fonts.load('800 40px "Barlow Condensed"').catch(() => [])])
  const { light } = baked
  shared.lean.value = baked.lean
  if (light) trash.push(light, baked.lean!)
  baked.probes.forEach((t, c) => { shared.probes[c].value?.dispose(); shared.probes[c].value = t })
  const [nx, ny, nz] = baked.count
  const grid = probeGrid(map)
  shared.origin.value.set(...grid.o); shared.step.value.set(...grid.step); shared.count.value.set(nx, ny, nz)
  shared.sun.value.set(...map.sun).normalize()
  shared.glow.value.setRGB(map.sunColor[0] / 6, map.sunColor[1] / 6, map.sunColor[2] / 6)

  step(0.25, 'Building the map'); newRound()
  cover.of = map.weather === 'rain' ? 'wet' : map.weather === 'snow' ? 'snowy' : ''; wetUniforms.uPools.value = texture('/tex/clouds.webp')
  await new Promise(r => setTimeout(r))
  const still: THREE.Object3D[] = []
  for (const [name, g] of mesh.groups) {
    const geo = new THREE.BufferGeometry()
    for (const [as, list, size] of [['position', g.pos, 3], ['normal', g.nor, 3], ['uv', g.uv, 2], ['uv1', g.uv2, 2], ['color', g.col, 3], ['aFace', g.face, 4]] as const) geo.setAttribute(as, new THREE.BufferAttribute(list, size))
    geo.setIndex(new THREE.BufferAttribute(g.idx, 1))
    const m = new THREE.Mesh(geo, surface(name, light))
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    fixed.add(m); still.push(m)
    trash.push(geo, m.material as THREE.Material)
  }
  const ahead = wallsAhead([...mesh.groups.values()]); fixed.add(ahead); group.add(fixed); trash.push(ahead.geometry)
  if (map.ground) { const g = await ground(map, map.ground, mesh, light, renderer); fixed.add(g.group); still.push(...g.group.children); trash.push(g) }

  step(0.5, 'Placing props')
  const props = new Props(map, mesh, light, baked.own, baked.open)
  await props.load(); sweep()
  fixed.add(props.group); still.push(...props.still); trash.push(props)
  const grass = plants(map, mesh, light)
  fixed.add(grass.group); trash.push(grass)
  const cloth = cloths(map)
  if (cloth) { group.add(cloth.mesh); trash.push(cloth) }
  const lights = lamps(map)
  group.add(lights.group); trash.push(lights)
  if (map.zips?.length) { const r = ropes(map.zips); group.add(r.mesh); still.push(r.mesh); trash.push(r) }
  const flat = decals(map, mesh, light)
  group.add(flat.group); trash.push(flat)

  step(0.7, 'Lighting the sky')
  const sky = await loadSky(map, renderer)
  setAir(map, sky.low)
  scene.environment = sky.env
  scene.environmentIntensity = map.skyPower
  // Only switches haze on. What it looks like is in air.ts.
  scene.fog = new THREE.Fog(0, 1, map.hazeFar)
  group.add(sky.dome); trash.push(sky)

  const shade = new Sun(map, shadowSize, renderer), { sun } = shade
  group.add(sun, sun.target)
  const sea = map.water !== undefined ? water(map) : null
  if (sea) { sea.sky(sky.low[1].clone().multiplyScalar(Math.PI * 0.8)); group.add(sea.mesh); trash.push(sea) }
  cover.of = ''
  const alive = life(map)
  group.add(alive.group); trash.push(alive)
  scene.add(group)
  // Shadows and roofs are looked at once, and leaves need their pictures for that.
  step(0.8, 'Loading pictures')
  await press.settled()
  step(0.88, 'Compiling shaders')
  scene.updateMatrixWorld(true)
  props.whole(true); shade.settle(scene, still)
  const falls = new Falls(map, sun, still, scene, renderer, texture('/tex/clouds.webp'))
  const halos = new Halos(map)
  group.add(falls.group, halos.mesh); trash.push(falls, halos)
  return {
    map, film, group, fixed, sun, sky, falls, halos,
    splash(at, power) { sea?.splash(at.x, at.z, power, shared.time.value) },
    update(_dt, time, camera) { sky.update(time); props.update(time, camera); grass.update(camera); sea?.update(camera as THREE.PerspectiveCamera, time) },
    dispose() { scene.remove(group); shade.dispose(); film.dispose(); for (const t of trash) t.dispose() },
  }
}
