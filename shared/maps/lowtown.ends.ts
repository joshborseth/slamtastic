/** Both ends: the station square in the west, the tram stop in the east, and every place where people come in. */
import { THIN } from '../layout.ts'
import { type Builder, GHOST } from '../map.ts'
import { facade, hang, skin, stand } from './lowtown.kit.ts'
import { returns } from './returns.ts'

export function ends(b: Builder) {
  for (const s of [-1, 1] as const) {
    const x = s * 35, face = -s as 1 | -1, wall = s < 0 ? { tint: 0xd8ccb8 } : { tint: 0xc4ccd0 }, box = (x0: number, z0: number, x1: number, z1: number) => [Math.min(s * x0, s * x1), z0, Math.max(s * x0, s * x1), z1] as const
    // The railway goes on over the houses' heads.
    for (const [z0, z1, y1] of [[-22, -4.4, 11], [-4.4, 4.4, 7.6], [4.4, 21, 11]] as const) b.box('plaster', Math.min(x, x + s), 0, z0, Math.max(x, x + s), y1, z1, wall)
    facade(b, 'z', x, face, -22, -4.4, [5.4, 8.5], { balcony: 0.35, tint: 0x4a5a60 }); facade(b, 'z', x, face, 4.4, 21, [5.4, 8.5], { balcony: 0.35, tint: 0x4a5a60 })
    shops(b, x, face, s)
    // The ticket hall and the bus: nobody looks from the market into the square.
    const [hx0, hz0, hx1, hz1] = box(24.4, -7, 27, 1.8); stand(b, 'lt_hall', hx0, 0, hz0, hx1, 4, hz1, 'tiles', 0, { baked: true }); b.box('glass', s * 25.7 - 0.7, 4, -2.4, s * 25.7 + 0.7, 7.6, -0.8, { hidden: true })
    if (s < 0) stand(b, 'lt_bus', -27, 0, 1.8, -24.4, 3, 11.4, 'metal', Math.PI, { stretch: [1.29, 1.25, 1] })
    else {
      // The tram's nose is round: what stops people there is narrower, and bullets go by what is drawn.
      b.box('metal', 24.46, 0, 1.8, 26.94, 3, 10, { hidden: true }).thing('lt_tram', 25.7, 0, 6.46, 0, { stretch: [1.11, 1, 1], tint: 0xffffff })
      b.box('metal', 24.75, 0, 10, 26.65, 3, 11, { flags: THIN, hidden: true })
    }
    // A wall that hides who comes out of the north corner.
    const [gx0, gz0, gx1, gz1] = box(26.2, -18.6, 28.4, -12.6); stand(b, 'lt_garage', gx0, 0, gz0, gx1, 3, gz1, 'redbrick', 0, { baked: true })
  }
}
/** Shops along the outer walls, all shut but for their lights. */
function shops(b: Builder, x: number, face: 1 | -1, s: -1 | 1) {
  const names = s < 0 ? ['HARDWARE', 'PAWN & LOAN', 'LAST TRAIN BAR', 'KEYS CUT', 'SHOE DOCTOR'] : ['RECORDS', 'NIGHT PHARMACY', 'BLUE MOTH CAFE', 'TAILOR', 'RADIO REPAIR'], colour = [0x2a7a80, 0xa03a5a, 0xc88a2a, 0x3a5a90, 0x5a7a3a]
  for (const [i, z] of [-18.6, -13.2, -7.8, 7.6, 13.2].entries()) {
    skin(b, 'painted', 'z', x, face, z - 2.3, z + 2.3, 0, 3.7, { tint: 0x26343a, thick: 0.05 }); skin(b, 'shutter', 'z', x, face, z - 2.05, z + (i % 2 ? 2.05 : 0.7), 0.1, 2.7, { tint: colour[i], thick: 0.09 })
    if (!(i % 2)) { skin(b, 'lamp', 'z', x, face, z + 0.95, z + 2.05, 0.6, 2.6, { tint: [0x4a3010, 0, 0x103a3c, 0, 0x40142a][i], thick: 0.07 }); skin(b, 'painted', 'z', x, face, z + 1.46, z + 1.54, 0.6, 2.6, { tint: 0x26343a, thick: 0.1 }) }
    skin(b, 'painted', 'z', x, face, z - 2.3, z + 2.3, 2.8, 3.6, { tint: colour[i], thick: 0.14 }); b.sign(names[i], x + face * 0.15, 3.2, z, face * Math.PI / 2, 4.2, 0.56, '#fff2d8', 'board')
  }
  for (const z of [-16, -5, 5, 10.4, 16.4]) hang(b, 'lt_sconce', 'z', x, face, z, 3.4)
  // Under the railway the houses have no windows: somebody painted them.
  hang(b, s < 0 ? 'lt_paint_moth' : 'lt_paint_bowl', 'z', x, face, 0, 3.5)
  for (const [z0, z1] of [[-22, -4.4], [4.4, 21]] as const) b.box('lamp', Math.min(x, x + face * 0.05), 4.02, z0, Math.max(x, x + face * 0.05), 4.06, z1, { flags: GHOST, tint: s < 0 ? 0x0fa89c : 0xb0246a })
}

