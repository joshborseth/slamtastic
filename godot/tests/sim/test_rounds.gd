extends SlamRoundTest
## Whole steps and whole rounds: those tests of core/slam_tests.blood, and what the host calls.

static func two_sites() -> Array[SlamSpot]:
	return [
		spot_of(6, 0, -15.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(6, 1, 15.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0),
		spot_of(3, 0, 0.0, 0.0, -8.0, 0.0, 3.0, 3.0, 3.0), spot_of(3, 1, 0.0, 0.0, 8.0, 0.0, 3.0, 3.0, 3.0)]

static func two_hills() -> Array[SlamSpot]:
	return [spot_of(1, 0, -20.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(2, 0, 0.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0), spot_of(2, 0, 18.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0)]

func test_hardpoint_overtime() -> void:
	# It resets progress, moves to an empty zone and needs a real hold.
	var s := scene(K.M_ZONE)
	s.m.score_a = 100
	s.m.score_b = 100
	s.m.clock = 0.02
	s.m.zone_team = 0
	s.m.zone_acc = 0.96
	s.ps[0].active = 1
	s.ps[0].x = 10.0
	go_on(s, two_hills(), 3)
	eq([s.m.overtime, s.m.phase, s.m.zone, s.m.zone_team, s.m.limit], [1, 1, 1, 3, 110], "overtime")
	ok(s.m.zone_acc < 0.05, "no progress")
	# Standing in the new zone for 2 s is not enough; 10 s wins it.
	s.ps[0].x = 18.0
	go_on(s, two_hills(), 120)
	eq(s.m.phase, 1, "two seconds")
	go_on(s, two_hills(), 500)
	eq([s.m.phase, s.m.winner], [3, 0], "ten")

func test_guessed_step() -> void:
	# It fires nothing and lets go of nothing: `hands`, and `drive` and `predict` around it.
	var s := one_each(K.M_TEAM)
	var past := poses(K.PAST * K.SEATS)
	var g := cmd(0)
	g.guess = 1
	s.ps[0].want = K.FIRE
	s.ps[0].want_t = SlamFight.EARLY
	s.ps[0].cook = 0.1
	s.pr = air(K.NADES)
	for _n in 60:
		Slam.drive(s.m, s.ps, past, s.pr, flat_floor(), g, 0, s.log)
	ok(s.ps[0].cook > 0.0 and s.ps[0].ammo_a == 32 and s.pr[0].on == 0, "nothing of it")
	Slam.drive(s.m, s.ps, past, s.pr, flat_floor(), cmd(K.NADE), 0, s.log)
	eq([s.pr[0].on, s.pr[0].kind, s.pr[0].by], [1, K.T_FRAG, 0], "the first real move does it")

func test_time_between_two_rounds() -> void:
	var s := scene(K.M_FUSE)
	s.m.limit = 6
	s.ps[0].active = 1
	s.ps[1].active = 1
	s.ps[1].team = 1
	s.ps[1].alive = 0
	go_on(s, two_sites(), 1)
	eq(s.m.phase, 2, "won")
	var p2 := 0
	var p0 := 0
	for _n in 900:
		if s.m.phase == 2:
			p2 += 1
		elif s.m.phase == 0:
			p0 += 1
		else:
			break
		go_on(s, two_sites(), 1)
	eq(s.m.phase, 1, "live again")
	var total := (p2 + p0) * K.DT
	ok(p2 * K.DT >= 5.8 and p0 * K.DT >= 2.7 and total >= 8.5 and total <= 9.6, "%d and %d steps" % [p2, p0])

func test_bomb_of_whoever_dies_last_falls() -> void:
	var s := scene(K.M_FUSE)
	s.m.limit = 6
	s.m.thing = 1
	s.m.thing_by = 0
	s.ps[0].active = 1
	s.ps[0].alive = 0
	s.ps[0].x = 4.0
	s.ps[1].active = 1
	s.ps[1].team = 1
	go_on(s, two_sites(), 1)
	eq([s.m.phase, s.m.thing], [2, 2], "over, and dropped")
	ok(s.m.thing_y > 0.5, "up")
	go_on(s, two_sites(), 90)
	ok(s.m.phase == 2 and s.m.thing_y < 0.2 and absf(s.m.thing_x - 4.0) < 0.1, "down")

func test_hardpoint_clock_and_bonus() -> void:
	# The clock stands while held, and captures and kills at the zone are worth points.
	var s := scene(K.M_ZONE)
	s.m.clock = 5.0
	s.ps[0].active = 1
	s.ps[1].active = 1
	s.ps[1].team = 1
	s.ps[1].x = 12.0
	go_on(s, two_hills(), 1)
	ok(s.ps[0].score == 50 and s.m.clock > 4.99, "captured")
	go_on(s, two_hills(), 300)
	eq([s.m.score_a, s.ps[0].obj_a, s.ps[0].obj_b], [5, 5, 1], "held for five seconds")
	ok(s.m.clock > 4.99, "the clock stands")
	# Stepping out and back in must not farm another capture bonus.
	s.ps[0].x = 10.0
	go_on(s, two_hills(), 1)
	s.ps[0].x = 0.0
	go_on(s, two_hills(), 1)
	eq(s.ps[0].score, 100, "no second capture")
	s.ps[1].x = 0.5
	go_on(s, two_hills(), 60)
	ok(s.m.clock < 4.1, "contested: the clock goes")
	# A kill inside the zone is worth 25 on top of the 100.
	var before := s.ps[0].score
	s.log.clear()
	SlamFight.hurt(s.m, s.ps, 0, 1, 120.0, 0, 1, s.ps[1].x, s.ps[1].y + 1.0, s.ps[1].z, s.log)
	SlamModes.rules(s.m, s.ps, s.pr, s.keys, two_hills(), flat_floor(), s.log)
	ok(s.ps[0].score >= before + 125, "the kill")

func test_respawn_waits() -> void:
	# The minimum of the mode, for as long as WAIT is held but not for ever, and back at once when it is let go.
	# A wall keeps the others from watching the place.
	var w := packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), box_of(-8.0, 0.0, -40.0, -7.0, 5.0, 40.0)])
	var spots: Array[SlamSpot] = [spot_of(1, 0, -15.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(2, 0, 0.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0)]
	var s := scene(K.M_ZONE)
	s.ps[0].active = 1
	s.ps[1].active = 1
	s.ps[1].team = 1
	SlamFight.hurt(s.m, s.ps, 1, 0, 150.0, 0, 1, 0.0, 1.0, 0.0, s.log)
	eq(s.ps[0].alive, 0, "down")
	near(s.ps[0].spawn_t, 3.0, 0.2, "the wait")
	s.keys[0] = K.WAIT
	go_on(s, spots, 240, 0, w)
	eq(s.ps[0].alive, 0, "held")
	s.keys[0] = 0
	go_on(s, spots, 1, 0, w)
	eq(s.ps[0].alive, 1, "let go")
	SlamFight.hurt(s.m, s.ps, 1, 0, 150.0, 0, 1, 0.0, 1.0, 0.0, s.log)
	# Just back, one is safe for a moment. (The original's test did not notice: there nobody went down a second time.)
	eq(s.ps[0].alive, 1, "safe")
	s.ps[0].safe_t = 0.0
	SlamFight.hurt(s.m, s.ps, 1, 0, 150.0, 0, 1, 0.0, 1.0, 0.0, s.log)
	eq(s.ps[0].alive, 0, "down again")
	s.keys[0] = K.WAIT
	# Three seconds to wait, and ten that one can put it off.
	go_on(s, spots, 775, 0, w)
	eq(s.ps[0].alive, 0, "thirteen seconds")
	go_on(s, spots, 10, 0, w)
	eq(s.ps[0].alive, 1, "not for ever")

func test_wound_heals() -> void:
	# Four seconds after the last hit, and it is gone a second later.
	var spots: Array[SlamSpot] = [spot_of(1, 0, -15.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0), spot_of(2, 0, 0.0, 0.0, 0.0, 0.0, 4.0, 3.0, 4.0)]
	var s := scene(K.M_ZONE)
	s.ps[0].active = 1
	s.ps[1].active = 1
	s.ps[1].team = 1
	# The second hit starts the wait again.
	for _n in 2:
		SlamFight.hurt(s.m, s.ps, 1, 0, 30.0, 0, 1, 0.0, 1.0, 0.0, s.log)
		var left := s.ps[0].hp
		go_on(s, spots, 230)
		eq(s.ps[0].hp, left, "not yet")
	go_on(s, spots, 80)
	eq(s.ps[0].hp, 100.0, "healed")

func test_control_zone_falls_in_parts() -> void:
	var s := control()
	# Two of them need a third less long than one alone.
	go_on(s, control_spots(), 360)
	ok(s.m.cap_a > 0.36 and s.m.cap_a < 0.39 and s.ps[0].obj_a == 1 and s.ps[2].obj_a == 0, "two at it")
	# They leave: the part that is finished stays theirs, the rest is lost.
	s.ps[0].z = 0.0
	s.ps[1].z = 0.0
	go_on(s, control_spots(), 200)
	near(s.m.cap_a, 0.3333, 0.001, "a part stays")
	eq(s.m.at_a, 3, "nobody in it")
	# Somebody of ours in it stops them.
	s.ps[0].z = -10.0
	s.ps[2].z = -9.0
	go_on(s, control_spots(), 60)
	near(s.m.cap_a, 0.3333, 0.001, "stopped")
	eq(s.m.at_a, 2, "both in it")
	s.ps[2].z = 30.0
	s.ps[1].z = -10.0
	var before := s.m.clock
	eq(go_on(s, control_spots(), 660, K.E_CAP), 2, "two more parts")
	ok(s.m.cap_a == 1.0 and s.m.clock > before + K.MORE_TIME - 12.0, "more time")
	s.ps[0].z = 10.0
	s.ps[1].z = 10.0
	go_on(s, control_spots(), 970)
	eq([s.m.phase, s.m.score_a, s.m.score_b], [2, 1, 0], "both")

func test_control_time() -> void:
	# The defenders win on time, but not while somebody still stands in a zone.
	var s := control()
	s.m.clock = 0.1
	go_on(s, control_spots(), 60)
	eq([s.m.phase, s.m.clock], [1, 0.0], "still in it")
	s.ps[0].z = 0.0
	s.ps[1].z = 0.0
	go_on(s, control_spots(), 1)
	eq([s.m.phase, s.m.score_b], [2, 1], "held")

func test_control_lives() -> void:
	# Coming back costs a life, and a side without lives is out once everybody is down.
	var s := control()
	s.ps[0].z = 0.0
	s.ps[1].z = 0.0
	s.m.lives_b = 1
	SlamFight.hurt(s.m, s.ps, 0, 2, 200.0, 0, 1, 0.0, 0.0, 0.0, s.log)
	eq(go_on(s, control_spots(), 420, K.E_SPAWN), 1, "back once")
	eq([s.ps[2].alive, s.m.lives_b, s.m.lives_a], [1, 0, K.LIVES], "a life less")
	ok(s.ps[2].x > 20.0, "defenders start from the far end")
	SlamFight.hurt(s.m, s.ps, 0, 2, 200.0, 0, 1, 0.0, 0.0, 0.0, s.log)
	eq(go_on(s, control_spots(), 420, K.E_SPAWN), 0, "nothing left")
	eq(s.m.phase, 1, "one still stands")
	SlamFight.hurt(s.m, s.ps, 0, 3, 200.0, 0, 1, 0.0, 0.0, 0.0, s.log)
	go_on(s, control_spots(), 1)
	eq([s.m.phase, s.m.score_a], [2, 1], "out")

# ---- What the host calls ----

func test_start_and_join() -> void:
	var s := one_each(K.M_ZONE)
	s.m.phase = 0
	s.ps[0].main = K.HORNET
	Slam.start(s.m, s.ps, s.pr, hills(), flat_floor(), s.log)
	eq([s.m.phase, s.m.phase_t, s.m.zone_t, s.ps[0].x, s.ps[1].x], [0, 6.0, K.HILL, -40.0, 40.0], "begun")
	eq([s.ps[0].ammo_a, s.ps[0].ammo_b, s.ps[0].nades, s.ps[0].tacs], [36, 12, 1, 1], "dressed")
	eq(s.ps[2].alive, 1, "nobody in seat 2: left alone")
	go_on(s, hills(), 359)
	eq(s.m.phase, 0, "six seconds")
	go_on(s, hills(), 1)
	eq(s.m.phase, 1, "live")
	# Seat 1 sees the place across the empty floor: whoever joins waits for it, and after two seconds comes in all the same.
	s.ps[2].active = 1
	s.ps[2].alive = 0
	Slam.join(s.m, s.ps, hills(), flat_floor(), 2, s.log)
	eq(s.ps[2].alive, 0, "it is watched")
	go_on(s, hills(), 122)
	eq(s.ps[2].alive, 1, "in after two seconds")
	# Nobody stands on it either.
	s.ps[0].z = 20.0
	s.ps[2].z = -20.0
	s.ps[3].active = 1
	s.ps[3].alive = 0
	Slam.join(s.m, s.ps, hills(), packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), box_of(-8.0, 0.0, -40.0, -7.0, 5.0, 40.0)]), 3, s.log)
	eq(s.ps[3].alive, 1, "nobody sees it: in at once")
	# In a mode of rounds one waits for the next.
	var r := round_on()
	r.ps[2].active = 1
	Slam.join(r.m, r.ps, bomb_spots(), flat_floor(), 2, r.log)
	eq(r.ps[2].alive, 0, "waits")

