extends SlamTest
## Where people come back: core/spawn_tests.blood, sentence by sentence of the rule at the top of sim/spawns.gd, and what core/slam_tests.blood and
## core/world_tests.blood say about Team Deathmatch and the way one faces.

## Two ends 60 metres apart with two places each, a hill in the middle, and a wall across the map on either side of it that hides the ends from each other.
func two_ends() -> Array[SlamSpot]:
	return [FightYard.spot_of(1, 0, -30.0, -10.0), FightYard.spot_of(1, 0, -30.0, 10.0), FightYard.spot_of(1, 1, 30.0, -10.0), FightYard.spot_of(1, 1, 30.0, 10.0),
		FightYard.spot_of(2, 0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0)]

func walled() -> SlamWorld:
	return FightYard.packed([FightYard.floor_of(), FightYard.box_of(-25.0, 0.0, -40.0, -24.0, 5.0, 40.0), FightYard.box_of(24.0, 0.0, -40.0, 25.0, 5.0, 40.0)])

## Player 0 is down, his three are too, and so is everybody else until somebody is stood somewhere.
func all_down() -> Array[SlamPlayer]:
	var ps := FightYard.crowd(8)
	for p in ps:
		p.alive = 0
		p.z = 45.0
	return ps

func stood(ps: Array[SlamPlayer], i: int, x: float, z: float) -> void:
	ps[i].alive = 1
	ps[i].x = x
	ps[i].z = z

## Which of the places player 0 comes back at in most of twenty tries, by its x. 99 when it is not always the same end.
func end_for(mode: int, ps: Array[SlamPlayer]) -> float:
	var w := walled()
	var spots := two_ends()
	var x := 0.0
	for k in 20:
		var m := FightYard.match_of(mode)
		m.tick = k * 17
		var s: int = SlamSpawns.come_back(m, ps, spots, w, 0)[0]
		if x != 0.0 and x != spots[s].x:
			return 99.0
		x = spots[s].x
	return x

func test_hardpoint_a_side_comes_back_at_its_own_end() -> void:
	var ps := all_down()
	eq(end_for(SlamK.M_ZONE, ps), -30.0, "with nobody there")
	stood(ps, 1, 0.0, 0.0)
	stood(ps, 3, 2.0, 1.0)
	eq(end_for(SlamK.M_ZONE, ps), -30.0, "when the others have the hill")

func test_hardpoint_somebody_out_in_front_turns_the_map_round() -> void:
	var ps := all_down()
	stood(ps, 1, 0.0, 0.0)
	stood(ps, 3, -17.0, 0.0)
	eq(end_for(SlamK.M_ZONE, ps), 30.0, "turned round")
	stood(ps, 2, -29.0, 0.0)
	eq(end_for(SlamK.M_ZONE, ps), -30.0, "one of ours nearer than them does not let it")

func test_hardpoint_one_anchor_holds_an_end_but_not_from_the_hill() -> void:
	var ps := all_down()
	stood(ps, 2, 29.0, 0.0)
	# At the far end, with an enemy on the way to our own: everybody comes to him.
	stood(ps, 1, -10.0, 0.0)
	eq(end_for(SlamK.M_ZONE, ps), 30.0, "to the anchor")
	# Without him the own end is still the better one.
	stood(ps, 2, 3.0, 0.0)
	eq(end_for(SlamK.M_ZONE, ps), -30.0, "not from the hill")

func test_control_nobody_ever_leaves_their_own_end() -> void:
	var ps := all_down()
	stood(ps, 1, -17.0, 0.0)
	stood(ps, 3, -20.0, 8.0)
	stood(ps, 2, 29.0, 0.0)
	eq(end_for(SlamK.M_CTRL, ps), -30.0, "the own end")
	# Of its two places it is the one that is not blocked.
	stood(ps, 1, -17.0, 14.0)
	ps[3].alive = 0
	var got := SlamSpawns.come_back(FightYard.match_of(SlamK.M_CTRL), ps, two_ends(), walled(), 0)
	ok(got[0] == 0 and not got[1], "the one that is not blocked")

