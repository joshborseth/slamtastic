/** The mix: how loud everything is, how far it carries and what gives way to what. Change numbers here, nothing needs to be built again. */
/** Guns by id, as their sounds are called. */
export const GUN_SOUND = ['ripsaw', 'hornet', 'verdict', 'anvil', 'sidekick', 'breaker', 'mauler', 'kestrel', 'stiletto', 'benny']
export type Level = {
  /** LUFS over its loudest tenth of a second, in our own hands or `near` metres away. */
  loud: number
  /** Metres within which it is at its loudest, beyond which nobody hears it, and how fast it falls between: 1 is 6 dB each time the distance doubles. */
  near: number; far: number; fall: number
  /** 5 never gives way, 0 gives way first. No more than `most` of it at once. */
  rank: number; most: number
  /** How much its pitch wanders from one time to the next. */
  vary: number
  /** What the room gets of it, in dB. */
  wet: number
  /** Told to the player, not heard in the world: nothing muffles it. */
  told: boolean
  /** How much a solid wall takes away, in dB, and how bright it is before there is any distance, 1 being as recorded. */
  wall: number; bright: number
  /** Fights are won by hearing it: what does not matter steps back while it sounds. */
  cue: boolean
  /** One of the things that step back. */
  back: boolean
  /** It comes from the ground somebody stands on, so it tells which floor they are on. */
  feet: boolean
  /** It only makes a place a place. */
  scenery: boolean
  /** What is different when an enemy, a friend or oneself does it. */
  foe?: Partial<Level>; ours?: Partial<Level>; mine?: Partial<Level>
}
export type Side = 'foe' | 'ours' | 'mine'
const base: Level = { loud: -24, near: 3, far: 40, fall: 1, rank: 2, most: 6, vary: 0.03, wet: -15, told: false, wall: 9, bright: 1, cue: false, back: false, feet: false, scenery: false }
/** Enemies are heard louder, further and through walls, for one can act on that. Friends are only there. */
const SIDES: Record<Side, (l: Level) => Partial<Level>> = {
  foe: l => ({ loud: l.loud + 3, near: l.near * 1.5, far: l.far * 1.2, fall: l.fall * 0.8, rank: 4, wall: 5, cue: true, ...l.foe }),
  ours: l => ({ loud: l.loud - 11, far: l.far * 0.5, fall: l.fall * 1.1, rank: Math.min(2, l.rank), bright: 0.4, back: true, ...l.ours }),
  mine: l => ({ ...l.mine }),
}
/** Our own feet and kit: felt more than heard. */
const mine = (loud: number): Partial<Level> => ({ mine: { loud, back: true } })
/** Feet, for an enemy: how loud, how near one hears all of it, and where it ends. */
const gait = (loud: number, near: number, far: number): Partial<Level> => ({ loud, near, far, fall: 1, rank: 3, most: 10, vary: 0.05, wet: -18, feet: true, foe: { loud, near, far, fall: 0.85 }, ...mine(-34) })
const told = (loud: number, rank = 4, vary = 0): Partial<Level> => ({ loud, rank, vary, wet: -99, told: true, most: 2 })
const hand = (loud: number, rank = 2): Partial<Level> => ({ loud, rank, near: 1.2, far: 16, wet: -19, most: 4, foe: { near: 3, far: 28 } })
const body = (loud: number, far = 30): Partial<Level> => ({ loud, near: 2.5, far, wet: -17, most: 5 })
const hitting = (loud: number, far = 34): Partial<Level> => ({ loud, near: 2.5, far, rank: 1, most: 6, vary: 0.07, wet: -14, back: true })
const stray = (loud: number, near: number, far: number): Partial<Level> => ({ loud, near, far, fall: 0.9, rank: 1, most: 2, vary: 0.06, wet: -10, scenery: true })
const hum = (loud: number, near: number, far: number, wet = -20): Partial<Level> => ({ loud, near, far, rank: 1, wet, scenery: true })

