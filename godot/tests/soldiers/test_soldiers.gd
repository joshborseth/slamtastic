extends SlamTest
## Soldiers in third person (actors/soldiers.gd): that everything is there, that the body is where the rules shoot at it, and what eight of them cost.

const STEP: float = 1.0 / 60.0
## The middle of a head that is drawn may be this far from the middle of its ball, which is 0.25 wide: what is left is a head.
const HEAD: float = 0.15

func _tree() -> SceneTree:
	return Engine.get_main_loop()

func _view() -> MatchView:
	var v := DemoView.make()
	v.eyes = -1
	return v

func _soldiers(v: MatchView) -> Soldiers:
	var s: Soldiers = (load("res://actors/soldiers.tscn") as PackedScene).instantiate()
	_tree().root.add_child(s)
	s.attach(v)
	return s

## Plays somebody for a while and works the pose out at once, without waiting for a picture.
func _play(s: Soldier, p: SlamPlayer, seconds: float, each: Callable = Callable()) -> void:
	for i in int(seconds / STEP):
		if p.ground != 0:
			p.x += p.vx * STEP
			p.z += p.vz * STEP
		s.follow(p, 0, STEP)
		if each.is_valid():
			each.call(i)

func test_every_outfit_gun_and_clip_is_there() -> void:
	await _tree().process_frame
	for i in Soldier.OUTFITS.size():
		var s := Soldier.new(i, i)
		_tree().root.add_child(s)
		eq(s.skeleton.get_bone_count(), 60, "59 joints and the gun of " + s.outfit)
		for l in 3:
			var m: MeshInstance3D = s.skeleton.get_node("lod%d" % l)
			ok(m.mesh.get_surface_count() == 1, "one surface, one draw: %s lod%d" % [s.outfit, l])
			ok(m.skin != null, "has a skin")
		for id: int in Soldier.GUNS:
			s._arm(id)
			ok(s._gun.get_node_or_null("body") != null, "a body of gun %d" % id)
			ok(s._at.has("muzzle"), "a muzzle of gun %d" % id)
		# Every clip the tree names is one it has.
		for n: String in s.tree.get_animation_list():
			ok(s.tree.get_animation(n).get_track_count() > 0, n)
		for n: String in ["hold", "aim", "sprint", "reload", "blow", "throw", "lob", "swap", "cook", "daze", "climb", "arm", "cut"]:
			for g: String in Soldier.GUNS.values():
				ok(s.tree.has_animation(g + "/" + n), g + "/" + n)
		for n: String in ["back", "ahead", "left", "right", "head", "blast", "run"]:
			ok(s.tree.has_animation("fall/" + n), "fall/" + n)
		for k: String in s._nodes:
			if s._nodes[k] is AnimationNodeBlendSpace2D:
				var b: AnimationNodeBlendSpace2D = s._nodes[k]
				for j in b.get_blend_point_count():
					ok(s.tree.has_animation((b.get_blend_point_node(j) as AnimationNodeAnimation).animation), k)
		s.free()

func _poses() -> Dictionary:
	var all := {
		"stands": {}, "aims": {"ads": 1.0}, "looks up": {"pitch": 1.3}, "looks down": {"pitch": -1.3}, "aims up": {"pitch": 1.3, "ads": 1.0}, "aims down": {"pitch": -1.3, "ads": 1.0},
		"crouches": {"height": 1.12}, "crouches and aims": {"height": 1.12, "ads": 1.0}, "crouches and aims up": {"height": 1.12, "ads": 1.0, "pitch": 1.2}, "crouches and looks down": {"height": 1.12, "pitch": -1.2}, "half down": {"height": 1.45},
		"runs": {"vz": -4.8}, "runs back": {"vz": 4.8}, "strafes": {"vx": 4.8}, "runs off": {"vx": -3.4, "vz": -3.4}, "walks low": {"vz": -2.6, "height": 1.12}, "sprints": {"vz": -6.5, "sprint": 1.0},
		"slides": {"vz": -8.0, "height": 1.12, "slide_t": 0.4}, "slides and looks aside": {"vx": 6.0, "vz": -5.0, "height": 1.12, "slide_t": 0.4, "ads": 1.0},
		"jumps": {"vy": 5.0, "vz": -4.0, "ground": 0}, "falls": {"vy": -6.0, "vz": -4.0, "ground": 0},
		"reloads": {"reload_t": 1.0}, "throws": {"nade_t": 0.3}, "lobs": {"tac_t": 0.3}, "strikes": {"melee_t": 0.35}, "cooks": {"cook": 1.0}, "swaps": {"swap_t": 0.2}, "is dazed": {"stun_t": 1.0},
		"arms the bomb": {"work": 1.0, "height": 1.12}, "climbs": {"mantle_t": 0.2, "ground": 0},
	}
	return all

