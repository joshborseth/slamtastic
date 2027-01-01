class_name Soldier
extends Node3D
## One soldier as the others see them: an outfit, a gun in both hands, and an AnimationTree that is told every frame what a SlamPlayer is doing.
## The clips are numbers over a phase, not films: how far a stride, a reload or a look up is. So nothing here runs on a clock of its own,
## and a soldier always shows what the rules say at this moment. brace.gd then puts the body where the rules say it can be hit.

const Look := preload("res://actors/soldier/soldier.gdshader")
const OUTFITS: PackedStringArray = ["grim", "nightjar", "ronin", "vapor"]
## Ids of the rules and their files.
const GUNS := {SlamK.RIPSAW: "ripsaw", SlamK.HORNET: "hornet", SlamK.VERDICT: "verdict", SlamK.SIDEKICK: "sidekick"}
## From how far off they are drawn with fewer triangles, in metres at a field of view of 60 degrees up and down.
const ROUGHER := [9.0, 24.0]
## So much room is left between a wall and the joints of whoever lies by it, and so high over the floor it is looked for.
const AWAY: float = 0.2
## What the seconds of a reload, a blow and so on count down from.
const BLOW: float = 0.62
## The looks up and down that `hold` and `aim` run through, from the one to the other.
const PITCH: float = 1.5
## Which ways the clips of the legs go, in degrees from straight ahead to the right (tools/godot/soldier/clips.ts has the same numbers).
## Going back they run in reverse, with the hips turned against those of the others, so the two sets are never mixed but for the moment of the change.
const AHEAD: Array[int] = [-111, -90, -45, 0, 45, 90, 111]
const BACK: Array[int] = [82, 110, 135, 180, 225, 250, 278]
const LOW_AHEAD: Array[int] = [-111, -90, -68, -45, -22, 0, 22, 45, 68, 90, 111]
const LOW_BACK: Array[int] = [82, 100, 120, 140, 160, 180, 200, 220, 240, 260, 278]
## Past this they begin to run in reverse, and below that they stop, in degrees.
const TO_BACK: float = 108.0
const TO_AHEAD: float = 84.0
## The paces the clips were taken at, in metres a second. In between they are mixed, and the stride goes by the true speed.
const WALK: float = 2.4
const RUN: float = 4.8
const LOW: float = 2.6
const SPRINT: float = 6.5
## Slower than the second they stand, and from the first on they walk, in metres a second.
const GOES := Vector2(0.7, 0.45)

## For a way there is no clip of: a sprint to the side.
const MIDDLE: Array = [0.0, 0.25, 0.5, 0.25]
## In these the gun does not go along with the look: the hands are at something that stands still.
const STILL: PackedStringArray = ["climb", "arm", "cut"]

static var _libs: Dictionary = {}
static var _paints: Dictionary = {}
static var _upper: PackedStringArray = []
## Outfits and guns, held on to: nobody waits for the disk because somebody draws a pistol.
static var _made: Dictionary = {}
## For each fall where its ends come to lie, seen from where they stood: head, hands, knees and so on.
static var _ends: Dictionary = {}
## The strides and the beats of the legs, by pace: `[walk, run, sprint, low]`.
static var _paces: Array[Pace] = []

## What the tree is told every frame, by name. Put together anew each time these names cost more than all that is worked out for them.
const UP: Array[StringName] = [&"parameters/up_a/blend_position", &"parameters/up_b/blend_position"]
const BENT: Array[StringName] = [&"parameters/bent_a/blend_position", &"parameters/bent_b/blend_position"]
const ACTS: Array[StringName] = [&"parameters/act0/blend_amount", &"parameters/act1/blend_amount"]
const ACTS_AT: Array[StringName] = [&"parameters/at0/seek_request", &"parameters/at1/seek_request"]

var outfit: String = ""
var gun_id: int = -1
var brace: Brace
var tree: AnimationTree
var skeleton: Skeleton3D
## Where they fell, for as long as they lie there. -1 while they stand.
var fallen: float = -1.0
var side := Color.WHITE:
	set(c):
		if c != side:
			side = c
			_dye()
## 0 is the finest of the three.
var step: int = -1

var _body: Node3D
var _lods: Array[MeshInstance3D] = []
var _hand: BoneAttachment3D
var _gun: Node3D
## Every gun they can hold, by its file, in the hand from the start. Hanging up another one each time they draw it stopped the picture, and the card had to hear of it anew.
var _guns: Dictionary[String, Node3D] = {}
## All that is seen of them, guns as well.
var _seen: Array[MeshInstance3D] = []
var _mag: MeshInstance3D
var _ball: MeshInstance3D
var _knife: Node3D
var _at: Dictionary = {}
var _nodes: Dictionary = {}
var _style: int = 0

var _fresh: bool = true
var _go := Vector2.ZERO
var _lag := Vector2.ZERO
var _push := Vector2.ZERO
var _phase: float = 0.0
## Whether the legs run in reverse, and how far they have changed over to it.
var _backward: bool = false
var _back: float = 0.0
var _low: float = 0.0
var _air: float = 0.0
var _down: float = 0.0
var _slide_way: float = 0.0
var _rise: float = 0.0
var _stood: float = 0.0
var _high: float = 0.0
var _vy: float = 0.0
var _clock: float = 0.0
## Springs: where they are and how fast they go. Landing, bowed, twisted, tilted, and the kick of the gun.
var _dip := Vector2.ZERO
var _bow := Vector2.ZERO
var _twist := Vector2.ZERO
var _tilt := Vector2.ZERO
var _kick := Vector2.ZERO
## The two places for what hands do, so that one thing fades into the next.
var _act: PackedStringArray = ["", ""]
var _act_k := PackedFloat32Array([0.0, 0.0])
var _act_at := PackedFloat32Array([0.0, 0.0])
var _top: int = 0

