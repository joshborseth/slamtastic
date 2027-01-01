extends SlamTest
## How a round and a match end, on Foundry, with people who do it by the keys: who planted and died, time that runs out level, lives that run out, and nobody left. The referee looks on.

const K := preload("res://sim/k.gd")

class Play:
	var h: MatchHost
	var r: MatchReferee
	var keys: Dictionary[int, int] = {}
	var seq: int = 0
	var told: Array[SlamEvent] = []
	func go(steps: int, till: Callable = Callable()) -> bool:
		for n in steps:
			seq += 1
			for i in SlamK.SEATS:
				if h.seats[i]:
					var c := SlamCmd.new()
					c.seq = seq
					c.keys = keys.get(i, 0)
					c.yaw = h.ps[i].yaw
					c.view = h.m.tick
					h.input(i, [c] as Array[SlamCmd])
			h.tick()
			r.look()
			told.append_array(h.events)
			if till.is_valid() and till.call():
				return true
		return false
	func put(i: int, x: float, y: float, z: float) -> void:
		h.ps[i].x = x; h.ps[i].y = y; h.ps[i].z = z
		h.ps[i].vx = 0.0; h.ps[i].vz = 0.0
	func spot(kind: int, n: int) -> SlamSpot:
		return h.map.spots[SlamModes.find(h.map.spots, kind, n)]
	func down(i: int) -> void:
		h.ps[i].safe_t = 0.0
		# As it happens between two steps, the log of it goes with the next one.
		h.ps[i].y = h.map.world.bottom - 1.0
	func count(kind: int) -> int:
		return told.filter(func(e: SlamEvent) -> bool: return e.kind == kind).size()

func _play(mode: int, limit: int, seconds: float, seats: Array[int], seed: int = 8) -> Play:
	var p := Play.new()
	p.h = MatchHost.new(SlamMapData.load_map("foundry"))
	for i in seats:
		p.h.sit(i, i / 4, MatchLoad.of(K.RIPSAW), false)
	p.h.start(mode, limit, seconds, seed, true)
	p.r = MatchReferee.new(p.h)
	p.go(60 * 8, func() -> bool: return p.h.m.phase == 1)
	return p

## Seat 0 takes the bomb, carries it to a site and plants it. How many steps that took with the key down.
func _plant(p: Play, site: int) -> int:
	p.put(0, p.h.m.thing_x, p.h.m.thing_y - 0.2, p.h.m.thing_z)
	ok(p.go(60, func() -> bool: return p.h.m.thing == 1), "has it")
	var q := p.spot(K.S_SITE, site)
	p.put(0, q.x, q.y + 0.05, q.z)
	p.go(30)
	p.keys[0] = K.USE
	var from := p.h.m.tick
	ok(p.go(400, func() -> bool: return p.h.m.thing == 3), "planted at %d" % site)
	p.keys[0] = 0
	return p.h.m.tick - from

func _fair(p: Play, what: String) -> void:
	eq(p.r.wrong, {} as Dictionary[String, Array], "%s: nothing for the referee" % what)

func test_who_planted_dies_and_the_bomb_goes_off() -> void:
	for site in 2:
		var p := _play(K.M_FUSE, 6, 3600.0, [0, 1, 4, 5])
		near(_plant(p, site), 300, 2, "five seconds")
		p.down(0)
		p.down(1)
		p.go(30)
		eq([p.h.m.phase, p.h.ps[0].alive, p.h.ps[1].alive], [1, 0, 0], "nobody of the attackers is left, and the round goes on")
		var from := p.h.m.tick
		ok(p.go(60 * 46, func() -> bool: return p.h.m.phase != 1), "it goes off")
		near(p.h.m.tick - from, 45 * 60 - 30, 3, "45 seconds after the plant")
		eq([p.h.m.score_a, p.h.m.score_b, p.count(K.E_BOOM), p.r.rounds[-1][2]], [1, 0, 1, 3], "the attackers' round")
		_fair(p, "site %d" % site)