func test_the_head_is_where_the_rules_shoot_at_it() -> void:
	await _tree().process_frame
	var s := Soldier.new(0, 0)
	_tree().root.add_child(s)
	var poses := _poses()
	for gun: int in [SlamK.RIPSAW, SlamK.VERDICT, SlamK.SIDEKICK]:
		for name: String in poses:
			s.reset()
			var p := _view().seats[0]
			p.yaw = 0.7
			p.main = gun
			for k: String in poses[name]:
				p.set(k, poses[name][k])
			var w := Vector3(p.vx, 0, p.vz).rotated(Vector3.UP, p.yaw)
			p.vx = w.x
			p.vz = w.z
			var worst := [0.0]
			var low := [9.0]
			_play(s, p, 1.0, func(i: int) -> void:
				if i > 20:
					low[0] = minf(low[0], minf(s.brace.ankle_at[0].y, s.brace.ankle_at[1].y))
					var ball := Vector3(p.x, p.y + p.height - 0.2, p.z)
					worst[0] = maxf(worst[0], (s.transform * s.brace.head_at).distance_to(ball)))
			ok(worst[0] < HEAD, "%s with gun %d: the head is %.3f off" % [name, gun, worst[0]])
			# Nor do the feet hang in the air or stick in the floor.
			if p.ground != 0 and p.slide_t <= 0.0:
				ok(low[0] > 0.07 and low[0] < 0.15, "%s: the ankle comes down to %.3f" % [name, low[0]])
			# And the gun points where they look, or the one who is looked at reads it wrongly.
			if name in ["aims", "aims up", "aims down", "crouches and aims", "crouches and aims up", "crouches and looks down", "runs", "runs back", "strafes", "slides"]:
				var along := s.basis * s.brace.gun_at.basis * Vector3.FORWARD
				var look := Basis.from_euler(Vector3(p.pitch, p.yaw, 0)) * Vector3.FORWARD
				ok(along.angle_to(look) < 0.16, "%s: the gun points %.2f beside the look" % [name, along.angle_to(look)])
	s.free()

## The feet slide no more than a little over the ground while they stand on it, whichever way somebody runs.
func test_feet_hold() -> void:
	await _tree().process_frame
	var s := Soldier.new(0, 0)
	_tree().root.add_child(s)
	var toes := [s.skeleton.find_bone("toeR"), s.skeleton.find_bone("toeL")]
	for pace: Array in [[2.4, 0.0, 1.8], [4.8, 0.0, 1.8], [6.5, 1.0, 1.8], [2.6, 0.0, 1.12]]:
		for turn in range(0, 360, 20):
			if pace[1] > 0.0 and absi(wrapi(turn, -180, 180)) > 45:
				continue
			s.reset()
			var p := _view().seats[0]
			p.height = pace[2]
			p.sprint = pace[1]
			p.yaw = 0.0
			p.vx = sin(deg_to_rad(turn)) * pace[0]
			p.vz = -cos(deg_to_rad(turn)) * pace[0]
			var was := [Vector3.ZERO, Vector3.ZERO]
			var slid := [0.0]
			var fast := [0.0]
			_play(s, p, 1.5, func(i: int) -> void:
				for k in 2:
					var t := s.transform * s.skeleton.get_bone_global_pose(toes[k]).origin
					if i > 20:
						fast[0] = maxf(fast[0], t.distance_to(was[k]) / STEP)
						if t.y < 0.016 and was[k].y < 0.016:
							slid[0] += Vector2(t.x - was[k].x, t.z - was[k].z).length()
					was[k] = t)
			var share: float = slid[0] / (pace[0] * (1.5 - 21 * STEP))
			ok(share < 0.02, "at %s m/s and %d degrees feet slide %.0f %% of the way" % [pace[0], turn, share * 100.0])
			ok(fast[0] < pace[0] * 3.0 + 3.0, "at %s m/s and %d degrees a foot jumps: %.0f m/s" % [pace[0], turn, fast[0]])
	s.free()

