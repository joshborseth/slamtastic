/** Several shapes made one, a list at a time. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { joined } from '../client/gfx/join.ts'

const whole = (job: ReturnType<typeof joined>) => { let steps = 0; for (;;) { const n = job.next(); if (n.done) return { g: n.value, steps }; steps++ } }
const lists = (g: THREE.BufferGeometry) => [['index', g.index!] as const, ...Object.entries(g.attributes)].map(([name, a]) => ({ name, kind: a.array.constructor.name, size: a.itemSize, count: a.count, normalized: a.normalized, all: Buffer.from(a.array.buffer as ArrayBuffer).toString('base64') }))
const parts = async (file: string) => ((await new GLTFLoader().parseAsync(await Bun.file(new URL(`../public/guns/${file}.glb`, import.meta.url)).arrayBuffer(), '')).scene.children as THREE.Mesh[]).map(m => m.geometry)

test('the parts of a gun come out as three.js joins them, and no step does more than one list', async () => {
  const turned = new THREE.Matrix4().makeRotationZ(1).scale(new THREE.Vector3(0.8, 0.8, 0.6))
  for (const file of ['kit', 'kit_far', 'hornet_mags']) {
    // As in the game: places in metres, everything else short numbers in one row.
    const all = await parts(file); for (const g of all) { const p = g.attributes.position; g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent((i / 3) | 0, i % 3)), 3)); g.applyMatrix4(turned) }
    expect(all.length).toBeGreaterThan(1); expect((all[0].attributes.normal as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute).toBe(true)
    for (const some of [all.slice(0, 2), all.slice(-2).reverse(), all]) { const { g, steps } = whole(joined(some)); expect(lists(g)).toEqual(lists(mergeGeometries(some))); expect(steps).toBe(1 + Object.keys(some[0].attributes).length) }
  }
})

test('more corners than short numbers can count, shapes without a list of corners, and shapes that do not go together', () => {
  const big = () => new THREE.PlaneGeometry(1, 1, 199, 199), loose = () => new THREE.BoxGeometry().toNonIndexed(); expect(big().attributes.position.count * 2).toBeGreaterThan(65535)
  expect(lists(whole(joined([big(), big()])).g)).toEqual(lists(mergeGeometries([big(), big()])))
  const { g } = whole(joined([loose(), loose()])); expect(g.index).toBeNull(); expect(g.attributes.position.array).toEqual(mergeGeometries([loose(), loose()]).attributes.position.array)
  expect(() => whole(joined([big(), loose()]))).toThrow(); const bare = big(); bare.deleteAttribute('uv'); expect(() => whole(joined([big(), bare]))).toThrow()
})
