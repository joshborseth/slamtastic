/** Lets the browser game's own modules for the hands and the guns run in bun, without a page and without a graphics card: files come from `public/`, pictures are nothing.
 *  Import this first, and everything of `client/` after it with `await import(...)`. */
import * as THREE from 'three'
import { resolve } from 'node:path'

export const ROOT = resolve(import.meta.dir, '../..')
const G = globalThis as any
/** Answers every question with itself. */
const any = (): any => new Proxy(function () {} as any, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k in t ? t[k] : any()), set: (t, k, v) => ((t[k] = v), true), apply: () => any() })
G.Worker = class { postMessage() {} addEventListener() {} terminate() {} }
G.document = { hidden: true, createElement: () => any(), createElementNS: () => any(), querySelector: () => null, addEventListener() {}, fonts: { load: async () => [] } }
G.ProgressEvent = class { constructor(public type: string, o: object = {}) { Object.assign(this, o) } }
G.requestAnimationFrame = (f: (t: number) => void) => setTimeout(() => f(performance.now()), 0)
G.Path2D = class { constructor() { return any() } }
const real = G.fetch
const local = (u: string) => (u.startsWith('/') ? `file://${ROOT}/public${u.split('?')[0]}` : u)
G.fetch = (u: any, o?: any) => real(typeof u === 'string' ? local(u) : u, o)
THREE.DefaultLoadingManager.setURLModifier(local)
// The skin of a gun is a matter for the shaders over there.
Bun.plugin({
  name: 'no pictures',
  setup(b) {
    b.onLoad({ filter: /client\/gfx\/gunskin\.ts$/ }, () => ({
      loader: 'ts',
      contents: `import * as THREE from 'three'
        export const hole = { value: new THREE.Vector4() }, THROUGH = '', alive = () => false
        export const picture = async () => new THREE.Texture(), gunskin = async () => new THREE.MeshStandardMaterial(), holdCamos = async () => () => {}`,
    }))
  },
})
