/** The word that stands behind the soldier on the first page: its outline in white, and mint coming up in it from below. */
import * as THREE from 'three'

const HIGH = 300, LINE = 3
export type Word = { map: THREE.Texture; /** How wide it is for its height. */ wide: number }
export async function word(text: string): Promise<Word> {
  const font = `800 ${HIGH}px Slam`; await document.fonts.load(font, text).catch(() => [])
  const c = document.createElement('canvas'), g = c.getContext('2d')!; g.font = font
  const m = g.measureText(text), up = m.actualBoundingBoxAscent, pad = LINE + 3; c.width = Math.ceil(m.width + pad * 2); c.height = Math.ceil(up + m.actualBoundingBoxDescent + pad * 2)
  const put = (how: 'strokeText' | 'fillText') => { g.font = font; g.lineJoin = 'miter'; g.miterLimit = 3; g[how](text, pad, pad + up) }
  // The strokes of a letter lie over each other. Only the line around all of them is meant to be seen: what is inside is taken out again.
  g.strokeStyle = '#fff'; g.lineWidth = LINE * 2; put('strokeText'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; put('fillText'); g.globalCompositeOperation = 'source-over'
  const fill = g.createLinearGradient(0, pad, 0, pad + up); fill.addColorStop(0.2, 'rgba(62, 242, 200, 0)'); fill.addColorStop(1, 'rgba(62, 242, 200, .5)'); g.fillStyle = fill; put('fillText')
  const map = new THREE.CanvasTexture(c); map.generateMipmaps = false; map.minFilter = map.magFilter = THREE.LinearFilter; map.premultiplyAlpha = true
  return { map, wide: c.width / c.height }
}
