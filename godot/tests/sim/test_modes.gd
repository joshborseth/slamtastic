extends SlamRoundTest
## The rules of the modes to the letter: what counts, what does not, and what happens when two things come together. core/mode_tests.blood.

func test_hardpoint_points() -> void:
	# A point for each whole second alone, nothing while both are in it, and whoever takes it over starts a second of their own.
	var s := one_each(K.M_ZONE)
	s.ps[0].x = 0.0
	go_on(s, hills(), 60)
	eq(s.m.score_a, 1, "after a second")
	go_on(s, hills(), 50)
	# The other one steps in: contested, for ten seconds, and what we had of a second waits for us.
	s.ps[1].x = 1.0
	go_on(s, hills(), 600)
	eq([s.m.score_a, s.m.score_b, s.m.zone_team], [1, 0, 2], "contested")
	s.ps[1].x = 30.0
	go_on(s, hills(), 12)
	eq(s.m.score_a, 2, "the second that waited")
	# The next second is nearly full when the others have it alone: they get nothing of it.
	go_on(s, hills(), 55)
	s.ps[0].x = 30.0
	s.ps[1].x = 0.0
	go_on(s, hills(), 50)
	eq([s.m.score_a, s.m.score_b], [2, 0], "taken over")
	go_on(s, hills(), 11)
	eq(s.m.score_b, 1, "their own second")

func test_hardpoint_kill_at_the_hill() -> void:
	# Worth more there, and one of ours taken down there costs as much as anywhere.
	for row: Array in [[1, 225], [2, 50]]:
		var s := one_each(K.M_ZONE)
		s.ps[2].active = 1
		s.ps[0].x = 0.0
		s.ps[0].score = 100
		SlamFight.hurt(s.m, s.ps, 0, row[0], 200.0, 0, 1, 30.0, 1.0, 0.0, s.log)
		s.m.zone_last = 0
		SlamModes.hill_points(s.m, s.ps, hills(), s.log)
		eq(s.ps[0].score, row[1], "seat %d" % row[0])

func test_hardpoint_hill_is_sixty_points() -> void:
	var s := one_each(K.M_ZONE)
	s.m.zone_t = K.HILL
	s.ps[0].x = 0.0
	go_on(s, hills(), 3599)
	eq([s.m.zone, s.m.score_a], [0, 59], "a step before the end")
	eq(go_on(s, hills(), 1, K.E_ZONE), 1, "told that it moves")
	eq([s.m.zone, s.m.score_a, s.m.zone_team], [1, 60, 3], "moved")
	# Nobody holds what they stood in before: the new one is empty.
	go_on(s, hills(), 120)
	eq(s.m.score_a, 60, "nothing from the old one")
	for n: int in [2, 0, 1]:
		eq(go_on(s, hills(), 3600, K.E_ZONE), 1, "moves once")
		eq(s.m.zone, n, "the same order")
		s.m.zone_t = K.HILL

func test_hardpoint_clock() -> void:
	# Five minutes count only while nobody has the hill alone, and then the one ahead wins.
	var s := one_each(K.M_ZONE)
	s.m.clock = 1.0
	s.m.score_b = 40
	s.m.score_a = 39
	s.ps[0].x = 0.0
	go_on(s, hills(), 55)
	ok(s.m.clock == 1.0 and s.m.phase == 1, "the clock stands")
	s.ps[0].x = 30.0
	go_on(s, hills(), 62)
	eq([s.m.phase, s.m.winner], [3, 1], "over")

func test_snd_plant_and_defuse() -> void:
	# Five seconds to plant, seven and a half to defuse, and letting go begins anew.
	var s := round_on()
	use_for(s, bomb_spots(), 0, 290)
	eq([s.m.thing, s.m.worker], [1, 0], "at it")
	go_on(s, bomb_spots(), 1)
	use_for(s, bomb_spots(), 0, 290)
	eq(s.m.thing, 1, "anew")
	use_for(s, bomb_spots(), 0, 11)
	eq([s.m.thing, s.m.site], [3, 0], "planted")
	near(s.m.thing_t, K.BOMB, 0.1, "fuse")
	s.ps[0].x = -20.0
	s.ps[1].x = 0.5
	use_for(s, bomb_spots(), 1, 440)
	eq(s.m.phase, 1, "not yet defused")
	use_for(s, bomb_spots(), 1, 12)
	eq([s.m.phase, s.m.score_b, s.m.thing], [2, 1, 4], "defused")

