/** A page to look at places while working on them: /place.html?map=cove. `at(x, y, z, tx, ty, tz)` moves the eye, `cost()` measures.
 *  &as={"weather":"rain","sky":"storm"} tries the map with other fields. */
import * as THREE from 'three'
import { lit, shared } from '../../client/gfx/materials.ts'
import { View, type Quality } from '../../client/gfx/view.ts'
import { loadWorld } from '../../client/gfx/world.ts'
import type { GameMap } from '../../shared/map.ts'
import { PLACES } from '../../shared/maps/index.ts'
import { counting, countReads } from './count.ts'
import { cove, coveNight } from './cove.ts'
import { popping } from './pop.ts'
import { shelf, shelfMap } from './shelf.ts'

const q = new URLSearchParams(location.search), places: Record<string, GameMap> = { ...PLACES, cove, cove_night: coveNight, shelf: shelfMap }, map: GameMap = { ...places[q.get('map') ?? 'cove'], ...JSON.parse(q.get('as') ?? '{}') }, w = window as unknown as Record<string, unknown>
if (q.has('count')) countReads()
// The same dice every time, to compare two pictures.
if (q.has('dice')) { let dice = 1; Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647 }
const view = new View(document.getElementById('view') as HTMLCanvasElement)
view.setQuality((q.get('quality') ?? 'balanced') as Quality); view.pace.on = false; view.handsOn = false; view.look.exposure = map.exposure; view.setFov(90)
const world = await loadWorld(map, view, new AbortController().signal)
view.world(world)
await view.warm()
let start = performance.now(), held: number | null = null, n = 0, fly: ((t: number) => number[]) | null = null
const at = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { view.camera.position.set(x, y, z); view.camera.lookAt(tx, ty, tz); view.camera.updateMatrixWorld(true) }
at(0, 2, 10, 0, 1.5, 0)
// Only one clock can run on the card at a time, and here it is ours.
view.pace.begin = () => {}
const gl = view.renderer.getContext() as WebGL2RenderingContext, clock = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number } | null, asked: [WebGLQuery, number][] = [], gpu: number[] = [], cpu: number[] = []
let turn = 0
/** How long the graphics card and the page work on a frame (the middle of many), and what was drawn. */
const cost = async () => {
  gpu.length = cpu.length = 0; turn++
  await new Promise(r => setTimeout(r, 900))
  // The card answers late. Wait until it has told of enough of these frames.
  while (clock && gpu.length < 60) await new Promise(r => setTimeout(r, 50))
  const i = view.renderer.info, mid = (l: number[]) => +(l.sort((a, b) => a - b)[l.length >> 1] ?? 0).toFixed(2)
  return { gpu: mid(gpu), cpu: mid(cpu), frames: cpu.length, calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, shapes: i.memory.geometries, programs: i.programs?.length }
}
if (q.has('pop')) { w.pop = await popping(view, map); w.stop = true }
Object.assign(w, { THREE, lit, view, world, shared, map, shelf, at, cost, ...counting(view, map), hold: (t: number | null) => { held = t }, fly: (f: typeof fly) => { fly = f; start = performance.now() } })
const loop = () => {
  // Every window has a stop() of its own: only true holds the picture.
  if (w.stop === true) { w.ready = true; return void requestAnimationFrame(loop) }
  const time = held ?? (performance.now() - start) / 1000
  if (fly) at(...(fly(time) as [number, number, number, number, number, number]))
  shared.time.value = time
  const q = clock && gl.createQuery(), t = performance.now()
  if (q) gl.beginQuery(clock!.TIME_ELAPSED_EXT, q)
  view.draw(time)
  if (q) { gl.endQuery(clock!.TIME_ELAPSED_EXT); asked.push([q, turn]) }
  cpu.push(performance.now() - t)
  while (asked.length && gl.getQueryParameter(asked[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, of] = asked.shift()!; if (of === turn) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q) }
  if (++n === 3) w.ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
