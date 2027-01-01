extends HandsTest
## The camera: where it stands, where it points, how wide it is, and what it does when one falls.

var eyes: Eyes

func look(frames: int = 1) -> void:
	for i in frames:
		view.eyes = eyes.choose()
		eyes._process(1.0 / 60.0)

func up() -> void:
	begin()
	eyes = (load("res://game/eyes.tscn") as PackedScene).instantiate()
	stage().add_child(eyes)
	eyes.set_process(false)
	eyes._ways = PilotWays.new()
	eyes.attach(view)

func down() -> void:
	eyes.free()
	end()

func test_where_the_shots_go() -> void:
	up()
	body.kick_p = 0.03
	body.kick_y = -0.02
	body.ads = 1.0
	pilot.face(0.7, 0.1)
	look(30)
	near(eyes.position.distance_to(body.eye()), 0.0, 0.002, "at the eyes")
	var way := SlamGuns.aim(body, body.gun(), 0)
	body.yaw = 0.7; body.pitch = 0.1
	var g := body.gun()
	var aimed := g.aimed
	way = Vector3(-sin(0.68) * cos(0.13), sin(0.13), -cos(0.68) * cos(0.13))
	near((-eyes.global_basis.z).angle_to(way), 0.0, 0.0005, "along the kick")
	ok(aimed < 0.01)
	near(eyes.spot().length(), 0.0, 0.001, "the crosshair is in the middle")
	# A move of the mouse is in the very next picture, without a step of the rules.
	move(200, 0)
	look()
	near(eyes.rotation.y, pilot.yaw - 0.02, 0.0005)
	down()

func test_field_of_view() -> void:
	up()
	look(2)
	near(eyes.fov, Eyes.upright(100), 0.01, "100 across a wide picture")
	near(Eyes.upright(100), 67.67, 0.01)
	body.ads = 1.0
	look(2)
	near(eyes.fov, Eyes.upright(100, 1.3), 0.01, "closer by the gun's zoom")
	body.main = SlamK.VERDICT
	look(2)
	near(tan(deg_to_rad(Eyes.upright(100)) / 2) / tan(deg_to_rad(eyes.fov) / 2), 4.2, 0.01)
	eyes._ways.fov = 120
	body.ads = 0.0
	look(2)
	near(eyes.fov, Eyes.upright(120), 0.01)
	down()

func test_small_motions_come_home() -> void:
	up()
	look(10)
	var high := eyes.position.y
	view.tell(SlamK.at(SlamK.E_LAND, 0, 0, 90, 0, 0, 0))
	var least := high
	for i in 20:
		look()
		least = minf(least, eyes.position.y)
	ok(least < high - 0.01 and least > high - 0.2, "the knees give by %.3f m" % (high - least))
	look(120)
	near(eyes.position.y, high, 0.001)
	view.tell(SlamK.at(SlamK.E_HIT, 1, 0, 60, 0, 0, 0))
	look(60 * 3)
	near(eyes.rotation.z, 0.0, 0.001)
	# Nobody who set the bob to nothing sees any of it.
	eyes._ways.bob = 0.0
	eyes._ways.shake = 0.0
	view.tell(SlamK.at(SlamK.E_LAND, 0, 0, 120, 0, 0, 0))
	view.tell(SlamK.at(SlamK.E_BOOM, 0, 0, 0, 0, 0, 0))
	look(5)
	near(eyes.position.y, high, 1e-5)
	down()

func test_a_slide_opens_the_view() -> void:
	up()
	look(5)
	var was := eyes.fov
	body.slide_t = 0.6
	body.vz = -8.6
	look(25)
	ok(eyes.fov > was + 2.0, "wider by %.1f" % (eyes.fov - was))
	down()

func test_a_step_is_climbed_smoothly() -> void:
	up()
	look(5)
	var was := eyes.position.y
	body.y += 0.3
	look()
	ok(eyes.position.y - was < 0.1)
	look(60)
	near(eyes.position.y - was, 0.3, 0.005)
	down()

func test_down_looks_at_who_did_it() -> void:
	up()
	view.map = SlamMapData.load_map("foundry")
	var spot: SlamSpot = view.map.spots.filter(func(s: SlamSpot) -> bool: return s.kind == SlamK.S_SPAWN)[0]
	body.x = spot.x; body.y = spot.y; body.z = spot.z
	pilot.face(spot.yaw)
	var by := view.seats[1]
	by.x = spot.x - sin(spot.yaw) * 6.0; by.y = spot.y; by.z = spot.z - cos(spot.yaw) * 6.0
	look(3)
	view.tell(SlamK.at(SlamK.E_KILL, 1, 0, SlamK.RIPSAW, body.x, body.y + 1, body.z))
	look()
	body.alive = 0
	var worst := 0
	for i in 20:
		var began := Time.get_ticks_usec()
		look()
		worst = maxi(worst, Time.get_ticks_usec() - began)
	print("        the slowest frame of falling takes %.1f ms" % (worst / 1000.0))
	look(70)
	eq(view.eyes, -1)
	var to := Vector3(by.x, by.y + 1.2, by.z) - eyes.position
	ok((-eyes.global_basis.z).angle_to(to) < 0.5, "they are in the picture")
	ok((-eyes.global_basis.z).angle_to(Vector3(body.x, body.y + 0.5, body.z) - eyes.position) < 0.8, "and so are we")
	var h := eyes.position
	ok(SlamWorld.sees(view.map.world, h.x, h.y, h.z, body.x, body.y + 0.5, body.z), "nothing between")
	body.alive = 1
	look()
	eq(view.eyes, 0)
	near(eyes.position.distance_to(body.eye()), 0.0, 0.05, "back at once")
	down()

func test_then_a_team_mate() -> void:
	up()
	view.m.mode = SlamK.M_FUSE
	look()
	view.tell(SlamK.at(SlamK.E_KILL, 1, 0, 0, body.x, 1, body.z))
	body.alive = 0
	look(60)
	eq(view.eyes, -1, "first who did it")
	look(120)
	eq(view.eyes, 2, "then a mate")
	near(eyes.position.distance_to(view.seats[2].eye()), 0.0, 0.05)
	key("Mouse Left", true); key("Mouse Left", false); look()
	eq(view.eyes, 4, "the next one")
	key("Mouse Right", true); key("Mouse Right", false); look()
	eq(view.eyes, 2, "and back")
	view.seats[2].alive = 0; look()
	eq(view.eyes, 4, "whoever falls is left")
	for i: int in [4, 6]:
		view.seats[i].alive = 0
	look()
	eq(view.eyes, -1, "nobody left")
	down()
	# Where one comes back there is no watching.
	up()
	look()
	body.alive = 0
	look(300)
	eq(view.eyes, -1)
	down()
