extends SlamTest
## Hands, shots, wounds and what is thrown: the tests of core/slam_tests.blood, core/world_tests.blood and core/kit_tests.blood about core/fight.blood, and a few more.

const K := SlamK
const Y := FightYard
const F := SlamFight

# ---- Hands ----

func test_a_press_that_comes_a_moment_too_early_still_counts() -> void:
	var log := SlamLog.new()
	# The rifle has just fired: one tap of reload has to wait for the bolt, then goes through.
	var p := Y.nobody()
	F.hands(p, Y.cmd(K.FIRE), 0, log)
	p.held = K.FIRE
	ok(p.fire_cd > 0.0, "the bolt is on its way")
	F.hands(p, Y.cmd(K.RELOAD), 0, log)
	p.held = K.RELOAD
	eq(p.reload_t, 0.0, "not yet")
	for i in 10:
		F.hands(p, Y.cmd(0), 0, log)
		p.held = 0
	ok(p.reload_t > 0.0, "then it reloads")
	# Holding the trigger does not break off a reload. Pulling it again does.
	p.held = K.FIRE
	F.hands(p, Y.cmd(K.FIRE), 0, log)
	ok(p.reload_t > 0.0, "a held trigger")
	p.held = 0
	F.hands(p, Y.cmd(K.FIRE), 0, log)
	eq(p.reload_t, 0.0, "a pulled trigger")

func test_a_guessed_step_fires_nothing_and_lets_go_of_nothing() -> void:
	var log := SlamLog.new()
	var p := Y.nobody()
	var g := Y.cmd(0)
	g.guess = 1
	p.want = K.FIRE
	p.want_t = F.EARLY
	eq(F.hands(p, g, 0, log), 0, "a guess")
	eq(F.hands(p, Y.cmd(0), 0, log), 1, "a move")
	# Neither once the key is up, nor once the fuse has burnt down. The first real move does it.
	p.cook = 0.1
	for i in 60:
		eq(F.hands(p, g, 0, log), 0, "a guess with a grenade")
	ok(p.cook > 0.0, "still in the hand")
	eq(F.hands(p, Y.cmd(K.NADE), 0, log), 3, "a move with a grenade")

func test_a_tactical_leaves_the_hand_a_moment_after_the_press() -> void:
	var log := SlamLog.new()
	var p := Y.nobody()
	var did := 0
	for i in 12:
		if F.hands(p, Y.cmd(K.TAC), 0, log) == 6:
			did += 1
	ok(did == 1 and p.tacs == 0, "once")
	# Guesses wait right before it: only a real move does it.
	var q := Y.nobody()
	var g := Y.cmd(0)
	g.guess = 1
	F.hands(q, Y.cmd(K.TAC), 0, log)
	for i in 60:
		eq(F.hands(q, g, 0, log), 0, "a guess")
	did = 0
	for i in 3:
		if F.hands(q, Y.cmd(0), 0, log) == 6:
			did += 1
	eq(did, 1, "the move after it")
	var r := Y.nobody()
	r.tacs = 0
	r.nades = 0
	F.hands(r, Y.cmd(K.TAC | K.NADE), 0, log)
	ok(r.tac_t == 0.0 and r.cook == 0.0, "an empty pocket does nothing")

func test_a_frag_goes_when_the_key_is_up_and_burns_in_the_hand() -> void:
	var log := SlamLog.new()
	var p := Y.nobody()
	for i in 60:
		eq(F.hands(p, Y.cmd(K.NADE), 0, log), 0, "held")
		p.held = K.NADE
	near(p.cook, K.FUSE - 59.0 * K.DT, 0.0001, "what the fuse has left")
	var n := 0
	while F.hands(p, Y.cmd(0), 0, log) != 3 and n < 100:
		n += 1
	ok(n >= 4 and n <= 6, "the hand opens %d steps later" % n)
	# Held for too long, it goes off in the hand.
	var q := Y.nobody()
	n = 0
	while F.hands(q, Y.cmd(K.NADE), 0, log) != 3 and n < 400:
		n += 1
	ok(absf(n * K.DT - K.FUSE) < 0.05, "after the whole fuse")

