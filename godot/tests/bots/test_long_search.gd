extends BotTest
## In about one round out of four somebody gets to plant, much as with the bots of the browser game, and about one plant in four is defused: 167 rounds of bots of all
## strengths had 41 plants and 11 defusals. So it takes a few matches until everything has happened. That a bomb goes off is rare among them: test_bot_bomb.gd sees to that.

func test_search_and_destroy() -> void:
	if not long():
		return
	var plants := 0
	var ends := 0
	var defused := 0
	for nth in 6:
		var b := play(K.M_FUSE, 6, 90.0, 61 + nth, 200000, [nth % 4, nth % 4], nth & 1 == 1)
		over(b)
		lively(b)
		plants += b.count(K.E_PLANT)
		defused += b.count(K.E_DEFUSE)
		ends += b.count(K.E_BOOM)
	print("      %d plants, %d defusals, %d booms" % [plants, defused, ends])
	ok(plants >= 4, "%d plants" % plants)
	ok(defused >= 1, "no defusal")
