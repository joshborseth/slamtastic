extends SlamTest
## What can be known of the arms and the gun without looking: everything is there, the moves are as long as the rules want them, the sights lie on the line of fire,
## and the muzzle is where the gun points. Whether they move as the original does is test_referee.gd.

const DT := 1.0 / 60.0
const GUNS: PackedInt32Array = [SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK]
var _root: Node3D
var _cam: Camera3D
var _hands: Hands
var _view: MatchView
var _p: SlamPlayer

func _start(gun: int) -> void:
	_view = DemoView.make()
	_p = _view.mine()
	_p.slot = 1 if gun == SlamK.SIDEKICK else 0
	if gun != SlamK.SIDEKICK:
		_p.main = gun
	_root = Node3D.new()
	_cam = Camera3D.new()
	_cam.fov = 67.7
	_root.add_child(_cam)
	(Engine.get_main_loop() as SceneTree).root.get_node("Settings").add_child(_root)
	_hands = (load("res://actors/hands/hands.tscn") as PackedScene).instantiate()
	_cam.add_child(_hands)
	_hands.set_process(false)
	_hands.attach(_view)

func _stop() -> void:
	_root.free()

func _run(seconds: float) -> void:
	for i in roundi(seconds / DT):
		_hands._process(DT)

func test_every_gun_is_whole() -> void:
	var rig := HandsRig.new()
	eq(rig.guns.size(), 4, "guns")
	for id in GUNS:
		var g: HandsGun = rig.guns[id]
		for part: String in ["body", "mag", "trigger"]:
			ok(g.parts.has(part), "%s has a %s" % [g.file, part])
		ok(g.parts.has("slide" if id == SlamK.SIDEKICK else "bolt"), g.file + " can be charged")
		if id == SlamK.VERDICT:
			ok(g.parts.has("glass"), "the Verdict has its scope")
		else:
			ok(g.parts.has("ironRear") and g.parts.has("ironFront"), g.file + " has iron sights")
			ok(not g.parts.has("lens"), g.file + " has no glass")
		for o: MeshInstance3D in g.parts.values():
			ok(o.mesh != null and o.mesh.get_faces().size() > 0, "%s %s is a shape" % [g.file, o.name])
	for l in rig.arms.limbs:
		ok(l.arm >= 0 and l.fore >= 0 and l.hand >= 0 and l.digits.find(-1) < 0, "every bone is there")
	rig.free()

func test_every_move_is_there_and_fits() -> void:
	# A move may be played faster or slower than it was made, to take as long as the rules say. Much faster looks like a film, much slower like water.
	var rig := HandsRig.new()
	for id in GUNS:
		var g: HandsGun = rig.guns[id]
		var rules := SlamGuns.gun(id)
		for act: String in ["reload", "empty", "raise"]:
			for c: Array in g.acts[act]:
				ok(g.moves.has(c[1]), "%s %s: %s is there" % [g.file, act, c[1]])
				ok(c[2] <= (g.moves[c[1]] as HandsMove).n - 1, "%s %s: %s is long enough" % [g.file, act, c[1]])
			if act == "raise":
				continue
			var long := 0.0
			var list: Array = g.acts[act]
			for i in range(1, list.size()):
				if list[i][1] == list[i - 1][1]:
					long += absf(list[i][2] - list[i - 1][2]) / 30.0
			ok(long / rules.reload > 0.6 and long / rules.reload < 2.0, "%s %s: %.2f s are played in %.2f s" % [g.file, act, long, rules.reload])
		ok(g.moves.has("idle"), g.file + " rests")
		ok(g.kick.home <= rules.gap * 1.2, g.file + " is home before the next shot")
	var bolt: HandsGun = rig.guns[SlamK.VERDICT]
	ok(bolt.acts.has("cycle"), "the Verdict's bolt is worked")
	ok(0.09 + 0.98 <= SlamGuns.gun(SlamK.VERDICT).gap, "and that is done before the next shot")
	rig.free()

func test_the_sights_are_on_the_line_of_fire() -> void:
	for id in GUNS:
		_start(id)
		_run(1.0)
		for i in 60:
			_p.ads = minf(1.0, _p.ads + DT / _p.gun().ads)
			_hands._process(DT)
		var g := _hands.rig.gun
		eq(g.id, id, "the gun that is up")
		var at := _hands.rig.hold.transform * (g.at.eye as Vector3)
		ok(Vector2(at.x, at.y).length() < 0.001, "%s: the sight is %.5f m beside the middle" % [g.file, Vector2(at.x, at.y).length()])
		near(at.z, -g.eye, 0.002, g.file + ": how far the sight is from the eye")
		# The line over the sights, and not only one place on it: the front post at the muzzle's end.
		var ahead := _hands.rig.hold.transform * Vector3(0.0, (g.at.eye as Vector3).y, (g.at.muzzle as Vector3).z)
		ok(Vector2(ahead.x, ahead.y).length() < 0.001, "%s: the front sight is %.5f m beside the middle" % [g.file, Vector2(ahead.x, ahead.y).length()])
		eq(_hands.scoped, id == SlamK.VERDICT, g.file + ": behind a scope")
		eq(_hands.visible, id != SlamK.VERDICT, g.file + ": to be seen")
		_stop()

