extends MoveTest
## Movement: those tests of core/slam_tests.blood that are about how a body moves.

const JUMP := SlamK.JUMP
const CROUCH := SlamK.CROUCH
const SPRINT := SlamK.SPRINT

func test_running_is_faster_than_walking_and_a_slide_is_faster_still() -> void:
	var w := yard()
	var a := at_place(-3.0, 0.0, 0.0)
	var b := a.clone()
	hold(a, w, cmd(0, 1.0), 40)
	hold(b, w, cmd(SPRINT, 1.0), 40)
	ok(pace(b) > pace(a) + 1.5, "a run beats a walk")
	hold(b, w, cmd(CROUCH, 1.0), 2)
	ok(pace(b) > 8.2, "and a slide beats a run")
	ok(b.slide_t > 0.0, "it slides")

func test_a_body_squeezed_between_a_floor_and_a_ceiling_can_always_walk_out_again() -> void:
	var w := packed([box_of(-20.0, -1.0, -20.0, 20.0, 0.0, 20.0), box_of(-1.0, 1.1, -1.0, 1.0, 3.0, 1.0)])
	var p := nobody()
	p.height = 1.12
	hold(p, w, cmd(CROUCH, 1.0), 80)
	ok(p.z < -2.0, "out it walks")
	var up := nobody()
	up.height = 1.12
	hold(up, w, cmd(CROUCH | JUMP, 0.0), 30)
	ok(up.y < 0.1, "and nobody jumps into the ceiling")

## Metres a second over `n` steps of a run on open ground, sliding every `every` steps, up again `up` steps later and a jump `jump` steps after that. 0 for `every` never slides, 0 for `jump` never jumps.
func _pace_of(w: SlamWorld, every: int, up: int, jump: int, n: int) -> float:
	var p := nobody()
	p.z = 190.0
	hold(p, w, cmd(SPRINT, 1.0), 30)
	var from := p.z
	for i in n:
		var t := i % (every if every > 0 else 1)
		var low := every > 0 and t < up
		var hop := every > 0 and jump > 0 and t >= up + jump and t < up + jump + 2
		hold(p, w, cmd(SPRINT | (CROUCH if low else 0) | (JUMP if hop else 0), 1.0), 1)
	return (from - p.z) / (n * SlamK.DT)

func test_the_rhythm_of_slides_pays() -> void:
	var w := packed([box_of(-50.0, -1.0, -200.0, 50.0, 0.0, 200.0)])
	var plain := _pace_of(w, 0, 0, 0, 900)
	ok(plain > 6.3 and plain < 6.7, "a plain run: %.3f" % plain)
	# One slide every 1.4 seconds, up again within a third of a second and a jump right after. Quicker hands do not make it any faster.
	var good := _pace_of(w, 84, 12, 2, 900)
	ok(good > plain * 1.06 and good < plain * 1.1, "slide, crouch, jump on the beat is the quickest: %.3f" % good)
	for every: int in [80, 100, 130]:
		for up: int in [7, 12, 17]:
			var v := _pace_of(w, every, up, 2, 900)
			ok(v > plain * 1.04 and v < good * 1.02, "every %d, up after %d: %.3f" % [every, up, v])
	# Without the jump, or with one too late to finish the cancel, one has only had the slide.
	ok(_pace_of(w, 84, 12, 0, 900) < plain * 1.04 and _pace_of(w, 84, 12, 20, 900) < plain * 1.04, "leaving out the jump gives most of it away")
	# Up too late, one has only had the slide.
	ok(_pace_of(w, 84, 24, 2, 900) < good * 0.98 and _pace_of(w, 84, 36, 2, 900) < good * 0.98, "up too late")
	# A thumb that comes a moment too soon loses a little, and not the whole chain.
	for every: int in [76, 78, 80]:
		var v := _pace_of(w, every, 12, 2, 900)
		ok(v > plain * 1.02 and v < good * 1.01, "a little too soon, every %d: %.3f" % [every, v])
	# And sliding before the legs are back is slower than not sliding at all, at any speed of the thumb.
	for every: int in [8, 12, 18, 25, 33, 42, 50, 58, 64, 70]:
		for up: int in [2, 6, 12, 20]:
			if up < every:
				ok(_pace_of(w, every, up, 0, 900) < plain and _pace_of(w, every, up, 2, 900) < plain, "mashing every %d, up after %d" % [every, up])

