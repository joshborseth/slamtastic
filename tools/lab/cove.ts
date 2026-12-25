/** A small bay to try out everything a map can have. Not part of the game. */
import { Builder, type GameMap } from '../../shared/map.ts'

const b = new Builder()
const smooth = (a: number, z: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (z - a))); return t * t * (3 - 2 * t) }
const wave = (x: number, z: number) => Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) * 0.5 + Math.sin(x * 0.53 + z * 0.41) * 0.22 + Math.sin(x * 1.3 - z * 1.1) * 0.05
// The sea lies toward -z, the hill toward +z.
const high = (x: number, z: number) => {
  const shore = -8 + Math.sin(x * 0.12) * 3, beach = (z - shore) * 0.11, hill = smooth(8, 30, z) * 5 + smooth(18, 34, Math.hypot(x, z - 6)) * 3 * smooth(-4, 10, z)
  return Math.max(-5, Math.min(1.1, beach) + hill + wave(x, z) * (0.25 + smooth(4, 20, z) * 0.5))
}
b.land(-60, -60, 60, 50, 1, ['sand', 'grass', 'cobbles', 'rocks'], high, (x, z, y, steep) => {
  const path = 1 - smooth(1.6, 2.6, Math.abs(x - Math.sin(z * 0.15) * 4)), green = smooth(0.75, 1.4, y + wave(x * 2, z * 2) * 0.7), rock = smooth(0.1, 0.22, steep)
  const cobble = path * smooth(-1, 3, z)
  return [(1 - green) * (1 - cobble), green * (1 - cobble) * (1 - rock), cobble, green * rock * (1 - cobble)]
})
b.thing('fort_wall', -13, b.high(-13, 12) - 0.3, 14, Math.PI / 2, { baked: true, solid: true })
b.thing('fort_gate', -2, b.high(-2, 14) - 0.3, 14, Math.PI / 2, { baked: true })
b.thing('fort_wall', 9, b.high(9, 14) - 0.3, 14, Math.PI / 2, { baked: true })
b.thing('boulder', 7, b.high(7, 1) - 0.2, 1, 0.4, { baked: true, size: 1.6 }); b.thing('boulder', -9, b.high(-9, -6) - 0.2, -6, 2.4, { baked: true, size: 2, tilt: [0.3, 0.1] })
for (const [x, z, s, y] of [[12, 6, 1.5, 0.3], [-18, 7, 1.7, 2], [20, 10, 1.4, 4], [-8, 22, 1.6, 1]] as const) b.thing('tree', x, b.high(x, z) - 0.1, z, y, { size: s })
// A turned hut wall, posts and a jetty.
b.askew('planks', 5, 0.4, 8, 5, 3.4, 0.3, 0.5, { tint: 0x9fc4c8, soft: 0.02 })
for (let i = 0; i < 5; i++) for (const s of [-1.3, 1.3]) b.post('planks', -4 + s, -4, -8 - i * 3, 0.14, 1.9, { soft: 0.03, tint: 0xb59a78 })
b.box('planks', -5.3, 1.0, -21, -2.7, 1.16, -5, { soft: 0.02 })
b.post('concrete', 16, 0, 2, 1.4, 5, { soft: 0.08, tint: 0xd8c8a8 })
b.thing('crate', -4.6, 1.16, -12, 0.3); b.thing('barrel', -3.2, 1.16, -14, 1); b.thing('barrel', 6, b.high(6, 4), 4, 1, { tint: 0xff8866 }); b.thing('drum', 6.8, b.high(6.8, 4.4), 4.4, 2)
b.grow('grass', 0, 14, 26, 80000); b.grow('dune', 4, -2, 22, 900); b.grow('meadow', 14, 20, 16, 12000)
b.thing('palm', 4, b.high(4, 0) - 0.1, 0, 0.6); b.thing('palm_tall', 14, b.high(14, 5) - 0.1, 5, 2, { size: 0.7 }); b.thing('palm_short', -20, b.high(-20, 1) - 0.1, 1, 4, { size: 0.45 }); b.thing('palm', -11, b.high(-11, 0) - 0.1, 0, 1); b.thing('palm_date', 18, b.high(18, -1) - 0.1, -1, 5)
b.grow('bush', 0, 12, 20, 12); b.grow('palm_bush', 6, 6, 18, 5); b.grow('leafy', 0, 9, 18, 8); b.grow('banana', 10, 12, 10, 4); b.grow('yucca', -10, 4, 12, 4); b.grow('monstera', 0, 10, 16, 8); b.grow('broadleaf', 0, 9, 16, 8); b.grow('tuft', 0, 6, 22, 30); b.thing('ivy', -9.5, 6, 12.6, Math.PI); b.thing('ivy', 11, 6, 12.6, Math.PI, { size: 1.2 })
b.cloth('banner', -5.4, 6.2, 12.2, Math.PI, 1.3, 3, 0x1458c8, { second: 0xe8f0ff, emblem: 'vanguard' }); b.cloth('banner', 1.6, 6.2, 12.2, Math.PI, 1.3, 3, 0xc42a12, { second: 0xffc23a, emblem: 'redline' }); b.cloth('banner', 7, 6, 12.2, Math.PI, 1, 2.2, 0x1a1a1e, { second: 0xe0e0e0, emblem: 'skull' })
b.cloth('awning', -9, 4, 11.6, Math.PI, 3.4, 2.4, 0xc8452a, { second: 0xf0e4c8 }); b.cloth('flags', -5, 5, 8, 0, 0.26, 0.34, 0xd83a20, { second: 0xf2c230, to: [16, 5, 2] }); b.cloth('sail', -4, 6, -20, 0, 4, 3.4, 0xd8ccb0)
b.thing('driftwood', -6, b.high(-6, -6.5), -6.5, 0.5, { size: 1.2, baked: true }); b.thing('boulder_long', 11, b.high(11, -5) - 0.2, -5, 1, { size: 1.3, baked: true }); b.thing('rocks_shore', -24, b.high(-24, -8) - 0.4, -8, 1, { baked: true })
for (let i = 0; i < 30; i++) { const x = Math.sin(i * 12.9) * 18, z = 2 + Math.cos(i * 7.7) * 10; if (b.high(x, z) > 0.8) b.thing('fern', x, b.high(x, z) - 0.03, z, i, { size: 0.9 + (i % 5) * 0.15 }) }
// Marks and paint: a long white wall to try them on, the jetty and the path.
b.box('plaster', 18, 0, -14, 18.4, 4.4, -2, { soft: 0.03, tint: 0xe8dcc4 }); b.box('concrete', 12, 0.2, -14, 18, 0.5, -2, { soft: 0.03 })
{ const w = -Math.PI / 2, x = 17.99; let z = -13.2; for (const k of ['leak', 'rust', 'moss', 'dirt', 'crack', 'rustpatch', 'scorch']) { b.decal(k, x, 3, z, w, 1.4, k === 'dirt' || k === 'moss' ? 1 : 2.4); z += 1.6 }
  z = -13.2; for (const k of ['poster:0', 'poster:1', 'poster:2', 'poster:3', 'poster:4', 'poster:5']) { b.decal(k, x, 1.3, z, w, 0.8, 1.1); z += 1 }
  b.decal('emblem:vanguard', x, 1.4, -6.4, w, 1.4, 1.4); b.decal('emblem:skull', x, 1.4, -4.8, w, 1.2, 1.2); b.decal('text:B-7', x, 1.4, -3.2, w, 1.4, 0.8, { tint: 0x20262c })
  b.sign('PIER FOUR', x, 3.8, -4, w, 3, 0.6, '#e8e2d0', 'board'); b.sign('KEEP CLEAR', x, 3, -3.4, w, 2.4, 0.7, '#20262c', 'hazard'); b.sign('DANGER', x, 2.3, -6, w, 2, 0.5, '#b3261e', 'stencil')
  b.decal('arrow', 15, 0.5, -4, 0, 1, 2, { up: 1 }); b.decal('stripes', 15, 0.5, -6, 0, 3, 0.4, { up: 1 }); b.decal('oil', 14, 0.5, -8, 1, 2, 2, { up: 1 }); b.decal('circle', 15, 0.5, -11, 0, 2.4, 2.4, { up: 1, tint: 0xffb02a }); b.decal('scorch', 13, 0.5, -11, 0, 2.4, 2.4, { up: 1 }) }
