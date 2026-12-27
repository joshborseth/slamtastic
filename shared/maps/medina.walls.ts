/** What is built in Medina, before anybody carries anything into it. tools/props/medina.ts reads it alone, so the houses can be made before their files exist. */
import { Kit } from './stormbreak.kit.ts'
import { land } from './medina.land.ts'
import { cover } from './medina.places.ts'
import { south } from './medina.south.ts'
import { town } from './medina.town.ts'

export function walls() { const b = new Kit(); b.ground = land(); town(b); south(b); cover(b); return b }