var _fall_clip: String = ""
var _fall_from := Vector3.ZERO
var _fall_yaw: float = 0.0
var _fall_turn: float = 0.0
var _fall_drift := Vector3.ZERO
var _fall_floor: float = 0.0
## How the floor they fall on is tilted.
var _fall_tilt := Quaternion.IDENTITY
var _fall_speed: float = 0.0
var _falls_next: bool = false

## Everything that is read from disk, once for all of them.
static func _load() -> void:
	if not _libs.is_empty():
		return
	for n: String in Array(OUTFITS) + GUNS.values():
		_made[n] = load("res://actors/soldier/%s.glb" % n)
		paint(n if n in OUTFITS else "guns")
	_made["knife"] = load("res://actors/hands/knife.glb")
	var steel := ShaderMaterial.new()
	steel.shader = load("res://actors/hands/shaders/gun.gdshader")
	for k: String in ["base", "nor", "arm"]:
		steel.set_shader_parameter(k, load("res://actors/hands/knife_%s.webp" % k))
	steel.set_shader_parameter("fine", load("res://actors/hands/fine.webp"))
	# A thing of the world, and not one before our own eye.
	steel.set_shader_parameter("lens", 0.0)
	_paints["knife"] = steel
	for n: String in ["legs", "ripsaw", "hornet", "verdict", "sidekick", "fall", "rest"]:
		_libs[n] = load("res://actors/soldier/clips/%s.res" % n)
	for n: String in ["walk", "run", "sprint", "low"]:
		_paces.append(Pace.new(n, _libs["legs"]))
	var hold: Animation = (_libs["ripsaw"] as AnimationLibrary).get_animation("hold")
	for t in hold.get_track_count():
		var p := str(hold.track_get_path(t))
		if not _upper.has(p):
			_upper.append(p)

	# The joints of all outfits are the same.
	var body: Node3D = (_made[OUTFITS[0]] as PackedScene).instantiate()
	var bones: Skeleton3D = body.get_node("Skeleton3D")
	var falls: AnimationLibrary = _libs["fall"]
	for n in falls.get_animation_list():
		var a := falls.get_animation(n)
		for t in a.get_track_count():
			var b := bones.find_bone(a.track_get_path(t).get_concatenated_subnames())
			if a.track_get_type(t) == Animation.TYPE_ROTATION_3D:
				bones.set_bone_pose_rotation(b, a.rotation_track_interpolate(t, a.length))
			else:
				bones.set_bone_pose_position(b, a.position_track_interpolate(t, a.length))
		# Outside the tree a skeleton does not work out where its joints are.
		var placed: Array[Transform3D] = []
		for b in bones.get_bone_count():
			var on := bones.get_bone_parent(b)
			placed.append(bones.get_bone_pose(b) if on < 0 else placed[on] * bones.get_bone_pose(b))
		var all: PackedVector3Array = []
		for b: String in ["hips", "chest", "head", "handR", "handL", "foreR", "foreL", "shinR", "shinL", "toeR", "toeL"]:
			var at := placed[bones.find_bone(b)].origin
			all.append(Vector3(at.x, 0.0, at.z))
		# The head, the feet and the middle, and then only what sticks out.
		var ends: PackedVector3Array = [all[2], (all[9] + all[10]) * 0.5, (all[0] + all[2]) * 0.5]
		for i in 12:
			var way := Vector3(0, 0, 1).rotated(Vector3.UP, i * TAU / 12.0)
			var out := all[0]
			for e in all:
				if e.dot(way) > out.dot(way):
					out = e
			if not ends.has(out):
				ends.append(out)
		_ends[String(n)] = ends
	body.free()

## One paint for each outfit and one for all the guns: whoever wears the same is drawn with the same.
static func paint(of: String) -> ShaderMaterial:
	if not _paints.has(of):
		var m := ShaderMaterial.new()
		m.shader = Look
		for k: String in ["colour", "slope", "stuff"]:
			m.set_shader_parameter(k, load("res://actors/soldier/%s_%s.webp" % [of, k]))
		m.set_shader_parameter("people", 0.35 if of == "guns" else 1.0)
		_paints[of] = m
	return _paints[of]

func _init(wears: int = 0, style: int = 0) -> void:
	_load()
	_style = style % 4
	outfit = OUTFITS[wears % OUTFITS.size()]
	_body = (_made[outfit] as PackedScene).instantiate()
	add_child(_body)
	skeleton = _body.get_node("Skeleton3D")
	for i in 3:
		var l: MeshInstance3D = skeleton.get_node("lod%d" % i)
		l.material_override = paint(outfit)
		# Joints move about, and the box of a mesh is that of its rest.
		l.custom_aabb = AABB(Vector3(-1.3, -0.4, -1.5), Vector3(2.6, 2.7, 3.0))
		_lods.append(l)
	brace = Brace.new(skeleton)
	_hand = BoneAttachment3D.new()
	_hand.bone_name = "gun"
	skeleton.add_child(_hand)
	_seen.assign(_lods)
	for n: String in GUNS.values():
		var g: Node3D = (_made[n] as PackedScene).instantiate()
		g.visible = false
		_hand.add_child(g)
		_guns[n] = g
		for m: MeshInstance3D in g.find_children("*", "MeshInstance3D"):
			m.material_override = paint("guns")
			_seen.append(m)
	_things()
	_plant_tree()
	_dye()
	_arm(SlamK.RIPSAW)
	_rough(0)

