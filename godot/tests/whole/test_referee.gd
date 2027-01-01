extends SlamTest
## Whether the referee of `referee.gd` sees what is wrong: one fault after the other is put into a match that is going on. And that it has nothing to say of one that is as it should be.

func _brawl(mode: int, steps: int, spoil: Callable = Callable(), ff: bool = true) -> MatchReferee:
	var map := SlamMapData.load_map("foundry")
	var h := MatchHost.new(map)
	var bots: Array[BotMind] = []
	for i in SlamK.SEATS:
		h.sit(i, i / 4, MatchLoad.of(SlamK.RIPSAW), false)
		bots.append(BotMind.make(2, i, map))
	h.start(mode, 250, 600.0, 31, ff)
	var r := MatchReferee.new(h)
	for n in steps:
		for i in SlamK.SEATS:
			h.input(i, [bots[i].think(h)] as Array[SlamCmd])
		h.tick()
		if spoil.is_valid():
			spoil.call(h, n)
		r.look()
	return r

func test_nothing_wrong() -> void:
	var r := _brawl(SlamK.M_ZONE, 2400)
	eq(r.wrong, {} as Dictionary[String, Array], "a match as it should be")
	ok(r.seen.get("shots", 0) > 50, "%d shots seen" % r.seen.get("shots", 0))

func test_sees_faults() -> void:
	# What is spoiled, when, and what the referee has to call it.
	var faults: Array[Array] = [
		["rounds in the first gun", func(h: MatchHost, n: int) -> void: if n == 700: h.ps[2].ammo_a = 40],
		["rounds in the second gun", func(h: MatchHost, n: int) -> void: if n == 700: h.ps[2].ammo_b = -1],
		["grenades", func(h: MatchHost, n: int) -> void: if n == 700: h.ps[2].nades = 2],
		["health", func(h: MatchHost, n: int) -> void: if n == 700: h.ps[2].hp = 120.0],
		["two Verdicts on one side", func(h: MatchHost, n: int) -> void:
			if n == 700:
				for i in 2:
					h.ps[i].main = SlamK.VERDICT
					h.ps[i].ammo_a = 3
					h.ps[i].alive = 1
					h.ps[i].hp = 50.0],
		["a hill gives more than a point", func(h: MatchHost, n: int) -> void: if n == 700: h.m.score_a += 2],
		["a point for a hill nobody has alone", func(h: MatchHost, n: int) -> void: if n == 400: h.m.score_b += 1],
		["deaths do not add up", func(h: MatchHost, n: int) -> void: if n == 700: h.ps[1].deaths += 1],
		["somebody falls twice in one step", func(h: MatchHost, n: int) -> void:
			if n == 700:
				for k in 2:
					h.events.append(SlamK.at(SlamK.E_KILL, 0, 4, 0, 0.0, 0.0, 0.0))],
		["a shot of somebody who is down", func(h: MatchHost, n: int) -> void:
			if n == 700:
				h.ps[3].alive = 0
				h.ps[3].spawn_t = 5.0
			if n == 702:
				h.events.append(SlamK.at(SlamK.E_SHOT, 3, 0, 0, 0.0, 0.0, 0.0))],
		["a shot outside of a round", func(h: MatchHost, n: int) -> void: if n == 20: h.events.append(SlamK.at(SlamK.E_SHOT, 3, 0, 0, 0.0, 0.0, 0.0))],
		["more shots than the gun has", func(h: MatchHost, n: int) -> void: if n > 500 and n < 640 and n % 2: h.events.append(SlamK.at(SlamK.E_SHOT, 3, 0, 0, 0.0, 0.0, 0.0))],
		["the wrong side won the match", func(h: MatchHost, n: int) -> void:
			if n == 700:
				h.m.score_a = 9
				h.m.phase = 3
				h.m.winner = 1],
	]
	for f in faults:
		var r := _brawl(SlamK.M_ZONE, 760, f[1])
		ok(r.wrong.has(f[0]), "not seen: %s (only %s)" % [f[0], r.wrong.keys()])
