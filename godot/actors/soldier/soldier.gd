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
## How far the feet may point away from the gun before they step after it, and the most a fast turn leaves them behind.
const LAG: float = 0.7
const LAG_MOST: float = 1.15
const STEP: float = 0.24

static var _libs: Dictionary = {}
static var _paints: Dictionary = {}
static var _upper: PackedStringArray = []
## Outfits and guns, held on to: nobody waits for the disk because somebody draws a pistol.
static var _made: Dictionary = {}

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
var _mag: MeshInstance3D
var _ball: MeshInstance3D
var _at: Dictionary = {}
var _nodes: Dictionary = {}
var _strides: Dictionary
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
var _foot := PackedFloat32Array([0.0, 0.0])
var _foot_from := PackedFloat32Array([0.0, 0.0])
var _foot_t := PackedFloat32Array([1.0, 1.0])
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
var _fall_speed: float = 0.0
var _falls_next: bool = false

## Everything that is read from disk, once for all of them.
static func _load() -> void:
	if not _libs.is_empty():
		return
	for n: String in Array(OUTFITS) + GUNS.values():
		_made[n] = load("res://actors/soldier/%s.glb" % n)
		paint(n if n in OUTFITS else "guns")
	for n: String in ["legs", "ripsaw", "hornet", "verdict", "sidekick", "fall", "rest"]:
		_libs[n] = load("res://actors/soldier/clips/%s.res" % n)
	var hold: Animation = (_libs["ripsaw"] as AnimationLibrary).get_animation("hold")
	for t in hold.get_track_count():
		var p := str(hold.track_get_path(t))
		if not _upper.has(p):
			_upper.append(p)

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
	_strides = (_libs["legs"] as AnimationLibrary).get_meta("strides")
	_body = (_made[outfit] as PackedScene).instantiate()
	add_child(_body)
	skeleton = _body.get_node("Skeleton3D")
	for i in 3:
		var l: MeshInstance3D = skeleton.get_node("lod%d" % i)
		l.material_override = paint(outfit)
		# Joints move about, and the box of a mesh is that of its rest.
		l.custom_aabb = AABB(Vector3(-1.3, -0.4, -1.5), Vector3(2.6, 2.7, 3.0))
		_lods.append(l)
	brace = Brace.new()
	brace.name = "Brace"
	skeleton.add_child(brace)
	_hand = BoneAttachment3D.new()
	_hand.bone_name = "gun"
	skeleton.add_child(_hand)
	_plant_tree()
	_arm(SlamK.RIPSAW)
	_rough(0)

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
	_put("both/blend_amount", 1.0)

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

func _put(what: String, to: Variant) -> void:
	tree.set("parameters/" + what, to)

func _arm(id: int) -> void:
	if id == gun_id:
		return
	gun_id = id
	var n: String = GUNS.get(id, "sidekick")
	if _gun != null:
		_gun.free()
	_gun = (_made[n] as PackedScene).instantiate()
	_hand.add_child(_gun)
	for m: MeshInstance3D in _gun.find_children("*", "MeshInstance3D"):
		m.material_override = paint("guns")
	_mag = _gun.get_node_or_null("mag")
	_at = (_libs[n] as AnimationLibrary).get_meta("at")
	for k: String in ["hold", "aim", "sprint_"]:
		(_nodes[k] as AnimationNodeAnimation).animation = n + "/" + k.trim_suffix("_")
	for i in 2:
		if _act[i] != "":
			(_nodes["act%d_" % i] as AnimationNodeAnimation).animation = n + "/" + _act[i]
	_dye()
	if step >= 0:
		var s := step
		step = -1
		_rough(s)

func _dye() -> void:
	for l: Node in _lods + (_gun.find_children("*", "MeshInstance3D") if _gun != null else []):
		(l as MeshInstance3D).set_instance_shader_parameter("side", side)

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

## Where the muzzle is, seen from the soldier.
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
	_put("fall/blend_amount", 0.0)
	_act_k = PackedFloat32Array([0.0, 0.0])
	for s: String in ["_dip", "_bow", "_twist", "_tilt", "_kick"]:
		set(s, Vector2.ZERO)
	for m: Node in skeleton.find_children("*", "MeshInstance3D", true, false):
		(m as MeshInstance3D).set_instance_shader_parameter("live", 1.0)

