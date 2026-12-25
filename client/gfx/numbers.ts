/** Three.js remembers what it told the card, to leave out what has not changed. For lists of numbers it does not, and what it keeps of the rest is a loose array that costs a small object for every number. Both are mended here, a few hundred calls and fifty kilobytes a frame. */
import type { WebGLRenderer } from 'three'

type One = { addr?: WebGLUniformLocation; type?: number; size?: number; cache?: unknown; seq?: One[]; setValue(gl: WebGL2RenderingContext, v: never, textures: unknown): void }
/** How many numbers each kind has: float, vec2, vec3 and vec4, then the square ones. */
const WIDE: Record<number, number> = { 0x1406: 1, 0x8b50: 2, 0x8b51: 3, 0x8b52: 4 }, SQUARE: Record<number, number> = { 0x8b5a: 4, 0x8b5b: 9, 0x8b5c: 16 }

function mend(u: One) {
  if (u.seq) { u.seq.forEach(mend); return }
  const n = WIDE[u.type!] ?? SQUARE[u.type!]; if (!n) return
  if (u.size === undefined) {
    // Most of what is sent are matrices, and most of those are the same as before: that has to be seen quickly.
    if (n === 16 || n === 9) {
      const had = new Float64Array(n).fill(NaN), send = new Float32Array(n)
      u.setValue = (gl, m: { elements: number[] }) => {
        const e = m.elements; let i = 0; while (i < n && had[i] === e[i]) i++; if (i === n) return
        for (i = 0; i < n; i++) { had[i] = e[i]; send[i] = e[i] }
        if (n === 16) gl.uniformMatrix4fv(u.addr!, false, send); else gl.uniformMatrix3fv(u.addr!, false, send)
      }
    } else u.cache = new Float64Array(n).fill(NaN)
    return
  }
  const had = new Float32Array(n * u.size).fill(NaN), now = new Float32Array(had.length), send = u.setValue
  u.setValue = function (gl, v: never, textures) {
    const list = v as ArrayLike<number> | { toArray(to: Float32Array, at: number): void }[]
    if (typeof list[0] === 'number') for (let i = 0; i < now.length; i++) now[i] = (list as ArrayLike<number>)[i]
    else for (let i = 0; i < u.size!; i++) (list as { toArray(to: Float32Array, at: number): void }[])[i].toArray(now, i * n)
    let same = true; for (let i = 0; i < now.length && same; i++) same = now[i] === had[i]
    if (!same) { had.set(now); send.call(u, gl, now as never, textures) }
  }
}

const done = new WeakSet<object>()
/** For every program that is ready. Those that come later cost what they always did. */
export function mendNumbers(r: WebGLRenderer) {
  for (const p of (r.info.programs ?? []) as unknown as { getUniforms(): One; isReady(): boolean }[]) if (!done.has(p) && p.isReady()) { done.add(p); mend(p.getUniforms()) }
}
