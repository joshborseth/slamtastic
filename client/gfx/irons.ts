/** Iron sights: a rear sight near the eye and a front post far out, for every gun that comes without glass. Plain shapes, made here.
 *  The front post's top, the middle of the rear ring and the top of the rear notch all lie on one line, and the eye is put on it. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { onSettings, settings } from '../settings.ts'
import { DOT_COLOURS } from './gunglass.ts'
import { lit } from './materials.ts'

/** A ring to look through, or a notch to set the post in. */
type Rear = { kind: 'ring' | 'notch'; z: number; foot: number; wide?: number; dots?: boolean }
/** A post between two ears, a blade alone, or a bead on a short stem. The top of a post or blade is on the line, the middle of a bead. */
type Front = { kind: 'post' | 'blade' | 'bead'; z: number; foot: number; ears?: boolean }
/** `line` is the height of the line of sight. The gun's eye mark goes onto it.
 *  `rear` and `front` ride on these parts if not on the body. `gone` takes away triangles of these parts that lie in a box `[x0, x1, y0, y1, z0, z1]` and reach above its floor `y0`: a sight the gun was made with that is not loose.
 *  `cover` is a plate over the hole such a sight leaves, `[x0, x1, y0, y1, z0, z1]`, riding with the rear sight.
 *  `low` presses what stands above a height between two places along the barrel down to it, `[z0, z1, top]`: sights of the model the irons take the place of. */
export type Irons = { line: number; rear: Rear; front: Front; on?: { rear?: string; front?: string }; gone?: [string, [number, number, number, number, number, number]][]; cover?: [number, number, number, number, number, number]; low?: [number, number, number][] }

/** By gun file. The Verdict and the Anvil are made around their scopes and keep them. */
export const IRONS: Record<string, Irons> = {
  ripsaw: { line: 0.1172, rear: { kind: 'ring', z: -0.058, foot: 0.0826 }, front: { kind: 'post', z: -0.415, foot: 0.07, ears: true }, low: [[-0.47, -0.345, 0.07]] },
  hornet: { line: 0.0935, rear: { kind: 'ring', z: 0.018, foot: 0.07, wide: 1.2 }, front: { kind: 'post', z: -0.098, foot: 0.07, ears: true } },
  sidekick: { line: 0.0535, rear: { kind: 'notch', z: -0.012, foot: 0.044, dots: true }, front: { kind: 'blade', z: -0.165, foot: 0.04 }, on: { rear: 'slide', front: 'slide' }, gone: [['slide', [-0.03, 0.03, 0.0462, 0.09, -0.112, -0.024]]], cover: [-0.0089, 0.0089, 0.04, 0.0479, -0.0688, -0.0336], low: [[-0.175, -0.15, 0.0435], [-0.021, -0.009, 0.0445]] },
  breaker: { line: 0.0924, rear: { kind: 'ring', z: -0.03, foot: 0.0721, wide: 1.15 }, front: { kind: 'bead', z: -0.695, foot: 0.055 }, low: [[-0.73, -0.62, 0.06]] },
  mauler: { line: 0.128, rear: { kind: 'ring', z: 0.012, foot: 0.097 }, front: { kind: 'post', z: -0.6, foot: 0.067, ears: true }, on: { rear: 'cover' }, low: [[-0.056, 0, 0.134], [-0.53, -0.46, 0.102], [-0.74, -0.65, 0.056]] },
  kestrel: { line: 0.119, rear: { kind: 'ring', z: -0.068, foot: 0.088 }, front: { kind: 'post', z: -0.296, foot: 0.072, ears: true } },
  stiletto: { line: 0.097, rear: { kind: 'ring', z: -0.005, foot: 0.076 }, front: { kind: 'post', z: -0.37, foot: 0.068, ears: true } },
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
/** A flat outline across the barrel, `deep` thick along it, its middle at `z`. */
function plate(outline: THREE.Shape, z: number, deep: number) { return new THREE.ExtrudeGeometry(outline, { depth: deep, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z - deep / 2) }
const shape = (p: [number, number][]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)))
function round(x: number, y: number, r: number, ccw = true) { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, !ccw); return p }