func test_whoever_left_the_second_gun_at_home_has_nothing_to_change_to() -> void:
	var log := SlamLog.new()
	var p := Y.nobody()
	p.second = K.NO_GUN
	F.hands(p, Y.cmd(K.SWAP), 0, log)
	ok(p.slot == 0 and p.swap_t == 0.0, "nothing happens")
	var q := Y.nobody()
	F.hands(q, Y.cmd(K.SWAP), 0, log)
	ok(q.slot == 1 and q.gun_id() == K.SIDEKICK and q.swap_t == SlamGuns.gun(K.SIDEKICK).raise, "the Sidekick")
	eq(Y.told(log, K.E_SWAP), 1, "told once")

func test_what_is_in_a_magazine_is_what_a_reload_puts_in() -> void:
	for id: int in [K.RIPSAW, K.HORNET, K.VERDICT, K.SIDEKICK]:
		var g := SlamGuns.gun(id)
		var log := SlamLog.new()
		for short: int in [1, g.mag]:
			var p := Y.nobody()
			p.main = id
			p.ammo_a = g.mag - short
			var took := 0.0
			var home := 0.0
			F.hands(p, Y.cmd(K.RELOAD), 0, log)
			while p.reload_t > 0.0:
				F.hands(p, Y.cmd(0), 0, log)
				took += K.DT
				if p.ammo_a < g.mag:
					home = took
			eq(p.ammo_a, g.mag, "full")
			near(took, g.reload, 0.04, "how long it takes")
			near(home, g.reload * (F.BOLTED if short == g.mag else g.seat), 0.04, "when the rounds count")

func test_a_held_trigger_fires_at_the_pace_of_the_gun() -> void:
	for id: int in [K.RIPSAW, K.HORNET, K.SIDEKICK]:
		var g := SlamGuns.gun(id)
		var log := SlamLog.new()
		var p := Y.nobody()
		p.main = id
		p.ammo_a = g.mag
		var shots := 0
		for i in 60:
			p.seq = i
			if F.hands(p, Y.cmd(K.FIRE), 0, log) == 1:
				shots += 1
				F.recoil(p)
			p.held = K.FIRE
		eq(shots, ceili(1.0 / g.gap - 0.01) if g.auto == 1 else 1, "shots in a second of gun %d" % id)
		eq(p.ammo_a, g.mag - shots, "one round each")
		ok(p.kick_p > 0.0 or g.auto == 0, "it climbs")

func test_the_sights_come_up_in_the_time_of_the_gun() -> void:
	for id: int in [K.RIPSAW, K.HORNET, K.VERDICT, K.SIDEKICK]:
		var log := SlamLog.new()
		var p := Y.nobody()
		p.main = id
		var n := 0
		while p.ads < 1.0 and n < 200:
			F.hands(p, Y.cmd(K.ADS), 0, log)
			n += 1
		near(n * K.DT, SlamGuns.gun(id).ads, 0.018, "gun %d" % id)

# ---- Bodies ----

func test_a_shot_at_a_leg_counts_where_the_leg_is() -> void:
	var p := Y.nobody()
	p.vx = 8.0
	var run := F.pose(p)
	# From the side, looking along -z from z = 5, at shin height.
	var behind := F.ray_body(run, -0.5, 0.3, 5.0, 0.0, 0.0, -1.0)
	ok(behind[0] < 6.0 and behind[1] == 0, "behind a runner")
	ok(F.ray_body(run, 0.5, 0.3, 5.0, 0.0, 0.0, -1.0)[0] >= SlamWorld.FAR, "not ahead of them")
	p.slide_t = 0.4
	p.height = 1.12
	ok(F.ray_body(F.pose(p), 0.6, 0.2, 5.0, 0.0, 0.0, -1.0)[0] < 6.0, "ahead of a slide")
	# Once it is over and they hardly move, the legs are under them again.
	p.slide_t = 0.0
	p.vx = 0.5
	ok(F.ray_body(F.pose(p), 0.6, 0.2, 5.0, 0.0, 0.0, -1.0)[0] >= SlamWorld.FAR, "under them again")
	# Head on it is no wider than before.
	ok(F.ray_body(run, 5.0, 0.3, 0.3, -1.0, 0.0, 0.0)[0] >= SlamWorld.FAR, "no wider head on")