func test_who_planted_dies_and_it_is_defused() -> void:
	var p := _play(K.M_FUSE, 6, 3600.0, [0, 4])
	_plant(p, 0)
	p.down(0)
	p.go(5)
	p.put(4, p.h.m.thing_x + 0.5, p.h.m.thing_y, p.h.m.thing_z)
	p.keys[4] = K.USE
	# Let go in the middle, it begins anew.
	p.go(300)
	p.keys[4] = 0
	p.go(2)
	p.keys[4] = K.USE
	var from := p.h.m.tick
	ok(p.go(600, func() -> bool: return p.h.m.phase != 1), "defused")
	near(p.h.m.tick - from, 450, 2, "seven seconds and a half")
	eq([p.h.m.score_a, p.h.m.score_b, p.count(K.E_DEFUSE), p.count(K.E_BOOM)], [0, 1, 1, 0], "the defenders' round")
	_fair(p, "defused")

func test_a_defusal_in_the_last_step_and_one_too_late() -> void:
	for late: int in [0, 1]:
		var p := _play(K.M_FUSE, 6, 3600.0, [0, 4])
		_plant(p, 1)
		p.put(0, -20.0, 0.1, 0.0)
		p.put(4, p.h.m.thing_x + 0.5, p.h.m.thing_y, p.h.m.thing_z)
		p.go(1)
		# So that it is done with one step left, or one step after the end.
		p.go(60, func() -> bool: return false)
		p.h.m.thing_t = (451 if late == 0 else 447) / 60.0
		p.keys[4] = K.USE
		p.go(500, func() -> bool: return p.h.m.phase != 1)
		eq([p.h.m.score_a, p.h.m.score_b], [late, 1 - late], "late %d" % late)
		_fair(p, "late %d" % late)

func test_time_runs_out_over_the_bomb() -> void:
	# Somebody who is at it when the time is over has not planted.
	var p := _play(K.M_FUSE, 6, 3600.0, [0, 4])
	p.put(0, p.h.m.thing_x, p.h.m.thing_y - 0.2, p.h.m.thing_z)
	p.go(60, func() -> bool: return p.h.m.thing == 1)
	var q := p.spot(K.S_SITE, 0)
	p.put(0, q.x, q.y + 0.05, q.z)
	p.go(30)
	p.h.m.clock = 2.0
	p.keys[0] = K.USE
	p.go(200, func() -> bool: return p.h.m.phase != 1)
	eq([p.h.m.score_a, p.h.m.score_b, p.r.rounds[-1][2]], [0, 1, 4], "the defenders'")
	# Planted in time, the round's own clock counts no more.
	p = _play(K.M_FUSE, 6, 3600.0, [0, 4])
	_plant(p, 0)
	p.h.m.clock = 1.0
	p.go(300)
	eq(p.h.m.phase, 1, "it goes on")
	_fair(p, "time")

func test_everybody_falls_at_once() -> void:
	var p := _play(K.M_FUSE, 6, 3600.0, [0, 4])
	p.down(0)
	p.down(4)
	p.go(3)
	eq([p.h.m.phase, p.h.m.score_a, p.h.m.score_b], [2, 0, 1], "without a bomb the attackers have lost")
	p = _play(K.M_FUSE, 6, 3600.0, [0, 4])
	_plant(p, 0)
	p.down(0)
	p.down(4)
	p.go(3)
	eq([p.h.m.phase, p.h.m.score_a, p.h.m.score_b], [2, 1, 0], "with one that burns they have won")
	_fair(p, "at once")

func test_hardpoint_level_at_the_end() -> void:
	var p := _play(K.M_ZONE, 250, 300.0, [0, 4])
	p.h.carry(100, 100, 0.5)
	p.go(40)
	eq([p.h.m.phase, p.h.m.overtime, p.h.m.limit], [1, 1, 110], "ten more decide")
	near(p.h.m.clock, 120.0, 0.5, "in two minutes")
	# Nobody does anything for these and the five after them.
	ok(not p.go(60 * 119), "it goes on")
	var ended := p.go(60 * 400, func() -> bool: return p.h.m.phase == 3)
	ok(ended, "it ends by itself in the end")
	eq([p.h.m.winner, p.h.m.score_a, p.h.m.score_b], [2, 100, 100], "a draw")
	near(p.h.m.tick / 60.0, 6.0 + 0.5 + 120.0 + 300.0, 2.0, "after this long")
	# A single point after the time decides at once.
	p = _play(K.M_ZONE, 250, 300.0, [0, 4])
	p.h.carry(100, 100, 0.1)
	p.go(20)
	p.h.m.clock = 0.1
	p.go(20)
	var q := p.spot(K.S_HILL, p.h.m.zone)
	p.put(4, q.x, q.y + 0.1, q.z)
	ok(p.go(90, func() -> bool: return p.h.m.phase == 3), "a second on the hill")
	eq([p.h.m.winner, p.h.m.score_a, p.h.m.score_b], [1, 100, 101], "wins it")

