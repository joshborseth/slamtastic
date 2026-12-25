/** A bad line, to feel the game through: `bun tools/lag.ts [round trip ms] [jitter ms] [hiccup share]` listens on 5191 (`AT`) and passes everything to 5190 (`TO`). */
const [trip = 80, jitter = 10, hiccups = 0.005] = process.argv.slice(2).map(Number), AT = +(process.env.AT ?? 5191), TO = +(process.env.TO ?? 5190)
type Side = { queue: { at: number; data: Uint8Array }[]; last: number; to: (d: Uint8Array) => void; done: boolean }
const sides = new Set<Side>()
// Order is kept, as on a real line: one late packet holds up all behind it.
const later = (s: Side, d: Uint8Array) => { s.last = Math.max(s.last, performance.now() + trip / 2 + Math.random() * jitter + (Math.random() < hiccups ? 60 + Math.random() * 120 : 0)); s.queue.push({ at: s.last, data: new Uint8Array(d) }) }
setInterval(() => { const now = performance.now(); for (const s of sides) { while (s.queue.length && s.queue[0].at <= now) s.to(s.queue.shift()!.data); if (s.done && !s.queue.length) sides.delete(s) } }, 1)
type End = { up: Side; down: Side; peer: import('bun').Socket<End> | null }
Bun.listen<End>({
  hostname: '127.0.0.1', port: AT,
  socket: {
    open(a) {
      const wait: Uint8Array[] = []
      const send = (get: () => import('bun').Socket<End> | null) => { let rest: Uint8Array[] = []; return (d: Uint8Array) => { rest.push(d); const w = get(); while (w && rest.length) { const n = w.write(rest[0]); if (n < rest[0].length) { if (n > 0) rest[0] = rest[0].subarray(n); break } rest.shift() } } }
      a.data = { peer: null, up: { queue: [], last: 0, to: send(() => a.data.peer), done: false }, down: { queue: [], last: 0, to: send(() => a), done: false } }
      sides.add(a.data.up); sides.add(a.data.down); void wait
      void Bun.connect<End>({ hostname: '127.0.0.1', port: TO, socket: { open(b) { b.data = a.data; a.data.peer = b }, data(_, d) { later(a.data.down, d) }, close() { a.data.down.done = true; setTimeout(() => a.end(), trip + 200) }, drain() { a.data.up.to(new Uint8Array()) }, error() {} } })
    },
    data(a, d) { later(a.data.up, d) }, close(a) { a.data.up.done = true; a.data.peer?.end() }, drain(a) { a.data.down.to(new Uint8Array()) }, error() {},
  },
})
console.log(`${trip} ms and up to ${jitter * 2} more, on http://127.0.0.1:${AT}`)
