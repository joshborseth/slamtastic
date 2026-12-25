/** Small helpers for what lies over the picture. */
export const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k)
/** Quick at first, then settling. */
export const ease = (k: number) => 1 - (1 - clamp01(k)) ** 3
/** A step from `a` towards `b`, as fast as `speed` says, whatever the frame rate. */
export const part = (a: number, b: number, dt: number, speed: number) => (Math.abs(b - a) < 0.002 ? b : a + (b - a) * (1 - Math.exp(-dt * speed)))
const NUMBERS = Array.from({ length: 1000 }, (_, i) => `${i}`)
/** A number as text, without making a new one each frame. */
export const say = (n: number) => NUMBERS[n] ?? `${n}`