func test_breaking_a_slide_off() -> void:
	var w := yard()
	var p := at_place(-3.0, 0.0, 45.0)
	hold(p, w, cmd(SPRINT, 1.0), 60)
	ok(p.sprint == 1.0 and pace(p) < 6.6, "a run")
	var late := p.clone()
	# Let go too early: it goes on for as long as it has to.
	hold(p, w, cmd(CROUCH | SPRINT, 1.0), 2)
	hold(p, w, cmd(SPRINT, 1.0), 1)
	ok(p.slide_t > 0.0, "too early to break it off")
	hold(p, w, cmd(SPRINT, 1.0), 4)
	ok(p.slide_t == 0.0 and p.slid == 3 and p.sprint < 0.7 and pace(p) < 6.6, "broken off in time")
	# The jump that finishes it leaves the feet on the floor and gives the speed back.
	var hopped := hold(p, w, cmd(JUMP | SPRINT, 1.0), 2)
	ok(hopped < 0.01 and p.ground == 1 and p.slid == 2 and pace(p) > 7.4, "the jump finishes it")
	hold(late, w, cmd(CROUCH | SPRINT, 1.0), 24)
	hold(late, w, cmd(SPRINT, 1.0), 2)
	ok(late.slide_t == 0.0 and late.slid == 0, "broken off too late")
	var up := hold(late, w, cmd(JUMP | SPRINT, 1.0), 2)
	ok(up < 0.01 and pace(late) < 6.6, "gives no speed")
	# Too late for that, a jump is a jump.
	var slow := late.clone()
	hold(slow, w, cmd(SPRINT, 1.0), 20)
	hold(slow, w, cmd(JUMP | SPRINT, 1.0), 6)
	eq(slow.ground, 0, "a jump is a jump")
	# One who only stops running still has to get the gun up.
	var q := p.clone()
	q.sprint = 0.0
	eq(SlamFight.hands(q, cmd(SlamK.FIRE, 0.0), 0, SlamLog.new()), 1, "the gun is up at once")
	hold(p, w, cmd(SPRINT, 1.0), 40)
	hold(p, w, cmd(CROUCH | SPRINT, 1.0), 10)
	ok(p.slide_t > 0.0 and p.slid == 0, "right after another one it is a weak one")
	hold(p, w, cmd(SPRINT, 1.0), 2)
	hold(p, w, cmd(JUMP | SPRINT, 1.0), 2)
	ok(p.slide_t == 0.0 and p.slid == 0 and pace(p) < 6.6, "which keeps no speed")

func test_a_slide_goes_low_and_fast_and_nothing_makes_anybody_faster_than_that() -> void:
	var w := packed([box_of(-50.0, -1.0, -300.0, 50.0, 0.0, 300.0)])
	var p := at_place(0.0, 0.0, 290.0)
	hold(p, w, cmd(SPRINT, 1.0), 40)
	hold(p, w, cmd(CROUCH, 1.0), 8)
	ok(p.height < 1.2 and pace(p) > 7.8 and pace(p) < 8.7, "low and fast")
	# Any keys at all for ten thousand steps.
	var q := at_place(0.0, 0.0, 290.0)
	var most := 0.0
	var seed := 7
	for i in 10000:
		if i % 5 == 0:
			seed = SlamK.scramble(seed + i)
		if q.z < -280.0:
			q.z = 290.0
		if q.x > 40.0 or q.x < -40.0:
			q.x = 0.0
		var c := cmd(SPRINT | (CROUCH if seed & 1 == 1 else 0) | (JUMP if seed & 6 == 6 else 0), 1.0)
		c.mx = 1.0 if seed & 24 == 24 else (-1.0 if seed & 24 == 8 else 0.0)
		hold(q, w, c, 1)
		most = maxf(most, pace(q))
	ok(most > 8.0 and most < 8.7, "the most: %.3f" % most)

func test_a_slide_and_a_jump_throw_the_gun_off() -> void:
	var w := yard()
	var g := SlamGuns.gun(0)
	var p := at_place(-3.0, 0.0, 45.0)
	p.ads = 1.0
	var still := SlamGuns.cone(p, g)
	var j := p.clone()
	hold(j, w, cmd(JUMP, 0.0), 2)
	var first := SlamGuns.cone(j, g)
	ok(first > still + 0.006, "a jump throws it off")
	hold(j, w, cmd(0, 0.0), 52)
	ok(j.ground == 1 and absf(SlamGuns.cone(j, g) - still) < 0.0001, "a moment on the feet brings it back")
	hold(j, w, cmd(JUMP, 0.0), 2)
	ok(SlamGuns.cone(j, g) > first + 0.0004, "the next one throws it off more")
	p.ads = 0.0
	hold(p, w, cmd(SPRINT, 1.0), 40)
	hold(p, w, cmd(CROUCH, 1.0), 10)
	p.ads = 1.0
	ok(SlamGuns.cone(p, g) > first, "and a slide as well")
	hold(p, w, cmd(0, 0.0), 24)
	eq(p.loose, 0.0, "settled")

func test_jump_after_jump_gets_lower_and_a_rest_brings_it_back() -> void:
	var w := yard()
	var p := at_place(-3.0, 0.0, 0.0)
	var first := hold(p, w, cmd(JUMP, 0.0), 45)
	hold(p, w, cmd(0, 0.0), 1)
	var second := hold(p, w, cmd(JUMP, 0.0), 45)
	ok(first > 1.0 and first < 1.3, "the first: %.3f" % first)
	ok(second < first * 0.85, "the second: %.3f" % second)
	hold(p, w, cmd(0, 0.0), 60)
	ok(hold(p, w, cmd(JUMP, 0.0), 45) > first * 0.98, "after a rest")

