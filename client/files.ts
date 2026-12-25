/** Every file the server has: the first letters of what its bytes add up to, and how many there are. tools/build.ts fills it in. */
export const FILES: Record<string, readonly [hash: string, size: number]> = {}
