/** What every page has to know of a place before the place itself is there: the maps are large and come later. test/maps.test.ts holds these lines against the maps. */
export type Card = { id: string; name: string; place: string; sky: string; of?: string }
const card = (id: string, name: string, place: string, sky: string, of?: string): Card => ({ id, name, place, sky, ...(of && { of }) })
export const CARDS: Record<string, Card> = Object.fromEntries([
  card('stormbreak', 'Stormbreak', 'Corsair Reef', 'noon'), card('stormbreak_night', 'Stormbreak', 'Corsair Reef, storm at dusk', 'storm', 'stormbreak'),
  card('drydock', 'Drydock', 'Harrow Bay', 'dusk'), card('drydock_storm', 'Drydock', 'Harrow Bay, storm front', 'storm', 'drydock'),
  card('foundry', 'Foundry', 'Calder Valley', 'noon'), card('foundry_night', 'Foundry', 'Calder Valley, night shift', 'night', 'foundry'),
  card('range', 'Range', 'Fort Alder', 'noon'),
].map(c => [c.id, c]))