func test_a_head_counts_as_a_head() -> void:
	var b := F.upright(0.0, 0.0, -10.0, 1.8)
	var head := F.ray_body(b, 0.0, 1.6, 0.0, 0.0, 0.0, -1.0)
	ok(head[1] == 2 and head[0] < 10.0, "head")
	var trunk := F.ray_body(b, 0.0, 1.1, 0.0, 0.0, 0.0, -1.0)
	ok(trunk[1] == 1 and trunk[0] < 10.0, "trunk")
	var legs := F.ray_body(b, 0.0, 0.4, 0.0, 0.0, 0.0, -1.0)
	ok(legs[1] == 0 and legs[0] < 10.0, "legs")
	ok(F.ray_body(b, 1.0, 1.1, 0.0, 0.0, 0.0, -1.0)[0] >= SlamWorld.FAR, "past them")

# ---- Shots ----

## Player 0 looks along -z from the origin with this gun, sights up, and fires once at bodies of the other side 10 and 13 metres away.
## What is left of each, and how much was told.
func in_line(id: int, w: SlamWorld) -> Array:
	var ps := Y.crowd(3)
	for i in 3:
		ps[i].team = 0 if i == 0 else 1
		ps[i].z = [0.0, -10.0, -13.0][i]
	ps[0].main = id
	ps[0].ads = 1.0
	# At the chest.
	ps[0].pitch = 0.0 - atan2(0.45, 10.0)
	var log := SlamLog.new()
	F.shoot(Y.match_of(K.M_ZONE), ps, [], w, 0, 0.0, log)
	return [ps[1].hp, ps[2].hp, log.n()]

func lane(solids: Array[SlamBrush]) -> SlamWorld:
	var all: Array[SlamBrush] = [Y.floor_of()]
	all.append_array(solids)
	return Y.packed(all)

func board(deep: float, flags: int) -> SlamBrush:
	return Y.box_of(-3.0, 0.0, -5.0 - deep, 3.0, 4.0, -5.0, flags)

func test_a_bullet_goes_on_through_a_body() -> void:
	var w := lane([])
	var v := in_line(K.VERDICT, w)
	ok(v[0] <= 0.0 and v[1] <= 0.0, "the Verdict takes down two in line")
	var r := in_line(K.RIPSAW, w)
	near(r[0], 82.0, 0.1, "the rifle, the first")
	ok(r[1] > 88.0 and r[1] < 93.0, "the rifle hurts the second")
	var h := in_line(K.HORNET, w)
	ok(h[0] < 85.0 and h[1] > 95.0 and h[1] < 98.5, "the Hornet hardly does")

func test_a_bullet_gets_through_something_soft_and_through_nothing_hard() -> void:
	var bare: float = in_line(K.RIPSAW, lane([]))[0]
	var thin: float = in_line(K.RIPSAW, lane([board(0.04, K.SOFT)]))[0]
	var thicker: float = in_line(K.RIPSAW, lane([board(0.2, K.SOFT)]))[0]
	ok(bare < thin - 2.0 and thin < thicker - 4.0 and thicker < 95.0, "with less behind it: %s %s %s" % [bare, thin, thicker])
	# Thirty centimetres stop a rifle and a Hornet, and not a Verdict, though nobody goes down through them at one blow.
	eq(in_line(K.RIPSAW, lane([board(0.3, K.SOFT)]))[0], 100.0, "the rifle stops")
	eq(in_line(K.HORNET, lane([board(0.2, K.SOFT)]))[0], 100.0, "the Hornet stops")
	var verdict: float = in_line(K.VERDICT, lane([board(0.3, K.SOFT)]))[0]
	ok(verdict > 25.0 and verdict < 60.0, "the Verdict goes through")
	# Stone is stone, however thin.
	for id: int in [K.RIPSAW, K.HORNET, K.VERDICT, K.SIDEKICK]:
		eq(in_line(id, lane([board(0.04, 0)]))[0], 100.0, "stone")
	# And two boards take twice as much.
	var far := board(0.04, K.SOFT)
	far.z0 = -7.04
	far.z1 = -7.0
	var two := in_line(K.RIPSAW, lane([board(0.04, K.SOFT), far]))
	ok(two[0] > thin + 2.0 and two[2] >= 4, "two boards")