b.decal('scorch', 0, b.high(0, 3), 3, 0, 3, 3, { up: 1 }); b.decal('arrow', 1, b.high(1, 6), 6, 0, 1, 2, { up: 1 }); b.decal('oil', -4, 1.16, -8, 0.4, 1.4, 1.4, { up: 1 })
b.light(-2, 4.2, 12.4, [6, 3.2, 1.2], 12)
b.alive('gulls', 0, 14, -10, { r: 22, many: 14 }).alive('moths', 4, b.high(4, 9), 9, { r: 5, many: 14 }).alive('smoke', -60, 1, -150, { h: 60, r: 5 })
b.spawn(0, 0, 0, 0)
const base: GameMap = {
  id: 'cove', name: 'Cove', place: 'Nowhere', sky: 'gold', sun: [0.62, 0.42, -0.45], sunColor: [6.6, 4.9, 3.1], skyPower: 1.25, haze: 0xb9c4c9, hazeFar: 420, exposure: 0.72,
  bounds: [-30, -26, 30, 34], water: 0, zones: ['Bay'], sites: ['A', 'B'], ground: b.ground,
  solids: b.solids, props: b.props, lights: b.lights, spots: b.spots, signs: b.signs, cloths: b.cloths, plants: b.plants, decals: b.decals, life: b.life, zips: b.zips,
}
export const cove = base
export const coveNight: GameMap = { ...base, id: 'cove_night', of: 'cove', sun: [-0.4, 0.5, -0.6], sunColor: [0.35, 0.5, 0.9], skyPower: 0.25, haze: 0x1c2a3c, hazeFar: 260, exposure: 1.5, weather: 'rain' }
