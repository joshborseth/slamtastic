extends SlamFoundryTest
## A round for everything that can end one.

func test_search_and_destroy_to_six() -> void:
	var g := SlamFoundryPlay.new(K.M_FUSE, 6, 60.0)
	# What each round is for: a bomb that goes off, one that is defused, then a wipe by either side, and time.
	var plans: Array[String] = ["boom", "defuse", "wipe", "wiped", "time", "wipe", "wipe", "wipe"]
	var attacked: Array[int] = []
	var n := 0
	while g.m.phase != 3 and g.m.round < plans.size() and n < 60000:
		if g.m.round >= attacked.size():
			attacked.append(g.m.attack)
		# Nobody has to watch a clock run down from 90 seconds.
		if plans[g.m.round] == "time" and g.m.phase == 1:
			g.m.clock = minf(g.m.clock, 10.0)
		if n % 15 == 0:
			_round(g, plans[g.m.round])
		g.step()
		n += 1
	over_by(g, 0, n)
	for i in range(1, attacked.size()):
		eq(attacked[i], 1 - attacked[i - 1], "the sides change after round %d" % i)
	print("      rounds as side:why %s" % str(g.ended))
	# 1 wiped out, 2 defused, 3 exploded, 4 time.
	eq(g.ended, ["0:3", "0:2", "0:1", "1:1", "1:4", "0:1", "0:1", "0:1"] as Array[String], "how the rounds ended")
	eq([g.count(K.E_BOOM), g.count(K.E_DEFUSE)], [1, 1], "one of each")
	ok(g.count(K.E_PLANT) >= 2, "planted")

func _round(g: SlamFoundryPlay, plan: String) -> void:
	var attack := g.m.attack
	var site := g.at_spot(K.S_SITE, g.m.round % 2)
	var homes := [g.at_spot(K.S_ROUND_SPAWN, 1 if attack == 0 else 5), g.at_spot(K.S_ROUND_SPAWN, 5 if attack == 0 else 1)]
	# Everybody keeps to their own end, and nobody shoots, unless the plan has something for them.
	g.side(0, homes[0], false)
	g.side(1, homes[1], false)
	match plan:
		"boom", "defuse":
			# The bomb first, then the site, then the button.
			var i := attack * 4
			if g.m.thing == 1:
				g.goal[g.m.thing_by] = site
				g.uses[g.m.thing_by] = true
			elif g.m.thing == 2:
				g.goal[i] = Vector3(g.m.thing_x, 0.0, g.m.thing_z)
			elif plan == "defuse":
				var j := (1 - attack) * 4
				g.goal[j] = Vector3(g.m.thing_x, g.m.thing_y, g.m.thing_z)
				g.uses[j] = true
		"wipe":
			g.side(0, homes[1], true)
		"wiped":
			g.side(1, homes[0], true)
