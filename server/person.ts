/** Who is here, and what they are in the middle of. */
import { armed, inHand, type Load } from '../shared/classes.ts'
import { plain, type Look } from '../shared/look.ts'
import type { Input, Queue, ToClient } from '../shared/net.ts'
import type { Arena } from './arena.ts'
import { Behind } from './behind.ts'
import type { Draft } from './draft.ts'
import type { Lobby } from './lobby.ts'
import type { Account } from './store.ts'

export type Wire = { send(data: string | Uint8Array): void; full(): boolean; close(): void }
/** `party` is everybody who came into the queue together, and `rating` what they are good for together. */
export type Waiting = { queue: Queue; input: Input; since: number; rating: number; party: Person[] }
let made = 0
/** What a page shows to get its place back. Nobody can guess it. */
export const newKey = () => Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')

/** Somebody who is here, whether or not their connection is up right now. All times are the hall's. */
export class Person {
  readonly id = ++made
  key = newKey()
  name = 'Recruit'; look: Look = plain(); load: Load = armed(0); pad = false
  account: Account | null = null
  /** Nobody at all: the server plays them (bots/), in a private match and nowhere else. They are in its lobby and in its seats like everybody, but not among the people of the hall. */
  bot = false
  /** `seat` is -1 for those who watch. */
  arena: Arena | null = null; seat = -1; lobby: Lobby | null = null; wait: Waiting | null = null; draft: Draft | null = null
  /** When the connection dropped, or 0. */
  gone = 0
  /** When they walked out of a ranked match that still keeps their seat, or 0. */
  out = 0
  /** When they last did something in a match, and which mode they had in ranked last. */
  moved = 0; mode = -1
  /** When they were told of the match they are in, and whether they have it on the screen: then their moves begin to come. */
  told = 0; there = false
  /** How long their line takes there and back, in ms, or 0. */
  trip = 0
  /** While they see a match later than it is played. */
  behind: Behind | null = null
  /** When they said something to their party, lately. */
  talked: number[] = []
  constructor(public line: Wire | null) {}
  /** The gun one sees them with before a match. */
  get gun() { return inHand(this.load).gun }
  get kit() { return inHand(this.load).kit }
  /** In a match, and not just keeping a seat in it. */
  get playing() { return !!this.arena && !this.out }
  tell(m: ToClient) {
    // Whoever goes somewhere else has nothing to wait for.
    if (m.t === 'home' || m.t === 'queue' || m.t === 'draft') this.behind = null
    if (this.behind && Behind.holds(m)) this.behind.add(m.t, JSON.stringify(m)); else this.line?.send(JSON.stringify(m))
  }
}
