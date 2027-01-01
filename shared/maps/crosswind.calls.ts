/** What a side calls the places of Crosswind. */
import type { Builder } from '../map.ts'

export function calls(b: Builder) {
  b.call('Runway', -18, -27, 18, -13.4, { high: 6, main: true }).call('Bowser', -4.4, -25.4, 4.4, -20.6)
  b.call('Plane', -2.2, -12.5, 2.2, 5.5, { high: 4, main: true }).call('Nose', -5, -14.4, 5, -9.2).call('Ramp', -3.4, 3.4, 3.4, 9.4)
  b.call('Hangar', -15, 11, 15, 26.5, { high: 3, main: true }).call('Gallery', -11.4, 21.1, 11.4, 26.5, { y: 3.1, high: 5 })
  for (const [s, side] of [[-1, 'West'], [1, 'East']] as const) {
    const call = (name: string, u0: number, z0: number, u1: number, z1: number, more = {}) => b.call(name, Math.min(s * u0, s * u1), z0, Math.max(s * u0, s * u1), z1, more)
    call(`${side} wing`, 2.2, -13.6, 28, 9.4); call(`${side} tower`, 22, -14.3, 29.6, -6.5, { high: 2.9, main: true }); call(`${side} perch`, 22, -14.3, 29.6, -6.5, { y: 3.1, high: 4 })
    call(`${side} strip`, 18, -27, 33, -14.4); call(`${side} yard`, 15, 9.4, 33, 26.5, { main: true }); call(`${side} stairs`, 28, -14.4, 33, 9.4)
    call(`${side} gate`, 33, -27, 42, 26.5, { main: true })
  }
}