## What one aimed shot of this gun takes from somebody `d` metres away when it is aimed `high` metres above the floor.
func one_shot(id: int, d: float, high: float) -> float:
	var ps := Y.crowd(2)
	ps[0].main = id
	ps[0].ads = 1.0
	ps[0].pitch = atan2(high - 1.66, d)
	ps[1].z = -d
	ps[1].hp = 1000.0
	F.shoot(Y.match_of(K.M_ZONE), ps, [], lane([]), 0, 0.0, SlamLog.new())
	return 1000.0 - ps[1].hp

func test_damage_over_distance_and_by_body_part() -> void:
	for id: int in [K.RIPSAW, K.HORNET, K.VERDICT, K.SIDEKICK]:
		var g := SlamGuns.gun(id)
		for d: float in [6.0, 14.0, 24.0, 40.0]:
			var body := SlamGuns.damage_at(g, d)
			near(one_shot(id, d, 1.1), body, 0.3, "gun %d, body at %d" % [id, d])
			near(one_shot(id, d, 1.62), body * g.head, 0.4, "gun %d, head at %d" % [id, d])
			near(one_shot(id, d, 0.4), body * g.legs, 0.3, "gun %d, legs at %d" % [id, d])

func test_every_gun_has_a_range_where_it_is_the_one_to_have() -> void:
	var quickest := func(id: int, d: float) -> float:
		var g := SlamGuns.gun(id)
		return (ceilf(100.0 / SlamGuns.damage_at(g, d)) - 1.0) * g.gap
	ok(quickest.call(K.HORNET, 8.0) < quickest.call(K.RIPSAW, 8.0), "the Hornet across a room")
	ok(quickest.call(K.HORNET, 18.0) > quickest.call(K.RIPSAW, 18.0), "the Ripsaw over a street")
	var v := SlamGuns.gun(K.VERDICT)
	ok(v.near * v.legs < 100.0 and v.far >= 100.0, "the Verdict needs one above the waist")

func test_with_friendly_fire_a_bullet_does_not_ask_whose_it_is() -> void:
	var w := Y.flat_floor()
	var log := SlamLog.new()
	for ff in 2:
		var m := Y.match_of(K.M_ZONE)
		m.ff = ff
		var ps := Y.crowd(2)
		ps[1].team = 0
		ps[0].ads = 1.0
		ps[0].score = 200
		ps[0].pitch = -0.05
		ps[1].z = -8.0
		for i in 6:
			F.shoot(m, ps, [], w, 0, 0.0, log)
		ok(ps[1].alive == 1 - ff and ps[0].kills == 0 and ps[0].score == 200 - ff * 50, "ff %d" % ff)

# ---- Back in time ----

## Seat 1 at `z` in front of seat 0 for the steps before `until`, and then at `then`.
func ring(x: float, z: float, until: int, then_x: float, then_z: float) -> Array[SlamPose]:
	var past: Array[SlamPose] = []
	for i in SlamK.PAST * SlamK.SEATS:
		past.append(F.upright(x, 0.0, z, 1.8) if i < until * SlamK.SEATS else F.upright(then_x, 0.0, then_z, 1.8))
	return past

func test_a_shot_at_what_is_on_the_screen_right_now_finds_everybody_there() -> void:
	# What lies behind the newest step is a whole ring old.
	var past := ring(30.0, 0.0, 64, 0.0, 0.0)
	past[(100 % K.PAST) * K.SEATS + 1] = F.upright(5.0, 0.0, 0.0, 1.8)
	eq(F.seen(past, 1, 100.0, 100).x, 5.0, "the newest")
	eq(F.seen(past, 1, 101.0, 100).x, 5.0, "past the newest")

func test_between_two_steps_one_sees_what_is_between_them() -> void:
	var past := ring(1.0, -5.0, 20, 2.0, -5.0)
	near(F.seen(past, 1, 19.25, 40).x, 1.25, 0.0001, "a quarter of the way")
	# Further than anybody runs in a step is somebody who came back elsewhere.
	past = ring(1.0, -5.0, 20, 9.0, -5.0)
	eq(F.seen(past, 1, 19.25, 40).x, 9.0, "at the new place")
	# What is handed out is a copy: changing it does not change what was.
	F.seen(past, 1, 50.0, 10).x = 77.0
	eq(past[10 * K.SEATS + 1].x, 1.0, "the ring")

