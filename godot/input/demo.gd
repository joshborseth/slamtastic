extends Node3D
## Walk through the bare solids of Foundry with the real rules and nothing else: for the feel of the hands and the camera alone. In the corner stands the command `Pilot.sample` makes.
## Run it with a window:  godot --path godot res://input/demo.tscn
## SLAM_DEMO=run plays made-up hands (a run, a turn, shots on the sights), SLAM_DEMO=down falls to an enemy: for pictures without a person.

const STEP := 1.0 / 60.0
var view: MatchView
var pilot := Pilot.new()
var eyes: Eyes
var words := Label.new()
var cross := Label.new()
var own := SlamPlayer.new()
## The two steps the picture lies between, and the command and the events of the last one.
var was := SlamPlayer.new()
var log_ := SlamLog.new()
var cmd := SlamCmd.new()
var acc := 0.0
var seq := 0
var frames := 0
var bodies: Array[MeshInstance3D] = []
var turned := 0.0

func _ready() -> void:
	view = DemoView.make(SlamK.M_ZONE)
	view.map = SlamMapData.load_map("foundry")
	_build()
	# Two enemies before us: one stands, one steps from side to side, for the help of the stick.
	for i in range(3, SlamK.SEATS):
		view.seats[i].active = 0
	own.copy_from(view.seats[0])
	for s in view.map.spots:
		if s.kind == SlamK.S_SPAWN and s.team == 0:
			own.x = s.x; own.y = s.y; own.z = s.z; own.yaw = s.yaw
			break
	view.seats[2].active = 0
	view.seats[3].active = 1
	view.seats[3].alive = 1
	was.copy_from(own)
	eyes = (load("res://game/eyes.tscn") as PackedScene).instantiate()
	add_child(pilot)
	add_child(eyes)
	eyes.attach(view)
	var layer := CanvasLayer.new()
	add_child(layer)
	words.position = Vector2(24, 20)
	words.add_theme_font_size_override("font_size", 22)
	words.add_theme_color_override("font_outline_color", Color.BLACK)
	words.add_theme_constant_override("outline_size", 6)
	layer.add_child(words)
	cross.text = "+"
	cross.add_theme_font_size_override("font_size", 30)
	cross.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cross.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	layer.add_child(cross)
	pilot.pressed.connect(func(what: String) -> void:
		if what == "pause": pilot.playing = false)
	pilot.playing = true

func _unhandled_input(e: InputEvent) -> void:
	if not pilot.playing and e is InputEventMouseButton and e.pressed:
		pilot.playing = true

func _process(dt: float) -> void:
	frames += 1
	var made_up := OS.get_environment("SLAM_DEMO")
	# The same pace on the processor, where a frame takes as long as it likes.
	if made_up != "":
		dt = STEP
		_hands(made_up)
	view.time += dt
	acc = minf(acc + dt, STEP * 6.0)
	while acc >= STEP:
		acc -= STEP
		_act()
	if pilot.urgent and acc >= 0.0:
		acc -= STEP
		_act()
	_show()

func _act() -> void:
	was.copy_from(own)
	pilot.body = own
	cmd = pilot.sample(view)
	seq += 1
	cmd.seq = seq
	var kick := Vector2(own.kick_y, own.kick_p)
	log_ = SlamLog.new()
	var them: Array[SlamPose] = []
	for o in view.seats:
		them.append(SlamFight.pose(o) if o != view.seats[0] and o.active == 1 else SlamPose.new())
	Slam.predict(own, view.map.world, cmd, 0, 0, them, log_)
	var back := pilot.settle(cmd, kick, own)
	was.kick_y -= back.x
	was.kick_p -= back.y
	for i in log_.n():
		view.tell(log_.list[i])

## My own seat lies between the last two steps, the others walk to a beat.
func _show() -> void:
	var t := clampf(acc / STEP, 0.0, 1.0) if acc >= 0.0 else 0.0
	var p := view.seats[0]
	p.copy_from(own)
	for f: String in ["x", "y", "z", "height", "ads", "sprint", "kick_p", "kick_y"]:
		p.set(f, lerpf(was.get(f), own.get(f), t))
	var ahead := Vector3(-sin(turned), 0.0, -cos(turned))
	if bodies.is_empty():
		turned = own.yaw
		ahead = Vector3(-sin(turned), 0.0, -cos(turned))
		for i: int in [1, 3]:
			var o := view.seats[i]
			var at := Vector3(own.x, own.y, own.z) + ahead * (7.0 if i == 1 else 11.0) + ahead.cross(Vector3.UP) * (1.5 if i == 1 else -1.5)
			o.x = at.x; o.y = at.y; o.z = at.z
			var m := MeshInstance3D.new()
			var c := CapsuleMesh.new()
			c.radius = 0.3
			c.height = 1.8
			m.mesh = c
			var red := StandardMaterial3D.new()
			red.albedo_color = Color(0.9, 0.25, 0.2)
			m.material_override = red
			add_child(m)
			bodies.append(m)
	view.seats[3].vx = cos(view.time * 1.6) * 3.0 * cos(turned)
	view.seats[3].vz = -cos(view.time * 1.6) * 3.0 * sin(turned)
	view.seats[3].x += view.seats[3].vx * get_process_delta_time()
	view.seats[3].z += view.seats[3].vz * get_process_delta_time()
	bodies[0].position = Vector3(view.seats[1].x, view.seats[1].y + 0.9, view.seats[1].z)
	bodies[1].position = Vector3(view.seats[3].x, view.seats[3].y + 0.9, view.seats[3].z)
	view.eyes = eyes.choose()
	words.text = _say()
	var size := get_viewport().get_visible_rect().size
	cross.size = Vector2(60, 60)
	cross.position = size * 0.5 + eyes.spot() * Vector2(0.5, -0.5) * size - Vector2(30, 30)

