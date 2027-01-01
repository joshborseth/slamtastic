extends SlamFoundryTest
## One round won by both zones, and one because the others have no lives left. To two and not to three: the third would be the first again.

func test_control_to_two() -> void:
	var g := SlamFoundryPlay.new(K.M_CTRL, 2, 60.0)
	var n := 0
	var seen := -1
	while g.m.phase != 3 and n < 60000:
		if g.m.round != seen and g.m.phase == 1:
			seen = g.m.round
			# Thirty lives take longer to lose than anybody wants to wait for here.
			if seen == 1:
				g.m.lives_b = 6
		if n % 15 == 0:
			var zone := 0 if g.m.cap_a < 1.0 else 1
			var to := g.at_spot(K.S_CONTROL, zone)
			var far := g.at_spot(K.S_SPAWN, 10 if g.m.attack == 0 else 0)
			match g.m.round:
				0:
					g.side(0, to, false)
					g.side(1, far, false)
				1:
					g.side(0, to, true)
					g.side(1, to, false)
		g.step()
		n += 1
	over_by(g, 0, n)
	print("      rounds as side:why %s" % str(g.ended))
	# 5 is both zones, 1 is nobody left.
	eq(g.ended, ["0:5", "0:1"] as Array[String], "how the rounds ended")
	eq(g.count(K.E_CAP), 6, "two zones of three parts")
