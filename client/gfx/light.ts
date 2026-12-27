/** Reads what tools/bake.ts wrote: the light map, the grid of probes, and a probe for every prop without a patch of its own. */
import * as THREE from 'three'
import type { GameMap, Prop } from '../../shared/map.ts'
import { LIGHT_MARK, LIGHT_WIDTH, probeGrid, propKey, type Patches } from '../../shared/mesh.ts'
import type { PropInfo } from '../../shared/props.ts'
import { asset } from '../file.ts'
import { ask } from '../helper.ts'
import { breath } from './breath.ts'

export async function readLight(map: GameMap, mesh: Patches) {
  const grid = probeGrid(map), cells = grid.n[0] * grid.n[1] * grid.n[2]
  let light: THREE.DataTexture | null = null, lean: THREE.DataTexture | null = null, probes = new Float32Array(cells * 12), props = new Float32Array(0), skies = new Float32Array(0)
  const lit = new Map<number, number>()
  const packed = (await ask('light', asset(`/maps/${map.id}.light`)))?.buffer
  if (packed) {
    const [mark, key, w, h, nx, ny, nz, many] = new Uint32Array(packed, 0, 8)
    if (mark === LIGHT_MARK && nx * ny * nz === cells) {
      const texels = w * h
      probes = new Float32Array(packed, 32 + texels * 8, cells * 12)
      // Light baked for walls that have since moved would land on the wrong ones.
      if (key === mesh.key && w === LIGHT_WIDTH && h === mesh.height) {
        light = new THREE.DataTexture(new Uint32Array(packed, 32, texels), w, h, THREE.RGBFormat, THREE.UnsignedInt5999Type)
        light.internalFormat = 'RGB9_E5'; light.magFilter = light.minFilter = THREE.LinearFilter; light.channel = 1; light.needsUpdate = true
        lean = new THREE.DataTexture(new Uint8Array(packed, 32 + texels * 4, texels * 4), w, h)
        lean.magFilter = lean.minFilter = THREE.LinearFilter; lean.needsUpdate = true
        props = new Float32Array(packed, 32 + texels * 8 + cells * 48, many * 12); skies = new Float32Array(packed, 32 + texels * 8 + cells * 48 + many * 48, many)
        new Uint32Array(packed, 32 + texels * 8 + cells * 48 + many * 52, many).forEach((k, i) => lit.set(k, i))
      }
    }
  }
  if (!light) {
    console.warn(`The light of ${map.id} was baked for another version of it. Run: bun tools/bake.ts ${map.id}`)
    if (!probes.some(v => v)) for (let i = 0; i < cells; i++) for (let c = 0; c < 3; c++) { const v = [0.24, 0.26, 0.3][c] * map.skyPower; probes[i * 12 + c * 4] = v; probes[i * 12 + c * 4 + 2] = v * 0.25 }
  }
  const textures: THREE.Data3DTexture[] = []
  for (const c of [0, 1, 2]) {
    await breath()
    // The baker counts along x, then y, then z, one row of x at a time.
    const d = new Uint16Array(cells * 4)
    for (let i = 0; i < cells; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = THREE.DataUtils.toHalfFloat(probes[i * 12 + c * 4 + k])
    const t = new THREE.Data3DTexture(d, ...grid.n)
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
    textures.push(t)
  }
  /** The grid at one place, blended between its eight neighbours. */
  const near = (x: number, y: number, z: number) => {
    const out = new Float32Array(12), p = [x, y, z].map((v, i) => Math.max(0, Math.min(grid.n[i] - 1.001, (v - grid.o[i]) / grid.step[i]))), b = p.map(Math.floor)
    for (let c = 0; c < 8; c++) {
      const o = [c & 1, (c >> 1) & 1, c >> 2], w = o.reduce((a, v, i) => a * (v ? p[i] - b[i] : 1 - p[i] + b[i]), 1), [i, j, k] = o.map((v, a) => Math.min(grid.n[a] - 1, b[a] + v)), at = ((k * grid.n[1] + j) * grid.n[0] + i) * 12
      if (w > 0) for (let n = 0; n < 12; n++) out[n] += probes[at + n] * w
    }
    return out
  }
  /** A prop's own light, or the grid's where it stands when it came after the bake. */
  const own = (p: Prop, info?: PropInfo) => { const i = (lit.get(propKey(p)) ?? -1) * 12; return props[i] > 0 ? props.subarray(i, i + 12) : near(p.at[0], p.at[1] + (info ? ((info.min[1] + info.max[1]) / 2) * p.size : 0.4), p.at[2]) }
  /** How much of the sky a prop sees, 0 to 1. */
  const open = (p: Prop) => skies[lit.get(propKey(p)) ?? -1] ?? 1
  return { light, lean, probes: textures, count: grid.n, own, near, open }
}