func test_nobody_comes_back_near_an_enemy_and_they_wait_two_seconds_at_the_most() -> void:
	var w := walled()
	var spots := two_ends()
	var m := FightYard.match_of(SlamK.M_CTRL)
	var ps := all_down()
	# One enemy behind the wall with them, between the two places: both are shut.
	stood(ps, 1, -31.0, 0.0)
	var log := SlamLog.new()
	ps[0].spawn_t = -0.5
	ok(not SlamSpawns.place(m, ps, spots, w, 0, log) and ps[0].alive == 0 and log.n() == 0, "they wait")
	# He goes, and the door is open.
	stood(ps, 1, 10.0, 0.0)
	ok(SlamSpawns.place(m, ps, spots, w, 0, log) and ps[0].alive == 1 and ps[0].x == -30.0, "the door is open")
	ok(ps[0].safe_t == 0.6 and FightYard.told(log, SlamK.E_SPAWN) == 1, "safe for a moment, and told")
	# He stays: after two seconds the better of two bad places has to do.
	ps[0].alive = 0
	ps[0].spawn_t = -2.1
	stood(ps, 1, -31.0, -4.0)
	ok(SlamSpawns.place(m, ps, spots, w, 0, log) and ps[0].alive == 1 and ps[0].z == 10.0, "the better of two bad ones")

func test_a_round_begins_at_the_own_end_and_nobody_on_top_of_anybody() -> void:
	var spots: Array[SlamSpot] = []
	for i in 4:
		spots.append(FightYard.spot_of(SlamK.S_ROUND_SPAWN, 0, -30.0, i * 3.0))
		spots.append(FightYard.spot_of(SlamK.S_ROUND_SPAWN, 1, 30.0, i * 3.0))
		spots.append(FightYard.spot_of(SlamK.S_SPAWN, 0, 0.0, i * 3.0))
	for attack in 2:
		var m := FightYard.match_of(SlamK.M_FUSE)
		m.phase = 0
		m.attack = attack
		var ps := all_down()
		var at := {}
		for i in 8:
			ok(SlamSpawns.place(m, ps, spots, walled(), i, SlamLog.new()), "placed")
			# Whoever attacks always comes from the first end.
			eq(ps[i].x, -30.0 if ps[i].team == attack else 30.0, "its end")
			eq(ps[i].safe_t, 0.0, "nobody is safe in a round")
			at[Vector2(ps[i].x, ps[i].z)] = true
		eq(at.size(), 8, "eight places")

func test_spawning_faces_the_zone_when_that_way_is_open_and_never_into_a_wall() -> void:
	# Wall right south of the second place (z = 2..3), open space around the first.
	var w := FightYard.packed([FightYard.floor_of(), FightYard.box_of(-4.0, 0.0, 2.0, 4.0, 4.0, 3.0)])
	var log := SlamLog.new()
	var m := FightYard.match_of(SlamK.M_ZONE)
	var ps := FightYard.crowd(1)
	SlamSpawns.place(m, ps, [FightYard.spot_of(1, 0, 20.0, 0.0), FightYard.spot_of(2, 0, 20.0, 20.0, 0.0, 4.0, 3.0, 4.0)], w, 0, log)
	# Facing +z means -cos(yaw) > 0.9.
	ok(0.0 - cos(ps[0].yaw) > 0.9, "toward the zone")
	SlamSpawns.place(m, ps, [FightYard.spot_of(1, 0, 0.0, 0.0), FightYard.spot_of(2, 0, 0.0, 20.0, 0.0, 4.0, 3.0, 4.0)], w, 0, log)
	ok(absf(ps[0].yaw) < 0.1, "not into the wall")

## Where someone of team 0 comes back when an enemy stands at (0, 0) and looks that way. The place on the right, of team `right`, lies open to him, the one on the left behind a wall.
func comes_back(right: int, left: int) -> float:
	var w := FightYard.packed([FightYard.floor_of(), FightYard.box_of(-30.0, 0.0, 9.0, 4.0, 5.0, 10.0)])
	var spots: Array[SlamSpot] = [FightYard.spot_of(1, right, 12.0, 22.0), FightYard.spot_of(1, left, -12.0, 22.0), FightYard.spot_of(2, 0, 0.0, -20.0, 0.0, 4.0, 3.0, 4.0)]
	var ps := FightYard.crowd(2)
	ps[0].alive = 0
	ps[0].z = -40.0
	ps[1].yaw = 3.14159
	SlamSpawns.place(FightYard.match_of(SlamK.M_ZONE), ps, spots, w, 0, SlamLog.new())
	return ps[0].x

func test_one_comes_back_where_nobody_looks_even_if_that_is_the_other_side() -> void:
	ok(comes_back(0, 0) < 0.0, "both ours")
	ok(comes_back(0, 1) < 0.0, "the hidden one is theirs")
	ok(comes_back(1, 0) < 0.0, "the hidden one is ours")

# ---- Team Deathmatch ----

