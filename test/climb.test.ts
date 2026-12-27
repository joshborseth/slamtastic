/** Half of the maps; the other half is in climb2.test.ts, so that both run side by side. */
import { PLAY_MAPS } from '../shared/modes.ts'
import { climbs } from './climb.ts'

PLAY_MAPS.filter((_, i) => i % 2 === 0).forEach(climbs)
