extends HandsTest
## The help for a stick, as the pilot asks the rules for it: it slows the turn over a body, goes along with whoever passes, and knows nothing the eyes do not see.

const DT := 1.0 / 60.0

func _world(wall: bool) -> SlamWorld:
	var solids: Array[SlamBrush] = []
	for b: Array in [[-60, -1, -60, 60, 0, 60], [-3, 0, -6, 3, 3, -5.5]].slice(0, 2 if wall else 1):
		var s := SlamBrush.new()
		s.x0 = b[0]; s.y0 = b[1]; s.z0 = b[2]; s.x1 = b[3]; s.y1 = b[4]; s.z1 = b[5]
		solids.append(s)
	return SlamWorld.pack(solids, PackedFloat32Array(), {"x0": -60.0, "z0": -60.0, "x1": 60.0, "z1": 60.0})

func _meet(wall: bool = false) -> SlamPlayer:
	begin()
	view.map = SlamMapData.new()
	view.map.world = _world(wall)
	for i in SlamK.SEATS:
		view.seats[i].active = 1 if i < 2 else 0
	body.x = 0; body.y = 0; body.z = 0; body.yaw = 0
	var o := view.seats[1]
	o.x = 0; o.y = 0; o.z = -12
	keys()
	pilot.face(0, -0.03)
	pilot._remember()
	return o

## What a push of the right stick turns in one frame, by yaw.
func _turn(x: float) -> float:
	axis(JOY_AXIS_RIGHT_X, x)
	pilot.face(0, -0.03)
	pilot.poll(DT)
	return pilot.yaw

func _free(x: float) -> float:
	return PilotAim.pad_turn(pilot.ways, x, 0, 0, 1.3, DT, 1.0, false).x

func test_slower_over_a_body() -> void:
	_meet()
	var k := _turn(0.6) / _free(0.6)
	ok(k < 0.75 and k > 0.4, "what is left of the turn: %.3f" % k)
	pilot.ways.assist = false
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "switched off")
	end()

func test_nothing_through_a_wall_or_far_off() -> void:
	_meet(true)
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "a wall")
	end()
	var o := _meet()
	o.team = body.team
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "a friend")
	o.team = 1 - body.team
	o.alive = 0
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "somebody who is down")
	o.alive = 1
	o.z = -50
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "too far")
	end()

func test_smoke_hides() -> void:
	_meet()
	view.tell(SlamK.at(SlamK.E_BLAST, 1, 0, 0, 0, 0.5, -6))
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "behind a blast")
	view.time += 1.0
	ok(_turn(0.6) / _free(0.6) < 0.75, "and gone")
	view.projs[0].on = 1
	view.projs[0].kind = SlamK.T_CLOUD
	view.projs[0].z = -6
	near(_turn(0.6) / _free(0.6), 1.0, 1e-6, "a cloud")
	end()

func test_it_goes_along_and_never_pulls() -> void:
	var o := _meet()
	# A thumb that walks but does not look, and somebody who stands.
	axis(JOY_AXIS_LEFT_X, 1.0)
	near(_turn(0.0), 0.0, 1e-6, "left alone")
	pilot._remember()
	o.x += 0.08
	var whole := atan2(-0.08, 12.0)
	var turned := _turn(0.0)
	ok(turned / whole > 0.3 and turned / whole < 0.62, "a part of it: %.3f" % (turned / whole))
	# When it is we who step aside, they go by the other way.
	pilot._remember()
	body.x += 0.08
	ok(_turn(0.0) > 0.0, "our own way counts")
	end()

func test_a_mouse_gets_none() -> void:
	_meet()
	pilot.face(0, -0.03)
	move(40, 0)
	near(pilot.yaw, PilotAim.mouse_turn(pilot.ways, 40, 0, 0, 1.3, false).x, 1e-6)
	# The other hand may hold a stick: it is the mouse that looks.
	axis(JOY_AXIS_RIGHT_X, 0.3)
	pilot.face(0, -0.03)
	pilot.poll(DT)
	near(pilot.yaw / _free(0.3), 1.0, 1e-6)
	end()
