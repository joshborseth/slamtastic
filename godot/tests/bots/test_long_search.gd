extends BotTest
## In about one round out of four somebody gets to plant, as with the bots of the browser game: and about one plant in three is defused, and it takes a few matches
## until everything has happened (18 matches of bots of all strengths: 164 rounds, 41 plants, 13 defusals). That a bomb goes off is rare among them: test_bot_bomb.gd sees to that.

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
