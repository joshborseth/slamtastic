/** Makes one shape of several, like three.js does it, but a list at a time: a gun with its parts on it has twenty thousand corners, and somebody may be playing. */
import * as THREE from 'three'

type List = THREE.BufferAttribute | THREE.InterleavedBufferAttribute
/** The numbers as they are stored: where they lie, how far one corner is from the next, and where the first begins. */
const stored = (a: List) => a instanceof THREE.InterleavedBufferAttribute ? { from: a.data.array, step: a.data.stride, at: a.offset } : { from: a.array, step: a.itemSize, at: 0 }

/** All of these have to be made of the same lists of the same kind. Hands back after each list. */
export function* joined(all: readonly THREE.BufferGeometry[]): Generator<void, THREE.BufferGeometry> {
  const g = new THREE.BufferGeometry(), [first] = all, corners = all.reduce((n, x) => n + x.attributes.position.count, 0)
  if (all.some(x => !x.index !== !first.index || Object.keys(x.attributes).sort().join() !== Object.keys(first.attributes).sort().join())) throw new Error('These shapes do not go together')
  if (first.index) {
    const to = new (corners > 65535 ? Uint32Array : Uint16Array)(all.reduce((n, x) => n + x.index!.count, 0)); let n = 0, on = 0
    for (const x of all) { const { array, count } = x.index!; for (let i = 0; i < count; i++) to[n++] = array[i] + on; on += x.attributes.position.count }
    g.setIndex(new THREE.BufferAttribute(to, 1)); yield
  }
  for (const name in first.attributes) {
    const like = first.attributes[name] as List, { itemSize: size, normalized } = like, Kind = like.array.constructor as new (n: number) => THREE.TypedArray, to = new Kind(corners * size); let n = 0
    for (const x of all) {
      const a = x.attributes[name] as List, { from, step, at } = stored(a), { count } = a
      if (from.constructor !== Kind || a.itemSize !== size || a.normalized !== normalized) throw new Error(`These shapes do not go together: ${name}`)
      for (let i = 0; i < count; i++) for (let c = 0, o = i * step + at; c < size; c++) to[n++] = from[o + c]
    }
    g.setAttribute(name, new THREE.BufferAttribute(to, size, normalized)); yield
  }
  return g
}
