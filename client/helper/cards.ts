/** What lies behind the name on a player's card: twenty painted grounds, 4 to 1, made from code so they cost nothing to load. The helper paints them, client/ui/cardart.ts asks for them. */

type G = OffscreenCanvasRenderingContext2D
const W = 960, H = 240
/** This thread paints by itself. The graphics card is busy with a map just when everybody's cards are wanted, and would take seconds for each. */
const pen = (c: OffscreenCanvas) => c.getContext('2d', { willReadFrequently: true })!
const random = (n: number) => () => (n = (n * 48271) % 2147483647) / 2147483647
/** Smooth noise, 0 to 1. */
const noise = (seed: number) => {
  const r = random(seed), t = Array.from({ length: 4096 }, r), at = (x: number, y: number) => t[((x & 63) + (y & 63) * 64)], s = (v: number) => v * v * (3 - 2 * v)
  const one = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v }
  return (x: number, y: number, deep = 4) => { let a = 0, w = 0.5, all = 0; for (let i = 0; i < deep; i++) { a += one(x, y) * w; all += w; x = x * 2.03 + 7; y = y * 2.03 + 3; w *= 0.5 } return a / all }
}
const fade = (g: G, stops: [number, string][], x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const f = g.createLinearGradient(x0, y0, x1, y1); for (const [k, c] of stops) f.addColorStop(k, c); g.fillStyle = f; g.fillRect(0, 0, W, H) }
const glow = (g: G, x: number, y: number, r: number, c: string, k = 1) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, c); f.addColorStop(1, `${c.slice(0, 7)}00`); g.globalAlpha = k; g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1 }
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill() }
/** Every pixel its own colour, at half size and then drawn up. */
const field = (g: G, f: (x: number, y: number) => [number, number, number]) => {
  const c = new OffscreenCanvas(W / 2, H / 2)
  const q = pen(c), im = q.createImageData(c.width, c.height)
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const v = f(x * 2, y * 2); im.data[i] = v[0]; im.data[i + 1] = v[1]; im.data[i + 2] = v[2]; im.data[i + 3] = 255 }
  q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H)
}
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, k))) as [number, number, number]
const ramp = (list: number[][]) => (k: number) => { const x = Math.max(0, Math.min(0.9999, k)) * (list.length - 1), i = Math.floor(x); return mix(list[i], list[i + 1], x - i) }
const ridge = (g: G, c: string, y: number, high: number, rough: number, seed: number) => { const n = noise(seed); g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, y - n(x * rough, seed % 50, 5) * high); g.lineTo(W, H); g.fill() }
const palm = (g: G, x: number, y: number, s: number, lean: number) => {
  g.lineCap = 'round'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * s * 0.2, y - s * 0.5, x + lean * s * 0.5, y - s); g.stroke()
  for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.02 + i * 0.12), l = s * (0.42 + (i % 3) * 0.06), ex = x + lean * s * 0.5 + Math.cos(a) * l, ey = y - s + Math.sin(a) * l * 0.6 + l * 0.42; g.lineWidth = s * 0.045; g.beginPath(); g.moveTo(x + lean * s * 0.5, y - s); g.quadraticCurveTo(x + lean * s * 0.5 + Math.cos(a) * l * 0.6, y - s + Math.sin(a) * l * 0.75 - l * 0.12, ex, ey); g.stroke() }
}
const camo = (g: G, seed: number, colours: string[], cell = 0) => { const n = noise(seed), rgb = colours.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]); field(g, (x, y) => { const u = cell ? Math.floor(x / cell) * cell : x, v = cell ? Math.floor(y / cell) * cell : y; for (let i = rgb.length - 1; i > 0; i--) if (n(u * 0.011 + i * 9, v * 0.017 + i * 5, 3) > 0.56) return rgb[i]; return rgb[0] }) }

