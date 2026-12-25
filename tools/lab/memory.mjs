/** What a match keeps on the graphics card: steps for the picture taker. It joins a match on `MAP2` and prints every size of texture and which materials hold them.
 *  Everything together should stay under 700 MB: a card that runs full throws the whole picture away. */
const map = process.env.MAP2 ?? 'foundry'
const BYTES = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x822b: 2, 0x8229: 1, 0x822f: 4, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8e8d: 1, 0x8e8c: 1, 0x8dbd: 1 }
/** Runs in the page before anything else: notes every texture and buffer the page asks for. */
const watch = BYTES => {
  const P = WebGL2RenderingContext.prototype, held = new Map(), bound = new Map(); let unit = 0, buffer = null
  const before = (name, f) => { const own = P[name]; P[name] = function (...a) { f(...a); return own.apply(this, a) } }
  const here = t => bound.get(unit + ':' + (t >= 0x8515 && t <= 0x851a ? 0x8513 : t)), keep = (x, w, h, d, f, k) => x && held.set(x, { size: `${w}x${h}${d > 1 ? 'x' + d : ''}`, mb: (w * h * d * (BYTES[f] ?? 4) * k) / 1e6 })
  before('activeTexture', u => { unit = u }); before('bindTexture', (t, x) => bound.set(unit + ':' + t, x)); before('bindRenderbuffer', (_, x) => { buffer = x })
  before('texStorage2D', (t, levels, f, w, h) => keep(here(t), w, h, 1, f, (levels > 1 ? 4 / 3 : 1) * (t === 0x8513 ? 6 : 1))); before('texStorage3D', (t, levels, f, w, h, d) => keep(here(t), w, h, d, f, levels > 1 ? 4 / 3 : 1))
  before('texImage2D', (t, level, f, w, h) => { if (!level && typeof h === 'number') keep(here(t), w, h, 1, f, 1) }); before('renderbufferStorageMultisample', (_, n, f, w, h) => keep(buffer, w, h, 1, f, Math.max(1, n)))
  before('deleteTexture', x => held.delete(x)); before('deleteRenderbuffer', x => held.delete(x)); window.held = held
}
/** Runs in the page once the match is on. */
const tell = () => {
  const top = list => { const g = new Map(); for (const [k, mb] of list) { const e = g.get(k) ?? [0, 0]; e[0]++; e[1] += mb; g.set(k, e) } return [...g].sort((a, b) => b[1][1] - a[1][1]).slice(0, 24).map(([k, e]) => `  ${e[1].toFixed(0).padStart(4)} MB  ${e[0]} of ${k}`).join('\n') }
  const all = [...window.held.values()], seen = new Set(), by = [], add = (t, who) => { const p = t?.isTexture && t.image; if (!p || seen.has(t)) return; seen.add(t); by.push([`${who} ${p.width}x${p.height}`, (p.width * p.height * (p.depth ?? 1) * (t.format === 1030 ? 2 : 4) * (t.generateMipmaps ? 4 / 3 : 1)) / 1e6]) }
  app.view.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { for (const [k, v] of Object.entries(m)) add(v, `${o.name || m.name || m.type} ${k}`); for (const [k, u] of Object.entries(m.uniforms ?? {})) add(u?.value, `${o.name || m.name || m.type} ${k}`) } })
  return `${all.reduce((n, x) => n + x.mb, 0).toFixed(0)} MB in all, ${app.fps} frames a second\n${top(all.map(x => [x.size, x.mb]))}\nBy material:\n${top(by)}`
}
export default [
  { run: async p => { await p.addInitScript(watch, BYTES); await p.reload(); await p.waitForFunction(() => window.ready, null, { timeout: 90000 }) } },
  { wait: 2500 }, { do: `app.net.say({ t: 'quick', mode: 0 })`, wait: 2500 }, { do: `app.net.say({ t: 'setup', setup: { mode: 0, map: '${map}' } }); app.net.say({ t: 'start' })` },
  { run: async p => { await p.waitForFunction(() => app.game && app.view.handsOn, null, { timeout: 160000 }); await p.waitForTimeout(1500); return p.evaluate(tell) } }, { shot: true },
]
