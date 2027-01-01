/** Somebody new for a private match who is played by the server: a name, a face, and a class its side has not got yet. */
import { READY } from '../../shared/classes.ts'
import { anyLook } from '../../shared/look.ts'
import { Person } from '../person.ts'

const NAMES = ['Marrow', 'Teller', 'Bishop', 'Okafor', 'Lind', 'Vasquez', 'Pike', 'Sable', 'Rook', 'Tamsin', 'Halloran', 'Quill', 'Brandt', 'Castellan', 'Dace', 'Ferro', 'Greer', 'Ibarra', 'Juno', 'Kessler', 'Moreau', 'Novak', 'Osei', 'Strand'] as const
/** In which order a side fills up: first in, for everything, the one who trades, the one who stays back, and only then a rifle for the long ways. */
const ROLES = [2, 1, 3, 0, 4] as const
const any = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
/** `here` is everybody in the lobby, `side` who it will play with. */
export function recruit(here: readonly Person[], side: readonly Person[]) {
  const p = new Person(null), free = NAMES.filter(n => !here.some(o => o.name.toLowerCase() === n.toLowerCase())), guns = side.filter(o => o.bot).map(o => o.load.gun), role = ROLES.find(r => !guns.includes(READY[r].gun)) ?? ROLES[0]
  const { name: _, ...load } = READY[role]
  p.bot = true; p.name = any(free.length ? free : NAMES); p.look = { ...anyLook(), tag: 'BOT' }; p.load = load
  return p
}