func test_a_stun_keeps_one_from_running_and_sliding_until_it_has_worn_off() -> void:
	var w := yard()
	var p := at_place(-3.0, 0.0, 45.0)
	p.stun_t = 1.5
	hold(p, w, cmd(SPRINT, 1.0), 40)
	ok(pace(p) < 3.5, "slow")
	hold(p, w, cmd(SPRINT, 1.0), 90)
	ok(pace(p) > 6.2, "and back to a run")

func test_tapping_jump_makes_nobody_faster_and_lifts_no_higher_than_holding_it() -> void:
	var w := yard()
	var p := at_place(-3.0, 0.0, 48.0)
	var fast := 0.0
	var top := p.y
	for i in 600:
		top = maxf(top, hold(p, w, cmd(SPRINT | JUMP if i % 3 == 0 else SPRINT, 1.0), 1))
		fast = maxf(fast, pace(p))
	ok(fast > 5.5 and fast < 6.7, "the most speed: %.3f" % fast)
	ok(top < 1.3, "the most height: %.3f" % top)

func test_a_jump_out_of_a_slide_keeps_the_speed_of_the_slide() -> void:
	var w := yard()
	var p := at_place(-3.0, 0.0, 45.0)
	hold(p, w, cmd(SPRINT, 1.0), 30)
	hold(p, w, cmd(CROUCH, 1.0), 12)
	var was := pace(p)
	hold(p, w, cmd(JUMP | SPRINT, 1.0), 3)
	eq(p.ground, 0, "in the air")
	ok(pace(p) > minf(was, 7.6) - 0.4, "with its speed")

func test_a_jump_asked_for_just_above_the_floor_happens_on_the_floor() -> void:
	var w := yard()
	var a := at_place(-3.0, 0.45, 0.0)
	a.vy = -6.0
	a.ground = 0
	var b := a.clone()
	b.y = 1.4
	hold(a, w, cmd(JUMP, 0.0), 1)
	var high := hold(a, w, cmd(0, 0.0), 30)
	ok(high > 0.9 and high < 1.3, "it happens: %.3f" % high)
	hold(b, w, cmd(JUMP, 0.0), 1)
	ok(hold(b, w, cmd(0, 0.0), 30) < 1.41, "and one further up not at all")

func test_backing_off_is_slower_than_coming_on() -> void:
	var w := yard()
	var a := at_place(-3.0, 0.0, 0.0)
	var b := a.clone()
	hold(a, w, cmd(0, 1.0), 40)
	hold(b, w, cmd(0, -1.0), 40)
	ok(pace(b) < pace(a) * 0.9)

func test_a_crate_can_be_climbed_and_a_ramp_walked() -> void:
	var w := yard()
	var p := at_place(0.0, 0.0, -4.0)
	hold(p, w, cmd(0, 1.0), 20)
	ok(p.y < 0.01 and p.z > -6.0, "the crate stops a walker")
	hold(p, w, cmd(JUMP, 1.0), 40)
	ok(p.y > 1.15, "and is climbed")
	var q := at_place(-5.0, 0.0, 0.0)
	hold(q, w, west(0, 1.0), 40)
	ok(q.y > 0.5 and q.ground == 1, "up the ramp")

func test_a_shoulder_that_just_catches_on_a_corner_slips_past_it() -> void:
	var w := yard()
	var p := at_place(1.24, 0.0, -4.0)
	var q := p.clone()
	q.x = 1.0
	hold(p, w, cmd(SPRINT, 1.0), 50)
	hold(q, w, cmd(SPRINT, 1.0), 50)
	ok(p.z < -8.0 and p.y < 0.01, "past it")
	ok(q.z > -5.7, "and more than a shoulder stops")

func test_two_crates_side_by_side_stop_a_runner_at_the_nearer_one() -> void:
	for side in 2:
		var left := -6.8 if side == 0 else -6.86
		var right := -6.86 if side == 0 else -6.8
		var w := packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), box_of(-2.0, 0.0, -8.0, 0.0, 2.0, left), box_of(0.0, 0.0, -8.0, 2.0, 2.0, right)])
		for i in 24:
			var p := at_place(0.0, 0.0, i * -0.01)
			var free := true
			for n in 90:
				hold(p, w, cmd(SPRINT, 1.0), 1)
				free = free and SlamWorld.fits(w, p.x, p.y + 0.01, p.z, p.height - 0.02)
			ok(free, "never inside one")
			ok(p.z < -6.4, "right at it")

func test_nobody_ends_up_inside_a_wall() -> void:
	var w := yard()
	var dice := RandomNumberGenerator.new()
	for s in 40:
		dice.seed = s
		var p := at_place(-3.0, 0.0, 0.0)
		for i in 60:
			var c := cmd(dice.randi() % 8, dice.randi() % 3 - 1.0, (dice.randi() % 63) / 10.0)
			c.mx = dice.randi() % 3 - 1.0
			hold(p, w, c, 6)
			ok(SlamWorld.fits(w, p.x, p.y + 0.01, p.z, p.height - 0.02) and p.y > -0.01, "dice %d, move %d, at (%.3f, %.3f, %.3f)" % [s, i, p.x, p.y, p.z])
