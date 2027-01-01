/** Runs in a browser without a window, for tools/godot/props_flat.ts. The browser game's own code lays out and paints the decals, signs and cloths of a map, and everything it made goes back as numbers and pictures. */
import * as THREE from 'three'
import { MAPS } from '../../shared/maps/index.ts'
import { buildMap } from '../../shared/mesh.ts'
import type { Life } from '../../shared/map.ts'
import { decals } from '../../client/gfx/decals.ts'
import { hang } from '../../client/gfx/cloth.ts'
import { turn } from '../../client/gfx/hot.ts'

/** A shape for the glb: lists of numbers by the name they have there, and the file its material is called. */
type Part = { name: string; material: string; idx: number[]; lists: Record<string, number[]> }
const shown = window as unknown as { painted: { w: number; h: number; d: Uint8Array }[] }
const hue = (c: number) => { const k = new THREE.Color(c); return [k.r, k.g, k.b] }

/** Sparks, steam and smoke are cards that the shader puts where they fly. Each corner knows where its source is, two numbers of its own (`few`), and one to three lists of four, which reach the shader as CUSTOM0 to CUSTOM2. */
function card(p: Part, rows: number, at: number[], few: [number, number], c: number[][]) {
  const l = (n: string) => p.lists[n] ??= [], first = l('POSITION').length / 3
  for (let j = 0; j <= rows; j++) for (const u of [0, 1]) { l('POSITION').push(...at); l('TEXCOORD_0').push(u, j / rows); l('TEXCOORD_1').push(...few); c.forEach((v, k) => { l(`TEXCOORD_${2 + k * 2}`).push(v[0], v[1]); l(`TEXCOORD_${3 + k * 2}`).push(v[2], v[3]) }) }
  for (let j = 0; j < rows; j++) { const a = first + j * 2; p.idx.push(a, a + 1, a + 3, a, a + 3, a + 2) }
}
const cards = (name: string): Part => ({ name, material: `flat_${name}`, idx: [], lists: {} })

async function go(id: keyof typeof MAPS) {
  await Promise.all([600, 800].map(w => document.fonts.load(`${w} 40px "Barlow Condensed"`)))
  const map = MAPS[id], mesh = buildMap(map), parts: Part[] = [], pictures: Record<string, { w: number; h: number; d: Uint8Array }> = {}
  shown.painted = []
  const flat = await decals(map, mesh, new THREE.Texture(), make => make())
  pictures.paint = shown.painted[0]
  const names = new Map([[-900, 'dirt'], [-899, 'pools'], [-890, 'paint']])
  for (const o of flat.group.children as THREE.Mesh[]) {
    const g = o.geometry, l = (n: string) => Array.from(g.attributes[n].array), baked = !!(o.material as THREE.MeshStandardMaterial).lightMap, name = names.get(o.renderOrder)!
    // Pictures from files count from the bottom there, and painted ones from the top.
    const uv = l('uv').map((v, i) => name === 'dirt' && i & 1 ? 1 - v : v)
    parts.push({ name: name + (baked ? '_baked' : ''), material: `flat_${name}${baked ? '_baked' : ''}`, idx: Array.from(g.index!.array), lists: { POSITION: l('position'), NORMAL: l('normal'), TEXCOORD_0: uv, TEXCOORD_1: l('uv1'), COLOR_0: l('color') } })
  }
  const hung = hang(map)
  if (hung) {
    const { w, h, d } = await hung.picture; pictures.cloth = { w, h, d }
    const two = (a: number[], o: number) => a.flatMap((_, i) => i % 4 ? [] : [a[i + o], a[i + o + 1]])
    parts.push({ name: 'cloth', material: 'flat_cloth', idx: hung.idx, lists: { POSITION: hung.pos, NORMAL: hung.nor, TEXCOORD_0: hung.uv.map((u, i) => u / (i % 2 ? h : w)), TEXCOORD_1: hung.span, TANGENT: hung.across.flatMap((v, i) => i % 3 === 2 ? [v, 1] : [v]), TEXCOORD_2: two(hung.move, 0), TEXCOORD_3: two(hung.move, 2) } })
  }

  // --- Sparks, steam, smoke: the numbers of client/gfx/hot.ts and life.ts, which are played by the shaders. ---
  const life = map.life ?? [], of = (k: Life['kind']) => life.filter(l => l.kind === k); let n = 7
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  const sparks = cards('sparks'), steam = cards('steam'), smoke = cards('smoke')
  for (const l of of('sparks')) for (let i = 0, one = turn(l); i <= (l.many ?? 60); i++) card(sparks, 1, l.at, [l.h ?? 1, 0], [[...(l.to ?? [0, 1, 0]), i ? (l.r ?? 4) : -(l.r ?? 4)], [...hue(l.tint ?? 0xffa040), l.every ?? 0], [rnd(), rnd(), rnd(), one]])
  for (const l of of('steam')) { const w = new THREE.Vector3(...(l.to ?? [0, 1, 0])).normalize(); card(steam, 14, l.at, [l.h ?? 3, turn(l)], [[w.x, w.y, w.z, l.r ?? 1], [...hue(l.tint ?? 0xf2f4f6), l.every ?? 0]]) }
  for (const l of of('smoke')) card(smoke, 16, l.at, [l.h ?? 60, l.r ?? 6], [[...hue(l.tint ?? 0x5b5f66), 0]])
  for (const p of [sparks, steam, smoke]) if (p.idx.length) parts.push(p)
  await fetch('/parts', { method: 'POST', body: JSON.stringify(parts) })
  for (const [name, p] of Object.entries(pictures)) await fetch(`/picture?${name}&${p.w}&${p.h}`, { method: 'POST', body: new Blob([p.d as Uint8Array<ArrayBuffer>]) })
  await fetch('/done', { method: 'POST' })
}
go(location.hash.slice(1) as keyof typeof MAPS).catch(e => fetch('/oops', { method: 'POST', body: String(e?.stack ?? e) }))
