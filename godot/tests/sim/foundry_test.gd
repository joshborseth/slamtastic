class_name SlamFoundryTest
extends SlamTest
## Whole matches on Foundry, from the first countdown to the last point, with eight seats that walk and shoot by their own commands (foundry_play.gd).
## On the way nobody may come back in a wall, get into one, or fall through the floor.
## One match for each file, so they can be run side by side.

const K := preload("res://sim/k.gd")

func over_by(g: SlamFoundryPlay, winner: int, most: int) -> void:
	eq(g.m.phase, 3, "over within %d steps, at %d to %d" % [most, g.m.score_a, g.m.score_b])
	eq(g.m.winner, winner, "the winner")
	eq(g.count(K.E_OVER), 1, "told once")
	eq(g.wrong.slice(0, 5), [] as Array[String], "%d things went wrong" % g.wrong.size())
	print("      %d to %d, %d came back, %d fell, %s" % [g.m.score_a, g.m.score_b, g.spawns, g.count(K.E_KILL), g.times()])
