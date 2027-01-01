extends SlamFoundryTest
## Team 1 shoots, team 0 comes at them.

func test_team_deathmatch_to_fifty() -> void:
	var g := SlamFoundryPlay.new(K.M_TEAM, 50, 10.0)
	var mid := g.at_spot(K.S_HILL, 4)
	g.side(0, mid, false)
	g.side(1, mid, true)
	var n := 0
	while g.m.phase != 3 and n < 40000:
		g.step()
		n += 1
	over_by(g, 1, n)
	eq(g.m.score_b, 50, "to the point")
	eq(g.count(K.E_KILL), g.m.score_a + g.m.score_b, "one for each who went down")