## Puts them as `p` is now. `attack` is the side that attacks, which decides whether somebody at a bomb arms or ends it.
func follow(p: SlamPlayer, attack: int, dt: float) -> void:
	_clock += dt
	if fallen >= 0.0:
		_lie(dt)
		return
	var at := Vector3(p.x, p.y, p.z)
	if (position - at).length_squared() > 4.0:
		_fresh = true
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
	for f: String in ["a", "b"]:
		_put("up_%s/blend_position" % f, _go if speed <= SPRINT else _go * (SPRINT / speed))
		_put("bent_%s/blend_position" % f, _go if speed <= LOW else _go * (LOW / speed))
	_put("up/blend_amount", _back)
	_put("bent/blend_amount", _back)
	_put("low/blend_amount", _low)
	_put("stride/seek_request", _phase)
	_put("air/blend_amount", _air)
	_put("rise/seek_request", clampf((p.vy + 6.0) / 12.0, 0.0, 1.0))
	_put("slide/blend_amount", _down)
	# The upper body: where they look, what they aim at, what the hands do.
	var fast := clampf(p.sprint, 0.0, 1.0) * run * (1.0 - p.ads)
	_put("ads/blend_amount", p.ads)
	_put("pitch/seek_request", clampf((p.pitch / PITCH + 1.0) * 0.5, 0.0, 1.0))
	_put("sprint/blend_amount", fast)
	_put("swing/seek_request", _phase)
	_hands(p, attack, dt, fresh)
	var still := 0.0
	var level := 0.0
	for i in 2:
		var k := _act_k[i] if i == 1 else _act_k[0] * (1.0 - _act_k[1])
		level += k
		if _act[i] in ["climb", "arm", "cut"]:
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
	_feet(yaw, speed, on_ground, slides, p, dt, fresh)
	# Stairs lift the rules' body all at once. The one that is seen takes a moment to follow.
	var up := p.y - _high
	_high = p.y
	_rise = clampf(_rise - up, -0.3, 0.3) if not fresh and _stood > 0.06 and absf(up) > 4.5 * dt and absf(up) < 0.7 else _rise * exp(-dt * 18.0)
	_stood = _stood + dt if on_ground else 0.0
	position = at + Vector3(0, _rise, 0)
	rotation = Vector3(0, yaw, 0)
	_fresh = false
	if _falls_next:
		brace.keep = true
		_falls_next = false
		fallen = 0.0
	tree.advance(dt)

## How far one whole stride takes them, for these legs at this pace.
func _stride() -> float:
	var turn := rad_to_deg(atan2(_go.x, _go.y))
	var speed := _go.length()
	var of := func(ring: String) -> float:
		var ahead := _between(ring, "a", LOW_AHEAD if ring == "low" else AHEAD, turn)
		return ahead if _back == 0.0 else lerpf(ahead, _between(ring, "b", LOW_BACK if ring == "low" else BACK, fposmod(turn, 360.0)), _back)
	var walk: float = of.call("walk")
	var up: float
	if speed < WALK:
		up = walk * speed / WALK
	elif speed < RUN:
		up = lerpf(walk, of.call("run"), (speed - WALK) / (RUN - WALK))
	else:
		up = lerpf(of.call("run"), of.call("sprint"), clampf((speed - RUN) / (SPRINT - RUN), 0.0, 1.0))
	var bent: float = of.call("low") * minf(speed / LOW, 1.0)
	return maxf(lerpf(up, bent, _low), 0.1)

func _between(ring: String, family: String, ways: Array[int], turn: float) -> float:
	var i := 0
	while i < ways.size() - 2 and ways[i + 1] < turn:
		i += 1
	var a: float = _strides.get("%s_%s%d" % [ring, family, ways[i]], 2.9)
	return lerpf(a, _strides.get("%s_%s%d" % [ring, family, ways[i + 1]], 2.9), clampf((turn - ways[i]) / (ways[i + 1] - ways[i]), 0.0, 1.0))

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
			_act_at[i] = clampf(at, 0.0, 1.0) if what not in ["arm", "cut"] else at
		# The lower one waits under the upper one until that covers it.
		if on or i == 1 or _act_k[1] > 0.98 or _act_k[1] < 0.02 or _top == 0:
			_act_k[i] = (1.0 if on else 0.0) if fresh else _toward(_act_k[i], 1.0 if on else 0.0, dt, 22.0 if on or what != "" else 14.0)
		_put("act%d/blend_amount" % i, _act_k[i])
		_put("at%d/seek_request" % i, _act_at[i])
	if _mag != null:
		_mag.visible = not (what == "reload" and at > 0.27 and at < 0.62)
	var ball := what == "cook" or (what in ["throw", "lob"] and at < 0.14)
	if ball and _ball == null:
		_ball = MeshInstance3D.new()
		var m := SphereMesh.new()
		m.radius = 0.032
		m.height = 0.075
		m.radial_segments = 12
		m.rings = 6
		var c := StandardMaterial3D.new()
		c.albedo_color = Color(0.06, 0.075, 0.05)
		c.roughness = 0.6
		m.material = c
		_ball.mesh = m
		_ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(_ball)
	if _ball != null:
		_ball.visible = ball
		_ball.position = brace.hand_at

