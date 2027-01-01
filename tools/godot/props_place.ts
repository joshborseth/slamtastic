/** What stands where in a map, for tools/godot/props.py: bun tools/godot/props_place.ts foundry > place.json
 *  Turns are (tilt x, yaw, tilt z) in the order Y, X, Z, which is also Godot's own. Tints are linear. `patch` is the part of the baked light picture that is a prop's own: where its corner lies and how large it is, 0 to 1. */
import { MAPS } from '../../shared/maps/index.ts'
import { about, buildMap, LIGHT_WIDTH, linear, MATERIALS } from '../../shared/mesh.ts'
import { LINED, PROPS } from '../../shared/props.ts'

const map = MAPS[process.argv[2] as keyof typeof MAPS], mesh = buildMap(map), near = (v: number) => Math.round(v * 1e5) / 1e5
const kinds: Record<string, object> = {}
const props = map.props.map((p, i) => {
  const info = PROPS[p.name], wide = Math.max(...info.max.map((v, k) => v - info.min[k])), w = mesh.props.get(i)
  kinds[p.name] = { min: info.min, max: info.max, gone: info.gone ?? 0, wind: info.wind ?? '' }
  return {
    name: p.name, at: p.at.map(near), turn: [p.tilt?.[0] ?? 0, p.yaw, p.tilt?.[1] ?? 0].map(near), size: (p.stretch ?? [1, 1, 1]).map(s => near(s * p.size)),
    ...(info.tris.length > 1 ? { near: near((info.near ?? 9 + wide * 7) * p.size) } : {}), ...(p.tint === undefined ? {} : { tint: linear(p.tint).map(near) }), ...(p.move ? { move: p.move } : {}),
    ...(w ? { patch: [(w.x + 0.5) / LIGHT_WIDTH, (w.y + 0.5) / mesh.height, (w.w - 1) / LIGHT_WIDTH, (w.h - 1) / mesh.height] } : {}),
  }
})
// How much brighter a picture is shown than it is: the same rule as `surface` in client/gfx/materials.ts.
const surfaces = Object.fromEntries(Object.keys(MATERIALS).map(n => { const { ground, gain, albedo } = about(n); return [n, { gain: gain ?? (albedo[0] === albedo[1] && albedo[0] > 0.35 ? 1.45 : 1), ground: !!ground }] }))
// The cord of a lamp reaches up to the next thing overhead, or ends after half a metre (client/gfx/lamps.ts).
const lamps = map.lights.filter(l => l.lamp || l.halo).map(l => {
  const over = map.solids.filter(s => !s.hidden && s.a[0] < l.at[0] && s.b[0] > l.at[0] && s.a[2] < l.at[2] && s.b[2] > l.at[2] && s.a[1] > l.at[1] + 0.1).map(s => s.a[1] - l.at[1])
  return { at: l.at, color: l.color, cord: l.lamp ? near(Math.min(3, ...over, over.length ? 3 : 0.5)) : 0, halo: l.halo || 1 }
})
console.log(JSON.stringify({ props, kinds, lamps, surfaces, lined: [...LINED] }))
