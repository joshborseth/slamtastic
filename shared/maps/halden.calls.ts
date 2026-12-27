/** What a team shouts for every place in Halden, and where it comes back in Team Deathmatch. */
import type { Builder } from '../map.ts'
import { DOWN, P, U } from './halden.half.ts'

type Row = readonly [name: string, x0: number, z0: number, x1: number, z1: number, y?: number, high?: number, main?: 1]
const CALLS: readonly Row[] = [
  ['West yard', -35, -9.5, -22, 9.5, 0, 4, 1], ['Snow shed', -35, -21, -21, -9.5, 0, 4], ['Log yard', -35, 9.5, -16.4, 21, 0, 4],
  ['East yard', 22, -9.5, 35, 9.5, 0, 4, 1], ['Bus stop', 16.4, -21, 35, -9.5, 0, 4], ['Snow cat', 21, 9.5, 35, 21, 0, 4],
  ['Goods shed', -21, -21, -11, -9.5, P, 4, 1], ['West stairs', -11, -21, -8, -9.5, P, 7], ['Hall', -8, -21, 8, -9.5, P, 3.3, 1], ['Clock gallery', -8, -21, 8, -9.5, U, 4], ['Cafe', 8, -21, 16.4, -9.5, P, 4, 1],
  ['Cable house', 11, 9.5, 21, 21, P, 4, 1], ['East stairs', 8, 9.5, 11, 21, P, 7], ['Hotel', -8, 9.5, 8, 21, P, 3.3, 1], ['Balcony', -8, 9.5, 8, 21, U, 4], ['Dining room', -16.4, 9.5, -8, 21, P, 4, 1],
  ['Platform 1', -22, -9.5, 22, -1.5, 0.7, 4, 1], ['Platform 2', -22, 1.5, 22, 9.5, 0.7, 4, 1], ['Coach', -7.1, -1.5, 7.1, 1.5, 0.7, 3.2, 1], ['Plough', -22.4, -1.6, -13.5, 1.6, 0.7, 4], ['Engine', 13.5, -1.6, 22.4, 1.6, 0.7, 4], ['West wagon', -13.5, -1.6, -7.1, 1.6, 0.7, 4], ['East wagon', 7.1, -1.6, 13.5, 1.6, 0.7, 4],
  ['Tunnel', -5.3, -19.3, 5.3, 19.3, DOWN, 2.6],
]
/** Quiet corners further in, in the station's numbers for the west and turned about the middle for the east: x, floor, z, and which way to look. */
const RETURNS = [[-18.3, P, -12.6, -1.2], [-9, P, -20, 3.1], [-20.8, P, -8.6, -1.6], [-17.8, P, 7.4, -1.5], [-10.9, P, 17.7, -0.9], [-18, 0, 19.4, -0.5], [-24.4, 0, -20, 3.1]] as const

export function names(b: Builder) {
  for (const [name, x0, z0, x1, z1, y, high, main] of CALLS) b.call(name, x0, z0, x1, z1, { y, high, main: !!main })
  for (const [x, y, z, yaw] of RETURNS) { b.spawn(0, x, z, yaw, y + 0.02, 8); b.spawn(1, -x, -z, yaw + Math.PI, y + 0.02, 8) }
}
