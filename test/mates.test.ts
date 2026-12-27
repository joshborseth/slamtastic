/** What the others of a party hear of who comes and goes. */
import { afterAll, expect, test } from 'bun:test'
import type { LobbyState } from '../shared/net.ts'
import { Mates } from '../client/ui/mates.ts'

const every = globalThis.setInterval; globalThis.setInterval = (() => 0) as never; afterAll(() => { globalThis.setInterval = every })
const lobby = (people: Record<string, number>, host = true, code = 'ABCDE') => ({ code, room: false, host, people: Object.entries(people).map(([name, id]) => ({ id, name })) }) as unknown as LobbyState
const hears = (was: LobbyState | null, now: LobbyState, at = 'home') => { const said: string[] = []; new Mates({ at, toast: (t: string) => said.push(t) } as never).moved(was, now); return said }

test('who leaves the party is said, and who leads it now', () => {
  expect(hears(null, lobby({ A: 1 }))).toEqual([]); expect(hears(lobby({ A: 1, B: 2, C: 3 }), lobby({ A: 1, C: 3 }))).toEqual(['B left your party.'])
  expect(hears(lobby({ A: 1, B: 2 }, false), lobby({ A: 1 }))).toEqual(['B left your party. You lead it now.']); expect(hears(lobby({ A: 1 }), lobby({ A: 1, B: 2 }))).toEqual([]); expect(hears(lobby({ A: 1 }), lobby({ A: 1, B: 2 }), 'locker')).toEqual(['B joined your party.'])
  expect(hears(lobby({ A: 1, B: 2 }), lobby({ A: 1, C: 3 }, true, 'FGHJK'))).toEqual([])
  // Sent away by the host: there is a new code then.
  expect(hears(lobby({ A: 1, B: 2, C: 3 }, false), lobby({ A: 1, C: 3 }, false, 'FGHJK'))).toEqual(['B left your party.']); expect(hears(lobby({ A: 1, B: 2 }), lobby({ A: 1 }, true, 'FGHJK'))).toEqual([])
})
test('nobody has left when the server was started again and counts its people anew, or when somebody has another name', () => {
  for (const at of ['home', 'locker']) { expect(hears(lobby({ A: 14, B: 21, C: 30 }), lobby({ A: 2, B: 1, C: 3 }), at)).toEqual([]); expect(hears(lobby({ A: 1, B: 2 }), lobby({ A: 1, Bee: 2 }), at)).toEqual([]) }
})
