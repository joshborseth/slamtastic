/** Every file the server has: the first letters of what its bytes add up to, and how many there are. tools/build.ts fills it in. */
export const FILES: Record<string, readonly [hash: string, size: number]> = {}
/** Which of them one needs at each place, by their number in the list above. Told by tools/needs.ts. */
export const NEEDS: Record<string, readonly number[]> = {}
/** What this page was made from (server/made.ts). */
export const MADE: string | undefined = undefined
