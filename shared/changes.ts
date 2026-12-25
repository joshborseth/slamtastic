/** Snapshots go over the line as what is different from the one before. A line keeps their order and loses none, so both ends always know the same last one:
 *  each new line starts with new ends, and one that was never sent does not count.
 *  How long the snapshot is, then for every 64 bytes a byte that says which eighths of them changed, for each such eighth a byte that says which bytes, then those bytes. */
const LONGEST = 65536, now = new Uint8Array(LONGEST + LONGEST / 4)

export class Sent {
  private was: Uint8Array = new Uint8Array()
  /** What to send so that the other end has `next`. */
  pack(next: Uint8Array) {
    const { was } = this, n = next.length, known = Math.min(n, was.length)
    now[0] = n; now[1] = n >> 8
    let o = 2
    for (let block = 0; block < n; block += 64) {
      const top = o++; let eighths = 0
      for (let e = 0; e < 8; e++) {
        const from = block + e * 8, end = Math.min(from + 8, n); let bytes = 0, to = o + 1
        for (let i = from; i < end; i++) if (next[i] !== (i < known ? was[i] : 0)) { bytes |= 1 << (i - from); now[to++] = next[i] }
        if (bytes) { eighths |= 1 << e; now[o] = bytes; o = to }
      }
      now[top] = eighths
    }
    this.was = next
    return now.slice(0, o)
  }
}

export class Heard {
  private was = new Uint8Array()
  /** The whole snapshot again. */
  read(d: Uint8Array) {
    const n = d[0] | (d[1] << 8), next = new Uint8Array(n), { was } = this
    next.set(was.length > n ? was.subarray(0, n) : was)
    let o = 2
    for (let block = 0; block < n; block += 64) {
      const eighths = d[o++]
      for (let e = 0; e < 8; e++) if (eighths & (1 << e)) { const bytes = d[o++]; for (let i = 0; i < 8; i++) if (bytes & (1 << i)) next[block + e * 8 + i] = d[o++] }
    }
    this.was = next
    return next.buffer
  }
}