func test_hardpoint_time_stands_while_somebody_holds() -> void:
	# A side that is behind and holds the hill cannot be cut off by the time.
	var p := _play(K.M_ZONE, 250, 300.0, [0, 4])
	p.h.carry(100, 97, 1.0)
	var q := p.spot(K.S_HILL, p.h.m.zone)
	p.put(4, q.x, q.y + 0.1, q.z)
	p.go(60 * 5)
	eq([p.h.m.phase, p.h.m.score_b], [1, 102], "it goes on")
	p.put(4, 20.0, 0.1, -5.0)
	ok(p.go(70, func() -> bool: return p.h.m.phase == 3), "then the second that is left")
	eq(p.h.m.winner, 1, "and who was behind has won")

func test_control_lives_run_out() -> void:
	var p := _play(K.M_CTRL, 3, 3600.0, [0, 1, 4, 5])
	p.h.m.lives_a = 1
	p.h.m.lives_b = 2
	p.r._lives = [1, 2] as Array[int]
	p.down(0)
	ok(p.go(60 * 8, func() -> bool: return p.h.m.lives_a == 0), "the last life")
	eq(p.h.ps[0].alive, 1, "is played")
	p.down(0)
	p.go(60 * 9)
	eq([p.h.m.phase, p.h.ps[0].alive], [1, 0], "no more, but one still stands")
	p.down(1)
	p.go(3)
	eq([p.h.m.phase, p.h.m.score_a, p.h.m.score_b], [2, 0, 1], "then it is over")
	_fair(p, "lives")

func test_a_match_to_its_end_for_every_mode() -> void:
	# The last round or point is the last thing that happens.
	var p := _play(K.M_FUSE, 6, 3600.0, [0, 4])
	p.h.carry(5, 5, 0.0)
	p.r = MatchReferee.new(p.h)
	p.down(4 if p.h.m.attack == 0 else 0)
	p.go(60 * 7, func() -> bool: return p.h.m.phase == 3)
	eq([p.h.m.phase, maxi(p.h.m.score_a, p.h.m.score_b)], [3, 6], "six rounds")
	eq(p.count(K.E_OVER), 1, "once")
	p.go(600)
	eq([p.h.m.phase, p.h.m.score_a + p.h.m.score_b], [3, 11], "and it stays over")
	_fair(p, "search")

func test_everybody_leaves() -> void:
	# The host goes on without anybody, and the server takes it down: see tests/net/test_match.gd. Here nothing may break.
	for mode: int in [K.M_ZONE, K.M_FUSE, K.M_CTRL, K.M_TEAM]:
		var p := _play(mode, 250, 300.0, [0, 1, 4, 5])
		p.go(60)
		if mode == K.M_FUSE:
			p.put(0, p.h.m.thing_x, p.h.m.thing_y - 0.2, p.h.m.thing_z)
			p.go(30)
		for i: int in [0, 1, 4, 5]:
			p.h.stand(i)
			p.go(5)
		p.go(1200)
		eq(p.h.ps.filter(func(o: SlamPlayer) -> bool: return o.active == 1).size(), 0, "mode %d, nobody" % mode)
		# And somebody comes back into it.
		p.h.sit(2, 0, MatchLoad.of(K.HORNET), true)
		p.go(1200)
		ok(p.h.ps[2].active == 1 and is_finite(p.h.ps[2].x), "mode %d, somebody" % mode)
