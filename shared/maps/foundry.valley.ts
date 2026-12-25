/** The valley around Foundry: cooling towers, chimneys, a gas holder, belts on bridges, more halls, hills. Nobody gets there. */
import { type Builder, GHOST } from '../map.ts'
import { PAINT } from './yards.ts'

const P = PAINT
export function valley(b: Builder) {
  for (const [x0, z0, x1, z1] of [[-160, -160, 160, -21], [-160, 21, 160, 160], [-160, -21, -34, 21], [34, -21, 160, 21]] as const) b.box('asphalt', x0, -2, z0, x1, -0.03, z1, { flags: GHOST, tint: 0xa9aca8 })
  b.thing('cooler', -34, 0, -104, 0); b.thing('cooler', 22, 0, -122, 1.1, { size: 1.06 }); b.thing('cooler', -92, 0, -88, 2, { size: 0.94 })
  for (const [x, z, h] of [[-38, -31, 0.95], [-31.5, -34, 0.8], [41, -29, 1.05], [46, 30, 0.85], [-49, 33, 0.9]] as const) b.thing('chimney', x, 0, z, x, { size: h })
  b.thing('holder', 74, 0, -44, 0.2, { tint: 0x3c8a86 }); b.thing('holder', -78, 0, 38, 0.9, { tint: P.gold, size: 0.8 })
  // The other halls lean on the walls, so their roofs show above them.
  b.thing('shed', 9, 0.4, 21.2, Math.PI, { tint: 0x74b0a8 }); b.thing('shed', -34, 0.4, 21.6, Math.PI, { tint: 0x8a5a48 }); b.thing('shed', -52, 0, -34, 0, { tint: 0x8a5a48 })
  b.thing('shed', 34.4, 0.4, 4, -Math.PI / 2, { tint: 0x8a5a48 }); b.thing('shed', -34.4, 0.4, -2, Math.PI / 2, { tint: 0x74b0a8 })
  b.thing('conveyor', 13, 8.4, -23.6, Math.PI * 0.98, { tint: P.gold }); b.thing('conveyor', 47, -0.6, -23.6, Math.PI * 0.98, { tint: P.gold })
  for (const [x, h] of [[30, 0.37], [12.6, 0.83], [-8, 1.3], [-18, 1.55]] as const) b.thing('trestle', x, 0, -23.8, 0, { stretch: [1.6, h, 1] })
  b.thing('works', 128, 0, -74, -1.0); b.thing('works', -150, 0, -20, 1.4)
  b.thing('hills', 0, -2, -300, 0); b.thing('hills', 300, -2, 40, -1.5); b.thing('hills', -20, -2, 320, Math.PI); b.thing('hills', -320, -2, 20, 1.5)
}
