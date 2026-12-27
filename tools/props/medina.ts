/** Prints the plan of Medina for tools/props/medina.py: what to build, and the ground it stands on. */
import { walls } from '../../shared/maps/medina.walls.ts'

const { art, ground } = walls()
console.log(JSON.stringify({ art, ground: { ...ground!, h: Array.from(ground!.h), mix: undefined } }))
