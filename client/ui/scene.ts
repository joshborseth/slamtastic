/** What the loading screen says about where a match is played. */
import { hourName, mapOf } from '../../shared/modes.ts'

const HOURS: Record<string, string> = { Evening: 'Late sun', Dusk: 'Sundown', Noon: 'Midday', Dawn: 'First light', Storm: 'Storm coming in', Night: 'Night', Mist: 'Morning fog' }
/** Where a map is and at what hour, in a few words. */
export const scene = (id: string) => { const map = mapOf(id); return `${(map.of ? mapOf(map.of) : map).place}. ${HOURS[hourName(id)]}.` }
