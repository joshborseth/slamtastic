/** Benny in a match: his voice is fetched when he comes, and he has a word to say about everything. The words are ours, he only miaows. */
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Sound } from '../audio.ts'

type Mood = 'here' | 'big' | 'shot' | 'wash' | 'look' | 'claws' | 'kill' | 'many' | 'down' | 'empty'
const LINES: Record<Mood, readonly string[]> = {
  here: ['Yes, yes. I was asleep.', 'You may pet me. Briefly.', 'Do try to keep up.', 'Left hand. Behind the ears.'],
  big: ['MRRROOOWW!', 'I have been saving that one.', 'That was the vase. All of it.', 'And stay down.'],
  shot: ['Pew.', 'I barely tried.', 'That one was on purpose.', 'Hold still, small thing.'],
  wash: ['One moment. My paw.', 'I will not be rushed.', 'A gentleman is never dirty.'],
  look: ['Yes. I am magnificent.', 'You are staring again.', 'Is it dinner?', 'Slow blink. That means I tolerate you.'],
  claws: ['Hssss!', 'No touching!', 'Personal space!'],
  kill: ['I knocked it off the shelf.', 'Mine.', 'Another gift for you.', 'I left it on the doormat.'],
  many: ['Who is a good boy? I am.', 'They should have brought a dog.', 'Nine lives. They had one.'],
  down: ['Unacceptable service.', 'I am telling everyone about this.', 'Eight left.'],
  empty: ['I need a moment. And a snack.', 'No breath, no lasers.'],
}
/** How many seconds he is quiet after a word, how pressing each thing is, and how often he bothers. */
const QUIET = 5.5, RANK: Record<Mood, number> = { here: 3, big: 2, shot: 0, wash: 1, look: 3, claws: 1, kill: 2, many: 3, down: 4, empty: 1 }, OFTEN: Partial<Record<Mood, number>> = { shot: 0.12, wash: 0.5, kill: 0.6, big: 0.7, claws: 0.6 }
const VOICE: Partial<Record<Mood, Parameters<Sound['play']>[0]>> = { look: 'cat_meow', kill: 'cat_mrrp', many: 'cat_meow', here: 'cat_mrrp', down: 'cat_meow' }

export class Company {
  private held = false; private was = -1; private said = -99; private rank = 0; private last = new Map<Mood, number>(); private fell = -99; private inRow = 0; private fetched = false
  constructor(private g: Game) {}
  /** He is in our hands. */
  get here() { const { self, over } = this.g; return self.gun === L.BENNY && self.alive && !over }
  frame() {
    const { g } = this, { self } = g
    if (!this.fetched && (self.gun === L.BENNY || g.people.rest.some(o => o.seen?.gun === L.BENNY))) { this.fetched = true; void g.sound.cat() }
    const here = this.here; if (here && !this.held) this.says('here'); this.held = here; if (!here) return
    const reload = self.f[L.Player.reload_t]; if (reload > 0 && this.was <= 0) this.says(self.ammo ? 'wash' : 'empty'); this.was = reload
  }
  /** He has let go. */
  fired(big: boolean) { this.says(big ? 'big' : 'shot') }
  /** Somebody looks at him. */
  admired() { this.says('look') }
  clawed() { this.says('claws') }
  /** Somebody is down by our hand, or we are. */
  heard(e: Happening) {
    const { g } = this; if (e.kind !== L.E_KILL || (e.a !== g.me && e.b !== g.me)) return
    if (e.b === g.me) { if (g.self.gun === L.BENNY) this.says('down'); return }
    if (!this.here || g.side(e.b) === g.team) return
    this.inRow = g.time - this.fell < 5 ? this.inRow + 1 : 1; this.fell = g.time; this.says(this.inRow > 1 ? 'many' : 'kill')
  }
  private says(mood: Mood) {
    const { g } = this, now = g.time, quiet = now - this.said; if (Math.random() > (OFTEN[mood] ?? 1) || (quiet < QUIET && RANK[mood] <= this.rank) || quiet < 0.8) return
    const all = LINES[mood], i = ((this.last.get(mood) ?? Math.floor(Math.random() * all.length)) + 1) % all.length; this.last.set(mood, i); this.said = now; this.rank = RANK[mood]
    g.hud.heard.cat(all[i]); const voice = VOICE[mood]; if (voice) g.sound.play(voice)
  }
}