func test_drive_and_predict_agree() -> void:
	# A client that plays its own moves ahead comes to the same place as the server, gun and all, and its command is left as it was.
	var s := one_each(K.M_TEAM)
	s.ps[0].x = 0.0
	s.ps[1].x = 0.0
	s.ps[1].z = -30.0
	s.pr = air(K.NADES)
	var past := poses(K.PAST * K.SEATS)
	var mine := s.ps[0].clone()
	var them := poses(K.SEATS)
	var told := SlamLog.new()
	var hits := [0, 0]
	for n in 400:
		var c := cmd([K.SPRINT, K.SPRINT | K.CROUCH, K.JUMP, K.FIRE, K.ADS | K.FIRE, K.NADE][(n / 23) % 6], 1.0 if n < 200 else -1.0)
		c.seq = n
		c.yaw = 0.0
		c.view = float(s.m.tick)
		them[1] = SlamFight.pose(s.ps[1])
		told.clear()
		var was := c.clone()
		Slam.predict(mine, flat_floor(), c, 0, 0, them, told)
		ok(c.keys == was.keys and c.my == was.my, "the command is left alone")
		s.ps[1].hp = 100.0
		s.log.clear()
		Slam.drive(s.m, s.ps, past, s.pr, flat_floor(), c, 0, s.log)
		for e in told.list:
			hits[0] += 1 if e.kind == K.E_HIT else 0
		for e in s.log.list:
			hits[1] += 1 if e.kind == K.E_HIT else 0
		if mine.x != s.ps[0].x or mine.z != s.ps[0].z or mine.vz != s.ps[0].vz or mine.ammo_a != s.ps[0].ammo_a or mine.kick_p != s.ps[0].kick_p:
			ok(false, "apart in step %d" % n)
			break
		Slam.tick(s.m, s.ps, past, s.pr, s.keys, ends(), flat_floor(), s.log)
	ok(hits[0] > 3, "somebody is hit: %s" % str(hits))
	eq(hits[0], hits[1], "both see the same hits")

