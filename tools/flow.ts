/** The shortest ways from everywhere to some places, on any net of ways: for each place who can get there, `from` where at what `cost`, those of place n between start[n] and start[n + 1]. */
export type Net = { start: Int32Array; from: Int32Array; cost: Float32Array }
export const NEVER = 1e9
let keys = new Float32Array(0), ids = new Int32Array(0)
/** `left` is what the way still costs from each place, `next` the place to go to from there, or -1. */
export function flow({ start, from, cost }: Net, goals: ArrayLike<number>) {
  if (keys.length <= from.length + goals.length) { keys = new Float32Array(from.length + goals.length + 1); ids = new Int32Array(keys.length) }
  const many = start.length - 1, left = new Float32Array(many).fill(NEVER), next = new Int32Array(many).fill(-1); let n = 0
  for (let g = 0; g < goals.length; g++) { left[goals[g]] = 0; keys[n] = 0; ids[n++] = goals[g] }
  // A heap: the nearest place is always the first in the list.
  while (n) {
    const d = keys[0], b = ids[0], key = keys[--n], id = ids[n]
    for (let i = 0; ;) { let k = i * 2 + 1; if (k < n && k + 1 < n && keys[k + 1] < keys[k]) k++; if (k >= n || keys[k] >= key) { keys[i] = key; ids[i] = id; break } keys[i] = keys[k]; ids[i] = ids[k]; i = k }
    if (d > left[b]) continue
    for (let o = start[b], end = start[b + 1]; o < end; o++) {
      const a = from[o], to = Math.fround(d + cost[o])
      if (to >= left[a]) continue
      left[a] = to; next[a] = b
      let i = n++
      while (i) { const p = (i - 1) >> 1; if (keys[p] <= to) break; keys[i] = keys[p]; ids[i] = ids[p]; i = p }
      keys[i] = to; ids[i] = a
    }
  }
  return { left, next }
}
