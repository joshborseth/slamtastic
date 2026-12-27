/** What tests with test players share: the rules, the maps as they know them, dice that always fall the same way, and a line between two ends. */
import { beforeEach } from 'bun:test'
import { packCommands, readCommands, type Command } from '../shared/net.ts'
import type { Ground } from '../tools/ground.ts'
import { groundOf, rulesNow } from '../tools/grounds.ts'
export { NAMES } from '../tools/match.ts'

export const rules = rulesNow()
const known = new Map<string, Ground>()
/** A map as somebody knows it who has played there a hundred times. */
export function ground(id: string) { let g = known.get(id); if (!g) known.set(id, (g = groundOf(rules, id))); return g }
/** Test players throw dice. Here they throw the same ones every time (SEED=n for others), and what they learned about the ground in one test is not known in the next. */
export function dice() {
  let at = 1; Math.random = () => (at = (at * 48271) % 2147483647) / 2147483647
  beforeEach(() => { at = Number(process.env.SEED ?? 7) * 7919; for (const g of known.values()) g.forget() })
}
/** Over the wire and back, as in a real match. */
export const wire = (c: Command) => readCommands(packCommands([c]))!