func _say() -> String:
	var bits: PackedStringArray = []
	for b: Array in [["JUMP", SlamK.JUMP], ["CROUCH", SlamK.CROUCH], ["SPRINT", SlamK.SPRINT], ["FIRE", SlamK.FIRE], ["ADS", SlamK.ADS], ["RELOAD", SlamK.RELOAD], ["SWAP", SlamK.SWAP],
			["MELEE", SlamK.MELEE], ["NADE", SlamK.NADE], ["TAC", SlamK.TAC], ["USE", SlamK.USE], ["IDLE", SlamK.IDLE], ["WAIT", SlamK.WAIT]]:
		if cmd.keys & b[1] != 0:
			bits.append(b[0])
	return "%s   %d fps\nseq %d   keys %s\nmx %.3f   my %.3f\nyaw %.4f   pitch %.4f\n\nspeed %.2f m/s   %s%s\nads %.2f   kick %.4f %.4f   rounds %d\nfield of view %.1f across\n\nClick to take the mouse, Escape to let go" % [
		"controller" if Pilot.on_pad else "mouse and keys", Engine.get_frames_per_second(), cmd.seq, " ".join(bits) if not bits.is_empty() else "-", cmd.mx, cmd.my, cmd.yaw, cmd.pitch,
		SlamK.len2(own.vx, own.vz), "sliding " if own.slide_t > 0.0 else "", "on the floor" if own.ground != 0 else "in the air", own.ads, own.kick_p, own.kick_y, own.ammo(), eyes._across]

func _tap(code: String, down: bool) -> void:
	var e := Pilot.event_of(code)
	e.pressed = down
	Input.parse_input_event(e)

func _hands(what: String) -> void:
	if what == "run":
		match frames:
			5: _tap("Mouse Right", true)
			30: _tap("Mouse Left", true)
			60: _tap("Mouse Left", false)
			62: _tap("Mouse Right", false)
			64: _tap("W", true); _tap("Left Shift", true)
			110: _tap("C", true)
			113: _tap("C", false)
		if frames > 70 and frames < 90:
			var m := InputEventMouseMotion.new()
			m.screen_relative = Vector2(12, 1)
			m.relative = m.screen_relative
			Input.parse_input_event(m)
	elif what == "down" and frames == 20:
		own.alive = 0
		var body := bodies[0].duplicate() as MeshInstance3D
		body.position = Vector3(own.x, own.y + 0.3, own.z)
		body.rotation.x = PI / 2.0
		add_child(body)
		view.tell(SlamK.at(SlamK.E_KILL, 1, 0, SlamK.RIPSAW, own.x, own.y + 1.0, own.z))

## Every solid as a plain body, with a grid in the light so that speed can be judged.
func _build() -> void:
	var w := view.map.world
	var skin := StandardMaterial3D.new()
	skin.vertex_color_use_as_albedo = true
	skin.cull_mode = BaseMaterial3D.CULL_DISABLED
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i in w.count:
		var b := w.solid(i)
		if b.flags & (SlamK.CLIP | SlamK.SHOT) != 0:
			continue
		st.set_color(Color.from_hsv(0.58, 0.12, 0.35 + 0.35 * fmod(i * 0.618, 1.0)))
		var mid := Vector2(b.x0 + b.x1, b.z0 + b.z1) * 0.5
		var low: Array[Vector3] = []
		var high: Array[Vector3] = []
		for c: Vector2 in [Vector2(b.x0, b.z0), Vector2(b.x1, b.z0), Vector2(b.x1, b.z1), Vector2(b.x0, b.z1)]:
			var at := mid + (c - mid).rotated(-b.yaw) if b.kind == 5 else c
			low.append(Vector3(at.x, b.y0, at.y))
			high.append(Vector3(at.x, SlamWorld.top_at(b, at.x, at.y), at.y))
		_face(st, [high[0], high[1], high[2], high[3]])
		for k in 4:
			_face(st, [low[k], low[(k + 1) % 4], high[(k + 1) % 4], high[k]])
	st.generate_normals()
	var m := MeshInstance3D.new()
	m.mesh = st.commit()
	m.material_override = skin
	add_child(m)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-0.9, 0.6, 0.0)
	add_child(sun)
	var air := WorldEnvironment.new()
	air.environment = Environment.new()
	air.environment.background_mode = Environment.BG_COLOR
	air.environment.background_color = Color(0.55, 0.65, 0.75)
	air.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	air.environment.ambient_light_color = Color(0.6, 0.65, 0.75)
	air.environment.ambient_light_energy = 0.7
	add_child(air)

func _face(st: SurfaceTool, c: Array[Vector3]) -> void:
	for k: int in [0, 1, 2, 0, 2, 3]:
		st.add_vertex(c[k])