func test_whoever_has_to_stand() -> void:
	# Before a round nobody walks or shoots. Between two everybody may walk but not shoot.
	for phase: int in [0, 2, 1]:
		var s := one_each(K.M_TEAM)
		s.m.phase = phase
		var past := poses(K.PAST * K.SEATS)
		for _n in 20:
			Slam.drive(s.m, s.ps, past, s.pr, flat_floor(), cmd(K.FIRE, 1.0), 0, s.log)
		eq([s.ps[0].z != 0.0, s.ps[0].ammo_a < 32], [phase != 0, phase == 1], "phase %d" % phase)

func test_two_shoot_each_other() -> void:
	# Whoever fell in this step still does what they were about to do. In the next one not.
	var s := one_each(K.M_TEAM)
	var past := poses(K.PAST * K.SEATS)
	for i in 2:
		s.ps[i].x = 0.0
		s.ps[i].z = 4.0 - 8.0 * i
		s.ps[i].hp = 5.0
		s.ps[i].ads = 1.0
	for i in 8:
		past[(s.m.tick % K.PAST) * K.SEATS + i] = SlamFight.pose(s.ps[i])
	for i in 2:
		var c := cmd(K.FIRE | K.ADS)
		c.yaw = PI * i
		c.view = float(s.m.tick)
		Slam.drive(s.m, s.ps, past, s.pr, flat_floor(), c, i, s.log)
	eq([s.ps[0].alive, s.ps[1].alive, s.m.score_a, s.m.score_b], [0, 0, 1, 1], "both")
	eq(s.ps[0].run + s.ps[1].run, 0, "and neither is on a run")
	Slam.tick(s.m, s.ps, past, s.pr, s.keys, ends(), flat_floor(), s.log)
	eq(s.ps[0].fell, 0, "it is over for them")
	near(past[(s.m.tick % K.PAST) * K.SEATS].z, s.ps[0].z, 0.001, "the ring is written")

