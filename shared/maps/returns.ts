/** Where people come back in Team Deathmatch besides the two ends: quiet corners further in, seen by next to nothing on the far side, so a side that pushes forward comes in behind its own front.
 *  Each is a side (0 left, 1 right), a place and which way to look. When walls move, `bun tools/check.ts <map>` says which of them no longer works and `bun tools/spawns.ts` how good they are. */
import type { Builder } from '../map.ts'

const RETURNS = {
  stormbreak: [
    [0, -22.3, 1.7, -11.3, 3.1], [0, -21.8, 2.36, -0.8, -3.09], [0, -21.3, 2.51, 5.3, 0.49], [0, -18.8, 2.69, -17.8, -2.43], [0, -24.8, 3.41, 19.8, 0.24], [0, -26.8, 2.69, 9.4, -3.04], [0, -11.3, 2.4, 7.8, -0.63],
    [1, 19.8, 2.07, -4.3, -0.15], [1, 20.3, 1.63, -10.3, -2.45], [1, 21.8, 2.5, 5.3, -0.39], [1, 20.3, 2.43, 11.3, -0.44], [1, 14.8, 1.02, -20.6, -3.09], [1, 24.3, 3.41, 19.8, 0.35], [1, 9.3, 3.32, 9.8, -1.68],
  ],
  drydock: [
    [0, -26.8, 0, 2.3, -3], [0, -22.8, 0, -9.3, -2.96], [0, -22.3, 0, 20.3, -1.33], [0, -19.8, 0, -3.3, 3.14], [0, -16.3, 0, 18.8, -0.13], [0, -16.8, 0, 11.3, -2.67], [0, -12.3, 0, -3.8, 3.14],
    [1, 26.8, 0, 1.3, 0.13], [1, 22.8, 0, -9.3, 2.97], [1, 22.8, 0, 20.3, 1.33], [1, 19.8, 0, -2.3, 3.1], [1, 16.8, 0, 19.8, 0.18], [1, 16.3, 0, 11.3, -0.27], [1, 12.3, 0, -1.8, 3.14],
  ],
  foundry: [
    [0, -26.8, 0, 10.8, -1.35], [0, -26.3, 0, -3.8, 0.02], [0, -22.8, 0, 18.8, 0.3], [0, -21.3, 0, -14.3, -2.89], [0, -18.3, 0, 14.3, 0], [0, -16.3, 0, -1.3, 0.01], [0, -14.8, 0, -7.3, 2.94],
    [1, 26.8, 0, 10.8, 1.35], [1, 26.8, 0, -3.8, -2.85], [1, 21.3, 0, 17.3, 0.39], [1, 21.3, 0, -14.3, 3.01], [1, 18.3, 0, 14.3, -0.02], [1, 15.3, 0, -1.3, -0.16], [1, 14.8, 0, -7.8, -2.9],
  ],
} as const
export function returns(b: Builder, map: keyof typeof RETURNS) { for (const [team, x, y, z, yaw] of RETURNS[map]) b.spawn(team, x, z, yaw, y + 0.02, 8) }