export function places(b: Builder) {
  // Nobody climbs what towers over the lanes: the garages beside both ends, kiosks, telephones, lockers, the backs of the laundrette and the kitchen, awnings.
  for (const [x0, z0, x1, z1, y, high] of [[26.2, -18.6, 28.4, -12.6, 3, 9], [-28.4, -18.6, -26.2, -12.6, 3, 9], [-19, -3.8, -16.2, -1.2, 2.5, 7.4], [16.2, 1.2, 19, 3.8, 2.5, 7.4], [-22.9, -17, -17.6, -16.2, 1.9, 4], [17.6, -17, 23, -16.2, 1.9, 4],
    [-11.2, -7.4, -9.8, -5.2, 2.2, 5], [9.8, -5.9, 11.2, -3.9, 2.2, 5], [-19.6, -5.4, -18.2, -3.9, 1.9, 5], [19.4, -4.1, 22.6, -2.65, 2.45, 7], [-22.6, 2.65, -19.4, 4.1, 2.45, 7]] as const) b.clip(x0, y, z0, x1, high, z1)
  for (const s of [-1, 1]) {
    const team = s < 0 ? 0 : 1, yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2
    for (const [x, z] of [[33, -19.6], [32.6, -15], [31.6, -10.6], [33, -6], [31.4, -2.6], [33, 3], [32.4, 12], [32.6, 18]] as const) b.spawn(team, s * x, z, yaw)
    for (const [x, z] of [[33.2, -6], [31.6, -4.6], [33.2, -3], [31.4, -1.6]] as const) b.spawn(team, s * x, z, yaw, 0, 6)
    b.spawn(2, s * 21.6, 13.8, yaw); b.spawn(2, s * 18, -20.6, yaw)
    // Not quite mirrored: with goals and core in the middle the west end took 55 of 100 points.
    b.spot(4, team, [s < 0 ? -20.4 : 22.4, 0, 0], [1.7, 2.4, 1.7])
  }
  b.spawn(2, 0, 19.4, Math.PI); b.spawn(2, 1.8, -19.4, Math.PI, 1.42)
  // The laundrette is easier to hold than the yard, so the hills in the middle lie a step towards the east: with all of them at x 0 the west end took 59 % of the points.
  // The second hill is played more often than the fourth, so the yard is the second: with the laundrette there the west end won 87 matches of 125. Both lie on the side of their room that looks to the middle.
  b.spot(2, 0, [0.9, 0, 0], [3.4, 2.8, 3.2]).spot(2, 0, [17.6, 0, 11.4], [3.2, 2.8, 2.8]).spot(2, 0, [1.8, 3.4, 11.2], [4, 2.8, 2.2])
  b.spot(2, 0, [-14.6, 0, -12.2], [2.8, 2.8, 4.2]).spot(2, 0, [1.4, 0, -10.2], [4.4, 2.8, 2.4])
  b.spot(3, 0, [3.6, 0, -10.4], [2.4, 2.4, 2]).spot(3, 1, [4.6, 3.4, 14.8], [2.4, 2.4, 2])
  // Those who hold the zones have to be there first: with both in the middle of the map the attackers won 70 rounds of 100, with one in the noodle bar 49.
  b.spot(9, 0, [15.5, 0, -14.4], [2.5, 2.8, 2.4]).spot(9, 1, [1.8, 3.4, 11.2], [4, 2.8, 2.2])
  b.spot(5, 2, [0.6, 1, 0])
  returns(b, 'lowtown')
}
