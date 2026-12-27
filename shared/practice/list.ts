/** Everything one can be good at in the Range, in the order of the page. */
import { AIMS } from './aim.ts'
import type { Card } from './drill.ts'
import { RACES } from './race.ts'

export const CARDS: readonly Card[] = [...RACES, ...AIMS]
export const cardOf = (id: string) => CARDS.find(c => c.id === id)
/** Under which name a result is kept: some belong to the gun in hand. */
export const keyOf = (c: Card, gun: number) => (c.guns ? `${c.id}:${gun}` : c.id)
