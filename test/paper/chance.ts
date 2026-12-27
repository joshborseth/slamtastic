/** Chance that comes out the same every time. SEED asks for another course of things. */
let seed = +(process.env.SEED ?? 1) * 7919 + 3
export const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
/** A whole number below `n`. */
export const some = (n: number) => Math.floor(random() * n)
export const any = <T>(l: readonly T[]) => l[some(l.length)]