func cut(view: float) -> float:
	var m := Y.match_of(K.M_ZONE)
	m.tick = 40
	var ps := Y.crowd(2)
	ps[0].x = -3.0
	ps[1].x = -3.0
	ps[1].z = -5.0
	ps[1].yaw = 3.14
	# Up to step 34 they stood a metre and a half away.
	F.swing(m, ps, ring(-3.0, -1.5, 35, -3.0, -5.0), Y.yard(), 0, view, SlamLog.new())
	return ps[1].hp

func test_a_knife_reaches_who_stood_there_on_the_attackers_screen() -> void:
	ok(cut(32.0) < 50.0, "on the screen")
	eq(cut(40.0), 100.0, "gone by now")
	# Nobody can look back further than 26 steps.
	ok(cut(0.0) < 50.0, "no further back")

func test_whoever_has_been_behind_cover_for_longer_is_safe_there() -> void:
	# Seat 1 went behind the wall at x = 3 with step 50. Seat 0 fires with step 54, and with step 64, always at what it saw at step 45.
	for late: int in [54, 64]:
		var m := Y.match_of(K.M_ZONE)
		m.tick = late
		var ps := Y.crowd(2)
		ps[0].ads = 1.0
		ps[0].x = -3.0
		ps[1].x = 8.0
		ps[1].z = -5.0
		ps[0].pitch = -0.1
		var past := ring(-3.0, -5.0, 50, 8.0, -5.0)
		if late == 64:
			for j in K.SEATS:
				past[j] = F.upright(8.0, 0.0, -5.0, 1.8)
		F.shoot(m, ps, past, Y.yard(), 0, 45.0, SlamLog.new())
		ok((ps[1].hp < 100.0) == (late == 54), "a shot with step %d" % late)

# ---- Wounds ----

## What a hit from the right does to the aim of whoever is hit, once it has run in.
func flinch(much: float) -> Vector2:
	var ps := Y.crowd(0)
	ps[1].x = 10.0
	var log := SlamLog.new()
	F.hurt(Y.match_of(K.M_ZONE), ps, 1, 0, much, 0, 1, 0.0, 1.0, 0.0, log)
	var most := 0.0
	var side := 0.0
	for i in 12:
		F.hands(ps[0], Y.cmd(0), 0, log)
		most = maxf(most, ps[0].kick_p)
		if absf(ps[0].kick_y) > absf(side):
			side = ps[0].kick_y
	return Vector2(most, side)

func test_a_wound_lifts_the_aim_a_little_and_the_same_every_time() -> void:
	var a := flinch(24.0)
	eq(flinch(24.0), a, "the same")
	# About a third of the width of a body at 20 m, never more than half a degree.
	ok(a.x > 0.002 and a.x < 0.0087, "up")
	ok(a.y > 0.0 and a.y < a.x, "away from it")
	var hard := flinch(90.0)
	ok(hard.x > a.x and hard.x < 0.0087, "a harder one")

func test_in_team_deathmatch_every_death_is_a_point_for_the_others() -> void:
	var log := SlamLog.new()
	var m := Y.match_of(K.M_TEAM)
	m.tick = 100
	m.limit = 50
	var ps := Y.crowd(0)
	# Seat 0 takes seat 1 down, seat 3 blows itself up, and a wound alone is worth nothing.
	F.hurt(m, ps, 0, 1, 200.0, 0, 1, 0.0, 0.0, 0.0, log)
	F.hurt(m, ps, 3, 3, 200.0, K.HOW_FRAG, 1, 0.0, 0.0, 0.0, log)
	F.hurt(m, ps, 5, 2, 40.0, 0, 1, 0.0, 0.0, 0.0, log)
	ok(m.score_a == 2 and m.score_b == 0 and ps[0].kills == 1 and ps[3].kills == 0, "two points")
	# Nobody goes down twice.
	F.hurt(m, ps, 0, 1, 200.0, 0, 1, 0.0, 0.0, 0.0, log)
	eq(m.score_a, 2, "not twice")
	m.mode = K.M_ZONE
	F.hurt(m, ps, 0, 5, 200.0, 0, 1, 0.0, 0.0, 0.0, log)
	ok(m.score_a == 2 and ps[5].alive == 0, "not in Hardpoint")