## Runs somebody over the ground of Foundry. Gives how far the feet slid while they stood, in parts of the way, how deep one that stood was in the ground, and how high over it.
func _over(world: SlamWorld, from: Vector3, v: Vector3, seconds: float) -> Array:
	var s := Soldier.new(0, 0)
	_tree().root.add_child(s)
	s.stand_in(world)
	var p := _view().seats[0]
	p.yaw = atan2(-v.x, -v.z)
	p.x = from.x
	p.y = from.y
	p.z = from.z
	p.vx = v.x
	p.vz = v.z
	var toes := [s.skeleton.find_bone("toeR"), s.skeleton.find_bone("toeL")]
	var was := [Vector3.ZERO, Vector3.ZERO]
	var stood := [false, false]
	var out := [0.0, 0.0, 0.0, 0.0]
	for i in int(seconds / STEP):
		p.x += p.vx * STEP
		p.z += p.vz * STEP
		p.y += 0.5 - SlamWorld.cast(world, p.x, p.y + 0.5, p.z, 0, -1, 0, 3.0, 8).t
		s.follow(p, 0, STEP)
		out[3] = maxf(out[3], (s.transform * s.brace.head_at).distance_to(Vector3(p.x, p.y + 1.6, p.z)))
		for k in 2:
			var t := s.transform * s.skeleton.get_bone_global_pose(toes[k]).origin
			var down := s.brace.feet.feet[k].down
			if down and stood[k] and i > 15:
				out[0] += Vector2(t.x - was[k].x, t.z - was[k].z).length() / (v.length() * (seconds - 16 * STEP))
				var high := t.y - (p.y + 0.5 - SlamWorld.cast(world, t.x, p.y + 0.5, t.z, 0, -1, 0, 3.0, 0).t)
				out[1] = minf(out[1], high)
				out[2] = maxf(out[2], high)
			stood[k] = down
			was[k] = t
	s.free()
	return out

func test_feet_find_stairs_and_ramps() -> void:
	await _tree().process_frame
	var world := SlamMapData.load_map("foundry").world
	# To the gallery and back down, and the ramp at the dock.
	for w: Array in [["up the stairs", Vector3(-11.6, 0.04, 0.9), Vector3(0, 0, -4.8), 1.3], ["up the stairs at a walk", Vector3(-11.6, 0.04, 0.9), Vector3(0, 0, -2.4), 2.6], ["down the stairs", Vector3(-11.6, 3.46, -5.4), Vector3(0, 0, 4.8), 1.3], ["down the stairs at a walk", Vector3(-11.6, 3.46, -5.4), Vector3(0, 0, 2.4), 2.6],
			["up the ramp", Vector3(-10.3, 0.0, 17.5), Vector3(4.8, 0, 0), 1.0], ["down the ramp", Vector3(-5.7, 1.3, 17.5), Vector3(-4.8, 0, 0), 1.0]]:
		var r := _over(world, w[1], w[2], w[3])
		ok(r[0] < 0.02, "%s feet that stand slide %.1f %% of the way" % [w[0], r[0] * 100.0])
		ok(r[1] > -0.03, "%s a foot is %.2f deep in the ground" % [w[0], -r[1]])
		ok(r[3] < HEAD, "%s the head is %.3f off" % [w[0], r[3]])

func test_sides_names_and_muzzles() -> void:
	await _tree().process_frame
	var v := _view()
	v.eyes = 0
	var s := _soldiers(v)
	s._process(STEP)
	ok(s.list[0] == null or not s.list[0].visible, "nobody sees the one whose eyes they have")
	for i in range(1, 8):
		ok(s.list[i].visible, "seat %d is there" % i)
		eq(s.list[i].side, s._ours if v.friend(i) else s._theirs, "the colour of seat %d" % i)
		var named: bool = s._names[i] != null and s._names[i].visible
		eq(named, v.friend(i), "a name over seat %d" % i)
		if v.friend(i):
			eq(s._names[i].text, v.names[i], "the name of seat %d" % i)
		var p := v.seats[i]
		var m := s.muzzle(i) - p.eye()
		var ahead := Vector3(-sin(p.yaw), 0, -cos(p.yaw))
		ok(m.length() < 1.3 and m.dot(ahead) > 0.3, "the muzzle of seat %d is in front of them" % i)
		# The bomb hangs on the back of whoever carries it.
		var b := s.back(i)
		ok((b.origin - Vector3(p.x, p.y + p.height * 0.72, p.z)).length() < 0.25, "the back of seat %d is at %s" % [i, b.origin - Vector3(p.x, p.y, p.z)])
		ok((-b.basis.z).dot(ahead) > 0.6, "and behind them")
	# The same four outfits on both sides.
	for i in [2, 4, 6]:
		eq(s.list[i].outfit, s.list[i + 1].outfit, "what seats %d and %d wear" % [i, i + 1])
	v.seats[3].active = 0
	s._process(STEP)
	ok(not s.list[3].visible, "an empty seat shows nobody")
	s.free()

