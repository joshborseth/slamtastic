/** One picture with every letter and sign the HUD can show, made behind the loading screen for the size the screen has.
 *  Red is the thing itself, which takes any colour, green is the shade around it. Patches and keys stand in it as they are. */
import * as THREE from 'three'
import { breath } from '../gfx/breath.ts'
import { ARMS } from './arms.ts'
import { PERKS } from '../../shared/gear.ts'
import { iconArt } from '../ui/icons.ts'
import { badge, ICONS } from './icons.ts'

/** Where a piece lies in the sheet with the rim for its shade, where it goes from the pen, how far the pen moves on, and how high it is without the rim. */
export type Piece = { x: number; y: number; w: number; h: number; dx: number; dy: number; go: number; high: number }
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join(''), DIGITS = '0123456789+:.-/ '
/** Weight, size in ems of the HUD, and what can be written with it. */
const FACES = {
  tiny: ['600', 0.94, ASCII], body: ['600', 1.16, ASCII], bold: ['800', 1.14, ASCII], lead: ['800', 1.62, ASCII], score: ['800', 2.25, DIGITS],
  count: ['italic 800', 2.5, DIGITS], big: ['italic 800', 3.9, DIGITS], word: ['italic 800', 2.7, ASCII], huge: ['italic 800', 8, `${DIGITS}VICTORYDEFEATDRAW`],
} as const satisfies Record<string, readonly [string, number, string]>
export type FaceName = keyof typeof FACES
export class Face {
  /** Height of its capitals in pixels. */
  cap = 0
  readonly pieces: (Piece | undefined)[] = []; private pairs = new Map<number, number>(); private wides = new Map<string, number>()
  constructor(readonly font: string, readonly px: number, private g: CanvasRenderingContext2D) { g.font = font; this.cap = g.measureText('H').actualBoundingBoxAscent }
  /** How much closer two letters stand than their widths say. */
  kern(a: number, b: number) {
    const k = a * 256 + b; let v = this.pairs.get(k)
    if (v === undefined) { this.g.font = this.font; v = this.g.measureText(String.fromCharCode(a, b)).width - this.go(a) - this.go(b); this.pairs.set(k, v) }
    return v
  }
  private go(c: number) { return this.pieces[c]?.go ?? this.g.measureText(String.fromCharCode(c)).width }
  wide(s: string) {
    let w = this.wides.get(s); if (w !== undefined) return w
    w = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); w += (this.pieces[c]?.go ?? 0) + (i ? this.kern(s.charCodeAt(i - 1), c) : 0) }
    if (this.wides.size > 400) this.wides.clear()
    this.wides.set(s, w); return w
  }
}
type Pen = (g: CanvasRenderingContext2D, x: number, y: number) => void
const PLAIN = /^[ -~]*$/, W = 2048, RED = '#f00', GREEN = '#0f0'
/** Shapes say whose a place is without the colour: a shield for ours, a diamond for theirs, round for anyone's. On 24 by 24. */
const SHAPES = { disc: 'M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24z', shield: 'M12 0l11 3.4v10.1L12 24 1 13.5V3.4z', diamond: 'M12-1.5L25.500 12 12 25.500-1.500 12z', down: 'M3 6h18l-9 12z', dart: 'M12 0L22 24 12 18.500 2 24z' } as const
export type Shape = keyof typeof SHAPES
export const patchPiece = (patch: number) => `patch${patch}`

