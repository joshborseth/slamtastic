/** Prints the plan of Stormbreak for tools/props/stormbreak.py: what to build, and the ground it stands on. */
import { art, stormbreak } from '../../shared/maps/stormbreak.ts'

const g = stormbreak.ground!
console.log(JSON.stringify({ art, ground: { ...g, h: Array.from(g.h), mix: undefined } }))