const ART: ((g: G) => void)[] = [
  // Slate
  g => { fade(g, [[0, '#2a3542'], [1, '#141b23']], 0, 0, W, H); const r = random(5); for (let i = 0; i < 26; i++) { const x = r() * W, w = 30 + r() * 150; poly(g, `rgba(${r() > 0.5 ? '170,200,225' : '0,0,0'},${0.03 + r() * 0.06})`, x, 0, x + w, 0, x + w - 90, H, x - 90, H) } },
  // Signal
  g => { fade(g, [[0, '#ffe11a'], [1, '#f7c600']]); for (const [x, w] of [[520, 90], [650, 46], [732, 22], [780, 12]]) poly(g, '#0b0f14', x + 42, 0, x + w + 42, 0, x + w, H, x, H); poly(g, '#0b0f14', 860, 0, W, 0, W, H, 818, H) },
  // Blueprint
  g => {
    fade(g, [[0, '#1550a8'], [1, '#0c3476']]); g.strokeStyle = 'rgba(190,220,255,.16)'; g.lineWidth = 1
    for (let x = 0; x < W; x += 20) { g.globalAlpha = x % 100 ? 0.6 : 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() } for (let y = 0; y < H; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() } g.globalAlpha = 1
    g.strokeStyle = 'rgba(225,240,255,.85)'; g.lineWidth = 2.4
    for (const s of [-1, 1]) { const x = 690 + s * 62; g.beginPath(); g.roundRect(x - 40, 26, 80, 130, 38); g.stroke(); g.beginPath(); g.moveTo(x - 24, 156); g.lineTo(x - 34, 200); g.lineTo(x + 34, 200); g.lineTo(x + 24, 156); g.stroke(); g.beginPath(); g.arc(x, 70, 17, 0, 7); g.stroke() }
    g.lineWidth = 1.2; g.beginPath(); g.moveTo(560, 26); g.lineTo(560, 200); g.moveTo(552, 26); g.lineTo(568, 26); g.moveTo(552, 200); g.lineTo(568, 200); g.moveTo(588, 220); g.lineTo(792, 220); g.moveTo(588, 212); g.lineTo(588, 228); g.moveTo(792, 212); g.lineTo(792, 228); g.moveTo(752, 70); g.lineTo(850, 40); g.lineTo(930, 40); g.stroke()
  },
  // Red Alert
  g => { fade(g, [[0, '#b1121c'], [1, '#e8301f']]); for (let i = 0; i < 24; i += 2) { const a = (i / 24) * 6.283, b = ((i + 1) / 24) * 6.283; poly(g, 'rgba(70,0,8,.42)', 700, 130, 700 + Math.cos(a) * 1000, 130 + Math.sin(a) * 1000, 700 + Math.cos(b) * 1000, 130 + Math.sin(b) * 1000) } glow(g, 700, 130, 260, '#ff8a5a', 0.7) },
  // Hazard
  g => { g.fillStyle = '#f5b800'; g.fillRect(0, 0, W, H); for (let x = -200; x < W + 200; x += 150) poly(g, '#15161a', x + 80, 0, x + 155, 0, x + 75, H / 2, x + 155, H, x + 80, H, x, H / 2); const r = random(9); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '40,34,20' : '235,225,200'},${r() * 0.35})`; g.fillRect(r() * W, r() * H, r() * r() * 26, 1 + r() * 2) } },
  // Contour
  g => { const n = noise(23); field(g, (x, y) => { const v = n(x * 0.0065, y * 0.0085, 3) * 15, d = Math.abs(v - Math.round(v)), l = 1 - Math.min(1, d / 0.09), base = mix([16, 52, 42], [42, 116, 78], v / 13); return mix(base, [186, 236, 168], l * (Math.round(v) % 4 ? 0.42 : 0.9)) }) },
  // Blue Hour
  g => { fade(g, [[0, '#0c1c4a'], [0.45, '#2d4fa0'], [0.72, '#e58fa0'], [1, '#ffd0a0']]); const r = random(31); for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.9})`; g.fillRect(r() * W, r() * 110, 1.6, 1.6) } glow(g, 742, 52, 90, '#dfe9ff', 0.5); g.fillStyle = '#f3f6ff'; g.beginPath(); g.arc(742, 52, 24, 0, 7); g.fill(); ridge(g, '#33457e', 206, 120, 0.006, 77); ridge(g, '#1a2755', 228, 100, 0.01, 41); ridge(g, '#0a1130', 252, 70, 0.02, 12) },
  // Gold Coast
  g => {
    fade(g, [[0, '#2b6fb8'], [0.4, '#ffb45c'], [0.62, '#ff7a3a'], [0.63, '#c4532f'], [1, '#2f2a52']]); glow(g, 690, 146, 300, '#ffe9a8', 0.9); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(690, 150, 36, Math.PI, 0); g.fill()
    const r = random(3); for (let i = 0; i < 150; i++) { const y = 152 + r() ** 1.4 * 88, w = (6 + r() * 60) * ((y - 130) / 60); g.fillStyle = `rgba(255,214,140,${0.12 + r() * 0.5})`; g.fillRect(690 + (r() - 0.5) * (60 + (y - 150) * 4) - w / 2, y, w, 2) }
    g.strokeStyle = '#120f26'; palm(g, 868, 250, 190, -0.5); palm(g, 918, 256, 150, 0.35); palm(g, 520, 262, 110, 0.4)
  },
  // Night Shift
  g => {
    fade(g, [[0, '#101a3a'], [0.7, '#3a2a62'], [1, '#7a3a68']]); const r = random(17)
    for (let x = 0; x < W;) { const w = 26 + r() * 62, h = 46 + r() * 100; g.fillStyle = '#0c1026'; g.fillRect(x, H - h, w, h); for (let u = x + 6; u < x + w - 7; u += 11) for (let v = H - h + 8; v < H - 6; v += 13) if (r() > 0.62) { g.fillStyle = r() > 0.8 ? '#8fe0ff' : '#ffcf6b'; g.globalAlpha = 0.4 + r() * 0.6; g.fillRect(u, v, 5, 6); g.globalAlpha = 1 } x += w + r() * 10 }
    g.strokeStyle = '#080a18'; g.lineWidth = 9; g.beginPath(); g.moveTo(640, H); g.lineTo(640, 34); g.moveTo(560, 48); g.lineTo(860, 34); g.moveTo(640, 14); g.lineTo(820, 36); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(790, 36); g.lineTo(790, 118); g.stroke(); glow(g, 640, 14, 30, '#ff3b2f', 1); glow(g, 858, 34, 26, '#ff3b2f', 1)
  },
  // Forge
  g => { const n = noise(51), hot = ramp([[20, 8, 8], [60, 12, 8], [190, 44, 10], [255, 138, 24], [255, 236, 150]]); field(g, (x, y) => { const v = Math.abs(n(x * 0.012, y * 0.014, 5) - 0.5) * 2; return hot(Math.max(0, 1 - v * 5.2) ** 1.5 + n(x * 0.004 + 9, y * 0.006, 2) * 0.24) }) },
  // Carbon
  g => { g.fillStyle = '#14171b'; g.fillRect(0, 0, W, H); for (let y = 0, j = 0; y < H; y += 12, j++) for (let x = -24 + (j % 4) * 12; x < W; x += 48) { const f = g.createLinearGradient(x, y, x + 24, y); f.addColorStop(0, '#20252b'); f.addColorStop(0.5, '#4a535d'); f.addColorStop(1, '#20252b'); g.fillStyle = f; g.fillRect(x, y, 23, 11) } const f = g.createLinearGradient(420, 0, 820, H); f.addColorStop(0, '#fff0'); f.addColorStop(0.5, '#ffffff38'); f.addColorStop(1, '#fff0'); g.fillStyle = f; g.fillRect(0, 0, W, H); poly(g, '#ff4a22', 896, 0, 912, 0, 870, H, 854, H) },
  // Digital
  g => camo(g, 88, ['#0f5c63', '#0a3a44', '#2ba89a', '#d6e6c8'], 12),
  // Radar
  g => {
    fade(g, [[0, '#06281c'], [1, '#03130e']]); g.save(); g.translate(690, 128); const f = g.createConicGradient(-1.1, 0, 0); f.addColorStop(0, '#39ff9a00'); f.addColorStop(0.72, '#39ff9a00'); f.addColorStop(1, '#39ff9ab0'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill()
    g.strokeStyle = 'rgba(90,255,170,.42)'; g.lineWidth = 2; for (const r of [50, 100, 150, 200, 250]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke() } g.beginPath(); g.moveTo(-700, 0); g.lineTo(300, 0); g.moveTo(0, -200); g.lineTo(0, 200); g.stroke(); g.restore()
    for (const [x, y] of [[770, 74], [632, 60], [742, 190], [842, 150], [560, 160]]) { glow(g, x, y, 24, '#7dffbf', 1); g.fillStyle = '#d8ffea'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill() }
  },
  // Sunburst
  g => { g.fillStyle = '#0d6f78'; g.fillRect(0, 0, W, H); const c = ['#ff8a1f', '#ffd25a', '#1398a0', '#fff1cf']; for (let i = 0; i < 40; i++) { const a = Math.PI + (i / 40) * Math.PI, b = Math.PI + ((i + 1) / 40) * Math.PI; poly(g, c[i % 4], 700, 262, 700 + Math.cos(a) * 1000, 262 + Math.sin(a) * 1000, 700 + Math.cos(b) * 1000, 262 + Math.sin(b) * 1000) } g.fillStyle = '#e8371f'; g.beginPath(); g.arc(700, 262, 128, 0, 7); g.fill() },
  // Storm Front
  g => {
    const n = noise(64), sky = ramp([[14, 10, 38], [52, 34, 100], [110, 84, 176], [208, 190, 246]]); field(g, (x, y) => sky(n(x * 0.0055 + n(x * 0.01, y * 0.02, 2), y * 0.013, 5) * 1.25 - 0.22 + Math.max(0, 1 - Math.hypot(x - 716, y - 60) / 230) * 0.42)); const r = random(77)
    const strike = (x: number, y: number, w: number, end: number) => { g.strokeStyle = '#f4eeff'; g.shadowColor = '#b48cff'; g.shadowBlur = 24; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); while (y < end) { x += (r() - 0.46) * 40; y += 14 + r() * 20; g.lineTo(x, y); if (r() > 0.8 && w > 2) { g.stroke(); strike(x, y, w * 0.45, y + 50 + r() * 50); g.lineWidth = w; g.beginPath(); g.moveTo(x, y) } } g.stroke(); g.shadowBlur = 0 }
    strike(700, -10, 5, H)
  },
  // Splinter
  g => { g.fillStyle = '#7b8a5a'; g.fillRect(0, 0, W, H); const r = random(202), c = ['#34402a', '#b7a878', '#1d2419', '#566a3c']; for (let i = 0; i < 74; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, l = 60 + r() * 130; poly(g, c[i % 4], x, y, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.55, x + Math.cos(a + 0.5) * l * 0.9, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a + 2.2) * l * 0.35, y + Math.sin(a + 2.2) * l * 0.3) } },
  // Checkpoint
  g => { fade(g, [[0, '#e63329'], [1, '#a8131b']], 0, 0, W, 0); const s = 40; for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { const x = 560 + i * s - j * 9, y = j * s; if (i > 6 || (i * 7 + j * 5) % 7 > 5 - i) poly(g, (i + j) % 2 ? '#0b0f14' : '#f4f1ea', x, y, x + s, y, x + s - 9, y + s, x - 9, y + s) } },
  // Afterburner
  g => { fade(g, [[0, '#0a1430'], [1, '#050812']]); const r = random(8); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 210; i++) { const y = r() * H, k = 1 - Math.abs(y - 128) / 128, x = 860 - r() * 90, l = (180 + r() * 620) * (0.25 + k), f = g.createLinearGradient(x - l, 0, x, 0); f.addColorStop(0, '#1238ff00'); f.addColorStop(0.55, r() > 0.4 ? '#2f6bff66' : '#ff5a1f66'); f.addColorStop(1, k > 0.72 ? '#ffe9b0' : '#ff8a3a'); g.fillStyle = f; g.fillRect(x - l, y, l, 1 + r() * 4 * k) } glow(g, 858, 128, 170, '#ffb45c', 0.9); g.globalCompositeOperation = 'source-over' },
  // Deep Water
  g => { const r = random(93), p = Array.from({ length: 90 }, () => [r() * (W + 160) - 80, r() * (H + 120) - 60]), sea = ramp([[4, 58, 88], [8, 120, 142], [40, 196, 196], [214, 255, 244]]); field(g, (x, y) => { let a = 1e9, b = 1e9; for (const q of p) { const d = Math.hypot(q[0] - x, (q[1] - y) * 1.4); if (d < a) { b = a; a = d } else if (d < b) b = d } const e = Math.max(0, 1 - (b - a) / 26); return sea(0.18 + (1 - y / H) * 0.32 + e ** 3 * 0.62) }) },
  // Medal Case
  g => { fade(g, [[0, '#4a1020'], [1, '#22060e']]); const n = random(66); for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(255,190,190,${n() * 0.05})`; g.fillRect(n() * W, n() * H, 1.4, 4) } const c = [['#1f6bd6', '#f4f1ea', '#d9232e'], ['#f7c600', '#0b0f14', '#f7c600'], ['#2ba36a', '#f4f1ea', '#2ba36a'], ['#6b4bd6', '#ffcf6b', '#6b4bd6'], ['#d9232e', '#f7c600', '#d9232e'], ['#f4f1ea', '#1f6bd6', '#f4f1ea']]; c.forEach((l, i) => { const x = 520 + (i % 3) * 132, y = 54 + Math.floor(i / 3) * 72; g.fillStyle = '#0006'; g.fillRect(x + 4, y + 6, 116, 54); [0, 1, 2, 1, 0].forEach((k, j) => { g.fillStyle = l[k] ?? l[0]; g.fillRect(x + [0, 26, 44, 72, 90][j], y, [26, 18, 28, 18, 26][j], 54) }); const f = g.createLinearGradient(0, y, 0, y + 54); f.addColorStop(0, '#ffffff40'); f.addColorStop(0.5, '#ffffff00'); f.addColorStop(1, '#00000059'); g.fillStyle = f; g.fillRect(x, y, 116, 54) }) },
]
export function paintCard(i: number) { const c = new OffscreenCanvas(W, H); (ART[i] ?? ART[0])(pen(c)); return c.convertToBlob({ type: 'image/webp', quality: 0.86 }).catch(() => c.convertToBlob({ type: 'image/png' })) }