## What the left hand may hold: a frag and the knife. They wait there unseen.
func _things() -> void:
	if _paints.get("ball") == null:
		var c := StandardMaterial3D.new()
		c.albedo_color = Color(0.06, 0.075, 0.05)
		c.roughness = 0.6
		var m := SphereMesh.new()
		m.radius = 0.032
		m.height = 0.075
		m.radial_segments = 12
		m.rings = 6
		m.material = c
		_made["ball"] = m
		_paints["ball"] = c
	_ball = MeshInstance3D.new()
	_ball.mesh = _made["ball"]
	_ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ball.visible = false
	add_child(_ball)
	_knife = (_made["knife"] as PackedScene).instantiate()
	for m: MeshInstance3D in _knife.find_children("*", "MeshInstance3D"):
		m.material_override = _paints["knife"]
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_knife.visible = false
	add_child(_knife)

func _plant_tree() -> void:
	tree = AnimationTree.new()
	tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for n: String in _libs:
		# What is called RESET, without a library, is what Godot mixes from.
		tree.add_animation_library(n if n != "rest" else "", _libs[n])
	var t := AnimationNodeBlendTree.new()
	var put := func(name: String, node: AnimationNode, from: Array) -> void:
		t.add_node(name, node)
		for i in from.size():
			t.connect_node(name, i, from[i])
		_nodes[name] = node
	var clip := func(name: String, of: String) -> void:
		var a := AnimationNodeAnimation.new()
		a.animation = of
		put.call(name, a, [])
	for f: Array in [["a", AHEAD, LOW_AHEAD], ["b", BACK, LOW_BACK]]:
		put.call("up_" + f[0], _space("stand%d" % _style, f[0], f[1], [["walk", WALK], ["run", RUN], ["sprint", SPRINT]]), [])
		put.call("bent_" + f[0], _space("kneel", f[0], f[2], [["low", LOW]]), [])
	put.call("up", AnimationNodeBlend2.new(), ["up_a", "up_b"])
	put.call("bent", AnimationNodeBlend2.new(), ["bent_a", "bent_b"])
	put.call("low", AnimationNodeBlend2.new(), ["up", "bent"])
	put.call("stride", AnimationNodeTimeSeek.new(), ["low"])
	clip.call("air_", "legs/air")
	put.call("rise", AnimationNodeTimeSeek.new(), ["air_"])
	put.call("air", AnimationNodeBlend2.new(), ["stride", "rise"])
	clip.call("slide_", "legs/slide")
	put.call("slide", AnimationNodeBlend2.new(), ["air", "slide_"])
	clip.call("hold", "ripsaw/hold")
	clip.call("aim", "ripsaw/aim")
	put.call("ads", AnimationNodeBlend2.new(), ["hold", "aim"])
	put.call("pitch", AnimationNodeTimeSeek.new(), ["ads"])
	clip.call("sprint_", "ripsaw/sprint")
	put.call("swing", AnimationNodeTimeSeek.new(), ["sprint_"])
	put.call("sprint", AnimationNodeBlend2.new(), ["pitch", "swing"])
	clip.call("act0_", "ripsaw/reload")
	put.call("at0", AnimationNodeTimeSeek.new(), ["act0_"])
	put.call("act0", AnimationNodeBlend2.new(), ["sprint", "at0"])
	clip.call("act1_", "ripsaw/reload")
	put.call("at1", AnimationNodeTimeSeek.new(), ["act1_"])
	put.call("act1", AnimationNodeBlend2.new(), ["act0", "at1"])
	var both := AnimationNodeBlend2.new()
	both.filter_enabled = true
	for p in _upper:
		both.set_filter_path(NodePath(p), true)
	put.call("both", both, ["slide", "act1"])
	clip.call("fall_", "fall/back")
	put.call("fall_at", AnimationNodeTimeSeek.new(), ["fall_"])
	put.call("fall", AnimationNodeBlend2.new(), ["both", "fall_at"])
	t.connect_node("output", 0, "fall")
	tree.tree_root = t
	_body.add_child(tree)
	tree.root_node = NodePath("..")
	tree.active = true
	tree.set(&"parameters/both/blend_amount", 1.0)

