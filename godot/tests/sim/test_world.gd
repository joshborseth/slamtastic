extends MoveTest
## Ground, turned and round solids, water, and the grid that finds them: core/world_tests.blood, but for what is about guns, wounds and spawns, which belongs to those.

const JUMP := SlamK.JUMP
const CROUCH := SlamK.CROUCH
const SPRINT := SlamK.SPRINT

## Ground of 40 by 40 m whose height is `rise` metres for each metre toward +x, from x = 2 on.
func _meadow(rise: float) -> SlamWorld:
	var heights: PackedFloat32Array = []
	for i in 1681:
		heights.append(maxf(i % 41 - 20.0 - 2.0, 0.0) * rise)
	return packed([], heights, 40)

func test_a_slope_is_walked_up_and_down_without_leaving_the_ground() -> void:
	var w := _meadow(0.7)
	var p := at_place(0.0, 0.0, 0.0)
	hold(p, w, east(SPRINT, 1.0), 90)
	ok(p.x > 8.0 and absf(p.y - (p.x - 2.0) * 0.7) < 0.02 and p.ground == 1, "up")
	for i in 60:
		hold(p, w, west(SPRINT, 1.0), 1)
		eq(p.ground, 1, "on the ground on the way down")
		near(p.y, w.land_at(p.x, p.z), 0.001, "right on it")

func test_uphill_is_slower_and_a_slide_downhill_goes_further_and_faster() -> void:
	var w := _meadow(0.7)
	var up := at_place(3.0, 0.7, 0.0)
	var flat := at_place(-18.0, 0.0, 5.0)
	hold(up, w, east(0, 1.0), 60)
	hold(flat, w, east(0, 1.0), 60)
	ok(pace(flat) > pace(up) * 1.1, "uphill is slower")
	var a := at_place(18.0, 11.2, 0.0)
	a.vx = -7.6
	var b := at_place(0.0, 0.0, 5.0)
	b.vx = -7.6
	hold(a, w, west(CROUCH, 1.0), 50)
	hold(b, w, west(CROUCH, 1.0), 50)
	ok(a.slide_t > 0.0 and a.vx < -10.5, "downhill it goes on")
	ok(b.slide_t <= 0.0, "on the flat it is over")

func test_what_is_too_steep_cannot_be_climbed_and_lets_nobody_stand() -> void:
	var w := _meadow(1.6)
	var p := at_place(0.0, 0.0, 0.0)
	hold(p, w, east(SPRINT, 1.0), 120)
	ok(p.y < 0.3 and p.x < 2.4, "not walking")
	for i in 6:
		hold(p, w, east(JUMP, 1.0), 20)
		hold(p, w, east(0, 1.0), 25)
	ok(p.y < 1.6, "not jumping")
	var q := at_place(12.0, 16.0, 0.0)
	q.ground = 0
	hold(q, w, east(0, 0.0), 180)
	ok(q.y < 0.01 and q.ground == 1, "and one slips down it")

func test_someone_wedged_between_two_steep_slopes_can_jump_out() -> void:
	var heights: PackedFloat32Array = []
	for i in 1681:
		heights.append(absf(i % 41 - 20.0) * 1.8)
	var w := packed([], heights, 40)
	var p := at_place(0.3, 3.0, 0.0)
	p.ground = 0
	hold(p, w, cmd(0, 0.0), 200)
	eq(p.ground, 1)

func test_a_ray_meets_the_ground_where_it_is_with_the_slope_it_has() -> void:
	var w := _meadow(0.5)
	var down := SlamWorld.cast(w, 10.0, 20.0, 0.3, 0.0, -1.0, 0.0, SlamWorld.FAR, 0)
	ok(down.hit == 1 and down.brush == SlamWorld.ON_GROUND and absf(down.t - 16.0) < 0.01, "from above")
	ok(absf(down.nx + 0.4472) < 0.001 and absf(down.ny - 0.8944) < 0.001, "its slope")
	var along := SlamWorld.cast(w, -10.0, 1.0, 0.3, 1.0, 0.0, 0.0, SlamWorld.FAR, 0)
	ok(along.hit == 1 and absf(along.t - 14.0) < 0.01, "along")
	eq(SlamWorld.cast(w, -10.0, 30.0, 0.3, 1.0, 0.0, 0.0, SlamWorld.FAR, 0).hit, 0, "over it")

