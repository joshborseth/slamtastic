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

## The sheets do not repeat. Corners outside of them once meant that the exporter had taken places for them.
func test_every_corner_lies_on_its_sheet() -> void:
	for file in ["ripsaw", "hornet", "verdict", "sidekick", "knife", "frag", "stun", "arms"]:
		var root := (load("res://actors/hands/%s.glb" % file) as PackedScene).instantiate()
		for m: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
			var a := m.mesh.surface_get_arrays(0)
			if a[Mesh.ARRAY_TEX_UV] == null or m.name == &"lamp":
				continue
			var out := 0
			var bent := 0
			for uv: Vector2 in a[Mesh.ARRAY_TEX_UV]:
				out += int(uv.x < -0.001 or uv.y < -0.001 or uv.x > 1.001 or uv.y > 1.001)
			# A normal looks the way its triangles do, give or take what is rounded.
			var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var way: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
			var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			for t in range(0, ix.size(), 3):
				var flat := (at[ix[t + 2]] - at[ix[t]]).cross(at[ix[t + 1]] - at[ix[t]])
				bent += int(flat.dot(way[ix[t]] + way[ix[t + 1]] + way[ix[t + 2]]) < 0.0)
			eq(out, 0, "%s %s: corners beside the sheet" % [file, m.name])
			ok(bent < ix.size() / 3 * 0.03 + 1, "%s %s: %d of %d triangles look away from their normals" % [file, m.name, bent, ix.size() / 3])
		root.free()

func test_one_gun_at_a_time() -> void:
	_start(SlamK.RIPSAW)
	_run(0.5)
	# Somebody else's hands at once, as when the picture goes over to another player; and by changing guns.
	for cut in [true, false]:
		for gun in [SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK, SlamK.RIPSAW]:
			_p.slot = 1 if gun == SlamK.SIDEKICK else 0
			if gun != SlamK.SIDEKICK:
				_p.main = gun
			if cut:
				_hands._anew()
			_run(0.1)
			for id in GUNS:
				eq((_hands.rig.guns[id] as HandsGun).visible, id == gun, "gun %d while %d is up, cut %s" % [id, gun, cut])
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
	# Beside hands that do not shoot: these breathe and settle too.
	var at: Array[float] = []
	var most := 0.0
	for shoots in [false, true]:
		_start(SlamK.RIPSAW)
		_run(1.0)
		var rest := _hands.rig.hold.position
		if shoots:
			_view.tell(SlamK.at(SlamK.E_SHOT, 0, SlamK.RIPSAW, 0, 0, 0, 0))
		for i in 6:
			_hands._process(1.0 / 240.0)
			if shoots:
				most = maxf(most, _hands.rig.hold.position.z - rest.z)
		_run(0.5)
		at.append(_hands.rig.hold.position.z)
		_stop()
	ok(most > 0.01, "back by %.4f" % most)
	near(at[1], at[0], 0.001, "home again half a second later")

## Only what hangs on the legs alone may be in them, or the hips, which stay where they are, tear the trousers apart.
func test_our_own_legs_are_there_in_a_slide_and_hold_together() -> void:
	_start(SlamK.RIPSAW)
	_run(0.3)
	ok(not _hands.legs.visible, "no legs while we stand")
	_p.slide_t = 0.6
	_p.vx = 8.0
	_run(0.3)
	ok(_hands.legs.visible, "legs in a slide")
	for outfit in Soldier.OUTFITS:
		_hands.legs.wear(outfit, Color.WHITE)
		_hands.legs.pose(1.0, 0.0, 0.0, 1.0)
		var bones: Skeleton3D = _hands.legs._bones
		var of: MeshInstance3D = _hands.legs._mesh
		var a := of.mesh.surface_get_arrays(0)
		var index: PackedInt32Array = a[Mesh.ARRAY_INDEX]
		var per := (a[Mesh.ARRAY_BONES] as PackedInt32Array).size() / (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
		var at := {}
		for v in index:
			if at.has(v):
				continue
			var p := Vector3.ZERO
			for j in per:
				var w: float = a[Mesh.ARRAY_WEIGHTS][v * per + j]
				if w > 0.0:
					var b: int = a[Mesh.ARRAY_BONES][v * per + j]
					var bone := of.skin.get_bind_bone(b) if of.skin.get_bind_name(b) == &"" else bones.find_bone(of.skin.get_bind_name(b))
					p += w * (bones.get_bone_global_pose(bone) * of.skin.get_bind_pose(b) * (a[Mesh.ARRAY_VERTEX] as PackedVector3Array)[v])
			at[v] = p
		var long := 0.0
		for i in range(0, index.size(), 3):
			for k in 3:
				long = maxf(long, (at[index[i + k]] as Vector3).distance_to(at[index[i + (k + 1) % 3]]))
		ok(long < 0.35, "%s: the longest edge %.2f m" % [outfit, long])
	_stop()

## The crest of the side lies on both sleeves. The shader knows that only from what is written into the corners of the arms.
func test_both_sleeves_have_their_crest() -> void:
	_start(SlamK.RIPSAW)
	var on := [0, 0]
	for m: MeshInstance3D in _hands.rig.arms.skeleton.find_children("*", "MeshInstance3D", true, false):
		var a := m.mesh.surface_get_arrays(0)
		var at: PackedFloat32Array = a[Mesh.ARRAY_CUSTOM0]
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		eq(at.size(), v.size() * 3, "three numbers for every corner")
		for i in v.size():
			if at[i * 3 + 2] > 0.0 and absf(at[i * 3]) < 0.028 and absf(at[i * 3 + 1]) < 0.028:
				on[0 if v[i].x < 0.0 else 1] += 1
	ok(on[0] > 20 and on[1] > 20, "corners on the crests: %s" % [on])
	_stop()
