/** Side views of everything that takes somebody down, drawn once from the models themselves and handed to the page as `--gun0` and so on. */
import * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { breath } from '../gfx/breath.ts'
import { free } from '../gfx/free.ts'
import { gun3D, knife3D, type Gun3D } from '../gfx/guns.ts'
import { Bomb, grenade } from '../gfx/things.ts'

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
  const knife = await knife3D(plain), nade = grenade(), bomb = new Bomb(), guns: Gun3D[] = []
  const list: [number, THREE.Object3D][] = [[20, knife.root], [21, nade], [22, bomb]]
  await nade.ready
  for (let i = 0; i < L.GUNS; i++) { const g = await gun3D(i, plain); guns.push(g); list.push([i, g.root]) }
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), to = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), raw = new Uint8Array(W * H * 4), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3()
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H
  scene.overrideMaterial = ink
  try {
    for (const [id, thing] of list) {
      await breath(); scene.clear(); scene.add(thing); thing.updateMatrixWorld(true); thing.traverse(o => o.layers.set(0)); box.setFromObject(thing); box.getSize(size); box.getCenter(mid)
      // As large as fits, seen from its right, so the barrel points the way it is read.
      const k = Math.max(size.z / W, size.y / H) * 1.04; cam.left = (-W * k) / 2; cam.right = (W * k) / 2; cam.top = (H * k) / 2; cam.bottom = (-H * k) / 2; cam.near = 0.01; cam.far = 10
      cam.position.set(mid.x + 5, mid.y, mid.z); cam.lookAt(mid); cam.updateProjectionMatrix()
      const was = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
      renderer.setRenderTarget(to); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam)
      renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); await renderer.readRenderTargetPixelsAsync(to, 0, 0, W, H, raw)
      const pic = g.createImageData(W, H)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; pic.data[b] = pic.data[b + 1] = pic.data[b + 2] = 255; pic.data[b + 3] = raw[a + 3] }
      // `long` is how much of the width it fills, so small ones do not float in an empty box.
      g.putImageData(pic, 0, 0); const url = URL.createObjectURL((await new Promise<Blob | null>(r => c.toBlob(r)))!), long = size.z / k / W; ARMS.set(id, { url, long })
      document.documentElement.style.setProperty(`--gun${id}`, `url(${url})`); document.documentElement.style.setProperty(`--long${id}`, long.toFixed(2))
    }
  } finally {
    to.dispose(); for (const x of guns) x.dispose(); knife.skin.dispose(); nade.dispose()
    bomb.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) k.dispose() }); free(bomb)
  }
}
