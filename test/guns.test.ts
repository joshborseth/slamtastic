/** The models of the guns against what the rules let one put on them: a gun that lacks a place for a part would leave somebody with empty hands. */
import { expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { EXTENDED, FAST, GRIP, LASER, LIGHT, MAGAZINE, MUZZLE, partsFor, SIGHT } from '../shared/kits.ts'
import { GUN_CAMOS } from '../shared/look.ts'
import * as L from '../shared/layout.ts'
import { GUN_FILES, GUN_NAMES } from '../client/gfx/guns.ts'

type Model = { scenes: { extras: { at: Record<string, number[]>; moves: Record<string, unknown>; loose?: Record<string, unknown> } }[]; nodes: { name: string; mesh?: number }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }
const DIR = `${import.meta.dir}/../public/guns/`
function model(name: string) {
  const file = readFileSync(`${DIR}${name}.glb`), m = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as Model
  return { ...m.scenes[0].extras, parts: m.nodes.filter(n => n.mesh !== undefined).map(n => n.name), triangles: m.meshes.flatMap(x => x.primitives).reduce((n, p) => n + m.accessors[p.indices].count / 3, 0) }
}
const guns = GUN_FILES.map((file, id) => ({ file, id, whole: model(file), far: model(`${file}_far`) }))

test('every gun of the rules has a body of its own and a name', () => {
  expect(GUN_FILES.length).toBe(L.GUNS); expect(GUN_NAMES.length).toBe(L.GUNS + 1); expect(GUN_NAMES[L.BENNY]).toBe('Benny'); expect(new Set(GUN_FILES).size).toBe(L.GUNS)
  for (const { file } of guns) for (const far of ['', '_far']) for (const sheet of ['base', 'nor', 'arm']) expect(existsSync(`${DIR}${file}${far}_${sheet}.webp`)).toBe(true)
})
test('hands, shells and shots find their places on every gun', () => {
  for (const { file, whole, far } of guns) for (const g of [whole, far]) for (const mark of ['eye', 'muzzle', 'grip', 'fore', 'eject', 'well', 'bolt']) expect(`${file} ${mark} ${g.at[mark]?.length}`).toBe(`${file} ${mark} 3`)
})
test('there is a place for every part a gun takes, and a magazine for every one it is offered', () => {
  const MAGS: Record<number, string> = { [EXTENDED]: 'extended', [FAST]: 'fast', [LIGHT]: 'light' }
  for (const { file, id, whole, far } of guns) {
    const wants = [partsFor(id, SIGHT).length > 1 && 'rail', partsFor(id, MUZZLE).length > 1 && 'nose', partsFor(id, GRIP).some(p => p && p !== LASER) && 'under', partsFor(id, GRIP).includes(LASER) && 'side'].filter(x => x !== false)
    for (const g of [whole, far]) for (const place of wants) expect(`${file} ${place} ${place in g.at}`).toBe(`${file} ${place} true`)
    const has = model(`${file}_mags`).parts
    for (const p of partsFor(id, MAGAZINE)) if (p) for (const far of ['', '_far']) expect(has).toContain(MAGS[p] + far)
  }
})
test('nine guns weigh no more on the card than a match can carry', () => {
  for (const { file, whole, far } of guns) { expect(`${file} ${whole.triangles <= 36_000 && far.triangles <= 5_300}`).toBe(`${file} true`); expect(statSync(`${DIR}${file}_far.glb`).size).toBeLessThan(260_000) }
})
test('every camouflage has its pictures', () => { for (const name of GUN_CAMOS.slice(1)) for (const kind of ['', '_n']) expect(existsSync(`${DIR}camo/${name.toLowerCase().replaceAll(' ', '_')}${kind}.webp`)).toBe(true) })