func test_throws_of_a_client() -> void:
	var p := nobody()
	var pr := air(K.NADES)
	var log := SlamLog.new()
	Slam.throw_out(p, 3, 1.5, pr, log)
	eq([pr[0].on, pr[0].kind], [1, K.T_FRAG], "a frag")
	near(pr[0].t, 1.5 - K.DT, 0.0001, "what is left of the fuse")
	Slam.throw_out(p, 6, 0.0, pr, log)
	eq([pr[1].on, pr[1].kind, pr[1].t], [1, K.T_STUN, K.TAC_FUSE], "a stun")
	log.clear()
	for _n in 120:
		Slam.roll_out(pr, flat_floor(), log)
	ok(pr[0].t <= 0.0 and pr[0].on == 1 and pr[0].y < 0.3 and log.n() > 0, "lies still, and has bounced")
	var long := Slam.burst(p, flat_floor(), K.T_STUN, 0.0, 0.1, -2.0)
	ok(long > 1.0 and p.stun_t == long, "stunned")
	eq(Slam.burst(p, flat_floor(), K.T_FRAG, 0.0, 0.1, -2.0), 0.0, "pushed")
	ok(p.vz > 0.0, "away from it")
	ok(Slam.burst(p, flat_floor(), K.T_FRAG, 0.0, 0.1, -20.0) < 0.0, "out of reach")
	p.alive = 0
	ok(Slam.burst(p, flat_floor(), K.T_FRAG, 0.0, 0.1, -1.0) < 0.0, "nothing for the dead")

