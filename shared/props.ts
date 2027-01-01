/** What tools/props.py found out about each prop: how big it is, and which boxes would fill it. Every track of maps has its own table. */
import common from './props/common.json'
import crosswind from './props/crosswind.json'
import front from './props/front.json'
import halden from './props/halden.json'
import island from './props/island.json'
import lined from './props/lined.json'
import lowtown from './props/lowtown.json'
import medina from './props/medina.json'
import range from './props/range.json'
import yards from './props/yards.json'

export type PropInfo = {
  /** Corners of the box around it at size 1, with its origin at 0. */
  min: number[]; max: number[]
  /** Triangles close by, and far away if it has a simpler shape for that. */
  tris: number[]; mats: number
  /** Side of its patch of the light map in texels, at size 1. */
  light?: number
  wind?: 'tree' | 'plant' | 'hang'
  /** The surface whose grain it shows close by. */
  grain?: string
  /** From how many metres on the simple shape will do, and where it is not worth drawing at all. */
  near?: number; gone?: number
  /** x0, y0, z0, x1, y1, z1 of a few boxes that fill it. */
  boxes: number[][]
}
export const PROPS = { ...common, ...crosswind, ...front, ...halden, ...island, ...lowtown, ...medina, ...range, ...yards } as unknown as Record<string, PropInfo>
/** What was made with a back of its own, by prop and surface (tools/lined.ts): the page paints both sides of everything else. */
export const LINED: ReadonlySet<string> = new Set(lined)
