/** What every page has to know of a place before the place itself is there: the maps are large and come later. test/maps.test.ts holds these lines against the maps. */
export type Card = { id: string; name: string; place: string; sky: string; of?: string; /** Where each side begins, Vanguard's end first, as the map calls it. */ ends?: readonly [string, string] }
const card = (id: string, name: string, place: string, sky: string, of?: string, ends?: Card['ends']): Card => ({ id, name, place, sky, ...(of && { of }), ...(ends && { ends }) })
export const CARDS: Record<string, Card> = Object.fromEntries([
  card('stormbreak', 'Stormbreak', 'Corsair Reef', 'noon', undefined, ['Camp', 'Village']), card('stormbreak_night', 'Stormbreak', 'Corsair Reef, storm at dusk', 'storm', 'stormbreak'),
  card('drydock', 'Drydock', 'Harrow Bay', 'dusk', undefined, ['West gate', 'East gate']), card('drydock_storm', 'Drydock', 'Harrow Bay, storm front', 'storm', 'drydock'),
  card('foundry', 'Foundry', 'Calder Valley', 'noon', undefined, ['West gate', 'East gate']), card('foundry_night', 'Foundry', 'Calder Valley, night shift', 'night', 'foundry'),
  card('halden', 'Halden', 'Corvin Pass', 'dawn', undefined, ['Log yard', 'Bus stop']), card('halden_storm', 'Halden', 'Corvin Pass, snowstorm at dusk', 'storm', 'halden'),
  card('lowtown', 'Lowtown', 'Marrow Street', 'night', undefined, ['Station', 'Tram stop']), card('lowtown_dawn', 'Lowtown', 'Marrow Street, first train', 'gold', 'lowtown'),
  card('medina', 'Medina', 'Port Sahar', 'gold', undefined, ['West camp', 'East camp']), card('medina_noon', 'Medina', 'Port Sahar, high sun', 'noon', 'medina'),
  card('crosswind', 'Crosswind', 'Alder Airfield', 'noon', undefined, ['West gate', 'East gate']),
  card('range', 'Range', 'Fort Alder', 'noon'),
].map(c => [c.id, c]))
