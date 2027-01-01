extends Node3D
## Soldiers on a plain floor, for looking at them alone.
##   godot/tools/shot.sh res://actors/soldier/demo.tscn /out.png 40 1280 720 do=run far=15 shapes
##   godot --path godot res://actors/soldier/demo.tscn -- do=all far=6
##
##   do=      all (each something else), stand, aim, up, down, crouch, low (crouched and walking), walk, run, back, strafe, sprint, slide, jump, fall,
##            reload, throw, lob, blow, cook, swap, daze, climb, arm, cut, turn, die, fight
##   far=     metres from the camera to the middle of the row. side= degrees round them. high= metres. fov= degrees.
##   gun=     0, 1, 2 or 4 for everyone. at= seconds into what they do. only= shows one of the eight alone, in the middle. eyes= whose eyes the camera has.
##   from= to= two places x,y,z: the camera there, and the row across the look. apart= metres between them.
##   shapes   draws what the rules shoot at. map puts them into Foundry. still stops the clock at `at`.

const ALL: PackedStringArray = ["stand", "aim", "run", "crouch", "slide", "jump", "reload", "sprint"]

## Said by another script instead of on the command line.
var told: PackedStringArray = []
var view: MatchView
var soldiers: Soldiers
var args: Dictionary = {}
var t: float = 0.0
var doing: PackedStringArray = []
var _spot: Array[Vector2] = []
var _dead: bool = false
var _mid := Vector3.ZERO
var _turn: float = 0.0
var _shots: Dictionary = {}

func _ready() -> void:
	for a in told if not told.is_empty() else OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1) if a.contains("=") else "1"
	view = DemoView.make()
	view.eyes = int(args.get("eyes", "-1"))
	var what: String = args.get("do", "all")
	for i in 8:
		doing.append(ALL[i] if what == "all" else what)
		var p := view.seats[i]
		if args.has("gun"):
			p.main = int(args.gun)
		_spot.append(Vector2(-4.9 + 1.4 * i, 0.0))
		p.yaw = 0.0
		if args.has("only"):
			_spot[i] = Vector2.ZERO
			p.alive = 1 if i == int(args.only) else 0
	if args.has("map"):
		add_child((load("res://maps/foundry/foundry.tscn") as PackedScene).instantiate())
		view.map = SlamMapData.load_map("foundry")
	else:
		_floor()
	var c := Camera3D.new()
	c.fov = float(args.get("fov", "50"))
	var far := float(args.get("far", "7"))
	var at := Vector3(float(args.get("x", "0")), float(args.get("y", "0")), float(args.get("z", "0")))
	var side := deg_to_rad(float(args.get("side", "0")))
	add_child(c)
	c.look_at_from_position(at + Vector3(sin(side) * far, float(args.get("high", "1.5")), -cos(side) * far), at + Vector3(0, float(args.get("look", "1.0")), 0))
	if args.has("from"):
		# The row stands across the look, around where it goes to.
		var eye := _three(args.from)
		var to := _three(args.to)
		c.look_at_from_position(eye, to + Vector3(0, 1.0, 0))
		var across := (to - eye).cross(Vector3.UP).normalized()
		_mid = to
		for i in 8:
			_spot[i] = Vector2(across.x, across.z) * (i - 3.5) * float(args.get("apart", "1.1"))
		_turn = atan2(to.x - eye.x, to.z - eye.z)
	c.current = true
	soldiers = (load("res://actors/soldiers.tscn") as PackedScene).instantiate()
	add_child(soldiers)
	soldiers.shapes = args.has("shapes")
	soldiers.attach(view)
	_play(0.0)

func _three(t: String) -> Vector3:
	var n := t.split_floats(",")
	return Vector3(n[0], n[1], n[2])

func _floor() -> void:
	var w := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.42, 0.45, 0.48)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.75, 0.82, 0.95)
	e.ambient_light_energy = 0.55
	e.tonemap_mode = Environment.TONE_MAPPER_AGX
	w.environment = e
	add_child(w)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, 150, 0)
	sun.light_energy = 1.5
	sun.light_color = Color(1, 0.95, 0.86)
	sun.shadow_enabled = true
	add_child(sun)
	var m := MeshInstance3D.new()
	var q := PlaneMesh.new()
	q.size = Vector2(120, 120)
	m.mesh = q
	var g := ShaderMaterial.new()
	g.shader = Shader.new()
	g.shader.code = "shader_type spatial; varying vec3 w; void vertex() { w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; } void fragment() { vec2 f = fract(w.xz); vec2 l = smoothstep(vec2(0.0), fwidth(w.xz) * 1.5, min(f, 1.0 - f)); ALBEDO = vec3(0.2, 0.2, 0.19) * mix(0.55, 1.0, min(l.x, l.y)); ROUGHNESS = 0.9; }"
	m.material_override = g
	add_child(m)

