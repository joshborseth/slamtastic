extends SlamTest
## The robot at the keys sees what a client sees, and moves.

func test_it_goes_somewhere() -> void:
	var map := SlamMapData.load_map("foundry")
	var view := MatchView.new()
	view.map = map
	view.me = 0
	view.m.phase = 1
	var p := view.seats[0]
	p.active = 1
	p.alive = 1
	p.hp = 100.0
	p.height = 1.8
	var s: SlamSpot = map.spots.filter(func(o: SlamSpot) -> bool: return o.kind == SlamK.S_SPAWN)[0]
	p.x = s.x
	p.y = s.y
	p.z = s.z
	var robot := ClientRobot.new(view, map, 0)
	robot.body = p
	var from := Vector3(p.x, p.y, p.z)
	var far := 0.0
	for i in 400:
		view.m.tick = i
		var c := robot.sample(view)
		Slam.predict(p, map.world, c, 0, 0, SlamFight.nobodies(), SlamLog.new())
		far = maxf(far, from.distance_to(Vector3(p.x, p.y, p.z)))
	ok(far > 4.0, "it went %.1f m" % far)
	robot.close()
	eq(view.happened.get_connections().size(), 0, "and lets go of the match")