func test_snd_clock_and_bomb() -> void:
	# The clock ends a round only while no bomb lies, and the bomb burns for 45 seconds.
	var s := round_on()
	s.m.clock = 0.1
	go_on(s, bomb_spots(), 8)
	eq([s.m.phase, s.m.score_b], [2, 1], "time")
	var n := round_on()
	n.m.clock = 5.5
	use_for(n, bomb_spots(), 0, 301)
	n.ps[0].x = -30.0
	go_on(n, bomb_spots(), 2600)
	eq([n.m.phase, n.m.thing], [1, 3], "burning")
	eq(go_on(n, bomb_spots(), 110, K.E_BOOM), 1, "boom")
	eq([n.m.phase, n.m.score_a], [2, 1], "exploded")

func test_snd_last_two_together() -> void:
	# With a planted bomb the attackers have won, without one the defenders.
	for planted in 2:
		var s := round_on()
		if planted == 1:
			s.m.thing = 3
			s.m.thing_t = 20.0
		else:
			s.m.thing = 2
		s.ps[0].alive = 0
		s.ps[1].alive = 0
		go_on(s, bomb_spots(), 1)
		eq([s.m.phase, s.m.score_a, s.m.score_b], [2, planted, 1 - planted], "planted %d" % planted)
	# A planted bomb goes on without anybody to guard it.
	var s := round_on()
	s.m.thing = 3
	s.m.thing_t = 20.0
	s.ps[0].alive = 0
	go_on(s, bomb_spots(), 60)
	eq(s.m.phase, 1, "goes on")

func test_snd_between_two_rounds() -> void:
	# A grenade still comes down and goes off, but hurts nobody, and whoever was planting stops.
	var s := round_on()
	use_for(s, bomb_spots(), 0, 60)
	ok(s.m.worker == 0 and s.ps[0].work > 0.1, "planting")
	s.pr[0].on = 1
	s.pr[0].by = 1
	s.pr[0].t = 1.0
	s.pr[0].x = 1.0
	s.pr[0].y = 6.0
	s.pr[0].kind = K.T_FRAG
	s.ps[1].alive = 0
	use_for(s, bomb_spots(), 0, 1)
	eq(s.m.phase, 2, "won")
	var high := s.pr[0].y
	use_for(s, bomb_spots(), 0, 20)
	ok(s.ps[0].work == 0.0 and s.m.worker == 99 and s.pr[0].y < high - 0.2, "stopped, and it falls")
	eq(go_on(s, bomb_spots(), 60, K.E_BLAST), 1, "blast")
	eq([s.m.phase, s.pr[0].on, s.ps[0].alive, s.ps[0].hp], [2, 0, 1, 100.0], "nobody hurt")

func test_snd_sides_change() -> void:
	# Every round, and at five each the last one decides.
	var s := round_on()
	var side := s.m.attack
	for n in 11:
		eq([s.m.attack, s.m.overtime], [(side + n) % 2, 1 if n == 10 else 0], "round %d" % n)
		# Rounds go to one and the other in turn.
		s.ps[n % 2].alive = 0
		s.m.thing = 2
		go_on(s, bomb_spots(), 1)
		eq([s.m.phase, s.m.score_a + s.m.score_b], [2, n + 1], "won %d" % n)
		go_on(s, bomb_spots(), 560)
	eq([s.m.phase, s.m.score_b, s.m.winner], [3, 6, 1], "over")