## Legs by where they go, in metres a second: to the right and ahead. One fan for each pace, and straight ahead one more for the sprint.
func _space(middle: String, family: String, ways: Array[int], rings: Array) -> AnimationNodeBlendSpace2D:
	var s := AnimationNodeBlendSpace2D.new()
	s.auto_triangles = false
	s.min_space = Vector2(-7, -7)
	s.max_space = Vector2(7, 7)
	var point := func(clip: String, at: Vector2) -> int:
		var a := AnimationNodeAnimation.new()
		a.animation = "legs/" + clip
		s.add_blend_point(a, at, -1, clip)
		return s.get_blend_point_count() - 1
	var last: Array = []
	var zero: int = point.call(middle, Vector2.ZERO)
	for r: Array in rings:
		var now: Array = []
		for w in ways:
			var there: bool = r[0] != "sprint" or absi(w) < 50
			now.append(point.call("%s_%s%d" % [r[0], family, w], Vector2(sin(deg_to_rad(w)), cos(deg_to_rad(w))) * (r[1] as float)) if there else -1)
		for i in ways.size() - 1:
			if now[i] < 0 or now[i + 1] < 0:
				continue
			if last.is_empty():
				s.add_triangle(zero, now[i], now[i + 1])
			else:
				s.add_triangle(last[i], now[i], now[i + 1])
				s.add_triangle(last[i], now[i + 1], last[i + 1])
		last = now
	return s

func _arm(id: int) -> void:
	if id == gun_id:
		return
	gun_id = id
	var n: String = GUNS.get(id, "sidekick")
	if _gun != null:
		_gun.visible = false
	_gun = _guns[n]
	_gun.visible = true
	_mag = _gun.get_node_or_null("mag")
	_at = (_libs[n] as AnimationLibrary).get_meta("at")
	for k: String in ["hold", "aim", "sprint_"]:
		(_nodes[k] as AnimationNodeAnimation).animation = n + "/" + k.trim_suffix("_")
	for i in 2:
		if _act[i] != "":
			(_nodes["act%d_" % i] as AnimationNodeAnimation).animation = n + "/" + _act[i]
	if step >= 0:
		var s := step
		step = -1
		_rough(s)

func _dye() -> void:
	for m in _seen:
		m.set_instance_shader_parameter(&"side", side)

## How finely they are drawn. Shadows make do with the next rougher body, and small things far away throw none.
func _rough(to: int) -> void:
	if to == step:
		return
	step = to
	for i in 3:
		var shadow := i == mini(to + 1, 2)
		_lods[i].visible = i == to or shadow
		_lods[i].cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if not shadow else (GeometryInstance3D.SHADOW_CASTING_SETTING_ON if i == to else GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY)
	for m: MeshInstance3D in _gun.find_children("*", "MeshInstance3D"):
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if to == 0 and m.name == "body" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

## The ground of the rules, for the feet to come down on. Without it they stand on a level floor.
func stand_in(world: SlamWorld) -> void:
	brace.feet.world = world

## The back, where a pack sits: between the shoulder blades, its -z the way the chest faces.
func back() -> Transform3D:
	return global_transform * brace.back_at

## Over which place of the floor the middle of the body is. Whoever has fallen lies a good step from where they stood.
func lies_at() -> Vector3:
	var at := global_transform * skeleton.get_bone_global_pose(0).origin
	return Vector3(at.x, global_position.y, at.z)

## Where the muzzle is in the world.
func muzzle() -> Vector3:
	return global_transform * (brace.gun_at * _mark("muzzle", Vector3(0, 0.05, -0.6)))

func _mark(n: String, other: Vector3) -> Vector3:
	if not _at.has(n):
		return other
	var a: Array = _at[n]
	return Vector3(a[0], a[1], a[2])

static func _toward(a: float, b: float, dt: float, speed: float) -> float:
	return a + (b - a) * (1.0 - exp(-dt * speed))

static func _swing(s: Vector2, dt: float, stiff: float, calm: float) -> Vector2:
	var v := s.y + (-s.x * stiff - s.y * calm) * dt
	return Vector2(s.x + v * dt, v)

## A shot of their own.
func shot() -> void:
	_kick.y += 2.1 if gun_id == SlamK.VERDICT else (1.3 if gun_id == SlamK.SIDEKICK else 1.0)

## A bullet or a blade got them, flying `way` (in the world). `zone` is what it hit: 2 the head, 1 the trunk, 0 the legs.
func flinch(way: Vector3, zone: int, force: float) -> void:
	var w := way.rotated(Vector3.UP, -rotation.y)
	var k := force / (1.0 + 2.5 * (absf(_bow.x) + absf(_twist.x) + absf(_tilt.x)))
	var body := k * (0.45 if zone == 2 else (0.4 if zone == 0 else 1.0))
	_bow.y += w.z * 8.0 * (-0.6 if zone == 0 else 1.0) * body
	_tilt.y -= w.x * 9.0 * body
	_twist.y += w.z * 4.0 * body * (1.0 if fmod(_clock, 0.2) < 0.1 else -1.0)
	_dip.y -= (1.4 if zone == 0 else 0.4) * k

## Forgets how they got here: for jumps in time and place.
func reset() -> void:
	_fresh = true
	_backward = false
	fallen = -1.0
	_falls_next = false
	brace.fallen = -1.0
	brace.reset()
	tree.set(&"parameters/fall/blend_amount", 0.0)
	_act_k = PackedFloat32Array([0.0, 0.0])
	for s: String in ["_dip", "_bow", "_twist", "_tilt", "_kick"]:
		set(s, Vector2.ZERO)
	for m in _seen:
		m.set_instance_shader_parameter(&"live", 1.0)