/** An outline seen from the side, `[z, y]`, filled across the barrel from `x0` to `x1`. */
function side(p: [number, number][], x0: number, x1: number) { return new THREE.ExtrudeGeometry(shape(p), { depth: x1 - x0, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x1, 0, 0) }
const both = (p: [number, number][], x0: number, x1: number) => [side(p, x0, x1), side(p, -x1, -x0)]

function rear(s: Rear, line: number): THREE.BufferGeometry[] {
  const { z, foot } = s, k = s.wide ?? 1
  if (s.kind === 'notch') {
    // A block across the slide with a square notch in the middle of its top, its back face sloped away from the eye. The top of the post is level with its top.
    const half = 0.0092 * k, gap = 0.0017, deep = 0.003, top = line, floor = line - deep
    return [plate(shape([[-half, foot - 0.001], [half, foot - 0.001], [half, top - 0.0008], [half - 0.0012, top], [gap, top], [gap, floor], [-gap, floor], [-gap, top], [-half + 0.0012, top], [-half, top - 0.0008]]), z, 0.006),
      ...both([[z - 0.003, foot - 0.001], [z + 0.008, foot - 0.001], [z + 0.003, line - 0.0045], [z + 0.003, top - 0.001], [z - 0.003, top - 0.001]], gap + 0.0002, half - 0.0002)]
  }
  // A rail clamp, two ears that keep it from knocks, and between them a leaf with the ring at its top.
  const out = 0.0056 * k, hole = 0.0039 * k, ear = out + 0.0006, wall = 0.0022, leaf = new THREE.Shape(), low = foot + 0.0055
  const neck = 0.0024 * k, a = Math.asin(neck / out)
  leaf.moveTo(-ear, low); leaf.lineTo(ear, low); leaf.lineTo(ear, low + 0.004); leaf.lineTo(neck, line - out - 0.003); leaf.lineTo(neck, line - out * Math.cos(a)); leaf.absarc(0, line, out, -Math.PI / 2 + a, Math.PI * 1.5 - a, false); leaf.lineTo(-neck, line - out - 0.003); leaf.lineTo(-ear, low + 0.004); leaf.lineTo(-ear, low)
  leaf.holes.push(round(0, line, hole, false))
  return [
    box(-ear - wall - 0.0016, ear + wall + 0.0016, foot - 0.001, low, z - 0.011, z + 0.011),
    plate(leaf, z, 0.0028),
    ...both([[z - 0.0105, low - 0.0005], [z + 0.0105, low - 0.0005], [z + 0.0036, line - out * 0.55], [z - 0.0036, line - out * 0.55]], ear, ear + wall),
    // The knob that tightens the clamp.
    new THREE.CylinderGeometry(0.0028, 0.0028, 0.003, 14).rotateZ(Math.PI / 2).translate(-ear - wall - 0.003, foot + 0.0025, z + 0.002),
  ]
}
function front(s: Front, line: number): THREE.BufferGeometry[] {
  const { z, foot } = s
  if (s.kind === 'blade') return [side([[z - 0.0045, foot - 0.001], [z + 0.0045, foot - 0.001], [z + 0.0022, line], [z - 0.0016, line]], -0.0015, 0.0015)]
  const base = box(-0.0085, 0.0085, foot - 0.002, foot + 0.007, z - 0.0105, z + 0.0105)
  if (s.kind === 'bead') return [base, side([[z - 0.006, foot + 0.006], [z + 0.006, foot + 0.006], [z + 0.002, line - 0.0016], [z - 0.002, line - 0.0016]], -0.0022, 0.0022), new THREE.SphereGeometry(0.0024, 16, 12).translate(0, line, z)]
  // A floor between two ears, and the post standing on it, its top on the line.
  const floor = Math.max(foot + 0.008, line - 0.013), all = [base, box(-0.0056, 0.0056, foot + 0.006, floor, z - 0.0055, z + 0.0055), side([[z - 0.0016, floor - 0.001], [z + 0.0016, floor - 0.001], [z + 0.0012, line], [z - 0.0012, line]], -0.0011, 0.0011)]
  if (s.ears) all.push(...both([[z - 0.0095, foot + 0.006], [z + 0.0095, foot + 0.006], [z + 0.0036, line + 0.0045], [z - 0.0036, line + 0.0045]], 0.0054, 0.0078))
  return all
}
/** The bright marks on them, facing the eye: one on the post, and two beside a notch if it has them. */
function dots(i: Irons): THREE.BufferGeometry[] {
  const disc = (x: number, y: number, z: number, r: number) => new THREE.CircleGeometry(r, 12).translate(x, y, z), f = i.front, r = i.rear
  const lift = f.kind === 'bead' ? [] : [disc(0, i.line - 0.0011, f.z + (f.kind === 'blade' ? 0.0036 : 0.0015), f.kind === 'blade' ? 0.0009 : 0.0007)]
  if (r.dots) for (const k of [-1, 1]) lift.push(disc(k * 0.0045, i.line - 0.0024, r.z + 0.0031, 0.0009))
  return lift
}
/** One list of triangles of all these, without the coordinates on a sheet nobody uses. */
function one(list: THREE.BufferGeometry[]) {
  const flat = list.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); if (n !== g) g.dispose(); return n }), g = mergeGeometries(flat)!
  for (const x of flat) x.dispose()
  g.computeBoundingBox(); g.computeBoundingSphere(); return g
}
/** The shapes of a gun's irons: `rear`, `front`, and the `dots` on them. */
export function ironShapes(i: Irons) { const d = dots(i); return { ironRear: one([...rear(i.rear, i.line), ...(i.cover ? [box(...i.cover)] : [])]), ironFront: one(front(i.front, i.line)), ...(d.length ? { ironDots: one(d) } : {}) } }

/** Dark steel, a little worn, as such sights are. */
export const ironSkin = lit(new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.55, roughness: 0.52 }), false, { key: 'irons' })
/** The marks glow in the colour chosen for sights. */
export const ironDot = lit(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1.2 }), false, { key: 'ironDot' })
const at = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : DOT_COLOURS[0][1])
function choose() { ironDot.emissive.set(at(settings.dotColour)) }
choose(); onSettings(choose)

/** What stands above a height between two places along the barrel, pressed down to it. `p` is in metres and is changed in place. */
export function lowered(l: Irons['low'], p: THREE.Vector3) { for (const [a, b, top] of l ?? []) if (p.z > a && p.z < b && p.y > top) p.y = top; return p }
/** Whether a triangle goes: all its corners lie in the box across and along the barrel and below its top, and one of them at least above its floor. */
export const inBox = (b: [number, number, number, number, number, number], c: THREE.Vector3[]) => c.every(p => p.x > b[0] && p.x < b[1] && p.y < b[3] && p.z > b[4] && p.z < b[5]) && c.some(p => p.y > b[2])
