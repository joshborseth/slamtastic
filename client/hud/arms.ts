/** Side views of everything that takes somebody down, drawn once from the models themselves and handed to the page as `--gun0` and so on. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { breath } from '../gfx/breath.ts'
import { free } from '../gfx/free.ts'
import { bare, knife3D } from '../gfx/guns.ts'
import { Bomb, equipment } from '../gfx/things.ts'

const W = 640, H = 224, plain = { gun: '#ffffff', gunCamo: 0 }
/** Light from above and the edges a little darker: enough to see the parts in one colour. */
const ink = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; void main() { vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'varying vec3 vN; void main() { vec3 n = normalize( vN ); if ( ! gl_FrontFacing ) n = - n; float l = 0.62 + 0.3 * n.z + 0.22 * n.y; gl_FragColor = vec4( vec3( 1.0 ), clamp( l, 0.4, 1.0 ) ); }',
})
/** The same pictures for whoever draws them somewhere else, and how much of the width each fills. */
export const ARMS = new Map<number, { url: string; long: number }>()
let done: Promise<void> | null = null
export function drawArms(renderer: THREE.WebGLRenderer) { return (done ??= draw(renderer).catch(e => { done = null; throw e })) }
async function draw(renderer: THREE.WebGLRenderer) {
  // The guns come first: they are in every list, and their light shapes, all on their way at once, are there long before the whole knife.
  for (let i = 0; i < L.GUNS; i++) void bare(i, ink).catch(() => {})
  const frag = equipment('frag'), semtex = equipment('semtex'), bomb = new Bomb(); let skin: THREE.Material | null = null
  const list: [number, () => Promise<THREE.Object3D>][] = [
    ...Array.from({ length: L.GUNS }, (_, i): [number, () => Promise<THREE.Object3D>] => [i, () => bare(i, ink)]),
    [20, async () => { const k = await knife3D(plain); skin = k.skin; return k.root }], [21, async () => { await frag.ready; return frag }], [22, async () => bomb], [24, async () => { await semtex.ready; return semtex }]]
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), to = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), raw = new Uint8Array(W * H * 4), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3()
  // Kept where the page can read it: asked back from the card, each picture would make the page wait.
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = W; c.height = H
  // The browser packs a picture when it is idle, or after a second: they wait for that side by side, not one after another.
  const packed: Promise<void>[] = [], pack = async (id: number, long: number) => {
    const url = URL.createObjectURL((await new Promise<Blob | null>(r => c.toBlob(r)))!); ARMS.set(id, { url, long })
    document.documentElement.style.setProperty(`--gun${id}`, `url(${url})`); document.documentElement.style.setProperty(`--long${id}`, long.toFixed(2))
  }
  scene.overrideMaterial = ink
  try {
    for (const [id, make] of list) {
      const thing = await make(); await breath(); scene.clear(); scene.add(thing); thing.updateMatrixWorld(true); thing.traverse(o => o.layers.set(0)); box.setFromObject(thing); box.getSize(size); box.getCenter(mid)
      // As large as fits, seen from its right, so the barrel points the way it is read.
      const k = Math.max(size.z / W, size.y / H) * 1.04; cam.left = (-W * k) / 2; cam.right = (W * k) / 2; cam.top = (H * k) / 2; cam.bottom = (-H * k) / 2; cam.near = 0.01; cam.far = 10
      cam.position.set(mid.x + 5, mid.y, mid.z); cam.lookAt(mid); cam.updateProjectionMatrix()
      const was = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
      renderer.setRenderTarget(to); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam)
      renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); await renderer.readRenderTargetPixelsAsync(to, 0, 0, W, H, raw)
      const pic = g.createImageData(W, H)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; pic.data[b] = pic.data[b + 1] = pic.data[b + 2] = 255; pic.data[b + 3] = raw[a + 3] }
      // `long` is how much of the width it fills, so small ones do not float in an empty box.
      g.putImageData(pic, 0, 0); packed.push(pack(id, size.z / k / W))
    }
    await Promise.all(packed)
  } finally {
    to.dispose(); (skin as THREE.Material | null)?.dispose(); frag.dispose(); semtex.dispose()
    bomb.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) k.dispose() }); free(bomb)
  }
}