func test_a_grenade_comes_to_rest_on_a_slope_or_at_its_foot_never_under_it() -> void:
	var w := _meadow(0.5)
	var f := SlamFlight.new()
	f.x = 12.0
	f.y = 8.0
	f.vx = 3.0
	f.vz = 1.0
	for i in 400:
		SlamWorld.bounce(w, f, 0.07, 0.42)
		ok(f.y > w.land_at(f.x, f.z) + 0.06, "above the ground in step %d" % i)

## A floor, and a wall turned by an eighth of a circle, 12 m long, 1 m thick and 5 m high.
func _slanted() -> SlamWorld:
	return packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), solid_of(-6.0, 0.0, -0.5, 6.0, 5.0, 0.5, 5, 0.7853982), solid_of(8.0, 0.0, -1.0, 12.0, 1.0, 1.0, 5, 0.5)])

func test_a_turned_wall_turns_a_ray_and_a_walker_and_carries_both_on_its_top() -> void:
	var w := _slanted()
	var h := SlamWorld.cast(w, 0.0, 1.0, 10.0, 0.0, 0.0, -1.0, 50.0, 0)
	ok(h.hit == 1 and h.brush == 1 and absf(h.t - (10.0 - 0.7071)) < 0.01, "a ray meets it")
	ok(absf(h.nx - 0.7071) < 0.001 and absf(h.nz - 0.7071) < 0.001, "the way it faces")
	# Walking straight at it slides along instead of sticking.
	var p := at_place(1.0, 0.0, 4.0)
	hold(p, w, cmd(0, 1.0), 90)
	ok(p.x > 2.5 and SlamWorld.fits(w, p.x, 0.01, p.z, 1.8), "along it")
	var q := at_place(0.0, 5.0, 0.0)
	hold(q, w, cmd(0, 0.0), 10)
	ok(q.ground == 1 and absf(q.y - 5.0) < 0.001, "on its top")

func test_a_turned_crate_can_be_climbed() -> void:
	var w := _slanted()
	var p := at_place(10.0, 0.0, 3.2)
	hold(p, w, cmd(0, 1.0), 40)
	ok(p.y < 0.01, "not by walking")
	hold(p, w, cmd(JUMP, 1.0), 30)
	ok(p.y > 0.95, "with a jump")

## A floor and a round tower with a radius of 4 m.
func _tower() -> SlamWorld:
	return packed([box_of(-50.0, -1.0, -50.0, 50.0, 0.0, 50.0), solid_of(-4.0, 0.0, -4.0, 4.0, 6.0, 4.0, 6, 0.0)])

func test_a_round_tower_is_round_to_rays_and_to_shoulders() -> void:
	var w := _tower()
	var h := SlamWorld.cast(w, 2.0, 1.0, 10.0, 0.0, 0.0, -1.0, 50.0, 0)
	ok(h.hit == 1 and absf(h.t - (10.0 - 3.4641)) < 0.01 and absf(h.nx - 0.5) < 0.001, "its side")
	var top := SlamWorld.cast(w, 1.0, 9.0, 1.0, 0.0, -1.0, 0.0, 50.0, 0)
	ok(absf(top.t - 3.0) < 0.001 and top.ny > 0.99, "its top")
	eq(SlamWorld.cast(w, 3.5, 1.0, 10.0, 0.0, 0.0, -1.0, 7.5, 0).hit, 0, "past it")
	var p := at_place(1.0, 0.0, 6.0)
	hold(p, w, cmd(0, 1.0), 200)
	ok(p.z < 0.0 and SlamK.len2(p.x, p.z) > 4.33, "a walker goes around it")

func test_someone_who_runs_along_a_round_wall_goes_around_it() -> void:
	var w := _tower()
	var p := at_place(4.4, 0.6, 0.6)
	p.ground = 0
	p.vz = -8.0
	for i in 60:
		# Looks where it goes, as a player would.
		hold(p, w, cmd(SPRINT, 1.0, atan2(-p.vx, -p.vz)), 1)
	ok(p.y < 1.0)

func test_deep_water_slows_then_drowns() -> void:
	var w := packed([box_of(-50.0, -9.0, -50.0, 50.0, -8.0, 50.0), box_of(-50.0, -1.0, -50.0, 0.0, 0.0, 50.0)], [], 0, 0.7)
	var wading := at_place(-10.0, 0.0, 0.0)
	hold(wading, w, cmd(0, 1.0), 40)
	ok(wading.wet > 0.69 and pace(wading) < 4.8 and wading.deep_t == 0.0, "it slows")
	var p := at_place(5.0, 1.0, 0.0)
	p.ground = 0
	hold(p, w, cmd(0, 0.0), 100)
	ok(p.deep_t > 1.0 and p.vy > -2.6, "it drowns")

