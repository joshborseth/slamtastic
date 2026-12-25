/** Counts the work of a frame, for when nobody can measure the card: /place.html?map=drydock&men, `await sums()`. With `&count` every shader draws how often it read a picture instead of its colour, and `await reads()` adds that up by material. */
import * as THREE from 'three'
import type { GameMap } from '../../shared/map.ts'
import { groundAt } from '../../shared/map.ts'
import { anyLook } from '../../shared/look.ts'
import { Soldier } from '../../client/gfx/soldier.ts'
import type { View } from '../../client/gfx/view.ts'

/** Before anything is compiled: teaches every shader to count. */
export function countReads() {
  const P = WebGL2RenderingContext.prototype, own = P.shaderSource
  P.shaderSource = function (s, src) {
    if (src.includes('pc_fragColor;') && !/uA, uB, uC|SHADER_NAME (PMREM|Equirect)/.test(src)) src = src.replace(/^((?!#define).*)$/gm, l => l.replace(/\b(texture|texture2D|textureLod|textureGrad|texelFetch|textureCube|texture2DLodEXT|texture2DGradEXT)(\s*\()/g, 'cnt_() * $1$2'))
      .replace(/(out highp vec4 pc_fragColor;)/, `$1\n${[1, 2, 3, 4, 5].map(i => `layout(location = ${i}) out highp vec4 o${i}_;`).join(' ')}\nuniform int uKind_; highp float reads_ = 0.0; highp float cnt_() { reads_ += 1.0; return 1.0; }`).replace(/void main\s*\(\s*(void)?\s*\)/, 'void main_()') + '\nvoid main() { main_(); vec2 c = vec2( reads_, 1.0 ); ' + [0, 1, 2, 3, 4, 5].map(i => `${i ? `o${i}_` : 'pc_fragColor'} = vec4( uKind_ == ${i * 2} ? c : vec2( 0.0 ), uKind_ == ${i * 2 + 1} ? c : vec2( 0.0 ) );`).join(' ') + ' }'
    own.call(this, s, src)
  }
}
/** What a mesh is made of, in a word. */
const kindOf = (o: THREE.Object3D, m: THREE.Material) => {
  const key = m.customProgramCacheKey?.() ?? '', what = /^(own|baked|probed)(wet|snowy)?\d?:/.exec(key)
  if (o.name === 'ahead') return 'depth ahead'
  if ((o as THREE.SkinnedMesh).isSkinnedMesh) return 'soldier'
  if (!what) return m.type === 'ShaderMaterial' ? `own shader${o.name ? ` ${o.name}` : ''}` : `plain ${m.type}`
  const rest = key.slice(what[0].length), light = what[1] === 'baked' ? 'mapped' : what[1]
  return /ground/.test(rest) ? 'ground' : /grimy/.test(rest) ? 'walls' : /leaf/.test(rest) ? `leaves ${light}` : /grain/.test(rest) ? `grained ${light}` : /worn/.test(rest) ? `worn ${light}` : /varied/.test(rest) ? `tiled prop ${light}` : /^prop/.test(rest) ? `prop ${light}` : `${rest || 'other'} ${light}`.trim()
}

/** Six places to stand, with somebody in view: the middle of four zones and where each side starts. */
export function stands(map: GameMap) {
  const z = map.spots.filter(s => s.kind === 2).map(s => s.at), s = map.spots.filter(s => s.kind === 1), at = (a: readonly number[], b: readonly number[]) => [a[0], a[1] + 1.65, a[2], b[0], b[1] + 1.1, b[2]]
  return [at(z[0], z[1]), at(z[1], z[2]), at(z[2], z[3]), at(z[3], z[0]), at(s[0].at, z[0]), at(s.find(p => p.at[0] > 10)!.at, z[1])]
}
const floor = (map: GameMap, x: number, y: number, z: number) => {
  let top = (map.ground && groundAt(map.ground, x, z)?.y) ?? 0
  for (const s of map.solids) if (s.kind === 0 && s.a[0] < x && s.b[0] > x && s.a[2] < z && s.b[2] > z && s.b[1] < y + 0.6 && s.b[1] > top) top = s.b[1]
  return top
}

export function counting(view: View, map: GameMap) {
  const men: Soldier[] = [], r = view.renderer, gl = r.getContext() as WebGL2RenderingContext
  /** Eight soldiers in a loose fan before the eye, 3 to 24 metres away. */
  const muster = async (v: number[]) => {
    let seed = 1; const dice = Math.random; Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    while (men.length < 8) { const m = new Soldier(anyLook(men.length + 1)); men.push(m); view.scene.add(m.root); await m.arm(men.length % 7); await m.wear(m.look) }
    const way = Math.atan2(v[3] - v[0], v[5] - v[2])
    men.forEach((m, i) => {
      const far = 3 + i * 3, a = way + [0.32, -0.3, 0.2, -0.18, 0.12, -0.1, 0.06, -0.05][i], x = v[0] + Math.sin(a) * far, z = v[2] + Math.cos(a) * far
      m.root.position.set(x, floor(map, x, v[1], z), z); m.root.rotation.y = i * 1.7
      for (let n = 0; n < 30; n++) m.update(1 / 60, view.camera.position)
      m.root.updateMatrixWorld()
    })
    Math.random = dice
  }
  const draw = r.renderBufferDirect.bind(r) as (...a: unknown[]) => void
  type Sum = { calls: number; tris: number }
  /** Draw calls and triangles of one frame, by what draws them. */
  const sums = () => {
    const by: Record<string, Sum> = {}; let last: Sum | null = null, before = 0
    // What a pack draws comes after its call, so each call counts up to the next.
    const close = () => { if (last) last.tris += r.info.render.triangles - before; before = r.info.render.triangles }
    r.renderBufferDirect = ((c: THREE.Camera, s: unknown, g: unknown, m: THREE.Material, o: THREE.Object3D, p: unknown) => {
      const shadow = m.type === 'MeshDepthMaterial', k = s === null || shadow ? 'shadow' : c === view.camera ? kindOf(o, m) : 'passes'
      close(); last = by[k] ??= { calls: 0, tris: 0 }; last.calls++; draw(c, s, g, m, o, p)
    }) as never
    view.draw(performance.now() / 1000); close()
    r.renderBufferDirect = draw as never
    return { calls: r.info.render.calls, tris: r.info.render.triangles, by }
  }
  /** How many times each kind of material was worked out per pixel of the screen, and how many pictures it read each time. Needs `&count`. */
  const reads = () => {
    const w = 480, h = 270, to = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, count: 6 }), px = new Float32Array(w * h * 4), kinds: string[] = [], P = WebGL2RenderingContext.prototype, names = ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced'] as const, own = names.map(n => P[n]) as ((...a: unknown[]) => void)[]
    let now = 0
    names.forEach((n, i) => {
      (P as unknown as Record<string, unknown>)[n] = function (this: WebGL2RenderingContext, ...a: unknown[]) {
        const p = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram; gl.uniform1i(gl.getUniformLocation(p, 'uKind_'), now)
        gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.colorMask(true, true, true, true); own[i].apply(this, a)
      }
    })
    r.renderBufferDirect = ((c: unknown, s: unknown, g: unknown, m: THREE.Material, o: THREE.Object3D, p: unknown) => { const k = kindOf(o, m); if (!kinds.includes(k)) kinds.push(k); now = Math.min(11, kinds.indexOf(k)); draw(c, s, g, m, o, p) }) as never
    const ground = view.scene.background, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); view.scene.background = null
    r.shadowMap.needsUpdate = false; r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.render(view.scene, view.camera)
    names.forEach((n, i) => { (P as unknown as Record<string, unknown>)[n] = own[i] }); r.renderBufferDirect = draw as never; r.resetState(); r.setRenderTarget(to)
    const by: Record<string, number[]> = {}; let over = 0, all = 0
    for (let i = 0; i < Math.min(12, kinds.length); i++) {
      if (!(i & 1)) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + (i >> 1)); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px) }
      let a = 0, b = 0; for (let k = (i & 1) * 2; k < px.length; k += 4) { a += px[k]; b += px[k + 1] }
      over += b; all += a; if (b > w * h * 0.004) by[kinds[i]] = [+(b / w / h).toFixed(3), +(a / b).toFixed(1)]
    }
    gl.readBuffer(gl.COLOR_ATTACHMENT0); view.scene.background = ground; r.setClearColor(clear, alpha); r.setRenderTarget(null); to.dispose()
    return { over: +(over / w / h).toFixed(2), all: +(all / w / h).toFixed(1), kinds: kinds.length, by }
  }
  return { men, muster, sums, reads, stands: () => stands(map) }
}