## While they stand the feet stay where they are when they turn, and then step after, one and then the other.
func _feet(yaw: float, speed: float, on_ground: bool, slides: bool, p: SlamPlayer, dt: float, fresh: bool) -> void:
	# A slide goes feet first, wherever they look.
	var way := clampf(atan2(-_go.x, _go.y), -1.5, 1.5) if slides and speed > 1.0 else 0.0
	_slide_way = way if fresh or _down < 0.05 else lerp_angle(_slide_way, way, 1.0 - exp(-dt * 18.0))
	brace.hips_turn = _slide_way * _down
	var stands := on_ground and not slides and speed < 0.35 and not fresh and p.mantle_t <= 0.0
	for i in 2:
		if fresh:
			_foot[i] = yaw
		var off := wrapf(_foot[i] - yaw, -PI, PI)
		if not stands:
			off = _toward(off, 0.0, dt, 16.0)
			_foot_t[i] = 1.0
		elif _foot_t[i] < 1.0:
			_foot_t[i] = minf(_foot_t[i] + dt / STEP, 1.0)
			off = lerpf(wrapf(_foot_from[i] - yaw, -PI, PI), 0.0, smoothstep(0.0, 1.0, _foot_t[i]))
		elif absf(off) > LAG and _foot_t[1 - i] >= 1.0 or absf(off) > 0.12 and _foot_t[1 - i] >= 1.0 and absf(wrapf(_foot[1 - i] - yaw, -PI, PI)) < absf(off) - 0.3:
			_foot_t[i] = 0.0
			_foot_from[i] = _foot[i]
		off = clampf(off, -LAG_MOST, LAG_MOST)
		_foot[i] = yaw + off
		brace.foot_turn[i] = off
		brace.foot_lift[i] = sin(_foot_t[i] * PI) * 0.05 if _foot_t[i] < 1.0 else 0.0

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
	(_nodes["fall_"] as AnimationNodeAnimation).animation = "fall/" + clip
	_fall_yaw = p.yaw
	_fall_turn = (of if blast else turn) if clip != "run" else turn * 0.5
	_fall_from = Vector3(p.x, p.y, p.z)
	_fall_drift = move * (0.16 if clip != "run" else 0.0)
	_fall_floor = p.y
	_fall_speed = minf(p.vy, 0.0)
	# The clips know of no walls. Whoever would fall into one comes away from it, and the floor may be further down.
	if world != null:
		var a: Animation = (_libs["fall"] as AnimationLibrary).get_animation(clip)
		var t := a.find_track(NodePath("Skeleton3D:hips"), Animation.TYPE_POSITION_3D)
		var goes := a.position_track_interpolate(t, a.length)
		goes.y = 0.0
		goes = goes.rotated(Vector3.UP, _fall_yaw + _fall_turn) + _fall_drift
		var far := goes.length()
		if far > 0.05:
			var d := goes / far
			var need := far + 0.75
			var hit := SlamWorld.cast(world, p.x, p.y + 0.5, p.z, d.x, 0.0, d.z, need, 0)
			if hit.t < need:
				_fall_drift -= d * minf(need - hit.t, 0.9)
		var end := _fall_from + goes
		var floor_at := SlamWorld.cast(world, end.x, p.y + 0.6, end.z, 0.0, -1.0, 0.0, 12.0, 0)
		if floor_at.t < 12.0:
			_fall_floor = p.y + 0.6 - floor_at.t
	_falls_next = true

func _lie(dt: float) -> void:
	fallen += dt
	brace.fallen = fallen
	var a: Animation = (_libs["fall"] as AnimationLibrary).get_animation(_fall_clip)
	_put("fall/blend_amount", 1.0)
	_put("fall_at/seek_request", minf(fallen, a.length))
	var k := 1.0 - exp(-fallen * 6.0)
	_fall_speed -= 14.0 * dt
	position.x = _fall_from.x + _fall_drift.x * k
	position.z = _fall_from.z + _fall_drift.z * k
	position.y = move_toward(position.y, _fall_floor, 3.0 * dt) if position.y < _fall_floor else maxf(position.y + _fall_speed * dt, _fall_floor)
	rotation.y = _fall_yaw + _fall_turn * smoothstep(0.0, 0.3, fallen)
	if fallen < 1.5:
		for m: Node in skeleton.find_children("*", "MeshInstance3D", true, false):
			(m as MeshInstance3D).set_instance_shader_parameter("live", clampf(1.0 - fallen / 0.9, 0.0, 1.0) * (1.0 if sin(fallen * 47.0) > -0.3 else 0.3))
	# Once they lie still there is nothing left to work out.
	if fallen < a.length + 0.4:
		tree.advance(dt)

## How finely, seen from so far away. `zoom` is how much larger than at 60 degrees things look.
func seen_from(far: float, zoom: float) -> void:
	var d := far / zoom
	_rough(0 if d < ROUGHER[0] else (1 if d < ROUGHER[1] else 2))
