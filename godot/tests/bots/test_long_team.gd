extends BotTest

func test_team_deathmatch() -> void:
	if not long():
		return
	var b := play(K.M_TEAM, 75, 600.0, 24)
	over(b)
	lively(b)

## Four Veterans against four Recruits, and then the other way round.
func test_who_is_better_wins() -> void:
	if not long():
		return
	for seed in 4:
		var b := play(K.M_TEAM, 50, 600.0, 51 + seed, 200000, [3, 0], seed & 1 == 1)
		var best := seed & 1
		ok(b.kills[best] > b.kills[1 - best] * 1.8, "Veterans %d, Recruits %d" % [b.kills[best], b.kills[1 - best]])