func test_assist() -> void:
	var w := packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), box_of(-3.0, 0.0, -25.0, 3.0, 4.0, -24.0)])
	var p := nobody()
	var eye := p.eye()
	# Somebody ten metres ahead who goes to the right by 5 cm a frame.
	var him := func(z: float, slides: float) -> PackedFloat32Array: return PackedFloat32Array([0.0, 0.0, z, 1.8, 0.05, 0.0, 0.0, slides])
	var help := func(z: float, yaw: float, slides: float, busy: float) -> Vector3: return Slam.assist(w, p, eye.x, eye.y, eye.z, yaw, 0.0, 1.0, busy, K.DT, him.call(z, slides))
	var on: Vector3 = help.call(-10.0, 0.0, 0.0, 1.0)
	near(on.x, 0.58, 0.001, "slowed")
	ok(on.y < 0.0, "turned along to the right")
	eq(help.call(-10.0, 0.0, 0.0, 0.0).y, 0.0, "not while nobody does anything")
	eq(help.call(-10.0, 0.5, 0.0, 1.0), Vector3(1.0, 0.0, 0.0), "the sight is elsewhere")
	eq(help.call(-10.0, 0.0, -1.0, 1.0), Vector3(1.0, 0.0, 0.0), "in smoke")
	eq(help.call(-30.0, 0.0, 0.0, 1.0), Vector3(1.0, 0.0, 0.0), "behind a wall")
	ok(help.call(-10.0, 0.0, 9.0, 1.0).x > on.x, "less of somebody who slides")
	p.stun_t = 1.0
	eq(help.call(-10.0, 0.0, 0.0, 1.0), Vector3(1.0, 0.0, 0.0), "stunned")
