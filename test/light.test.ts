/** The baked light: the file is small, and what comes out of it is what went in, as far as an eye can tell. */
import { expect, test } from 'bun:test'
import { packLight, unpackLight } from '../shared/light.ts'
import type { GameMap, Solid } from '../shared/map.ts'
import { PLACES } from '../shared/maps/index.ts'
import { buildMap, LIGHT_MARK, propKey } from '../shared/mesh.ts'

const W = 64, H = 40, CELLS = 30, MANY = 3, N = W * H, open = (v: number) => { const k = 2 ** ((v >>> 27) - 24); return [(v & 511) * k, ((v >>> 9) & 511) * k, ((v >>> 18) & 511) * k] }
/** A sheet with soft light, hard edges, holes, night and lamps that are far too bright. */
function sheet() {
  const b = new ArrayBuffer(32 + N * 8 + CELLS * 48 + MANY * 56), light = new Uint32Array(b, 32, N), lean = new Uint8Array(b, 32 + N * 4, N * 4), rest = new Float32Array(b, 32 + N * 8)
  new Uint32Array(b, 0, 8).set([LIGHT_MARK, 7, W, H, 5, 3, 2, MANY])
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0, e = x < 20 ? 8 + (y >> 2) : 20 + (x % 11), top = 256 + ((i * 97) % 256)
    light[i] = (x + y) % 17 === 0 ? 0 : (top | (((top * ((i % 5) + 1)) / 6) | 0) << 9 | ((top * ((i % 3) + 1)) / 4 | 0) << 18 | e << 27) >>> 0
    for (let c = 0; c < 4; c++) lean[i * 4 + c] = (x * 3 + y * (c + 1)) & 255
  }
  for (let i = 0; i < rest.length; i++) rest[i] = i % 4 ? Math.sin(i) * 0.3 : 0.01 * i
  return new Uint8Array(b)
}
test('light comes out of its file as it went in', () => {
  const a = sheet(), b = unpackLight(packLight(a))!, x = new Uint32Array(a.buffer, 32, N), y = new Uint32Array(b.buffer, 32, N)
  expect(b.length).toBe(a.length); expect([...b.slice(0, 32)]).toEqual([...a.slice(0, 32)])
  for (let i = 0; i < N; i++) { const p = open(x[i]), q = open(y[i]), most = Math.max(...p); if (!most) { expect(y[i]).toBe(0); continue } for (let c = 0; c < 3; c++) expect(Math.abs(p[c] - q[c]) / most).toBeLessThan(0.02) }
  for (let i = 32 + N * 4; i < 32 + N * 8; i++) expect(Math.abs(a[i] - b[i])).toBeLessThanOrEqual(1)
  const p = new Float32Array(a.buffer, 32 + N * 8), q = new Float32Array(b.buffer, 32 + N * 8); for (let i = 0; i < p.length; i++) expect(Math.abs(q[i] - p[i])).toBeLessThan(0.0001 + Math.abs(p[i]) * 0.001)
})
test('something else is no light', () => { const b = packLight(sheet()); expect(unpackLight(b.slice(0, -1))).toBeNull(); b[0] ^= 1; expect(unpackLight(b)).toBeNull() })
const lightOf = async (id: string) => Bun.gunzipSync(await Bun.file(`${import.meta.dir}/../public/maps/${id}.light`).bytes())
test('every place has its light in this form', async () => { for (const id of Object.keys(PLACES)) expect([id, new Uint32Array((await lightOf(id)).slice(0, 4).buffer)[0]]).toEqual([id, LIGHT_MARK]) })
// A plank more or less anywhere moves every wall's place in the sheet, and the game then throws all of it away: only a warning in the console says so.
test('every place wears the light it was baked with', async () => {
  for (const [id, map] of Object.entries(PLACES)) { const key = new Uint32Array((await lightOf(id)).slice(0, 8).buffer)[1]; expect([id, key === buildMap(map).key ? 'fits' : `bun tools/bake.ts ${id}`]).toEqual([id, 'fits']) }
})
test('two walls of different paint in one plane are drawn apart, and their light stays where it is', () => {
  const wall = (mat: string, top: number): Solid => ({ ...PLACES.range.solids[0], kind: 0, a: [0, 0, 0], b: [4, top, 1], mat, tint: 0xffffff, flags: 0, soft: 0, hidden: false }), built = (...solids: Solid[]) => buildMap({ ...PLACES.range, ground: undefined, props: [], solids } as GameMap)
  const front = (m: ReturnType<typeof buildMap>, mat: string) => Math.max(...m.groups.get(mat)!.pos.filter((_, i) => i % 3 === 2))
  const two = built(wall('plaster', 3), wall('larch', 1)); expect(front(two, 'plaster')).toBe(1); expect(front(two, 'larch')).toBeCloseTo(1.005, 5)
  expect(two.patches.every(p => p.kind !== 'flat' || p.o.every(v => Number.isInteger(v)))).toBe(true)
  expect(front(built(wall('plaster', 3), wall('plaster', 1)), 'plaster')).toBe(1)
})
test('nearly every prop finds the light it was baked with', async () => {
  for (const [id, map] of Object.entries(PLACES)) {
    const f = await lightOf(id), many = new Uint32Array(f.slice(0, 32).buffer)[7], keys = new Set(new Uint32Array(f.slice(-many * 4).buffer)), without = map.props.filter(p => !keys.has(propKey(p)))
    expect([id, without.length < map.props.length * 0.05, without.length < map.props.length * 0.05 ? '' : `bake it anew: ${without.map(p => p.name)}`]).toEqual([id, true, ''])
  }
})