func test_going_down_and_getting_up() -> void:
	await _tree().process_frame
	var v := _view()
	var s := _soldiers(v)
	s._process(STEP)
	var e := SlamEvent.new()
	e.kind = SlamK.E_KILL
	e.a = 0
	e.b = 1
	v.tell(e)
	v.seats[1].alive = 0
	var l := s.list[1]
	# Shot from behind or from ahead, they fall the way the shot flew.
	var from := Vector3(v.seats[0].x, 0, v.seats[0].z)
	var way := (Vector3(v.seats[1].x, 0, v.seats[1].z) - from).normalized()
	for i in 90:
		s._process(STEP)
	ok(l.visible, "the body lies there")
	ok(l.brace.head_at.y < 0.45, "the head is on the floor: %.2f" % l.brace.head_at.y)
	ok((l.transform * l.brace.head_at - Vector3(v.seats[1].x, 0, v.seats[1].z)).dot(way) > 0.5, "it fell the way the shot flew")
	for i in int(Soldiers.LIES / STEP):
		s._process(STEP)
	ok(not l.visible, "and is gone after a while")
	v.seats[1].alive = 1
	s._process(STEP)
	s._process(STEP)
	ok(l.visible and l.fallen < 0.0 and l.brace.head_at.y > 1.5, "and up again")
	s.free()

## Whoever is shot beside a wall comes to lie in front of it and not in it.
func test_bodies_lie_beside_walls() -> void:
	await _tree().process_frame
	var world := SlamMapData.load_map("foundry").world
	# South of the long wall of the furnace hall, which runs along z = -14.6.
	for turn in 12:
		var s := Soldier.new(0, 0)
		_tree().root.add_child(s)
		var p := _view().seats[0]
		p.x = 16.4
		p.y = 0.0
		p.z = -15.0
		p.yaw = turn * 2.0
		s.follow(p, 0, STEP)
		s.fall(p, Vector3(0, 0, 1).rotated(Vector3.UP, turn * TAU / 12.0), 0, turn % 3 == 0, world)
		for i in 130:
			s.follow(p, 0, STEP)
		for b: String in ["head", "chest", "hips", "handR", "handL", "shinR", "shinL", "footR", "footL"]:
			var at := s.transform * s.skeleton.get_bone_global_pose(s.skeleton.find_bone(b)).origin
			ok(at.z < -14.6, "shot from side %d: %s lies %.2f deep in the wall" % [turn, b, at.z + 14.6])
			ok(at.y < 0.5, "and on the floor: %.2f" % at.y)
		s.free()

## A foot is told of as often as one comes down, the muzzle is where the gun is in this very frame.
func test_steps_are_told_and_the_muzzle_is_not_late() -> void:
	await _tree().process_frame
	var v := _view()
	var s := _soldiers(v)
	var n := [0]
	s.stepped.connect(func(i: int) -> void: n[0] += 1 if i == 3 else 0)
	for i in 8:
		v.seats[i].vx = 0.0
		v.seats[i].vz = 0.0
	s._process(STEP)
	n[0] = 0
	var p := v.seats[3]
	p.vz = -4.8
	p.yaw = 0.0
	for i in 120:
		p.z += p.vz * STEP
		s._process(STEP)
		if i > 30:
			var gun := s.list[3].global_transform * s.list[3].skeleton.get_bone_global_pose(s.list[3].skeleton.find_bone("gun"))
			ok(s.muzzle(3).distance_to(gun.origin) < 0.9 and absf(s.muzzle(3).z - p.z) < 1.3, "the muzzle went along")
	# Two in a stride of 2.77 m.
	near(n[0], 2.0 * 4.8 * 2.0 / 2.77, 1.6, "steps in two seconds")
	s.free()

