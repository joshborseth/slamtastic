import type { GameMap } from '../map.ts'
import { crosswind } from './crosswind.ts'
import { drydock } from './drydock.ts'
import { drydockStorm } from './drydock.storm.ts'
import { foundry } from './foundry.ts'
import { foundryNight } from './foundry.night.ts'
import { front } from './front.ts'
import { halden } from './halden.ts'
import { haldenStorm } from './halden.storm.ts'
import { lowtown } from './lowtown.ts'
import { lowtownDawn } from './lowtown.dawn.ts'
import { medina } from './medina.ts'
import { medinaNoon } from './medina.noon.ts'
import { range } from './range.ts'
import { stormbreak } from './stormbreak.ts'
import { stormbreakNight } from './stormbreak.night.ts'
export const MAPS = { crosswind, drydock, foundry, drydock_storm: drydockStorm, foundry_night: foundryNight, halden, halden_storm: haldenStorm, medina, medina_noon: medinaNoon, range, stormbreak, stormbreak_night: stormbreakNight, lowtown, lowtown_dawn: lowtownDawn }
/** Everything the page can show: the maps, and the place behind the menus. */
export const PLACES = { ...MAPS, front }
export type MapId = keyof typeof MAPS
/** A map with everything in it, by its name. */
export const wholeMap = (id: string): GameMap => MAPS[id as MapId]
