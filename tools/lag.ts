/** Bad lines, to feel the game through: `bun tools/lag.ts [round trip ms, one or more with commas] [jitter ms] [share of packets lost]` listens on 5191 (`AT`)
 *  and passes everything to 5190 (`TO`). With more than one trip each new line gets the next. What is lost comes a round trip and 50 ms later, and holds up all behind it,
 *  as on a real line. While it runs: `stall [ms]` lets nothing through for so long, `cut` ends all lines, `dark` leaves them standing and lets nothing through any more. */
const [trips = '80', jitter = '10', loss = '0.005'] = process.argv.slice(2), TRIPS = trips.split(',').map(Number), AT = +(process.env.AT ?? 5191), TO = +(process.env.TO ?? 5190)
export type Socket = import('bun').Socket<End>
/** One way of a line. `rest` is what the other end would not take yet. */
type Way = { queue: { at: number; data: Uint8Array }[]; last: number; to: Socket | null; rest: Uint8Array[]; over: boolean }
type End = { trip: number; up: Way; down: Way; dark: boolean }
const ends = new Set<End>(); let made = 0, stalled = 0
const way = (to: Socket | null): Way => ({ queue: [], last: 0, to, rest: [], over: false })
function later(e: End, w: Way, d: Uint8Array) {
  w.last = Math.max(w.last, performance.now() + e.trip / 2 + Math.random() ** 2 * +jitter * 2 + (Math.random() < +loss ? e.trip + 50 : 0)); w.queue.push({ at: w.last, data: new Uint8Array(d) })
}
function flush(w: Way) { while (w.to && w.rest.length) { const n = w.to.write(w.rest[0]); if (n < w.rest[0].length) { if (n > 0) w.rest[0] = w.rest[0].subarray(n); return } w.rest.shift() } if (w.over && !w.queue.length) w.to?.end() }
setInterval(() => {
  const now = performance.now(); if (now < stalled) return
  for (const e of ends) if (!e.dark) for (const w of [e.up, e.down]) if (w.to && (w.queue[0]?.at <= now || w.over)) { while (w.queue.length && w.queue[0].at <= now) w.rest.push(w.queue.shift()!.data); flush(w) }
}, 1)
Bun.listen<End>({
  hostname: '127.0.0.1', port: AT,
  socket: {
    open(a) {
      const e: End = (a.data = { trip: TRIPS[made++ % TRIPS.length], up: way(null), down: way(a), dark: false }); ends.add(e)
      void Bun.connect<End>({ hostname: '127.0.0.1', port: TO, socket: { open(b) { b.data = e; e.up.to = b }, data(_, d) { later(e, e.down, d) }, close() { e.down.over = true }, drain() { flush(e.up) }, error() {} } }).catch(() => a.end()) // Nobody there: say so, as a real server's machine would.
    },
    data(a, d) { later(a.data, a.data.up, d) }, close(a) { a.data.up.over = true; if (a.data.dark) a.data.up.to?.end(); setTimeout(() => ends.delete(a.data), 5000) }, drain(a) { flush(a.data.down) }, error() {},
  },
})
console.log(`${trips} ms there and back, listening on http://127.0.0.1:${AT}`)
for await (const line of console) {
  const [what, ms] = line.trim().split(' ')
  if (what === 'stall') stalled = performance.now() + +(ms ?? 1000); else if (what === 'dark') for (const e of ends) e.dark = true; else if (what === 'cut') for (const e of ends) { e.up.to?.end(); e.down.to?.end() }
}