## Puts them as `p` is now. `attack` is the side that attacks, which decides whether somebody at a bomb arms or ends it.
func follow(p: SlamPlayer, attack: int, dt: float) -> void:
	_clock += dt
	if fallen >= 0.0:
		_lie(dt)
		return
	var at := Vector3(p.x, p.y, p.z)
	if (position - at).length_squared() > 4.0:
		_fresh = true
		brace.feet.reset()
	var yaw := p.yaw
	var fresh := _fresh
	if fresh:
		dt = maxf(dt, 0.0001)
	var quick := 1e9 if fresh else 1.0
	_arm(p.gun_id())
	# What the legs feel follows what they are told.
	var sin_y := sin(yaw)
	var cos_y := cos(yaw)
	var wish := Vector2(p.vx * cos_y - p.vz * sin_y, -p.vx * sin_y - p.vz * cos_y)
	_go = _go.lerp(wish, 1.0 - exp(-dt * 15.0 * quick))
	_lag = _lag.lerp(wish, 1.0 - exp(-dt * 5.5 * quick))
	_push = _push.lerp(((wish - _lag) / 4.4).limit_length(1.0), 1.0 - exp(-dt * 10.0 * quick))
	var on_ground := p.ground != 0
	var slides := p.slide_t > 0.0
	var speed := _go.length()
	_low = _toward(_low, clampf((1.8 - p.height) / 0.68, 0.0, 1.0), dt, 24.0 * quick)
	_air = _toward(_air, 0.0 if on_ground else 1.0, dt, 14.0 * quick)
	_down = _toward(_down, 1.0 if slides else 0.0, dt, (16.0 if slides else 22.0) * quick)
	var run := clampf(speed / 1.3, 0.0, 1.0) * (1.0 - _air) * (1.0 - _down)
	if speed > 0.4:
		var off := absf(rad_to_deg(atan2(_go.x, _go.y)))
		_backward = off > (TO_AHEAD if _backward else TO_BACK)
	_back = move_toward(_back, 1.0 if _backward else 0.0, 1.0 if fresh else dt / 0.12)
	if on_ground and not slides and speed > 0.05:
		_phase = fposmod(_phase + dt * speed / _stride(), 1.0)
	var upright := _go if speed <= SPRINT else _go * (SPRINT / speed)
	var crouched := _go if speed <= LOW else _go * (LOW / speed)
	for i in 2:
		tree.set(UP[i], upright)
		tree.set(BENT[i], crouched)
	tree.set(&"parameters/up/blend_amount", _back)
	tree.set(&"parameters/bent/blend_amount", _back)
	tree.set(&"parameters/low/blend_amount", _low)
	tree.set(&"parameters/stride/seek_request", _phase)
	tree.set(&"parameters/air/blend_amount", _air)
	tree.set(&"parameters/rise/seek_request", clampf((p.vy + 6.0) / 12.0, 0.0, 1.0))
	tree.set(&"parameters/slide/blend_amount", _down)
	# The upper body: where they look, what they aim at, what the hands do.
	var fast := clampf(p.sprint, 0.0, 1.0) * run * (1.0 - p.ads)
	tree.set(&"parameters/ads/blend_amount", p.ads)
	tree.set(&"parameters/pitch/seek_request", clampf((p.pitch / PITCH + 1.0) * 0.5, 0.0, 1.0))
	tree.set(&"parameters/sprint/blend_amount", fast)
	tree.set(&"parameters/swing/seek_request", _phase)
	_hands(p, attack, dt, fresh)
	var still := 0.0
	var level := 0.0
	for i in 2:
		var k := _act_k[i] if i == 1 else _act_k[0] * (1.0 - _act_k[1])
		level += k
		if k > 0.0 and _act[i] in STILL:
			still += k
	brace.pitch = p.pitch * (level - still + (1.0 - level) * fast)
	brace.loose = fast
	# Landing, starting, braking, being struck.
	if on_ground and _vy < -2.0:
		_dip.y += maxf(_vy * 0.16, -1.1)
	_vy = 0.0 if on_ground else p.vy
	var h := minf(dt, 0.03)
	_dip = _swing(_dip, h, 160.0, 17.0)
	_bow = _swing(_bow, h, 150.0, 13.0)
	_twist = _swing(_twist, h, 140.0, 13.0)
	_tilt = _swing(_tilt, h, 150.0, 13.0)
	_kick = _swing(_kick, h, 420.0, 26.0)
	var free := (1.0 - _low) * (1.0 - _down)
	brace.bend = Vector3(-_push.y * 0.2 * free * (1.0 - 0.85 * fast if _push.y > 0.0 else 1.0) + _bow.x + _kick.x * 0.12, _twist.x, -_push.x * 0.2 - _go.x * 0.011 * run + _tilt.x)
	brace.kick = _kick.x * 0.9
	brace.dip = clampf(_dip.x, -0.06, 0.03)
	brace.height = p.height
	brace.ground = on_ground
	brace.down = _down
	brace.air = _air
	# A slide goes feet first, wherever they look.
	var way := clampf(atan2(-_go.x, _go.y), -1.5, 1.5) if slides and speed > 1.0 else 0.0
	_slide_way = way if fresh or _down < 0.05 else lerp_angle(_slide_way, way, 1.0 - exp(-dt * 18.0))
	brace.hips_turn = _slide_way * _down
	# Stairs lift the rules' body all at once. The one that is seen takes a moment to follow.
	var up := p.y - _high
	_high = p.y
	_rise = clampf(_rise - up, -0.3, 0.3) if not fresh and _stood > 0.06 and absf(up) > 4.5 * dt and absf(up) < 0.7 else _rise * exp(-dt * 18.0)
	_stood = _stood + dt if on_ground else 0.0
	position = at + Vector3(0, _rise, 0)
	rotation = Vector3(0, yaw, 0)
	_fresh = false
	brace.mode = SoldierFeet.HANGS if not on_ground or slides or p.mantle_t > 0.0 else (SoldierFeet.WALKS if wish.length() > (GOES.y if brace.mode == SoldierFeet.WALKS else GOES.x) else SoldierFeet.STANDS)
	brace.home = position
	brace.yaw = yaw
	brace.going = Vector3(p.vx, 0, p.vz)
	brace.phase = _phase
	if brace.mode == SoldierFeet.WALKS:
		brace.beat = _beat()
		brace.cycle = _stride() / maxf(speed, 0.5)
	if _falls_next:
		brace.keep = true
		_falls_next = false
		fallen = 0.0
	tree.advance(dt)
	brace.work(dt)
	if _ball.visible:
		_ball.position = brace.hand_at
	if _knife.visible:
		_knife.position = brace.hand_at