func test_who_gets_what_for_a_kill() -> void:
	var log := SlamLog.new()
	var m := Y.match_of(K.M_ZONE)
	var ps := Y.crowd(4)
	F.hurt(m, ps, 2, 1, 30.7, K.RIPSAW, 1, 0.0, 1.0, 0.0, log)
	F.hurt(m, ps, 0, 1, 105.0, K.VERDICT, 2 + F.THROUGH, 0.0, 1.0, 0.0, log)
	ok(ps[2].damage == 30 and ps[2].assists == 1 and ps[2].score == 25, "the one who helped")
	ok(ps[0].damage == 69 and ps[0].kills == 1 and ps[0].score == 100 and ps[0].run == 1, "the one who did it")
	ok(ps[1].deaths == 1 and ps[1].fell == 1 and ps[1].hp == 0.0 and ps[1].spawn_t == SlamModes.spawn_wait(K.M_ZONE), "the one who fell")
	var hit := log.list[1]
	ok(hit.kind == K.E_HIT and hit.v == 105 and hit.nx == 2.0 and hit.ny == 1.0 and hit.nz == 1.0, "the hit is told")
	var kill := log.list[2]
	ok(kill.kind == K.E_KILL and kill.v == K.VERDICT and kill.nx == 2.0 and kill.ny == 1.0, "the kill is told")
	# Whoever has only just come back is safe, and it is told.
	ps[3].safe_t = 0.3
	F.hurt(m, ps, 0, 3, 50.0, 0, 1, 0.0, 1.0, 0.0, log)
	ok(ps[3].hp == 100.0 and Y.told(log, K.E_SAFE) == 1, "safe")
	# And nobody is hurt once the round is over.
	m.phase = 2
	F.hurt(m, ps, 1, 0, 50.0, 0, 1, 0.0, 1.0, 0.0, log)
	eq(ps[0].hp, 100.0, "between two rounds")

func test_a_blow_from_behind_takes_down_and_one_from_the_front_does_not() -> void:
	for turned: float in [0.0, 3.14159]:
		var ps := Y.crowd(2)
		ps[1].z = -1.6
		ps[1].yaw = turned
		F.swing(Y.match_of(K.M_ZONE), ps, [], Y.flat_floor(), 0, 0.0, SlamLog.new())
		eq(ps[1].hp, 0.0 if turned == 0.0 else 35.0, "turned by %s" % turned)
		eq(ps[0].cut, 1, "it met somebody")
	var far := Y.crowd(2)
	far[1].z = -2.4
	F.swing(Y.match_of(K.M_ZONE), far, [], Y.flat_floor(), 0, 0.0, SlamLog.new())
	ok(far[1].hp == 100.0 and far[0].cut == 0, "out of reach")

# ---- What is thrown ----

## Seat 0 throws and seat 1, of the other side, stands `d` metres in front of it. Returns both and what flew, a moment after it went off.
func thrown(did: int, tac: int, d: float, pitch: float) -> Array:
	var w := Y.flat_floor()
	var m := Y.match_of(K.M_ZONE)
	var ps := Y.crowd(2)
	ps[0].tac = tac
	ps[0].pitch = pitch
	ps[1].z = 0.0 - d
	var pr := Y.things(2)
	var log := SlamLog.new()
	eq(F.lob(ps, pr, 0, did, 1.2, log), 0, "the first free place")
	for i in 125:
		log.clear()
		F.fly(m, ps, pr, w, log)
	return [ps, pr]

func test_a_stun_slows_whoever_is_near_and_smoke_stays_where_it_landed() -> void:
	var a := thrown(6, K.STUN, 9.0, -0.4)
	var hit: SlamPlayer = a[0][1]
	ok(hit.stun_t > 1.0 and hit.stun_t <= K.DAZE and hit.hp == 100.0 and a[1][0].on == 0, "the stun")
	var b := thrown(6, K.SMOKE, 9.0, -0.4)
	var cloud: SlamProj = b[1][0]
	ok(b[0][1].stun_t == 0.0 and cloud.on == 1 and cloud.kind == K.T_CLOUD and cloud.t > K.SMOKE_TIME - 2.0, "the smoke")

