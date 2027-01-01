extends SlamFoundryTest
## Team 0 stands on each hill and shoots whoever comes. Team 1 runs at it without firing.

func test_hardpoint_to_250() -> void:
	var g := SlamFoundryPlay.new(K.M_ZONE, 250, 5.0)
	var n := 0
	while g.m.phase != 3 and n < 40000:
		if n % 30 == 0:
			var hill := g.at_spot(K.S_HILL, g.m.zone)
			g.side(0, hill, true, false, true)
			g.side(1, hill, false)
		g.step()
		n += 1
	over_by(g, 0, n)
	eq(g.m.score_a, 250, "to the point")
	ok(g.count(K.E_ZONE) >= 4 and g.count(K.E_KILL) > 20, "%d hills, %d down" % [g.count(K.E_ZONE) + 1, g.count(K.E_KILL)])
