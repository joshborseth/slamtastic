/** Films this browser has been part of. The server only lists what an account has played, and guests and whoever hosts a match from the caster's seat want to find theirs too. */
const SLOT = 'slamtastic-films', MOST = 40
export const shelf = (): string[] => { try { const l = JSON.parse(localStorage.getItem(SLOT) ?? '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(0, MOST) : [] } catch { return [] } }
export function shelve(id: string) { try { localStorage.setItem(SLOT, JSON.stringify([id, ...shelf().filter(x => x !== id)].slice(0, MOST))) } catch { /* A private window may refuse. */ } }