func test_a_smoke_goes_off_where_it_comes_down() -> void:
	var w := Y.flat_floor()
	for pitch: float in [-0.3, 0.3, 0.9]:
		var ps := Y.crowd(0)
		ps[0].tac = K.SMOKE
		ps[0].pitch = pitch
		ps[0].z = 40.0
		var pr := Y.things(1)
		var log := SlamLog.new()
		F.lob(ps, pr, 0, 6, 0.0, log)
		var n := 0
		while pr[0].kind == K.T_SMOKE and n < 400:
			F.fly(Y.match_of(K.M_ZONE), Y.crowd(0), pr, w, log)
			n += 1
		ok(pr[0].y < 0.6 and n < 168, "thrown at %s: y %s after %d" % [pitch, pr[0].y, n])

func test_a_frag_takes_down_whoever_stands_on_it_and_wounds_further_out() -> void:
	var m := Y.match_of(K.M_ZONE)
	var ps := Y.crowd(4)
	for i in 4:
		ps[i].team = 0 if i == 0 else 1
	ps[0].x = 30.0
	ps[1].x = -1.8
	ps[2].x = 4.5
	ps[3].x = 9.0
	var log := SlamLog.new()
	F.blast(m, ps, Y.flat_floor(), 0, 0.0, 0.9, 0.0, F.FRAG_REACH, F.FRAG_MOST, K.HOW_FRAG, log)
	ok(ps[1].alive == 0 and ps[0].kills == 1, "near")
	near(ps[2].hp, 100.0 - F.FRAG_MOST * (1.0 - 0.8 * sqrt(4.5 * 4.5 + 0.09 * 0.09) / F.FRAG_REACH), 0.01, "further out")
	ok(ps[2].vx > 0.0 and ps[2].vy > 0.0, "it is thrown away from it")
	ok(ps[3].hp == 100.0 and ps[3].vx == 0.0, "out of reach")
	# A wall keeps it off, and one of ours is not hurt, but whoever threw it is.
	var q := Y.crowd(3)
	q[0].x = 1.0
	q[2].x = -1.0
	q[1].x = 5.0
	F.blast(m, q, Y.yard(), 0, 0.0, 0.9, 0.0, F.FRAG_REACH, F.FRAG_MOST, K.HOW_FRAG, log)
	ok(q[1].hp == 100.0 and q[2].hp == 100.0 and q[0].alive == 0, "the wall, a friend, and oneself")

func test_what_ones_own_throw_does_to_ones_own_feet() -> void:
	var w := Y.flat_floor()
	var p := Y.nobody()
	p.x = 3.0
	eq(F.kicked(p, w, K.T_FRAG, 0.0, 0.1, 0.0), 0.0, "a push")
	ok(p.vx > 0.0 and p.vy > 0.0 and p.hp == 100.0, "away from it")
	var q := Y.nobody()
	q.x = 3.0
	var long := F.kicked(q, w, K.T_STUN, 0.0, 0.1, 0.0)
	ok(long > 1.0 and long < K.DAZE and q.stun_t == long and q.vx == 0.0, "a stun")
	q.x = 20.0
	ok(F.kicked(q, w, K.T_STUN, 0.0, 0.1, 0.0) < 0.0 and F.kicked(q, w, K.T_FRAG, 0.0, 0.1, 0.0) < 0.0, "out of reach")

func test_a_throw_without_a_free_place_is_lost() -> void:
	var ps := Y.crowd(1)
	var pr := Y.things(2)
	var log := SlamLog.new()
	eq(F.lob(ps, pr, 0, 3, 2.0, log), 0, "first")
	eq(F.lob(ps, pr, 0, 6, 2.0, log), 1, "second")
	eq(F.lob(ps, pr, 0, 3, 2.0, log), 2, "third")
	ok(pr[0].kind == K.T_FRAG and pr[0].t == 2.0 and pr[1].kind == K.T_STUN and pr[1].t == K.TAC_FUSE and Y.told(log, K.E_THROW) == 2, "what they are")
