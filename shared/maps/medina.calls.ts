/** Every place on Medina by the name a team shouts. `bun test test/calls.test.ts` checks that every corner and objective is covered. */
import type { Builder } from '../map.ts'

type Row = readonly [name: string, x0: number, z0: number, x1: number, z1: number, y?: number, high?: number, main?: 1]
const ROWS: readonly Row[] = [
  ['West camp', -35, -14, -25, 21, 0, 6, 1], ['East camp', 25, -14, 35, 21, 0, 6, 1],
  ['West shore', -35, -21, -9, -14, -1, 4], ['East shore', 9, -21, 35, -14, -1, 4],
  ['Checkpoint', -9, -21, 9, -14, -1, 4.5, 1],
  ['Teahouse', -21, -14, -12, -6, 0, 3.6, 1], ['Teahouse roof', -22.6, -14, -12, -6, 4.2, 4],
  ['Bakery', 12, -14, 21, -6, 0, 3.6, 1], ['Bakery roof', 12, -14, 22.6, -6, 4.2, 4],
  ['West steps', -25, -14, -21, -6, 0, 5], ['East steps', 21, -14, 25, -6, 0, 5],
  ['West alley', -12, -14, -8.5, -6, 0, 4.5], ['East alley', 8.5, -14, 12, -6, 0, 4.5],
  ['Harbour gate', -2.8, -14, 2.8, -6, 0, 5.5], ['Guard room', -8.6, -14, -2.6, -6, 0, 4.5], ['Clock room', 2.6, -14, 8.6, -6, 0, 4.5],
  ['West market', -25, -6, -9, 4.1, 0, 5, 1], ['Fountain', -9, -6, 9, 6.5, 0, 4.5, 1], ['East market', 9, -6, 25, 4.1, 0, 5, 1],
  ['Garden', -25, 4.1, -9, 18, 0, 5, 1], ['Dye works', 9, 4.1, 25, 18, 0, 5, 1],
  ['Terrace', -12.8, 4.1, 12.8, 9.5, 1.4, 4.2], ['Embassy', -9, 9.3, 9, 18, 2, 3.8, 1], ['Balcony', -10.6, 6.5, 10.6, 18, 5.5, 4],
  ['Back alley', -25, 18, 25, 21, 0, 4.5],
]
export function medinaCalls(b: Builder) { for (const [name, x0, z0, x1, z1, y, high, main] of ROWS) b.call(name, x0, z0, x1, z1, { y, high, main: !!main }) }