## One pace of the legs: for each way there is a clip for, how far a whole stride takes them and when each foot comes down in it.
class Pace:
	var ahead: Array[int]
	var back: Array[int]
	var long: Array[PackedFloat32Array] = [[], []]
	var beats: Array[Array] = [[], []]

	func _init(ring: String, of: AnimationLibrary) -> void:
		ahead = LOW_AHEAD if ring == "low" else AHEAD
		back = LOW_BACK if ring == "low" else BACK
		var strides: Dictionary = of.get_meta("strides")
		var all: Dictionary = of.get_meta("beats")
		for f in 2:
			for w: int in ahead if f == 0 else back:
				var n := "%s_%s%d" % [ring, "a" if f == 0 else "b", w]
				var b: Array = all.get(n, MIDDLE)
				long[f].append(strides.get(n, 2.9))
				beats[f].append(Vector4(b[0], b[1], b[2], b[3]))

	## Between which two ways `turn` lies: the first of them, and behind the point how far on to the second.
	static func _find(ways: Array[int], turn: float) -> float:
		var i := 0
		while i < ways.size() - 2 and ways[i + 1] < turn:
			i += 1
		return i + clampf((turn - ways[i]) / (ways[i + 1] - ways[i]), 0.0, 0.99999)

	func stride(turn: float, over: float) -> float:
		var x := _find(ahead, turn)
		var i := int(x)
		var a := lerpf(long[0][i], long[0][i + 1], x - i)
		if over == 0.0:
			return a
		x = _find(back, fposmod(turn, 360.0))
		i = int(x)
		return lerpf(a, lerpf(long[1][i], long[1][i + 1], x - i), over)

	func beat(turn: float, over: float) -> Vector4:
		var x := _find(ahead, turn)
		var i := int(x)
		var a := (beats[0][i] as Vector4).lerp(beats[0][i + 1], x - i)
		if over == 0.0:
			return a
		x = _find(back, fposmod(turn, 360.0))
		i = int(x)
		return a.lerp((beats[1][i] as Vector4).lerp(beats[1][i + 1], x - i), over)

## How far one whole stride takes them, for these legs at this pace.
func _stride() -> float:
	var turn := rad_to_deg(atan2(_go.x, _go.y))
	var speed := _go.length()
	var up := 0.0
	if _low < 1.0:
		if speed < RUN:
			up = _paces[0].stride(turn, _back)
			up = up * speed / WALK if speed < WALK else lerpf(up, _paces[1].stride(turn, _back), (speed - WALK) / (RUN - WALK))
		else:
			up = lerpf(_paces[1].stride(turn, _back), _paces[2].stride(turn, _back), minf((speed - RUN) / (SPRINT - RUN), 1.0))
	if _low > 0.0:
		up = lerpf(up, _paces[3].stride(turn, _back) * minf(speed / LOW, 1.0), _low)
	return maxf(up, 0.1)

## When each foot comes down in this stride and for how long: right, then left. Mixed as the clips are.
func _beat() -> Vector4:
	var turn := rad_to_deg(atan2(_go.x, _go.y))
	var speed := _go.length()
	var up: Vector4
	if speed < RUN:
		up = _paces[0].beat(turn, _back)
		if speed >= WALK:
			up = up.lerp(_paces[1].beat(turn, _back), (speed - WALK) / (RUN - WALK))
	else:
		up = _paces[1].beat(turn, _back).lerp(_paces[2].beat(turn, _back), minf((speed - RUN) / (SPRINT - RUN), 1.0))
	return up if _low < 0.01 else up.lerp(_paces[3].beat(turn, _back), _low)

