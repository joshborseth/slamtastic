/** A class as twelve letters to send to a friend: XXXX-XXXX-XXXX. It holds everything but the name, and a slip of the finger is noticed. */
import { catless, tidyLoad, type Load } from './classes.ts'
import { SLOTS } from './kits.ts'
import { NO_GUN } from './layout.ts'

/** Without I, L, O and U, which are mistaken for others. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', KIND = 1, NONE = 15
/** How many bits each thing takes, in this order, and how many the check at the end has. */
const WIDTHS = [3, 4, 8, 4, 8, 12, 2, 1, 2, 1, 7], CHECK = 8, LONG = 12
const pack = (kit: number) => SLOTS.reduce((k, _, slot) => k | (((kit >> (slot * 4)) & 3) << (slot * 2)), 0), unpack = (k: number) => SLOTS.reduce((kit, _, slot) => kit | (((k >> (slot * 2)) & 3) << (slot * 4)), 0)
const gun = (g: number) => (g === NO_GUN ? NONE : g), gunOf = (g: number) => (g === NONE ? NO_GUN : g)
const check = (x: bigint) => { let c = 0x5a; for (let v = x; v; v >>= 8n) c = ((c * 31) ^ Number(v & 255n)) & 255; return BigInt(c) }

/** A code never gives Benny away: there is a plain rifle in his place. */
export function codeOf(was: Load) {
  const l = catless(was)
  const all = [KIND, gun(l.gun), pack(l.kit), gun(l.second), pack(l.kit2), l.perks, l.lethal, +(l.lethals > 1), l.tac, +(l.tacs > 1), l.wild], x = all.reduce((sum, v, i) => (sum << BigInt(WIDTHS[i])) | BigInt(v), 0n)
  const whole = (x << BigInt(CHECK)) | check(x)
  return Array.from({ length: LONG }, (_, i) => LETTERS[Number((whole >> BigInt((LONG - 1 - i) * 5)) & 31n)]).join('').replace(/.{4}(?=.)/g, '$&-')
}
/** The class behind a code, or null when it is none. Small letters, spaces and mistaken letters are fine, and so is text around it. */
export function fromCode(text: string): Load | null {
  const m = /(?:^|[^0-9A-Z])((?:[0-9A-Z][ -]?){11}[0-9A-Z])(?![0-9A-Z])/.exec(text.toUpperCase()); if (!m) return null
  const found = [...m[1].replace(/[^0-9A-Z]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0')].map(c => LETTERS.indexOf(c)); if (found.includes(-1)) return null
  const whole = found.reduce((x, v) => (x << 5n) | BigInt(v), 0n); let x = whole >> BigInt(CHECK)
  if (check(x) !== (whole & 255n)) return null
  const v = [...WIDTHS].reverse().map(w => { const n = Number(x & ((1n << BigInt(w)) - 1n)); x >>= BigInt(w); return n }).reverse(); if (v[0] !== KIND) return null
  const l = tidyLoad({ gun: gunOf(v[1]), kit: unpack(v[2]), second: gunOf(v[3]), kit2: unpack(v[4]), perks: v[5], lethal: v[6], lethals: v[6] ? v[7] + 1 : 0, tac: v[8], tacs: v[8] ? v[9] + 1 : 0, wild: v[10] })
  // One that breaks the rules was not made here.
  return (whole >> BigInt(CHECK)) === (fromBits(codeOf(l)) >> BigInt(CHECK)) ? l : null
}
/** The one word that is no code. Whoever types it where codes go has Benny in their class. */
export const callsBenny = (text: string) => text.trim().toLowerCase() === 'benny'
const fromBits = (code: string) => [...code.replace(/-/g, '')].reduce((x, c) => (x << 5n) | BigInt(LETTERS.indexOf(c)), 0n)
