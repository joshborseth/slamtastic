/** The small sums everything here is made of. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c) }
/** 0 before a, 1 after b. */
export const ramp = (x: number, a: number, b: number) => ease((x - a) / (b - a))
/** Chance that falls the same way every time for the same number. */
export const dice = (seed: number) => { let n = (seed * 48271 + 11) % 2147483647; return () => (n = (n * 16807) % 2147483647) / 2147483647 }