## What the hands are about, and how far they are with it. The newest lies on top and the one before shows through until it is there.
func _hands(p: SlamPlayer, attack: int, dt: float, fresh: bool) -> void:
	var what := ""
	var at := 0.0
	if p.mantle_t > 0.0:
		what = "climb"
	elif p.work > 0.0:
		what = "arm" if p.team == attack else "cut"
		at = fmod(_clock, ((_libs["ripsaw"] as AnimationLibrary).get_animation(what)).length)
	elif p.melee_t > 0.0:
		what = "blow"
		at = 1.0 - p.melee_t / BLOW
	elif p.nade_t > 0.0:
		what = "throw"
		at = 1.0 - p.nade_t / SlamK.THROW
	elif p.tac_t > 0.0:
		what = "lob"
		at = 1.0 - p.tac_t / SlamK.THROW
	elif p.cook > 0.0:
		what = "cook"
	elif p.reload_t > 0.0:
		what = "reload"
		at = 1.0 - p.reload_t / maxf(p.gun().reload, 0.1)
	elif p.swap_t > 0.0:
		what = "swap"
		at = 1.0 - p.swap_t / maxf(p.gun().raise, 0.1)
	elif p.stun_t > 0.0:
		what = "daze"
	if what != "" and what != _act[_top] and not (_act_k[_top] < 0.01 and _act[1 - _top] == what):
		if _act_k[_top] > 0.01:
			_top = 1 - _top
		_act[_top] = what
		_act_k[_top] = 0.0
		(_nodes["act%d_" % _top] as AnimationNodeAnimation).animation = "%s/%s" % [GUNS.get(gun_id, "sidekick"), what]
	for i in 2:
		var on := what != "" and _act[i] == what and i == _top
		if on:
			_act_at[i] = at if what == "arm" or what == "cut" else clampf(at, 0.0, 1.0)
		# The lower one waits under the upper one until that covers it.
		if on or i == 1 or _act_k[1] > 0.98 or _act_k[1] < 0.02 or _top == 0:
			_act_k[i] = (1.0 if on else 0.0) if fresh else _toward(_act_k[i], 1.0 if on else 0.0, dt, 22.0 if on or what != "" else 14.0)
		tree.set(ACTS[i], _act_k[i])
		tree.set(ACTS_AT[i], _act_at[i])
	if _mag != null:
		_mag.visible = not (what == "reload" and at > 0.27 and at < 0.62)
	var ball := what == "cook" or at < 0.14 and (what == "throw" or what == "lob")
	if _ball.visible != ball:
		_ball.visible = ball
	_cuts(what == "blow" and at < 0.8 and step < 2, at, p.pitch)

## The knife in the left hand while they strike. It goes across from the left. client/gfx/soldier.ts and rig.ts.
func _cuts(on: bool, at: float, pitch: float) -> void:
	if _knife.visible != on:
		_knife.visible = on
	if on:
		var way := Quaternion(Vector3.RIGHT, pitch) * Vector3(lerpf(-0.35, 0.75, smoothstep(0.02, 0.32, at)), 0.55, -0.75).normalized()
		_knife.quaternion = Quaternion(Vector3.FORWARD, way)

## They go down. `way` is how the shot flew (in the world, flat), `world` the walls of the rules, if there are any.
func fall(p: SlamPlayer, way: Vector3, how: int, head: bool, world: SlamWorld) -> void:
	way.y = 0.0
	var move := Vector3(p.vx, 0, p.vz)
	var blast := how == SlamK.HOW_FRAG or how == SlamK.HOW_BOMB
	if way.length_squared() < 0.0001:
		way = move if move.length() > 0.5 else Vector3(-sin(p.yaw), 0, -cos(p.yaw))
	way = way.normalized()
	# Seen from them: 0 is a shot from the front that throws them back, half a turn one from behind.
	var w := way.rotated(Vector3.UP, -p.yaw)
	var turn := atan2(w.x, w.z)
	var clip := "back"
	var of := 0.0
	if blast:
		clip = "blast"
		of = clampf(turn, -PI, PI)
		turn = 0.0
	elif absf(turn) < PI / 4.0:
		clip = "head" if head else "back"
		if move.length() > 3.5 and move.normalized().dot(Vector3(-sin(p.yaw), 0, -cos(p.yaw))) > 0.6:
			clip = "run"
	elif absf(turn) > PI * 0.75:
		clip = "ahead"
		turn = wrapf(turn - PI, -PI, PI)
	else:
		clip = "right" if turn > 0.0 else "left"
		turn -= signf(turn) * PI / 2.0
	_fall_clip = clip
	_ball.visible = false
	_knife.visible = false
	(_nodes["fall_"] as AnimationNodeAnimation).animation = "fall/" + clip
	_fall_yaw = p.yaw
	_fall_turn = (of if blast else turn) if clip != "run" else turn * 0.5
	_fall_from = Vector3(p.x, p.y, p.z)
	_fall_drift = move * (0.16 if clip != "run" else 0.0)
	_fall_floor = p.y
	_fall_tilt = Quaternion.IDENTITY
	_fall_speed = minf(p.vy, 0.0)
	if world != null:
		_find_room(world)
	_falls_next = true