func test_the_front_sight_stands_at_the_height_of_the_line() -> void:
	var rig := HandsRig.new()
	for id in [SlamK.RIPSAW, SlamK.HORNET, SlamK.SIDEKICK]:
		var g: HandsGun = rig.guns[id]
		var dots := (g.parts.ironDots as MeshInstance3D).mesh.get_aabb()
		near(dots.end.y, (g.at.eye as Vector3).y, 0.001, g.file + ": top of the mark on the front post")
		near(dots.get_center().x, 0.0, 0.0002, g.file + ": the mark is in the middle")
	rig.free()

func test_the_muzzle_is_ahead_where_it_is_drawn() -> void:
	for id in GUNS:
		_start(id)
		_cam.global_transform = Transform3D(Basis.from_euler(Vector3(0.2, 1.1, 0.0)), Vector3(4, 2, -3))
		_run(1.0)
		for what: Array in [["muzzle", _hands.muzzle(), 0.35], ["eject", _hands.eject(), 0.1]]:
			var at: Vector3 = _cam.global_transform.affine_inverse() * (what[1] as Vector3)
			ok(at.z < -float(what[2]) and at.z > -2.0, "%d: %s is ahead of the eye (%.2f)" % [id, what[0], at.z])
			# Through the camera's lens it has to fall where the hands' lens draws it.
			var drawn: Vector3 = _hands.rig.hold.transform * (_hands.rig.gun.at[what[0]] as Vector3)
			var k := tan(deg_to_rad(54.0) / 2.0)
			var c := tan(deg_to_rad(_cam.fov) / 2.0)
			near(at.y / -at.z / c, drawn.y / -drawn.z / k, 0.0005, "%d: %s is where it is seen" % [id, what[0]])
			ok(at.x > 0.0 and at.y < 0.0, "%d: %s is low on the right" % [id, what[0]])
		_stop()

func test_nobody_who_is_down_shows_hands() -> void:
	_start(SlamK.RIPSAW)
	_run(0.5)
	ok(_hands.visible, "up")
	_p.alive = 0
	_run(0.1)
	ok(not _hands.visible, "down")
	_p.alive = 1
	_view.eyes = -1
	_run(0.1)
	ok(not _hands.visible, "nobody's eyes")
	_view.eyes = 1
	_run(0.5)
	ok(_hands.visible, "somebody else's eyes")
	_view.m.phase = 3
	_run(0.1)
	ok(not _hands.visible, "over")
	_stop()

func test_shots_throw_cases_and_reloads_drop_magazines() -> void:
	for id in GUNS:
		_start(id)
		_run(1.0)
		var cases: Array = []
		var mags: Array = []
		_hands.case_out.connect(func(g: int) -> void: cases.append(g))
		_hands.magazine_out.connect(func(mesh: Mesh, _m: Material, at: Transform3D, _v: Vector3) -> void: mags.append([mesh, at]))
		_view.tell(SlamK.at(SlamK.E_SHOT, 0, id, 0, 0, 0, 0))
		_run(0.1)
		eq(cases.size(), 0 if id == SlamK.VERDICT else 1, "%d: a case at once" % id)
		_run(0.6)
		eq(cases.size(), 1, "%d: one case for one shot" % id)
		var g := _p.gun()
		_p.reload_t = g.reload
		while _p.reload_t > 0.0:
			_hands._process(DT)
			_p.reload_t = maxf(0.0, _p.reload_t - DT)
		_run(0.1)
		eq(mags.size(), 1, "%d: one magazine for one reload" % id)
		ok((_hands.rig.gun.parts.mag as Node3D).visible, "%d: a new one is in" % id)
		_stop()

func test_a_shot_kicks_and_comes_home() -> void:
	_start(SlamK.RIPSAW)
	_run(1.0)
	var rest := _hands.rig.hold.position
	_view.tell(SlamK.at(SlamK.E_SHOT, 0, SlamK.RIPSAW, 0, 0, 0, 0))
	var most := 0.0
	for i in 6:
		_hands._process(1.0 / 240.0)
		most = maxf(most, _hands.rig.hold.position.z - rest.z)
	ok(most > 0.01, "back by %.4f" % most)
	_run(0.5)
	near(_hands.rig.hold.position.z, rest.z, 0.005, "home again, but for its breathing")
	_stop()
