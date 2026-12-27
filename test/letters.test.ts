/** The letters of the display: made for the size of the window, which may change while they are made. */
import { expect, test } from 'bun:test'
import { Hud } from '../client/hud.ts'
import { PerspectiveCamera } from 'three'
import { crossOf } from '../client/hud/cross.ts'
import { Ink } from '../client/hud/ink.ts'
import { Face, Sheet } from '../client/hud/sheet.ts'
import { plain } from '../shared/look.ts'
import { wholeMap } from '../shared/maps/index.ts'
import type { Who } from '../shared/net.ts'

test('the display has letters although the window changes its size each time they are made, as on its way to the full screen', async () => {
  const make = Sheet.make, canvas = { width: 1600 }; let made = 0
  Sheet.make = async (em: number) => { made++; canvas.width += 100; return { em, texture: {}, dispose() {} } as never }
  const hud = Object.assign(Object.create(Hud.prototype), { wide: 1600, high: 900, who: [], ink: { sheet: null, warm() {} }, caps: { ready: async () => {} }, radar: {}, coming: null }) as { ready: Hud['ready']; ink: { sheet: unknown } }
  try { await hud.ready({ renderer: { domElement: canvas, initTexture() {} } } as never, []); expect(hud.ink.sheet).not.toBeNull(); expect(made).toBeLessThan(5) } finally { Sheet.make = make }
})

test('behind the loading screen every name is measured and every part of the display drawn once, and the display itself knows nothing of it', async () => {
  let asked = 0; const px = 20, faces = Object.fromEntries(['tiny', 'body', 'bold', 'lead', 'score', 'count', 'big', 'word', 'huge'].map(n => { const f = new Face('x', px, { font: '', measureText: (s: string) => (asked++, { width: s.length * 9, actualBoundingBoxAscent: 14 }) } as never); for (let c = 32; c < 127; c++) f.pieces[c] = { x: 0, y: 0, w: 8, h: 14, dx: 0, dy: 0, go: 9, high: 14 }; return [n, f] }))
  const map = wholeMap('lowtown'), ink = new Ink(), piece = { x: 0, y: 0, w: 9, h: 9, dx: 0, dy: 0, go: 9, high: 9 }; ink.sheet = { em: 20, faces, strange: () => false, piece: () => piece, word: () => undefined } as never
  const who = ['Ada', 'Brix', 'Coyle', 'Dunmore', 'Etta', 'Fjord', 'Gwyn', 'Hale'].map((name, seat) => ({ seat, name, team: seat & 1, look: plain() } as unknown as Who)), untouched = new Proxy({}, { get(_, k) { throw new Error(`${String(k)} of the real display`) } })
  const hud = Object.assign(Object.create(Hud.prototype), { ink, wide: 1600, high: 900, who, mode: 0, map: 'lowtown', pad: false, cap: () => 'key', caps: {}, cross: crossOf(''), view: { renderer: { domElement: { width: 1600, height: 900 } } }, radar: { frame() {}, whole() {} } }, Object.fromEntries(['body', 'top', 'marks', 'ticker', 'kill', 'board', 'hints', 'heard', 'chatter', 'trainer', 'wheel'].map(k => [k, untouched]))) as Hud
  const camera = new PerspectiveCamera(); for (const _ of hud.rehearse(map, 0, camera)); expect(asked).toBeGreaterThan(300); asked = 0
  for (const w of who) { faces.bold.wide(w.name); faces.word.wide(w.name); faces.word.wide('KILLCAM') } for (const name of map.zones) faces.body.wide(name)
  expect(asked).toBe(0)
})
