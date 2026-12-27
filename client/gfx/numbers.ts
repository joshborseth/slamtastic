/** Three.js remembers what it told the card, to leave out what has not changed. For lists of numbers it does not, and what it keeps of the rest is a loose array that costs a small object for every number. Both are mended here. And what is the same for everything in sight, the air, the light of the place and its pictures, is told to each program once and not again for every material. */
import type { Material, WebGLRenderer } from 'three'

type GL = WebGL2RenderingContext
export type One = { id: string; addr?: WebGLUniformLocation; type?: number; size?: number; cache?: unknown; seq?: One[]; setValue(gl: GL, v: never, textures: unknown): void }
/** How many numbers each kind has: float, vec2, vec3 and vec4, then the square ones. What is left are whole numbers and pictures. */
const WIDE: Record<number, number> = { 0x1406: 1, 0x8b50: 2, 0x8b51: 3, 0x8b52: 4 }, SQUARE: Record<number, number> = { 0x8b5a: 4, 0x8b5b: 9, 0x8b5c: 16 }, WHOLE = new Set([0x1404, 0x1405, 0x8b56, 0x8b53, 0x8b54, 0x8b55])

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
  u.setValue = (gl, v: never, textures) => {
    const list = v as ArrayLike<number> | { toArray(to: Float32Array, at: number): void }[]
    if (typeof list[0] === 'number') for (let i = 0; i < now.length; i++) now[i] = (list as ArrayLike<number>)[i]
    else for (let i = 0; i < u.size!; i++) (list as { toArray(to: Float32Array, at: number): void }[])[i].toArray(now, i * n)
    let same = true; for (let i = 0; i < now.length && same; i++) same = now[i] === had[i]
    if (!same) { had.set(now); send.call(u, gl, now as never, textures) }
  }
}

export type Holder = { value: unknown }
const everywhere = new Set<Holder>()
/** These numbers and pictures are the same for everything that is drawn, and change only between two drawings of the scene. */
export function common<T extends Record<string, Holder>>(all: T) { for (const h of Object.values(all)) everywhere.add(h); return all }

export type Pictures = { allocateTextureUnit(): number; resetTextureUnits?(): void; isReversedDepthBuffer(): boolean } & Record<'setTexture2D' | 'setTexture2DArray' | 'setTexture3D' | 'setTextureCube', (t: unknown, unit: number) => void>
/** Pictures everybody looks at, besides those of `common`. */
const SHOWN = /^(directionalShadowMap|envMap|dfgLUT|lightMap)$/, SEATS = 16
const seats = new Map<string, Pictures>(); let now: Pictures | undefined
/** What puts pictures in their places, as three.js handed it out last, and the shadows it last showed. */
export const hands = { get pictures() { return now }, shadows: null as unknown, drop() { now = undefined; this.shadows = null } }
/** Gives such a picture a place of its own on the card, counted down from the last one, where it stays. The others are laid out from the first on, for each material anew. */
function seat(u: One, last: number) {
  let s = seats.get(u.id)
  if (!s) {
    if (seats.size === SEATS) return
    const unit = last - seats.size
    seats.set(u.id, (s = { allocateTextureUnit: () => unit, isReversedDepthBuffer: () => now!.isReversedDepthBuffer(), setTexture2D: (t, n) => now!.setTexture2D(t, n), setTexture2DArray: (t, n) => now!.setTexture2DArray(t, n), setTexture3D: (t, n) => now!.setTexture3D(t, n), setTextureCube: (t, n) => now!.setTextureCube(t, n) }))
  }
  const mine = s, set = u.setValue
  const shadows = u.id === 'directionalShadowMap'
  u.setValue = (gl, v, textures) => { if (textures !== mine) now = textures as Pictures; if (shadows) hands.shadows = v; set.call(u, gl, v, mine) }
}

export type Program = { id: number; program: WebGLProgram; getUniforms(): { seq: One[]; map: Record<string, One | undefined> }; getAttributes(): Record<string, unknown>; isReady(): boolean }
/** All that is the same everywhere for one program, as if it were a single number. */
export class Gate {
  readonly id = 'uEverywhere'; private frame = -1; private all: [One, Holder][] = []; private own = new Set<One>()
  constructor(private r: WebGLRenderer, readonly program: Program, uniforms: Record<string, Holder>) {
    const gl = r.getContext() as GL, last = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1
    for (const u of program.getUniforms().seq) {
      const h = uniforms[u.id], same = everywhere.has(h); mend(u)
      if ((same || SHOWN.test(u.id)) && !u.seq && !WIDE[u.type!] && !SQUARE[u.type!] && !WHOLE.has(u.type!)) seat(u, last)
      if (same) { this.all.push([u, h]); this.own.add(u) }
    }
  }
  setValue(gl: GL, _: never, textures: unknown) {
    now = textures as Pictures; const { frame } = this.r.info.render; if (frame === this.frame) return
    this.frame = frame; for (const [u, h] of this.all) u.setValue(gl, h.value as never, textures)
  }
  /** What a material still has to tell for itself. */
  list(uniforms: Record<string, Holder>) { return [this, ...this.program.getUniforms().seq.filter(u => u.id in uniforms && !this.own.has(u))] }
}

type Rowed = Material & { id: number; row?: number }
type Kept = { currentProgram?: Program; uniforms?: Record<string, Holder>; uniformsList?: unknown[] | null }
const gates = new WeakMap<Program, Gate>()
/** Goes over these materials and their programs once they are ready. Those that come later cost what they always did. */
export function mendNumbers(r: WebGLRenderer, made: Iterable<Material>) {
  for (const m of made) {
    const k = (r.properties as unknown as { get(m: Material): Kept }).get(m), p = k.currentProgram, all = k.uniforms; if (!p || !all || !p.isReady()) continue
    let g = gates.get(p); if (!g) gates.set(p, (g = new Gate(r, p, all)))
    all[g.id] = { value: 0 }; k.uniformsList = g.list(all); (m as Rowed).row = p.id
  }
}
type Item = { groupOrder: number; renderOrder: number; material: Rowed; materialVariant: number; z: number; id: number }
/** What is drawn by the same program comes one after the other, then what is made of the same. */
export const byMaterial = (a: Material, b: Material) => ((a as Rowed).row ?? 0) - ((b as Rowed).row ?? 0) || (a as Rowed).id - (b as Rowed).id
/** The same for all that three.js draws, and then what is near. */
export const byProgram = (a: Item, b: Item) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || byMaterial(a.material, b.material) || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id
