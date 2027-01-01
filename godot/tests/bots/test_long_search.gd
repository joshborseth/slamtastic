extends BotTest
## In about one round out of three somebody gets to plant, as with the bots of the browser game: so it takes a few matches until everything has happened.

func test_search_and_destroy() -> void:
	if not long():
		return
	var plants := 0
	var ends := 0
	var defused := 0
	for seed in 4:
		var b := play(K.M_FUSE, 6, 90.0, 41 + seed)
		over(b)
		lively(b)
		plants += b.count(K.E_PLANT)
		defused += b.count(K.E_DEFUSE)
		ends += b.count(K.E_BOOM)
	print("      %d plants, %d defusals, %d booms" % [plants, defused, ends])
	ok(plants >= 4, "%d plants" % plants)
	ok(defused >= 1, "no defusal")