func test_control_kills() -> void:
	# A kill at a zone is worth more, once, also from one zone into the other, and nothing more at a zone that has fallen.
	# Where the one stands and where the other falls, how much of the second zone is taken, what it is worth, and whether it was a defence.
	for row: Array in [[-10.0, 10.0, 0.5, 125, 1], [-10.0, 40.0, 0.5, 125, 0], [40.0, 10.0, 0.5, 125, 1], [40.0, 10.0, 1.0, 100, 0], [40.0, 40.0, 0.5, 100, 0]]:
		var s := one_each(K.M_CTRL)
		s.m.attack = 1
		s.m.cap_b = row[2]
		s.ps[0].x = 0.0
		s.ps[0].z = row[0]
		s.ps[1].x = 0.0
		s.ps[1].z = row[1]
		SlamFight.hurt(s.m, s.ps, 0, 1, 200.0, 0, 1, 0.0, 1.0, row[1], s.log)
		SlamModes.control_rules(s.m, s.ps, control_spots(), s.log)
		eq([s.ps[0].score, s.ps[0].obj_b], [row[3], row[4]], str(row))

func test_control_last_ones_together() -> void:
	for attack in 2:
		var s := control()
		s.m.attack = attack
		s.m.lives_a = 0
		s.m.lives_b = 0
		for i in 4:
			s.ps[i].alive = 0
		go_on(s, control_spots(), 1)
		eq([s.m.phase, s.m.score_a, s.m.score_b], [2, attack, 1 - attack], "the defenders have held")

func test_control_deciding_round() -> void:
	# At two each whoever has taken more parts of zones attacks once more.
	for more in 3:
		var s := control()
		s.m.score_a = 2
		s.m.score_b = 1
		s.m.round = 3
		s.m.attack = 1
		s.m.took_a = 5 if more == 0 else 2
		s.m.took_b = 5 if more == 1 else 2
		SlamModes.round_won(s.m, 1, 1, s.log)
		go_on(s, control_spots(), 400)
		# Level in that too: the sides change as always.
		eq([s.m.round, s.m.overtime, s.m.attack], [4, 1, 1 if more == 1 else 0], "more %d" % more)
	# A part counts for whoever takes it.
	var s := control()
	go_on(s, control_spots(), 700)
	ok(s.m.took_a == SlamModes.held_part(s.m.cap_a) and s.m.took_a > 0 and s.m.took_b == 0, "parts")

func test_overtime_that_ends_level() -> void:
	# It goes on until somebody scores, and is a draw only when nobody has played for five minutes.
	for mode: int in [K.M_ZONE, K.M_TEAM]:
		var spots := hills() if mode == K.M_ZONE else ends()
		for side in 2:
			var s := one_each(mode)
			s.m.overtime = 1
			s.m.clock = 0.05
			s.m.score_a = 20
			s.m.score_b = 20
			s.m.limit = 30 if mode == K.M_ZONE else 21
			go_on(s, spots, 600)
			eq([s.m.phase, s.m.clock], [1, 0.0], "still on")
			if mode == K.M_ZONE:
				s.ps[side].x = 0.0
				s.ps[side].z = spots[SlamModes.find(spots, K.S_HILL, s.m.zone)].z
			else:
				SlamTeam.fell(s.m, 1 - side)
			go_on(s, spots, 700)
			eq([s.m.phase, s.m.winner], [3, side], "mode %d side %d" % [mode, side])
		var n := one_each(mode)
		n.m.overtime = 1
		n.m.clock = 0.05
		n.m.limit = 30
		go_on(n, spots, 60 * 299)
		eq(n.m.phase, 1, "nearly five minutes")
		go_on(n, spots, 120)
		eq([n.m.phase, n.m.winner], [3, 2], "a draw")

func test_drowned_is_dead() -> void:
	var s := one_each(K.M_TEAM)
	s.ps[0].deep_t = 2.0
	s.ps[0].hp = 50.0
	s.ps[1].hp = 50.0
	go_on(s, ends(), 1)
	eq([s.ps[0].alive, s.ps[0].hp, s.m.score_b], [0, 0.0, 1], "drowned, and not healed for a moment more")
	ok(s.ps[1].alive == 1 and s.ps[1].hp > 50.0, "the other one heals")