const LEVELS: Record<string, Partial<Level>> = {
  // Guns: `shot` asks for these by name and size.
  gun: { loud: -11.5, rank: 5, most: 4, vary: 0.012, wet: -99 },
  gun_near: { loud: -11, near: 4, far: 150, fall: 0.95, rank: 4, most: 10, vary: 0.015, wet: -18 }, gun_far: { loud: -13, near: 6, far: 260, fall: 0.85, rank: 3, most: 8, vary: 0.03, wet: -18 },
  // A friend's gun is dull and further back: one knows that somebody helps, and need not turn round.
  mate_near: { loud: -17, near: 4, far: 110, fall: 1, rank: 3, most: 8, vary: 0.015, wet: -17, bright: 0.13, back: true }, mate_far: { loud: -19, near: 6, far: 200, fall: 0.9, rank: 2, most: 6, vary: 0.03, wet: -17, bright: 0.18, back: true },
  // The same guns with a suppressor.
  hush: { loud: -16, rank: 5, most: 4, vary: 0.012, wet: -17 }, hush_near: { loud: -18, near: 3.5, far: 48, rank: 4, most: 6, vary: 0.015, wet: -17 }, hush_mate: { loud: -24, near: 3.5, far: 34, rank: 2, most: 4, vary: 0.015, wet: -17, bright: 0.13, back: true },
  // Benny. What he has to say carries as far as he wants it to.
  cat_purr: { ...hand(-25, 3), near: 1.5, far: 9 }, cat_mrrp: { ...hand(-20, 3), near: 2.5, far: 30 }, cat_meow: { ...hand(-17, 3), near: 3, far: 45 }, cat_hiss: { ...hand(-17, 4), near: 3, far: 30 }, cat_charge: { ...hand(-24, 4), near: 3, far: 40, vary: 0 },
  cat_zap: { loud: -11, near: 5, far: 130, fall: 0.95, rank: 4, most: 4, vary: 0.06, wet: -13 }, cat_roar: { loud: -7, near: 10, far: 260, fall: 0.75, rank: 5, most: 2, vary: 0.03, wet: -11 },
  // What the place gives back: under our own shots, and under everybody else's.
  tail: { loud: -19, rank: 3, most: 3, vary: 0.02, wet: -99, back: true }, tail_far: { loud: -29, near: 10, far: 240, fall: 0.6, rank: 1, most: 3, vary: 0.02, wet: -99, back: true },
  // Feet: how somebody moves decides how loud they are and how far one hears them. Enemies first of all, friends half as far and dull, our own hardly.
  soft: gait(-28, 2.5, 13), walk: gait(-21, 4, 27), run: gait(-17.5, 5, 37), flat: gait(-15.5, 6, 45),
  // Dead Silence: only somebody who listens, a few steps away.
  silent: { ...gait(-35, 2, 9), foe: { loud: -35, near: 2, far: 9, fall: 1.2 } },
  land: { ...gait(-16.5, 5, 38), vary: 0.04, wet: -16, ...mine(-26) }, slide: { ...gait(-18.5, 5, 36), most: 3, ...mine(-29) }, cancel: { ...gait(-20, 4.5, 30), most: 3, vary: 0.04, ...mine(-27) }, jump: { ...gait(-24, 3.5, 24), ...mine(-32) }, mantle: { ...gait(-21, 4, 28), most: 3, ...mine(-29) },
  wade: { ...body(-23, 26), feet: true }, splash: { ...body(-15, 60), near: 4 }, breath: { ...hand(-33, 1), back: true },
  bodyfall: { ...body(-21, 34), vary: 0.05 },
  // Hands.
  magout: hand(-26), magin: hand(-23), maghit: hand(-25), boltback: hand(-23), boltfwd: hand(-21), boltup: hand(-25), boltpull: hand(-23), boltpush: hand(-23), boltdown: hand(-22), pumpback: hand(-21, 3), pumpfwd: hand(-19, 3), shell: hand(-24),
  coveropen: hand(-23), covershut: hand(-20), belt: hand(-25), boxout: hand(-25), boxin: hand(-22), dry: hand(-24, 3), swap: hand(-28), raise: hand(-28), holster: hand(-31), aim: hand(-35, 1), aimoff: hand(-37, 1), inspect: hand(-29),
  knifeout: hand(-26), knifeswing: { ...hand(-22, 3), far: 20 }, knifehit: { ...hand(-16, 4), near: 2, far: 26 }, knifespin: hand(-30), pin: { ...hand(-22, 3), far: 24 }, throw: hand(-25), spoon: hand(-27), fuse: { loud: -27, near: 3, far: 22, vary: 0, foe: { loud: -20, near: 4, far: 26 } }, clink: { loud: -21, near: 3, far: 32, rank: 4, vary: 0.05, foe: { loud: -15, near: 5, far: 45, fall: 0.7 } },
  // What is thrown: each kind can be told by ear from where it touches down to where it goes off. The hiss of a can never covers steps, it steps back for them.
  can: { loud: -22, near: 3, far: 34, rank: 3, vary: 0.05, wet: -15, foe: { loud: -18 } }, stick: { loud: -21, near: 3, far: 26, rank: 4, wet: -16, foe: { loud: -17 } }, arm: { loud: -23, near: 3.5, far: 34, rank: 4, vary: 0, foe: { loud: -18.5 } },
  stunpop: { loud: -9, near: 5, far: 80, rank: 4, most: 3, vary: 0.04, wet: -13 }, stunfar: { loud: -17, near: 14, far: 170, fall: 0.85, rank: 3, most: 2, vary: 0.04, wet: -14 }, smokepop: { loud: -16, near: 4, far: 60, rank: 3, wet: -14 }, gas: { loud: -31, near: 3, far: 26, rank: 1, wet: -22, back: true },
  stim: { ...hand(-24, 3), foe: { loud: -22, near: 2.5, far: 18 } },
  brass: { loud: -35, near: 1.4, far: 12, rank: 0, most: 4, vary: 0.08, wet: -20, back: true }, mag: { loud: -25, near: 1.6, far: 20, rank: 1, most: 3, vary: 0.07, wet: -17, back: true }, hull: { loud: -31, near: 1.4, far: 13, rank: 0, most: 3, vary: 0.08, wet: -20, back: true },
  // What we hit and what hits us.
  hit: told(-20, 4, 0.03), friend: told(-20.5), head: told(-18.5, 5, 0.015), kill: told(-15, 5), headkill: told(-14, 5), hurt: { ...told(-19, 5, 0.05), told: false }, down: told(-14, 5), heart: told(-24, 4), ears: told(-34, 3), ringing: told(-30, 5),
  // Soldiers' own voices. Nobody screams over a fight; one hears that somebody was hurt, and where.
  cry_hurt: { loud: -21, near: 3, far: 34, most: 2, wet: -15 }, cry_die: { loud: -18, near: 3.5, far: 48, rank: 3, most: 3, wet: -13 }, cry_effort: { loud: -27, near: 2, far: 18, rank: 1, most: 2, wet: -18 },
  cry_cheer: { loud: -17, near: 5, far: 60, rank: 3, wet: -11 }, cry_laugh: { loud: -18, near: 5, far: 40, rank: 3, wet: -12 }, clap: { loud: -23, near: 5, far: 40, rank: 3, most: 4, vary: 0.05, wet: -11 },
  // The same in the locker, where nobody stands anywhere.
  cheer: hand(-23), laugh: hand(-23), effort: hand(-25),
  v: { loud: -14.5, rank: 5, vary: 0, wet: -99, told: true }, mate: told(-18.5),
  flesh: { ...hitting(-20, 30), rank: 2 }, gore: { ...hitting(-18, 34), rank: 3, most: 3 }, crack: { loud: -15, near: 2, far: 20, rank: 4, most: 4, vary: 0.06, wet: -13 }, whiz: { loud: -21, near: 2, far: 24, rank: 3, most: 4, vary: 0.08, wet: -15 },
  stone: hitting(-22), plank: hitting(-22), steel: hitting(-21), dirt: hitting(-25), pool: hitting(-24), glass: hitting(-21), rico: { ...hitting(-23), most: 2 },
  blast: { loud: -4, near: 6, far: 130, fall: 0.95, rank: 5, most: 4, vary: 0.05, wet: -12 }, blastfar: { loud: -12, near: 14, far: 300, fall: 0.8, rank: 4, most: 3, vary: 0.05, wet: -14 }, boom: { loud: -3.5, near: 14, far: 500, fall: 0.6, rank: 5, most: 2, wet: -14 },
  // The match.
  count: told(-22), tick: told(-24), go: told(-16), zone: told(-21), enemypoint: told(-20), contest: told(-21), objective: told(-19), grab: told(-23), plant: told(-19), defuse: told(-19), score: told(-15.5), found: told(-16),
  key: { loud: -25, near: 2.5, far: 26, rank: 4, vary: 0 }, beep: { loud: -19, near: 4, far: 60, rank: 4, vary: 0 }, toss: { loud: -20, near: 3, far: 42, rank: 3 }, goal: { loud: -15, near: 6, far: 120, rank: 4 }, spawn: told(-24, 3), medal1: told(-18.5), medal2: told(-17), medal3: told(-15.5), streak: told(-17), hint: told(-28, 3), mark: told(-28, 3, 0.02), danger: told(-24, 4, 0.01),
  replay: told(-22), slow: told(-18), final: told(-13, 5), stage: told(-14, 5), plates: { loud: -19, near: 4, far: 80, rank: 3, vary: 0.04 }, drill: told(-19), drillend: told(-19),
  // Places. Beds and hums are measured over their whole length, everything else over its loudest moment.
  surf: { loud: -37 }, seawind: { loud: -41 }, harbour: { loud: -40 }, works: { loud: -40 }, meadow: { loud: -41 }, rain: { loud: -35 }, roof: { loud: -36 },
  lap: hum(-34, 6, 28), palms: hum(-34, 6, 26, -24), genset: hum(-32, 3, 28, -18), furnace: hum(-34, 5, 34, -18), sizzle: hum(-32, 2.5, 24, -15), hiss: hum(-36, 2, 18), fan: hum(-35, 4, 26), lamp: { loud: -43, near: 1.4, far: 7, rank: 0, wet: -24 },
  alpwind: { loud: -39 }, draught: { loud: -42 }, street: { loud: -41 }, howl: stray(-29, 16, 70), wire: stray(-29, 12, 50), slip: stray(-26, 12, 60), train: stray(-20, 14, 120),
  gull: stray(-25, 26, 190), breaker_wave: stray(-24, 16, 80), creak: stray(-27, 6, 34), groan: stray(-26, 8, 44), mast: stray(-28, 16, 70), flap: stray(-27, 6, 34), bell: stray(-26, 24, 160), drip: { ...stray(-33, 2.5, 16), most: 4 }, gust: stray(-29, 14, 60),
  clang: stray(-25, 24, 140), chain: stray(-28, 14, 70), steam: stray(-27, 10, 60), weld: stray(-27, 7, 40), grind: stray(-28, 8, 50), winch: stray(-28, 20, 110), horn: stray(-28, 110, 500), press: stray(-25, 22, 100), spit: stray(-31, 4, 24), bird: stray(-30, 16, 100),
  thunder_near: { loud: -14, near: 100, far: 4000, rank: 4, most: 2, vary: 0.06, wet: -20 }, thunder_far: { loud: -21, near: 100, far: 4000, rank: 3, most: 2, vary: 0.08, wet: -20 },
  // Music, as loud as this with its slider all the way up; it stands at 45 percent to begin with, 7 dB below. `war` is all four layers together.
  theme: { loud: -14 }, war: { loud: -15 }, win: { loud: -7 }, lose: { loud: -9 }, heroes: { loud: -8 }, fallen: { loud: -12 }, last_kill: { loud: -13 }, round_won: { loud: -9 }, round_lost: { loud: -10 },
  // The menu.
  hover: told(-38, 2), select: told(-28), back: told(-29), toggle: told(-29), nope: told(-29), open: told(-28),
}
/** How much further Awareness hears. */
export const KEEN = 1.35
/** The competitive mix, which the settings switch on and off: enemy feet come forward. Scenery, one's own shells, what friends do and what bullets do to walls go back. `BEDS` is for what sounds all round. */
export const mix = { competitive: true }
export const BEDS = -10
const forward = (l: Level, side?: Side) => (l.feet && side === 'foe' ? 2.5 : l.scenery ? -11 : side === 'ours' ? -3 : l.told || l.rank > 2 ? 0 : l.back && side !== 'mine' ? -3 : 0)
const known = new Map<string, Level>()
/** `step_wood` is a `step` unless it has its own line. */
export function level(name: string, side?: Side): Level {
  const key = `${name} ${side ?? ''} ${mix.competitive}`; let l = known.get(key)
  if (!l) { l = { ...base, ...(LEVELS[name] ?? LEVELS[name.slice(0, name.indexOf('_'))]) }; if (side) l = { ...l, ...SIDES[side](l) }; if (mix.competitive) l = { ...l, loud: l.loud + forward(l, side) }; known.set(key, l) }
  return l
}
export const times = (dB: number) => 10 ** (dB / 20)
/** How much is left of a sound at a distance, in dB. */
export function lost(l: Level, d: number) {
  const edge = Math.max(0, Math.min(1, (l.far - d) / (l.far * 0.35)))
  return edge === 0 ? -200 : -20 * l.fall * Math.log10(Math.max(1, d / l.near)) + 20 * Math.log10(edge)
}
