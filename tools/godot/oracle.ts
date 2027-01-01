/** The referee: runs the original compiled rules (public/slam.wasm) and writes down what they answer, so that the rules in Godot can be held against them.
 *    bun tools/godot/oracle.ts world foundry        what rays meet and where bodies fit, into godot/tests/oracle/world_foundry.bin.gz
 *    bun tools/godot/oracle.ts world stormbreak     the same where there is ground and water; also writes that map next to it
 *  The tests that read these are in godot/tests/oracle/. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { rulesNow } from '../../server/bots/grounds.ts'
import { Core } from '../../shared/core.ts'
import * as L from '../../shared/layout.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { write } from './sim_map.ts'

const OUT = 'godot/tests/oracle'
/** Dice that always fall the same way. */
function dice(seed: number) { let at = seed * 7919 + 1; return () => (at = (at * 48271) % 2147483647) / 2147483647 }

/** Three lists of numbers after a line that says how many: the packed grid of the original, rays with what they met, and bodies with whether they fit. */
function world(id: string, many = 4000) {
  const map = wholeMap(id), core = Core.now(rulesNow()), w = core.world(map), hit = core.room(L.HitWords), rnd = dice(7), between = (a: number, b: number) => a + (b - a) * rnd()
  const [x0, z0, x1, z1] = map.bounds, top = map.ground ? Math.max(...map.ground.h) + 9 : 9, low = map.ground ? Math.min(...map.ground.h) : 0
  const rays: number[][] = [], bodies: number[][] = []
  const cast = (o: number[], d: number[], most: number, skip: number) => {
    const ray = [...o, ...d, most].map(Math.fround)
    core.call.slam_cast(w.at, w.count, ray[0], ray[1], ray[2], ray[3], ray[4], ray[5], ray[6], skip, hit.at, 1)
    rays.push([...ray, skip, ...hit.f.slice(0, 4), hit.u[L.Hit.brush], hit.u[L.Hit.hit]]); return hit.u[L.Hit.hit] ? hit.f[L.Hit.t] : most
  }
  const way = (flat: boolean) => { const yaw = between(0, Math.PI * 2), up = flat ? between(-0.25, 0.25) : between(-1, 1), c = Math.sqrt(1 - up * up); return [Math.cos(yaw) * c, up, Math.sin(yaw) * c] }
  const skips = [0, L.CLIP, L.THIN | L.CLIP, L.CLIP, L.SHOT]
  for (let n = 0; n < many; n++) {
    // From anywhere, also from outside and from within a wall, then from the eyes of somebody who stands there, and straight down and along an axis, where the numbers are at their worst.
    const k = n % 4, x = between(x0 - 6, x1 + 6), z = between(z0 - 6, z1 + 6), skip = skips[n % skips.length]
    if (k === 0) cast([x, between(low - 1, top), z], way(false), between(1, 120), skip)
    else {
      const from = between(low + 1, top), y = from - cast([x, from, z], [0, -1, 0], 60, L.CLIP)
      if (k === 1 || k === 2) cast([x, y + 1.66, z], way(true), 120, skip)
      else cast([x, y + between(0.1, 2), z], ([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const)[n % 5] as unknown as number[], 50, skip)
    }
  }
  for (let n = 0; n < many; n++) {
    const from = between(low + 0.5, top), x = Math.fround(between(x0 - 3, x1 + 3)), z = Math.fround(between(z0 - 3, z1 + 3)), h = Math.fround(n % 2 ? 1.8 : 1.12), down = (core.call.slam_cast(w.at, w.count, x, from, z, 0, -1, 0, 60, L.CLIP, hit.at, 1), hit.u[L.Hit.hit] ? hit.f[L.Hit.t] : from), y = Math.fround(from - down + (n % 3 ? 0.01 : between(-0.4, 1)))
    bodies.push([x, y, z, h, core.call.slam_fits(w.at, w.count, x, y, z, h)])
  }
  // Where each square's list begins, and where each part of it ends, as `World.near` and `cast` in core/world.blood read them.
  const a = w.u[0], b = w.u[1], c = w.u[2], cells = [...w.u.slice(a, b)], lists = [0, 1, 2, 4].map(k => cells.filter((_, i) => i % 5 === k))
  const words = (l: Iterable<number>, whole: boolean) => Buffer.from((whole ? Int32Array : Float32Array).from(l).buffer as ArrayBuffer)
  const head = { map: id, x0: w.f[5], z0: w.f[6], size: w.f[7], nx: w.u[8], nz: w.u[9], bottom: w.f[16], squares: lists[0].length, items: c - b, rays: rays.length, ray: rays[0].length, bodies: bodies.length, body: bodies[0].length }
  const all = Buffer.concat([Buffer.from(JSON.stringify(head) + '\n'), ...lists.map(l => words(l, true)), words(w.u.slice(b, c), true), words(rays.flat(), false), words(bodies.flat(), false)])
  mkdirSync(OUT, { recursive: true }); const file = `${OUT}/world_${id}.bin.gz`, packed = gzipSync(all, { level: 9 }); writeFileSync(file, packed)
  console.log(`${file}: ${rays.length} rays, ${bodies.length} bodies, ${Math.round(packed.length / 1024)} KB`, head)
  if (id !== 'foundry') write(map, `${OUT}/${id}.sim.json.gz`)
}

if (import.meta.main) {
  const [what, ...rest] = process.argv.slice(2)
  if (what === 'world') for (const id of rest.length ? rest : ['foundry', 'stormbreak']) world(id)
  else { console.error('bun tools/godot/oracle.ts world [map ...]'); process.exit(1) }
}
