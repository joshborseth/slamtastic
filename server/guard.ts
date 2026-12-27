/** Who may try to get in, and with what: how many tries there are, which passwords are too easy, and the codes that open an account whose password is lost. */

/** One name, however it is written: ÖRN and örn are the same, and so is a name in wide letters. */
export const fold = (name: string) => name.normalize('NFKC').toLowerCase()

/** Whether a name has letters of more than one alphabet that look alike: a Cyrillic о in a Latin name makes it somebody else's. */
export const mixed = (name: string) => [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u].filter(r => r.test(name)).length > 1

/** An address as the place it stands for. With IPv6 a home has at least 2^64 of them and often 2^72, so it is the first 56 bits. Some proxies add a port. */
export function place(ip: string) {
  ip = ip.trim().replace(/^\[(.*)\](:\d+)?$/, '$1').replace(/^::ffff:(?=\d+\.)/i, '').replace(/^([\d.]+):\d+$/, '$1')
  if (!ip.includes(':')) return ip
  const [a, b] = ip.split('::').map(x => (x ? x.split(':') : [])), all = b ? [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a
  return all.slice(0, 4).map((x, i) => ((parseInt(x, 16) || 0) & (i === 3 ? 0xff00 : 0xffff)).toString(16)).join(':')
}

/** A password takes a core and 19 MB for a moment, on purpose. Only a few are looked at together, or a flood of them would take the machine from the matches, and the line has an end.
 *  Whoever has shown something first, such as a right recovery code, goes ahead of all the others. */
export class Turns {
  private busy = 0; private line: (() => void)[] = []; private ahead: (() => void)[] = []
  constructor(private most = Math.max(1, Math.min(4, navigator.hardwareConcurrency >> 2)), private end = 100) {}
  get full() { return this.line.length >= this.end }
  async take<T>(f: () => Promise<T>, first = false): Promise<T> {
    if (this.busy < this.most) this.busy++; else await new Promise<void>(go => (first ? this.ahead : this.line).push(go))
    // The place goes straight to the next one, so nobody slips in between.
    try { return await f() } finally { const next = this.ahead.shift() ?? this.line.shift(); if (next) next(); else this.busy-- }
  }
}

/** Wrong tries in ten minutes: for one name from one place, and for one name from everywhere. */
const HERE = 8, EVERYWHERE = 40
/** Counts tries for a name. One place alone runs out long before the name does, so nobody can shut somebody else out from home. If many places try together, new computers have to wait,
 *  but one that has been in before has tries of its own, and a recovery code always works. */
export class Gate {
  private tries = new Map<string, number>()
  /** Takes a try. What comes back is for after a right one: it was not a guess. Null when there are none left. `known` marks a computer that has been in before. */
  enter(from: string, name: string, known = ''): (() => void) | null {
    name = fold(name)
    const keys: [string, number][] = known ? [[`known ${known}`, HERE]] : [[`${from} ${name}`, HERE], [`all ${name}`, EVERYWHERE]]
    if (keys.some(([k, most]) => (this.tries.get(k) ?? 0) >= most)) return null
    for (const [k] of keys) this.tries.set(k, (this.tries.get(k) ?? 0) + 1)
    return () => keys.forEach(([k], i) => { const n = this.tries.get(k) ?? 0; if (i === 0 || n < 2) this.tries.delete(k); else this.tries.set(k, n - 1) })
  }
  /** Ten minutes are over. */
  clear() { this.tries.clear() }
}

/** What people pick most, without the digits and signs they put around it. */
const WORDS = new Set(`password passwort passwords passcode pass qwerty qwertz azerty qwertyuiop qazwsx qazwsxedc asdf asdfgh asdfghjkl asdfasdf zxcvbn zxcvbnm abc abcd abcde abcdef aa aaa test tester testing changeme letmein welcome login access admin administrator root user guest
master dragon monkey shadow killer hunter ranger soldier sniper slam slamtastic gamer player winner legend ninja warrior phoenix tiger lion eagle wolf bear mustang superman batman starwars pokemon football baseball basketball hockey soccer golf
iloveyou loveyou lovely love lover forever sunshine princess angel angels flower butterfly summer winter spring autumn chocolate cookie cheese banana orange purple silver golden diamond secret whatever nothing trustno freedom blessed jesus computer internet hello hallo bonjour
michael jennifer jordan jessica michelle ashley daniel nicole charlie andrew thomas robert matthew joshua anthony william samantha victoria elizabeth alexander maggie buster ginger pepper bailey liverpool arsenal chelsea barcelona fuckyou fuckoff asshole pussy
minecraft fortnite callofduty warzone blackops roblox samsung google apple default schalke bayern vanguard redline naruto january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday`.split(/\s+/))
/** What a finger draws on the keys, forwards and backwards. */
const RUNS = `01234567890123456789 abcdefghijklmnopqrstuvwxyz qwertyuiopasdfghjklzxcvbnm qwertzuiopasdfghjklyxcvbnm azertyuiopqsdfghjklmwxcvbn !@#$%^&*() 13579 02468 147258369 159357456 789456123
1qaz2wsx3edc4rfv5tgb !qaz@wsx 1qazxsw23edcvfr4 zaq1xsw2cde3 zaq12wsxcde34rfv q1w2e3r4t5y6u7i8o9p0 1q2w3e4r5t6y7u8i9o0p a1b2c3d4e5f6 1a2b3c4d5e6f 1122334455667788`.split(/\s+/).flatMap(r => [r, [...r].reverse().join('')])
/** Is it one of the first that anybody would try? It is taken apart into words, runs, repeats, years and the player's own name, each of them as good as one letter. Two such pieces are never enough, three only if they are long. */
export function easy(password: string, name: string) {
  const p = password.toLowerCase(), who = name.toLowerCase().replaceAll(' ', ''), plain = p.replace(/[@4]/g, 'a').replace(/[1!]/g, 'i').replaceAll('0', 'o').replaceAll('3', 'e').replace(/[$5]/g, 's')
  let n = 0
  for (let i = 0, k = 1; i < p.length && n < 4; i += k, n++) {
    const is = (to: number) => { const t = p.slice(i, to); return WORDS.has(t) || WORDS.has(plain.slice(i, to)) || t === who || RUNS.some(r => r.includes(t)) || /^(.)\1+$/.test(t) || /^(19|20)\d\d$/.test(t) }
    for (k = Math.min(24, p.length - i); k > 1 && !((k > 2 || p[i] === p[i + 1]) && is(i + k)); k--);
  }
  return n < 3 || (n === 3 && p.length < 14) || /^(.{1,4})\1+$/.test(p)
}

/** No letters that look like digits. 16 of 32 signs are far more than anybody can guess, so a plain hash of them is enough. */
const SIGNS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b, i) => (i && i % 4 === 0 ? '-' : '') + SIGNS[b & 31]).join('')
/** The code however it was typed: small letters, spaces and dashes do not matter. */
export const bareCode = (x: unknown) => (typeof x === 'string' ? x.slice(0, 100).toUpperCase().replace(/[^A-Z0-9]/g, '') : '')
