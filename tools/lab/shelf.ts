/** Every prop of the game in rows, with its name, to see at a glance what there is: /place.html?map=shelf. */
import { Builder, type GameMap } from '../../shared/map.ts'
import { PROPS } from '../../shared/props.ts'

const b = new Builder()
b.box('concrete', -60, -0.2, -60, 60, 0, 60, { tint: 0xb8bcc0 })
let x = -28, z = 20, row = 0
/** Where each stands, for the camera: x, z, height. */
export const shelf: Record<string, [number, number, number]> = {}
for (const [name, p] of Object.entries(PROPS).sort((a, b) => a[1].max[1] - b[1].max[1])) {
  const w = Math.max(1, p.max[0] - p.min[0], (p.max[2] - p.min[2]) * 0.8), d = p.max[2] - p.min[2]
  if (w > 100) continue
  if (x + w > 28) { x = -28; z -= row + 1.6; row = 0 }
  b.thing(name, x + w / 2, -p.min[1], z, 0); b.sign(name, x + w / 2, 0.16, z + d / 2 + 0.35, 0, Math.min(w, 1.6), 0.24, '#101418')
  shelf[name] = [x + w / 2, z, p.max[1] - p.min[1]]
  x += w + 0.7; row = Math.max(row, d)
}
export const shelfMap: GameMap = {
  id: 'shelf', name: 'Shelf', place: '', sky: 'noon', sun: [0.35, 0.75, 0.55], sunColor: [6, 5.4, 4.6], skyPower: 1.6, haze: 0xb9c4c9, hazeFar: 900, exposure: 0.8, bounds: [-32, -60, 32, 26], zones: [], sites: ['A', 'B'],
  solids: b.solids, props: b.props, lights: [], spots: [], signs: b.signs,
}