## The clips know of no walls and no stairs. So before they fall a place is looked for where all of them can lie: away from a wall as far as it takes, or turned along it.
func _find_room(world: SlamWorld) -> void:
	var ends: PackedVector3Array = _ends[_fall_clip]
	var turn := _fall_turn
	var drift := _fall_drift
	var least := 1e9
	var long := drift.length()
	if long > 0.01:
		drift *= clampf((world._cast(_fall_from.x, _fall_from.y + 0.5, _fall_from.z, drift.x / long, 0.0, drift.z / long, long + AWAY, SlamK.CLIP).t - AWAY) / long, 0.0, 1.0)
	var ground := _floor(world, _fall_from)
	var up: Vector3 = ground[1]
	for aside: float in [0.0, 0.8, -0.8, 1.7, -1.7]:
		var by := Quaternion(Vector3.UP, _fall_yaw + turn + aside)
		var push := drift
		var left := 0.0
		for n in 3:
			left = 0.0
			var add := Vector3.ZERO
			var from := _fall_from + push
			from.y = ground[0] + AWAY - (push.x * up.x + push.z * up.z) / up.y
			for k in ends.size():
				if k == 1:
					continue
				var to := by * ends[k]
				var far := to.length()
				if far < 0.05:
					continue
				# Along the floor, on stairs as well.
				var way := to - up * to.dot(up)
				way = way.normalized()
				far += AWAY
				var h := world._cast(from.x, from.y, from.z, way.x, way.y, way.z, far, SlamK.CLIP)
				if h.t >= far or h.ny > 0.5:
					continue
				var wall := Vector3(h.nx, 0.0, h.nz).normalized()
				var deep := (h.t - far + AWAY) * way.dot(wall) + AWAY
				left = maxf(left, deep)
				add += wall * maxf(0.0, deep - add.dot(wall))
			if left < 0.03:
				break
			# Nobody is pushed through the wall behind them.
			long = add.length()
			if long > 0.001:
				var h := world._cast(from.x, from.y, from.z, add.x / long, 0.0, add.z / long, long + AWAY, SlamK.CLIP)
				push += add * clampf((h.t - AWAY) / long, 0.0, 1.0)
		var cost := left * 4.0 + absf(aside) * 0.1 + (push - drift).length() * 0.35
		if cost < least:
			least = cost
			_fall_turn = turn + aside
			_fall_drift = push
		if left < 0.03 and (push - drift).length() < 0.35:
			break
	# They lie on the line from the floor under the head to the floor under the feet, or as the floor under their middle does where one of them hangs over an edge.
	var lies := Quaternion(Vector3.UP, _fall_yaw + _fall_turn)
	var head := lies * ends[0]
	var feet := lies * ends[1]
	var mid := (head + feet) * 0.5
	var from := _fall_from + _fall_drift
	var under := _floor(world, from + mid)
	var high: float = _floor(world, from + head)[0]
	var low: float = _floor(world, from + feet)[0]
	var along := head - feet
	var rise := (high - low) / along.length()
	along = along.normalized()
	up = under[1]
	var tilt := Vector3(-up.x, 0.0, -up.z) / up.y
	var step_ := rise - tilt.dot(along)
	if absf(step_) < 0.3:
		tilt += along * step_
		_fall_floor = maxf((high + low) * 0.5, under[0]) - tilt.dot(mid)
	else:
		_fall_floor = under[0] - tilt.dot(mid)
	_fall_tilt = Quaternion(Vector3.UP, Vector3(-tilt.x, 1.0, -tilt.z).normalized())
	# Treads stand out of the smooth slope that the rules walk on, and they lie on their edges.
	var out := 0.0
	for k in 17:
		var at := from + lies * (ends[0].lerp(ends[1], k / 16.0))
		var far: float = world._cast(at.x, _fall_from.y + 0.6, at.z, 0.0, -1.0, 0.0, 12.0, SlamK.CLIP).t
		if far > 0.0:
			out = maxf(out, _fall_from.y + 0.6 - far - _floor(world, at)[0])
	_fall_floor += minf(out, 0.25)

## How high the floor under a place is and how it is tilted, at where somebody fell or below.
func _floor(world: SlamWorld, at: Vector3) -> Array:
	var h := world._cast(at.x, _fall_from.y + 0.6, at.z, 0.0, -1.0, 0.0, 12.0, SlamK.CLIP | SlamK.SHOT)
	if h.t >= 12.0 or h.t <= 0.0:
		return [_fall_from.y, Vector3.UP]
	return [_fall_from.y + 0.6 - h.t, Vector3(h.nx, h.ny, h.nz) if h.ny > 0.7 else Vector3.UP]

func _lie(dt: float) -> void:
	fallen += dt
	brace.fallen = fallen
	var a: Animation = (_libs["fall"] as AnimationLibrary).get_animation(_fall_clip)
	tree.set(&"parameters/fall/blend_amount", 1.0)
	tree.set(&"parameters/fall_at/seek_request", minf(fallen, a.length))
	var k := 1.0 - exp(-fallen * 6.0)
	_fall_speed -= 14.0 * dt
	position.x = _fall_from.x + _fall_drift.x * k
	position.z = _fall_from.z + _fall_drift.z * k
	position.y = move_toward(position.y, _fall_floor, 3.0 * dt) if position.y < _fall_floor else maxf(position.y + _fall_speed * dt, _fall_floor)
	quaternion = Quaternion.IDENTITY.slerp(_fall_tilt, smoothstep(0.15, 0.6, fallen)) * Quaternion(Vector3.UP, _fall_yaw + _fall_turn * smoothstep(0.0, 0.3, fallen))
	if fallen < 1.5:
		var live := clampf(1.0 - fallen / 0.9, 0.0, 1.0) * (1.0 if sin(fallen * 47.0) > -0.3 else 0.3)
		for m in _seen:
			m.set_instance_shader_parameter(&"live", live)
	# Once they lie still there is nothing left to work out.
	if fallen < a.length + 0.4:
		tree.advance(dt)
		brace.work(dt)

## How finely, seen from so far away. `zoom` is how much larger than at 60 degrees things look.
func seen_from(far: float, zoom: float) -> void:
	var d := far / zoom
	_rough(0 if d < ROUGHER[0] else (1 if d < ROUGHER[1] else 2))
