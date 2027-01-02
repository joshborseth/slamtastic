/** Lets the page's soldiers and guns be built in bun, without a page and without a card: files come from disk, and whatever only draws is empty. ROOT is the checkout of the browser game they are read from. */
import { plugin } from 'bun'
import * as THREE from 'three'

export const ROOT = process.env.ROOT!, WORK = process.env.WORK!
if (!ROOT || !WORK) throw new Error('run tools/godot/soldier/build.sh')
const code: [RegExp, string][] = [
  [/client\/gfx\/materials\.ts$/, `import * as THREE from 'three'; export const lit = m => m, texture = () => new THREE.Texture(), shared = { time: { value: 0 } }`],
  [/client\/gfx\/gunskin\.ts$/, `import * as THREE from 'three'; export const gunskin = async () => new THREE.MeshStandardMaterial(), holdCamos = async () => () => {}, picture = async () => null, hole = { value: new THREE.Vector4() }, THROUGH = ''`],
  [/client\/gfx\/squeeze\.ts$/, `export const press = { drop() {} }`],
  [/client\/gfx\/gunglass\.ts$/, `import * as THREE from 'three'; const g = () => new THREE.MeshBasicMaterial({ transparent: true }); export const sightGlass = Array.from({ length: 7 }, g), frontGlass = g(), kitGlass = { reflex: g(), holo: g(), scope: g() }, darkGlass = new THREE.MeshBasicMaterial(), DOT_COLOURS = [['Green', '#24ff52']], aim = () => {}`],
  [/client\/ui\/emblems\.ts$/, `export const emblem = () => ({}), patchId = () => '', EMBLEMS = {}, paint = () => {}`],
  [/client\/gfx\/soldier\/sheets\.ts$/, `export const LAYERS = 12, sheets = { tile: async () => {}, start() {} }`],
  [/client\/gfx\/soldier\/paint\.ts$/, `export const SKIN = 1, METAL = 2, TEAM = 4, LAMP = 8, EYE = 16, KNIT = 32, HAIR = 64`],
]
plugin({ name: 'page', setup(b) { for (const [filter, contents] of code) b.onLoad({ filter }, () => ({ contents, loader: 'ts' })) } })
globalThis.fetch = (async (u: any) => { const url = String(u.url ?? u).replace('http://local', '').replace(/\?.*/, ''); return new Response(Bun.file(`${ROOT}/public${url}`)) }) as any
;(globalThis as any).ProgressEvent ??= class { constructor(public type: string) {} }
THREE.DefaultLoadingManager.setURLModifier(u => (u.startsWith('/') ? 'http://local' + u : u))
/** The same dice every time, so that the same files come out. */
export const seed = (n: number) => { let s = n; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647 }
seed(7)