func deaths(limit: int) -> SlamMatch:
	var m := FightYard.match_of(SlamK.M_TEAM)
	m.tick = 100
	m.clock = 300.0
	m.zone_t = 0.0
	m.limit = limit
	return m

func test_the_last_point_of_team_deathmatch_decides_and_never_two_at_once() -> void:
	var none: Array[SlamSpot] = []
	var m := deaths(50)
	var ps := FightYard.crowd(0)
	m.score_a = 49
	m.score_b = 49
	SlamTeam.team_rules(m, ps, none)
	ok(m.limit == 50 and m.overtime == 0, "one more to go")
	# Both take each other down with the same step: the next one decides.
	SlamTeam.fell(m, 0)
	SlamTeam.fell(m, 1)
	SlamTeam.team_rules(m, ps, none)
	ok(m.score_a == 50 and m.score_b == 50 and m.limit == 51 and m.overtime == 1, "the next one decides")
	SlamTeam.fell(m, 1)
	SlamTeam.team_rules(m, ps, none)
	ok(m.score_a == 51 and m.limit == 51, "it has")
	# One grenade takes two: the score still ends on fifty.
	var n := deaths(50)
	n.score_b = 49
	SlamTeam.fell(n, 0)
	SlamTeam.fell(n, 0)
	SlamTeam.team_rules(n, ps, none)
	ok(n.score_b == 50 and n.score_a == 0, "never more than it was played for")

func test_a_side_that_is_overrun_changes_ends_and_not_twice_at_once() -> void:
	var m := deaths(50)
	var ps := FightYard.crowd(8)
	var spots: Array[SlamSpot] = [FightYard.spot_of(1, 0, 0.0, 40.0), FightYard.spot_of(1, 1, 0.0, -40.0)]
	var go := func(n: int) -> void:
		for i in n:
			SlamTeam.team_rules(m, ps, spots)
	# Even seats are side 0 at their end, one of theirs is with them: that is a fight and no rout.
	for i in 8:
		ps[i].z = 38.0 if i % 2 == 0 else -38.0
	ps[1].z = 38.0
	go.call(90)
	eq(m.zone, 0, "a fight")
	# Three of side 0 are down, three of theirs stand where they would come back.
	for i: int in [2, 4, 6]:
		ps[i].alive = 0
	ps[3].z = 35.0
	ps[5].z = 35.0
	go.call(30)
	eq(m.zone, 0, "not at once")
	go.call(30)
	eq(m.zone, 1, "a rout")
	# Now it is their end. They leave it, somebody follows them home: for a while it stays as it is.
	for p in ps:
		p.alive = 1
		p.z = 38.0
	for i: int in [1, 3, 5]:
		ps[i].alive = 0
	go.call(1080)
	eq(m.zone, 1, "for a while")
	go.call(180)
	eq(m.zone, 0, "and back")

func test_nobody_comes_back_before_the_eyes_of_an_enemy_and_everybody_on_their_own_side() -> void:
	var w := FightYard.yard()
	var ps := all_down()
	for p in ps:
		p.x = -30.0
	# The wall at x = 3 hides what is behind it. Seat 1 stands to the left of it and looks down its length.
	stood(ps, 1, 0.0, 20.0)
	var spots: Array[SlamSpot] = [FightYard.spot_of(1, 0, -4.0, -20.0), FightYard.spot_of(1, 0, 8.0, -20.0), FightYard.spot_of(1, 1, 8.0, 30.0), FightYard.spot_of(1, 1, -8.0, 30.0)]
	for i in 64:
		var m := deaths(50)
		m.tick = 100 + i
		eq(SlamTeam.behind(m, ps, spots, w, 0), 1, "hidden, on the own side")
	# With the ends changed it is the far one, and still the one that is hidden.
	var m := deaths(50)
	m.zone = 1
	ps[1].z = -20.0
	eq(SlamTeam.behind(m, ps, spots, w, 0), 2, "with the ends changed")

func test_nobody_comes_back_where_the_first_steps_lead_into_the_open() -> void:
	var w := FightYard.yard()
	var ps := all_down()
	for p in ps:
		p.x = -30.0
	# Both places are behind the wall. From the first one goes round its end into the sight of seat 1, from the second along it.
	stood(ps, 1, 0.0, -38.0)
	var spots: Array[SlamSpot] = [FightYard.spot_of(1, 0, 8.0, -38.0), FightYard.spot_of(1, 0, 8.0, -38.0, 3.1416)]
	for i in 64:
		var m := deaths(50)
		m.tick = 100 + i
		eq(SlamTeam.behind(m, ps, spots, w, 0), 1, "the one that leads along the wall")
