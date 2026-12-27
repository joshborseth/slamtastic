/** What sticks to the lens: dust and wipes, blood, and rain. Painted once, in the helper. */
export type Sheet = { d: Uint8Array<ArrayBuffer>; w: number; h: number }
export const sheet = (d: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>, w: number, h: number): Sheet => ({ d: new Uint8Array(d.buffer), w, h })
export const paper = (w: number, h: number) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!

/** Specks and wiped streaks on the glass, seen only where bright light falls on it. */
export function dirt() {
  const g = paper(512, 288); let n = 7
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 288); g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 150; i++) {
    const x = rnd() * 512, y = rnd() * 288, r = 2 + rnd() ** 3 * 26, a = 0.03 + rnd() * 0.13, q = g.createRadialGradient(x, y, r * 0.2, x, y, r)
    q.addColorStop(0, `rgba(255,250,240,${a * 0.7})`); q.addColorStop(0.8, `rgba(255,245,230,${a})`); q.addColorStop(1, 'rgba(255,240,220,0)')
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,250,240,${0.02 + rnd() * 0.05})`; g.lineWidth = 0.5 + rnd() * 1.5; const x = rnd() * 512, y = rnd() * 288, a = -0.5 + rnd(), l = 20 + rnd() * 90; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
  return sheet(g.getImageData(0, 0, 512, 288).data, 512, 288)
}

/** How far out a spot of the picture lies: 0 in the middle, 1 at its edges, along a frame with round corners. The same as `rimAt` in lens.ts. */
const out = (u: number, v: number) => (u ** 6 + v ** 6) ** (1 / 6)
/** Blood on the eye: spatter that lies thick at the rim and never reaches the middle two thirds, where one looks for people. Red says how soon a spot shows, green how thick it is. */
export function blood() {
  const W = 1024, H = 576, g = paper(W, H); let n = 11
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'
  // No splash is an ellipse: big ones have lobes, and drag a thinning tail behind them.
  const drop = (x: number, y: number, r: number, long: number, a: number) => {
    if (out((x / W - 0.5) * 2, (y / H - 0.5) * 2) < 0.72 + (r / H) * 3) return
    g.beginPath()
    if (r < 1.6) { g.ellipse(x, y, r * long, r, a, 0, 6.283); g.fill(); return }
    const p = rnd() * 6.283, q = rnd() * 6.283, tail = r * (1 + rnd() * 2.2), cos = Math.cos(a), sin = Math.sin(a)
    for (let i = 0; i <= 36; i++) {
      const w = (i / 36) * 6.283, k = 1 + 0.17 * Math.sin(w * 3 + p) + 0.1 * Math.sin(w * 5 + q), u = Math.cos(w) * r * long * k - Math.max(0, -Math.cos(w)) ** 9 * tail, v = Math.sin(w) * r * k * (Math.cos(w) < 0 ? 1 - Math.cos(w) ** 2 * 0.5 : 1)
      g.lineTo(x + u * cos - v * sin, y + u * sin + v * cos)
    }
    g.fill()
  }
  // Fine spray in gusts from the rim, each drop stretched along its flight, most of them tiny.
  for (let i = 0; i < 30; i++) {
    const a = rnd() * 6.283, x = W / 2 + Math.cos(a) * W * (0.5 + rnd() * 0.08), y = H / 2 + Math.sin(a) * H * (0.52 + rnd() * 0.12), to = Math.atan2(H / 2 - y, W / 2 - x) + (rnd() - 0.5) * 1.1, much = 40 + rnd() * 150
    for (let k = 0; k < much; k++) {
      const w = to + (rnd() + rnd() - 1) * 0.75, far = 6 + (rnd() ** 1.7) * 230, r = (0.5 + rnd() ** 7 * 9) * (1.25 - far / 260)
      if (r > 0.35) drop(x + Math.cos(w) * far, y + Math.sin(w) * far, r, 1 + rnd() * 1.6, w)
    }
    // Where it hit it runs together.
    for (let k = 0; k < 9; k++) { const w = rnd() * 6.283, far = rnd() * 24; drop(x + Math.cos(w) * far * 1.6, y + Math.sin(w) * far, 3 + rnd() * 10, 1 + rnd() * 0.7, to) }
  }
  // Softened copy tells how deep inside a drop a spot is. Done in JS instead of ctx.filter because Safari OffscreenCanvas workers do not reliably support canvas filters.
  const hard = g.getImageData(0, 0, W, H), d = hard.data
  const a = new Float32Array(W * H), b = new Float32Array(W * H), r = 4, span = r * 2 + 1
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4]
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      const row = y * W; let sum = a[row] * (r + 1)
      for (let x = 1; x <= r; x++) sum += a[row + x]
      for (let x = 0; x < W; x++) { b[row + x] = sum / span; sum += a[row + Math.min(W - 1, x + r + 1)] - a[row + Math.max(0, x - r)] }
    }
    for (let x = 0; x < W; x++) {
      let sum = b[x] * (r + 1)
      for (let y = 1; y <= r; y++) sum += b[y * W + x]
      for (let y = 0; y < H; y++) { a[y * W + x] = sum / span; sum += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x] }
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x, i = k * 4, far = Math.min(1, Math.max(0, (out((x / W - 0.5) * 2, (y / H - 0.5) * 2) - 0.66) / 0.34)); d[i] = (d[i] / 255) * (70 + 185 * far); d[i + 1] = Math.round(a[k]); d[i + 2] = 0; d[i + 3] = 255 }
  return sheet(d, W, H)
}

/** Raindrops. Red and green say how the glass leans, so the world stands on its head in each drop. Blue tells the drops apart, alpha is where they are. */
export function drops() {
  const W = 1024, H = 576, d = new Uint8Array(W * H * 4).fill(128), all: [number, number, number][] = []; let n = 19
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < W * H; i++) d[i * 4 + 3] = 0
  for (let tries = 0; tries < 1500; tries++) {
    const x = rnd() * W, y = rnd() * H, r = 2.2 + rnd() ** 5 * 21, id = Math.floor(rnd() * 255), a = rnd() * 6.283, b = rnd() * 6.283
    if (all.some(([u, v, s]) => Math.hypot(u - x, v - y) < s + r + 7)) continue
    all.push([x, y, r])
    for (let py = Math.max(0, Math.floor(y - r - 4)); py < Math.min(H, y + r + 4); py++) for (let px = Math.max(0, Math.floor(x - r - 4)); px < Math.min(W, x + r + 4); px++) {
      // No drop is quite round, and the big ones hang.
      const dx = px - x, dy = py - y, w = Math.atan2(dy, dx), size = r * (1 + 0.1 * Math.sin(w * 2 + a) + 0.06 * Math.sin(w * 3 + b)), k = Math.hypot(dx, dy * (dy < 0 ? 1 - r * 0.008 : 1)) / size, i = (py * W + px) * 4, lean = Math.min(k, 1) ** 1.6
      d[i] = 128 + (dx / Math.max(1, r * k)) * lean * 127; d[i + 1] = 128 + (dy / Math.max(1, r * k)) * lean * 127; d[i + 2] = id; d[i + 3] = Math.max(0, Math.min(1, (1.04 - k) * r * 0.6)) * 255
    }
  }
  return sheet(d, W, H)
}