/** The picture of an SVG, ready to be drawn. The colours come from the page's style, which a picture of its own does not see. */
const drawn = (svg: string, px: number) => picture(`data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" `))}`)
async function picture(url: string) { const i = new Image(); i.src = url; await i.decode(); return i }

export class Sheet {
  readonly canvas = document.createElement('canvas'); readonly texture = new THREE.CanvasTexture(this.canvas)
  readonly faces = {} as Record<FaceName, Face>
  private g = this.canvas.getContext('2d', { willReadFrequently: true })!; private at = { x: 1, y: 1, row: 0 }; private wide = W; private floor = 4096; private pieces = new Map<string, Piece>(); private words = new Map<string, Piece>(); private temp = document.createElement('canvas').getContext('2d')!
  /** `em` is how many pixels of the canvas one step of the HUD takes. */
  private constructor(readonly em: number) {
    // High-DPR screens (e.g. 16" Retina or 4K) need a wider sheet so all glyphs and medals fit at native 1:1 pixels without overflowing 4096 height.
    this.wide = em > 28 ? 4096 : W
    Object.assign(this.texture, { flipY: false, premultiplyAlpha: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  }
  static async make(em: number) {
    const s = new Sheet(em), g = s.g, names = Object.keys(FACES) as FaceName[]
    await Promise.all(names.map(n => document.fonts.load(`${FACES[n][0]} 20px Slam`)))
    // All pictures at once, before anything is drawn.
    const signs = Object.entries(ICONS).map(([n, d]) => [n as string, drawn(`<svg viewBox="0 0 24 24" style="color:${RED};--hole:#000">${d.replaceAll('var(--hole)', '#000')}</svg>`, Math.ceil(em * 2))] as [string, Promise<HTMLImageElement>])
    PERKS.forEach((_, i) => signs.push([`perk${i}`, drawn(iconArt('perk', i).replace('<svg ', `<svg style="color:${RED}" `), Math.ceil(em * 1.9))]))
    const medals = ([1, 2, 3] as const).map(r => [`rank${r}`, badge(r === 3 ? 'ace' : 'attack', r)] as const).map(([n, svg]) => [n, drawn(svg.replace(/var\(--hole\)/g, /--hole:(#\w+)/.exec(svg)?.[1] ?? '#000'), Math.ceil(em * 4.4))] as const)
    const arms = [...ARMS].map(([id, { url, long }]) => [id, long, picture(url)] as const)
    await Promise.all([...signs.map(x => x[1]), ...medals.map(x => x[1]), ...arms.map(x => x[2])])
    // Everything finds its place first, so the sheet is no taller than it has to be.
    const jobs: (() => void)[] = []
    for (const n of names) {
      const [weight, size, text] = FACES[n], px = Math.round(em * size), f = (s.faces[n] = new Face(`${weight} ${px}px Slam, "Arial Narrow", sans-serif`, px, g))
      for (const c of new Set(text)) { g.font = f.font; const m = g.measureText(c), go = m.width, l = Math.ceil(m.actualBoundingBoxLeft), w = l + Math.ceil(m.actualBoundingBoxRight); if (c === ' ') { f.pieces[32] = { x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0, go, high: 0 }; continue }
        const up = Math.ceil(m.actualBoundingBoxAscent), h = up + Math.ceil(m.actualBoundingBoxDescent), p = s.room(w, h, -l, -up, go); f.pieces[c.charCodeAt(0)] = p; jobs.push(() => s.ink(p, (g, x, y) => { g.font = f.font; g.fillText(c, x + l, y + up) })) }
    }
    for (const n of Object.keys(SHAPES) as Shape[]) { const px = Math.ceil(em * 2.6), p = s.room(px, px, -px / 2, -px / 2); s.pieces.set(n, p); const way = new Path2D(SHAPES[n]); jobs.push(() => s.ink(p, (g, x, y) => { g.save(); g.translate(x, y); g.scale(px / 27, px / 27); g.translate(1.5, 1.5); g.fill(way); g.restore() })) }
    for (const [n, i] of signs) { const pic = await i, p = s.room(pic.width, pic.height, -pic.width / 2, -pic.height / 2); s.pieces.set(n, p); jobs.push(() => s.ink(p, (g, x, y) => g.drawImage(pic, x, y))) }
    for (const [n, i] of medals) { const pic = await i, p = s.room(pic.width, pic.height, -pic.width / 2, -pic.height / 2); s.pieces.set(n, p); jobs.push(() => s.paint(p, (g, x, y) => g.drawImage(pic, x, y))) }
    // Guns twice: large for the one in hand, small for the lines of the feed.
    for (const [id, long, i] of arms) { const pic = await i; for (const [n, wide] of [['held', 13], ['arm', 5]] as const) {
      const all = Math.ceil(em * wide), w = Math.ceil(all * long), h = Math.ceil((all * pic.height) / pic.width), p = s.room(w, h, -w / 2, -h / 2), red = document.createElement('canvas').getContext('2d')!
      red.canvas.width = all; red.canvas.height = h; red.imageSmoothingQuality = 'high'; red.drawImage(pic, 0, 0, all, h); red.globalCompositeOperation = 'source-in'; red.fillStyle = RED; red.fillRect(0, 0, all, h)
      s.pieces.set(`${n}${id}`, p); jobs.push(() => s.ink(p, (g, x, y) => g.drawImage(red.canvas, (w - all) / 2 + x, y)))
    } }
    // Room for what comes later: patches, keys, and names in other letters.
    s.canvas.width = s.wide; s.canvas.height = s.floor = Math.min(4096, s.at.y + s.at.row + Math.ceil(em * 22)); g.fillStyle = '#000'; for (const j of jobs) { await breath(); j() }
    s.texture.needsUpdate = true
    return s
  }
  /** Finds a free place of that size, with a rim for the shade. Null when the sheet is full. */
  private find(w: number, h: number) {
    const a = this.at; if (a.x + w > this.wide) { a.x = 1; a.y += a.row + 1; a.row = 0 }
    if (a.y + h > this.floor) return null
    const spot = { x: a.x, y: a.y }; a.x += w + 1; a.row = Math.max(a.row, h); return spot
  }
  private get rim() { return Math.ceil(this.em * 0.2) + 1 }
  private room(w: number, h: number, dx: number, dy: number, go = w): Piece { const r = this.rim, at = this.find(w + 2 * r, h + 2 * r) ?? { x: 0, y: 0 }; return { ...at, w: w + 2 * r, h: h + 2 * r, dx: dx - r, dy: dy - r, go, high: h } }
  /** Draws in red over its own green shade. The shade is thrown from outside of the picture. */
  private ink(p: Piece, pen: Pen) {
    const g = this.g, r = this.rim, em = this.em, far = 3 * this.wide; g.save(); g.beginPath(); g.rect(p.x, p.y, p.w, p.h); g.clip(); g.fillStyle = '#000'; g.fillRect(p.x, p.y, p.w, p.h)
    g.shadowColor = GREEN; g.shadowOffsetX = far; g.fillStyle = RED
    for (const [blur, down] of [[em * 0.22, em * 0.05], [em * 0.1, em * 0.03], [em * 0.05, em * 0.02]]) { g.shadowBlur = blur; g.shadowOffsetY = down; pen(g, p.x + r - far, p.y + r) }
    g.shadowColor = 'transparent'; g.globalCompositeOperation = 'lighter'; pen(g, p.x + r, p.y + r); g.restore()
  }
  /** Draws something with colours of its own. */
  private paint(p: Piece, pen: Pen) { const g = this.g, r = this.rim; g.save(); g.clearRect(p.x, p.y, p.w, p.h); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = this.em * 0.24; g.shadowOffsetY = this.em * 0.08; pen(g, p.x + r, p.y + r); g.restore() }

  piece(name: string) { return this.pieces.get(name) }
  /** Whether a text needs more than plain letters, which are all in the sheet. */
  strange(s: string) { return !PLAIN.test(s) }
  /** A whole name in letters of another script, as one piece. */
  word(face: FaceName, s: string) { return this.words.get(`${face} ${s}`) }

  // ---- Added later, in quiet moments ----
  private later(p: Piece, r: THREE.WebGLRenderer | null) {
    if (!r || !(r.properties.get(this.texture) as { __webglTexture?: WebGLTexture }).__webglTexture) { this.texture.needsUpdate = true; return }
    const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; c.getContext('2d', { willReadFrequently: true })!.drawImage(this.canvas, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h)
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = true; r.copyTextureToTexture(t, this.texture, null, new THREE.Vector2(p.x, p.y)); t.dispose()
  }
  /** Something with colours of its own, `high` ems high and `aspect` times as wide. The pen gets its place and its size. */
  add(name: string, high: number, aspect: number, pen: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void, r: THREE.WebGLRenderer | null) {
    if (this.pieces.has(name)) return
    const h = Math.ceil(this.em * high), w = Math.ceil(h * aspect), p = this.room(w, h, -w / 2, -h / 2); if (!p.y) return
    this.pieces.set(name, p); this.paint(p, (g, x, y) => pen(g, x, y, w, h)); this.later(p, r)
  }
  addWord(s: string, r: THREE.WebGLRenderer | null) {
    for (const n of ['bold', 'word', 'body'] as const) {
      const key = `${n} ${s}`; if (this.words.has(key)) continue
      const f = this.faces[n], t = this.temp; t.font = f.font; const m = t.measureText(s), up = Math.ceil(m.actualBoundingBoxAscent), w = Math.ceil(m.width) + 2, h = up + Math.ceil(m.actualBoundingBoxDescent), p = this.room(w, h, -1, -up, m.width); if (!p.y) return
      t.canvas.width = w; t.canvas.height = h; t.font = f.font; t.fillText(s, 1, up); t.globalCompositeOperation = 'source-in'; t.fillStyle = RED; t.fillRect(0, 0, w, h)
      this.words.set(key, p); this.ink(p, (g, x, y) => g.drawImage(t.canvas, x, y)); this.later(p, r)
    }
  }
  dispose() { this.texture.dispose() }
}