func test_the_grid_finds_what_a_look_at_everything_finds() -> void:
	var dice := RandomNumberGenerator.new()
	for s in 8:
		dice.seed = s
		var solids: Array[SlamBrush] = []
		for i in 120:
			var x := (dice.randi() % 1000) / 10.0 - 50.0
			var z := (dice.randi() % 1000) / 10.0 - 50.0
			var y := (dice.randi() % 60) / 10.0
			var kind := dice.randi() % 7
			var wide := (dice.randi() % 80) / 10.0 + 0.1
			var deep := wide if kind == 6 else (dice.randi() % 80) / 10.0 + 0.1
			var b := solid_of(x, y, z, x + wide, y + (dice.randi() % 50) / 10.0 + 0.1, z + deep, kind, (dice.randi() % 63) / 10.0)
			if i % 4 == 0:
				b.flags = SlamK.SHOT
			solids.append(b)
		var w := packed(solids)
		for i in 150:
			var ox := (dice.randi() % 1200) / 10.0 - 60.0
			var oz := (dice.randi() % 1200) / 10.0 - 60.0
			var oy := (dice.randi() % 80) / 10.0
			var yaw := (dice.randi() % 628) / 100.0
			var up := (dice.randi() % 200) / 100.0 - 1.0
			var flat := sqrt(1.0 - up * up)
			var dx := cos(yaw) * flat
			var dz := sin(yaw) * flat
			# The same question without the grid.
			var all := SlamHit.new()
			all.t = 90.0
			for n in w.count:
				w._strike(n, ox, oy, oz, dx, up, dz, SlamWorld._over_one(dx), SlamWorld._over_one(up), SlamWorld._over_one(dz), 0, all)
			near(SlamWorld.cast(w, ox, oy, oz, dx, up, dz, 90.0, 0).t, all.t, 0.001, "dice %d, ray %d" % [s, i])
			var free := true
			for n in w.count:
				var b := w.solid(n)
				if b.flags & SlamK.SHOT == 0 and SlamWorld.over(b, ox, oz) and oy + 1.8 - 0.000001 > b.y0 and oy < SlamWorld.top_at(b, ox, oz) - 0.002:
					free = false
			eq(SlamWorld.fits(w, ox, oy, oz, 1.8), free, "dice %d, body %d" % [s, i])

func test_what_only_stops_bullets_lets_a_body_through() -> void:
	var post := box_of(3.0, 0.0, -2.0, 3.4, 3.0, 2.0)
	var thin := post.clone()
	thin.flags = SlamK.SHOT
	var floor_ := box_of(-20.0, -1.0, -20.0, 20.0, 0.0, 20.0)
	var solid := packed([floor_, post])
	var w := packed([floor_, thin])
	var p := at_place(0.0, 0.0, 0.0)
	var q := at_place(0.0, 0.0, 0.0)
	hold(p, w, east(SPRINT, 1.0), 90)
	hold(q, solid, east(SPRINT, 1.0), 90)
	ok(p.x > 5.0 and q.x < 3.0, "a body")
	near(SlamWorld.cast(w, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 20.0, SlamK.THIN | SlamK.CLIP).t, 3.0, 0.001, "a bullet")

func test_a_low_opening_up_on_a_ledge_is_climbed_into_with_the_head_down() -> void:
	var w := packed([box_of(-20.0, -1.0, -20.0, 20.0, 0.0, 20.0), box_of(-3.0, 0.0, -8.0, 3.0, 1.2, -2.0), box_of(-3.0, 2.5, -8.0, 3.0, 4.0, -2.0)])
	var p := at_place(0.0, 0.0, -1.2)
	hold(p, w, cmd(JUMP, 1.0), 60)
	ok(p.y > 1.19 and p.z < -2.3 and p.height < 1.3, "in")
	# Out at the other end one stands up again by oneself.
	hold(p, w, cmd(0, 1.0), 260)
	ok(p.y < 0.1 and p.z < -8.0 and p.height > 1.79, "and out")

func test_a_ray_meets_a_ramp_at_its_slope() -> void:
	var h := SlamWorld.cast(yard(), -9.0, 5.0, 0.0, 0.0, -1.0, 0.0, 50.0, 0)
	ok(h.hit == 1 and absf(h.t - 4.0) < 0.01 and h.ny > 0.9 and h.nx > 0.2)