## What the card is asked to draw: a body, its shadow, and the gun and its magazine. Names come on top for teammates, two draws each.
func test_eight_cost_little() -> void:
	await _tree().process_frame
	var v := _view()
	var s := _soldiers(v)
	s._process(STEP)
	for far: float in [3.0, 15.0, 40.0]:
		var drawn := 0
		var corners := 0
		var paints := {}
		for l in s.list:
			l.seen_from(far, 1.0)
			for m: MeshInstance3D in l.find_children("*", "MeshInstance3D", true, false):
				if not m.is_visible_in_tree():
					continue
				if m.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY:
					drawn += m.mesh.get_surface_count()
					paints[m.material_override] = true
				for i in m.mesh.get_surface_count():
					corners += m.mesh.surface_get_array_index_len(i)
		print("      at %d m: %d draws in the picture, %d materials, %d triangles with the shadows' own" % [far, drawn, paints.size(), corners / 3])
		ok(drawn <= 24, "eight soldiers are %d draws" % drawn)
		ok(paints.size() <= 5, "and %d materials" % paints.size())
		ok(corners / 3 < [420000, 200000, 90000][[3.0, 15.0, 40.0].find(far)], "triangles at %d m" % far)
	var best := 1e9
	for i in 40:
		var t := Time.get_ticks_usec()
		s._process(STEP)
		for l in s.list:
			best = minf(best, Time.get_ticks_usec() - t)
	print("      eight soldiers take %.2f ms of the processor, at best" % (best / 1000.0))
	ok(best < 6000.0, "took %.2f ms" % (best / 1000.0))
	s.free()

## Whoever strikes has the knife in the left hand, and nothing stays in the air where the hand of a fallen one was.
func test_the_knife_is_in_the_hand() -> void:
	var s := Soldier.new(0, 0)
	_tree().root.add_child(s)
	var p := SlamPlayer.new()
	p.alive = 1
	p.ground = 1
	p.melee_t = Soldier.BLOW
	var long := 0.0
	for i in 60:
		s.follow(p, 0, 1.0 / 60.0)
		p.melee_t = maxf(0.0, p.melee_t - 1.0 / 60.0)
		var hand := s.skeleton.get_bone_global_pose(s.skeleton.find_bone("handL")).origin
		if s._knife != null and s._knife.visible:
			long += 1.0 / 60.0
			ok(s._knife.position.distance_to(hand) < 0.12, "the knife is %.2f m from the hand" % s._knife.position.distance_to(hand))
	near(long, Soldier.BLOW * 0.8, 0.04, "as long as the blow")
	p.cook = 1.0
	for i in 20:
		s.follow(p, 0, 1.0 / 60.0)
	ok(s._ball.visible, "a grenade in the hand")
	s.fall(p, Vector3(0, 0, 1), SlamK.HOW_BLOW, false, null)
	ok(not s._ball.visible, "and not in the air after that")
	s.free()

## On stairs they lie on the edges of the treads, and not under them.
func test_bodies_lie_on_stairs() -> void:
	var world := SlamMapData.load_map("foundry").world
	for turn in 4:
		var s := Soldier.new(0, 0)
		_tree().root.add_child(s)
		var p := _view().seats[0]
		p.x = -11.6
		p.y = 1.75
		p.z = -1.6
		p.yaw = PI * turn
		p.vx = 0.0
		p.vz = 0.0
		s.follow(p, 0, 0.016)
		s.fall(p, Vector3(0, 0, 1).rotated(Vector3.UP, turn * PI / 2.0), 0, false, world)
		for i in 130:
			s.follow(p, 0, 1.0 / 60.0)
		var worst := 9.0
		for b: String in ["head", "chest", "hips", "shinR", "shinL"]:
			var at := s.transform * s.skeleton.get_bone_global_pose(s.skeleton.find_bone(b)).origin
			var h := world._cast(at.x, at.y + 1.0, at.z, 0.0, -1.0, 0.0, 9.0, SlamK.CLIP)
			worst = minf(worst, h.t - 1.0)
		ok(worst > 0.0 and worst < 0.35, "fallen towards %d: the lowest joint is %.2f above the treads" % [turn, worst])
		s.free()