func _process(dt: float) -> void:
	t += dt if not args.has("still") else 0.0
	view.time += dt
	_play(dt)

func _play(_dt: float) -> void:
	# Pictures taken on the processor come a few a second: the clock goes on evenly all the same.
	var now := t if not args.has("at") else float(args.at) + t * (0.0 if args.has("still") else 1.0)
	for i in 8:
		var p := view.seats[i]
		if args.has("only") and i != int(args.only) or _dead and p.alive == 0:
			continue
		_one(p, doing[i], now, i)

func _one(p: SlamPlayer, what: String, now: float, i: int) -> void:
	var ground := 0.0
	var at := Vector3(_spot[i].x, ground, _spot[i].y)
	if args.has("x"):
		at += Vector3(float(args.x), float(args.get("y", "0")), float(args.get("z", "0")))
	at += _mid
	p.height = 1.8
	p.ground = 1
	for k: String in ["vx", "vy", "vz", "slide_t", "ads", "sprint", "reload_t", "melee_t", "nade_t", "tac_t", "cook", "swap_t", "stun_t", "work", "mantle_t", "pitch", "yaw"]:
		p.set(k, 0.0)
	var v := Vector2.ZERO # to the right, ahead
	var loop := func(long: float) -> float: return 1.0 - fmod(now / long, 1.0)
	match what:
		"aim": p.ads = 1.0
		"up":
			p.ads = float(i % 2)
			p.pitch = 1.1
		"down":
			p.ads = float(i % 2)
			p.pitch = -1.1
		"crouch":
			p.height = 1.12
			p.ads = float(i % 2)
		"low":
			p.height = 1.12
			v = Vector2(0, 2.6).rotated(i * PI / 4.0)
		"walk": v = Vector2(0, 2.4).rotated(i * PI / 4.0)
		"run": v = Vector2(0, 4.8)
		"ways": v = Vector2(0, 4.8).rotated(i * PI / 4.0)
		"back": v = Vector2(0, -4.6)
		"strafe": v = Vector2(4.6 if i % 2 == 0 else -4.6, 0)
		"sprint":
			v = Vector2(0, 7.0)
			p.sprint = 1.0
		"slide":
			v = Vector2(0, 8.0).rotated(0.0 if args.get("do") != "slide" else (i - 3) * 0.45)
			p.height = 1.12
			p.slide_t = 0.5
		"jump", "fall":
			p.ground = 0
			p.vy = 4.0 if what == "jump" else -5.0
			at.y += 0.7
			v = Vector2(0, 4.0)
		"reload": p.reload_t = p.gun().reload * loop.call(2.0)
		"throw": p.nade_t = SlamK.THROW * loop.call(0.9)
		"lob": p.tac_t = SlamK.THROW * loop.call(0.9)
		"blow": p.melee_t = 0.62 * loop.call(0.9)
		"swap": p.swap_t = p.gun().raise * loop.call(0.8)
		"cook": p.cook = 1.0
		"daze": p.stun_t = 1.0
		"climb":
			p.mantle_t = 0.3
			p.ground = 0
		"arm", "cut":
			p.work = 1.0
			p.height = 1.12
			view.m.attack = p.team if what == "arm" else 1 - p.team
		"turn": p.yaw = sin(now * 1.3) * 2.2
		"fight":
			p.ads = 1.0
			if fmod(now, 0.1) < 0.05 and not _shots.get(i, false):
				_tell(SlamK.E_SHOT, i, i, p.main)
			_shots[i] = fmod(now, 0.1) < 0.05
	p.yaw += deg_to_rad(float(args.get("yaw", "0"))) + _turn
	p.pitch = float(args.get("pitch", str(p.pitch)))
	var w := Vector3(v.x, 0, -v.y).rotated(Vector3.UP, p.yaw)
	p.vx = w.x
	p.vz = w.z
	p.x = at.x
	p.y = at.y
	p.z = at.z
	if what == "die" and now > 0.5:
		# Struck from all round.
		var from := Vector3(0, 0, -8).rotated(Vector3.UP, i * PI / 4.0)
		var k := view.seats[(i + 1) % 8]
		var was := Vector3(k.x, k.y, k.z)
		k.x = p.x + from.x
		k.z = p.z + from.z
		if i == 7:
			p.vz = -5.4
		_tell(SlamK.E_HIT, (i + 1) % 8, i, 60, 2 if i == 1 else 1)
		_tell(SlamK.E_KILL, (i + 1) % 8, i, 21 if i == 6 else 0)
		k.x = was.x
		k.z = was.z
		p.alive = 0
		if i == 7:
			_dead = true

func _tell(kind: int, a: int, b: int, v: int, zone: int = 0) -> void:
	var e := SlamEvent.new()
	e.kind = kind
	e.a = a
	e.b = b
	e.v = v
	e.nx = zone
	view.tell(e)
