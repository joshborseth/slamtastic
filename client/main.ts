import { here, oops } from './oops.ts'
import { Core } from '../shared/core.ts'
import { App } from './app.ts'
import { file } from './file.ts'
import { ago, settings } from './settings.ts'

const rules = file('/slam.wasm', Infinity).then(b => WebAssembly.compile(b))
// Names are measured before they are set, so the letters for them come first.
for (const face of ['700 20px "Slam Text"', '800 20px Slam']) void document.fonts.load(face).catch(() => [])
const canvas = document.getElementById('view') as HTMLCanvasElement
canvas.addEventListener('webglcontextlost', () => oops('lost', 'The graphics card gave up'))
try {
  if (typeof DecompressionStream === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('This browser is too old for the game. Update it, or try a current Chrome, Edge, Firefox or Safari.')
  const app = new App(async () => Core.from(await rules), canvas)
  Object.assign(window, { app })
  here.place = () => app.game?.map.id ?? 'menu'; here.gpu = () => settings.auto?.renderer ?? ''
  await app.start()
  Object.assign(window, { ready: true })
} catch (e) {
  console.error(e)
  // Three.js says so when there is no 3D. A browser that saw the card give up may keep it switched off until it is started again.
  const none = /WebGL context/.test((e as Error).message), why = none ? ago('lost') < 600_000 ? 'The graphics card stopped, and the browser has switched 3D off. Close other tabs and games that use it, then start the browser again.' : 'This browser cannot show 3D. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on.' : (e as Error).message
  document.body.append(Object.assign(document.createElement('div'), { className: 'broken', role: 'alert', textContent: why }))
}
