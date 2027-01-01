extends Node3D
## The HUD without a match: a grey picture, eight people who stand about, and one state after the other.
##
##   godot --path godot res://ui/hud/demo.tscn                         walks through all of them, four seconds each
##   godot --path godot res://ui/hud/demo.tscn -- planted              only this one
##   godot/tools/shot.sh res://ui/hud/demo.tscn /path/out.png 20 1280 720 planted
##   godot/tools/shot.sh res://ui/hud/demo.tscn /path/out.png 1 1280 720 hill world     over the real Foundry, to see whether it can be read there
##   godot/tools/shot.sh res://ui/hud/demo.tscn /path/out.png 1 1280 720 hill,kill     each into /path/<state>.png, and `all` for every one

## What there is to see, and after how many seconds of it the picture is taken.
const STATES: Dictionary = {
	"countdown": 0.5, "intro": 0.5, "hill": 2.0, "contested": 1.0, "behind": 1.0, "newhill": 0.5, "aim": 1.0, "scope": 1.0, "hit": 0.06, "head": 0.06, "kill": 0.25, "double": 0.5, "hurt": 0.15, "fire": 0.3, "low": 1.0,
	"reload": 0.6, "cook": 0.5, "stun": 0.3, "flash": 0.03, "down": 0.8, "mate": 0.3, "attack": 1.0, "carry": 1.0, "plant": 0.6, "planted": 1.0, "defuse": 0.6, "alone": 0.6, "won": 0.6, "lost": 0.6, "sides": 0.5,
	"matchpoint": 0.5, "final": 0.5, "watch": 1.0, "control": 1.0, "capture": 0.5, "team": 2.0, "ten": 0.5, "overtime": 0.5, "victory": 0.8, "defeat": 0.8, "draw": 0.8, "board": 0.6, "board_bomb": 0.6, "board_control": 0.6,
	"stats": 1.0, "nomap": 0.5,
}
## Pictures are taken in even steps, however long the computer needs for one.
const STEP := 1.0 / 30.0
const EACH := 4.0

var hud: Hud
var view: MatchView
var _todo: PackedStringArray = []
var _now: int = -1
var _t: float = 0.0
var _shooting: bool = false
var _busy: bool = false
var _done: bool = false
var _out: String = ""
var _camera: Camera3D
var _stride: float = 1.0

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	for a in args:
		var names := a.split(",")
		if a == "all":
			_todo = PackedStringArray(STATES.keys())
		elif Array(names).all(func(n: String) -> bool: return STATES.has(n)):
			_todo = names
		elif a.ends_with(".png"):
			_out = a
	_shooting = _out != ""
	if _todo.is_empty():
		_todo = PackedStringArray(STATES.keys()) if not _shooting else PackedStringArray(["hill"])
	# The keys a player would have, where the client has not set them up.
	for k: Array in [["use", KEY_F], ["reload", KEY_R]]:
		if not InputMap.has_action(k[0]):
			InputMap.add_action(k[0])
			var key := InputEventKey.new()
			key.physical_keycode = k[1]
			InputMap.action_add_event(k[0], key)
	if "world" in args:
		# A frame of the real map takes long without a graphics card, so there are fewer of them.
		_stride = 8.0
		add_child(load("res://maps/foundry/foundry.tscn").instantiate())
	else:
		_grey()
	_camera = Camera3D.new()
	_camera.fov = 67.0
	add_child(_camera)
	hud = preload("res://ui/hud/hud.tscn").instantiate()
	add_child(hud)
	hud.set_process(false)
	_next()

func _grey() -> void:
	var world := WorldEnvironment.new()
	world.environment = Environment.new()
	world.environment.background_mode = Environment.BG_COLOR
	world.environment.background_color = Color("7d8287")
	add_child(world)

## For tools/shot.gd.
func shot_ready() -> bool:
	return _done

func _next() -> void:
	_now += 1
	if _now >= _todo.size():
		if _shooting:
			_done = true
			_now -= 1
			return
		_now = 0
	_t = 0.0
	hud.force_board = false
	hud.top.visible = true
	show_state(_todo[_now])

func _process(dt: float) -> void:
	if _done or _busy or view == null:
		return
	if _shooting:
		dt = STEP * _stride
	_t += dt
	view.time += dt
	_live(dt)
	_camera.position = view.seats[view.eyes].eye() if view.eyes >= 0 else Vector3(0, 14, 0)
	_camera.rotation = Vector3(view.seats[view.eyes].pitch, view.seats[view.eyes].yaw, 0.0) if view.eyes >= 0 else Vector3(-1.2, 0, 0)
	_camera.force_update_transform()
	hud._process(dt)
	if _shooting and _t >= float(STATES[_todo[_now]]) + STEP * 0.5:
		_busy = true
		# The map of a new match takes two frames.
		for i in 3:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		if _todo.size() > 1:
			get_viewport().get_texture().get_image().save_png(_out.get_base_dir().path_join(_todo[_now] + ".png"))
			print("demo: ", _todo[_now])
		_next()
		_busy = false
	elif not _shooting and _t > EACH and _todo.size() > 1:
		_next()

# What goes on while a state stands.
var _reloads: bool = false
func _live(dt: float) -> void:
	view.m.phase_t = maxf(0.0, view.m.phase_t - dt)
	if view.m.phase == 1:
		view.m.clock = maxf(0.0, view.m.clock - dt)
		view.m.zone_t -= dt
		if view.m.thing == 3:
			view.m.thing_t = maxf(0.0, view.m.thing_t - dt)
	var p := view.seats[0]
	if _reloads:
		p.reload_t = maxf(0.0, p.reload_t - dt)
	if p.alive == 0:
		p.spawn_t = maxf(0.0, p.spawn_t - dt)

func _tell(kind: int, a: int = 0, b: int = 0, v: int = 0, at: Vector3 = Vector3.ZERO, n: Vector3 = Vector3.ZERO) -> void:
	var e := SlamEvent.new()
	e.kind = kind
	e.a = a
	e.b = b
	e.v = v
	e.x = at.x
	e.y = at.y
	e.z = at.z
	e.nx = n.x
	e.ny = n.y
	e.nz = n.z
	view.tell(e)

func _kill(a: int, b: int, how: int, head: bool = false, far: float = 14.0) -> void:
	_tell(SlamK.E_KILL, a, b, how, view.seats[b].eye(), Vector3(2.0 if head else 0.0, 0.0, far))

func _stand(seat: int, x: float, z: float, yaw: float = 0.0, y: float = 0.0) -> void:
	var p := view.seats[seat]
	p.x = x
	p.y = y
	p.z = z
	p.yaw = yaw

func _make(mode: int, limit: int, us: int, them: int) -> SlamMatch:
	view = DemoView.make(mode)
	view.map = SlamMapData.load_map("foundry")
	view.ping = 23
	var m := view.m
	m.limit = limit
	m.score_a = us
	m.score_b = them
	m.clock = 214.0
	m.zone = 4
	m.zone_t = 41.0
	_stand(0, 1.0, 9.5, 0.12)
	_stand(2, -3.0, 5.0, -0.6)
	_stand(4, 7.5, 3.0, 1.2)
	_stand(6, -11.0, 2.0, -1.4)
	_stand(1, 2.0, -12.0, 3.0)
	_stand(3, -12.0, -8.0, 2.4)
	_stand(5, 15.0, -6.0, 1.9)
	_stand(7, 9.0, -14.0, 2.8)
	for i in SlamK.SEATS:
		var p := view.seats[i]
		p.kills = [14, 9, 11, 12, 8, 7, 6, 10][i]
		p.deaths = [8, 10, 9, 11, 12, 9, 10, 12][i]
		p.assists = [3, 2, 5, 1, 4, 3, 2, 0][i]
		p.score = p.kills * 100 + p.assists * 25
		p.damage = p.kills * 104 + 60
		p.obj_a = [41, 22, 18, 35, 30, 12, 9, 27][i]
		p.obj_b = [1, 0, 2, 1, 0, 0, 1, 2][i]
	return m

## Puts the HUD into one of the states of STATES.
func show_state(what: String) -> void:
	_reloads = false
	var m := _make(SlamK.M_ZONE, 250, 142, 118)
	match what:
		"attack", "carry", "plant", "planted", "defuse", "alone", "won", "lost", "sides", "matchpoint", "final", "watch", "board_bomb":
			m = _make(SlamK.M_FUSE, 6, 3, 2)
			m.round = 5
			m.clock = 74.0
			m.thing = 1
			m.thing_by = 2
			m.attack = 0
		"control", "capture", "board_control":
			m = _make(SlamK.M_CTRL, 3, 1, 1)
			m.clock = 52.0
			m.lives_a = 17
			m.lives_b = 12
			m.at_a = 0
			m.at_b = 3
			m.cap_a = 0.45
			m.cap_b = 0.0
			m.attack = 0
		"team", "ten", "overtime":
			m = _make(SlamK.M_TEAM, 75, 46, 41)
	var p := view.seats[0]
	# What a state is from its first moment on stands here, what happens in it below.
	match what:
		"countdown", "intro":
			m.phase = 0
			m.phase_t = 3.0 if what == "countdown" else 5.5
			m.score_a = 0
			m.score_b = 0
		"sides", "matchpoint", "final":
			m.phase = 0
			m.phase_t = 5.0
			m.attack = 1
			m.score_a = {"sides": 3, "matchpoint": 5, "final": 5}[what]
			m.score_b = {"sides": 2, "matchpoint": 3, "final": 5}[what]
			m.round = m.score_a + m.score_b
			m.overtime = 1 if what == "final" else 0
		"ten":
			m.score_a = 64
	hud.attach(view)
	hud.frame.read(view, _camera)
	match what:
		"hill":
			m.zone_team = 0
			_stand(0, 1.0, 5.5, 0.12)
			p.ammo_a = 21
			_kill(3, 4, SlamK.VERDICT, true)
			_kill(2, 5, SlamK.HORNET)
			_tell(SlamK.E_SHOT, 1)
		"contested":
			m.zone_team = 2
			m.zone_t = 8.4
			m.clock = 24.0
		"behind":
			p.yaw = PI + 0.3
			m.zone_team = 1
		"newhill":
			m.zone = 1
			m.zone_t = 60.0
			_tell(SlamK.E_ZONE, 1)
		"aim":
			p.ads = 1.0
		"scope":
			p.main = SlamK.VERDICT
			p.ammo_a = 4
			p.ads = 1.0
		"hit", "head":
			_tell(SlamK.E_HIT, 0, 1, 34, view.seats[1].eye(), Vector3(2.0 if what == "head" else 0.0, 0.0, 0.0))
		"kill", "double":
			_tell(SlamK.E_HIT, 0, 1, 60, view.seats[1].eye(), Vector3(2.0, 1.0, 0.0))
			_kill(0, 1, SlamK.RIPSAW, true)
			view.seats[1].alive = 0
			if what == "double":
				_kill(0, 3, SlamK.RIPSAW)
				view.seats[3].alive = 0
		"hurt":
			p.hp = 48.0
			_tell(SlamK.E_HIT, 1, 0, 34, p.eye())
			_tell(SlamK.E_HIT, 5, 0, 18, p.eye())
		"fire":
			# Two of them fire, one of them above us; the other two are where nobody can know. A grenade lies near, a friend's smoke stands.
			_stand(1, -3.0, -1.0, PI)
			_stand(3, 9.0, 8.0, PI, 3.0)
			_stand(5, 5.0, 0.0, PI)
			_tell(SlamK.E_SHOT, 1)
			_tell(SlamK.E_SHOT, 3)
			_tell(SlamK.E_SHOT, 2)
			var n := view.projs[0]
			n.on = 1
			n.kind = SlamK.T_FRAG
			n.by = 1
			n.x = 3.2
			n.y = 0.1
			n.z = 10.8
			var c := view.projs[1]
			c.on = 1
			c.kind = SlamK.T_CLOUD
			c.by = 2
			c.x = -6.0
			c.z = 9.0
		"low":
			p.hp = 22.0
			p.ammo_a = 4
			p.nades = 0
		"reload":
			p.ammo_a = 7
			p.reload_t = p.gun().reload
			_reloads = true
		"cook":
			p.cook = 1.4
		"stun":
			p.stun_t = 1.0
			_tell(SlamK.E_DAZE, 1, 0, 200)
		"flash":
			p.stun_t = 2.0
			_tell(SlamK.E_DAZE, 1, 0, 300)
		"down":
			_kill(0, 1, SlamK.RIPSAW)
			_kill(1, 0, SlamK.HORNET, true, 17.0)
			p.alive = 0
			p.hp = 0.0
			p.spawn_t = 3.2
		"mate":
			_tell(SlamK.E_HIT, 0, 2, 20, view.seats[2].eye())
			_kill(0, 2, SlamK.RIPSAW)
			view.seats[2].alive = 0
			p.nades = 0
			_kill(5, 6, SlamK.HOW_FRAG)
			_kill(4, 4, SlamK.HOW_FALL)
		"carry":
			m.thing_by = 0
			_tell(SlamK.E_GRAB, 0)
		"plant":
			_stand(0, 5.0, 4.6, 0.3)
			m.thing_by = 0
			p.work = 0.55
			m.worker = 0
		"planted":
			m.attack = 1
			m.thing = 3
			m.site = 0
			m.thing_t = 31.0
			m.thing_x = 5.0
			m.thing_z = 4.2
			view.seats[6].alive = 0
			_tell(SlamK.E_PLANT, 1, 0)
		"defuse":
			m.attack = 1
			m.thing = 3
			m.site = 0
			m.thing_t = 9.0
			m.thing_x = 5.0
			m.thing_z = 4.2
			_stand(0, 5.0, 5.2, 0.0)
			p.pitch = -0.5
			p.work = 0.4
			m.worker = 0
			view.seats[6].alive = 0
			view.seats[3].alive = 0
		"alone":
			for i: int in [2, 4, 6, 1]:
				view.seats[i].alive = 0
			m.thing_by = 0
		"won", "lost":
			m.phase = 2
			m.phase_t = 4.0
			m.score_a += 1 if what == "won" else 0
			m.score_b += 1 if what == "lost" else 0
			_tell(SlamK.E_SCORE, 0 if what == "won" else 1, 0, 1 if what == "won" else 3)
		"watch":
			p.alive = 0
			p.hp = 0.0
			view.seats[4].hp = 64.0
			view.eyes = 4
			m.thing_by = 4
		"capture":
			_stand(0, 11.0, -9.5, 0.3)
			m.cap_a = 1.0
			m.at_a = 3
			_tell(SlamK.E_CAP, 0, 0, 3)
		"overtime":
			m.score_a = 60
			m.score_b = 60
			m.overtime = 1
			m.clock = 58.0
		"victory", "defeat", "draw":
			m.phase = 3
			m.phase_t = 10.0
			m.score_a = {"victory": 250, "defeat": 188, "draw": 200}[what]
			m.score_b = {"victory": 203, "defeat": 250, "draw": 200}[what]
			m.winner = {"victory": 0, "defeat": 1, "draw": 2}[what]
		"board", "board_bomb", "board_control":
			hud.force_board = true
			view.seats[3].alive = 0
			view.seats[4].alive = 0
		"stats":
			hud.words.stats = "144 fps"
			hud.words.line = "96 ms   3 corrections, last 42 cm"
			hud.words.line_colour = HudInk.FIGHT
		"nomap":
			view.map = null
	if what == "ten":
		# The first look at the score says nothing; the next kill does.
		hud._process(0.0)
		m.score_a = 65
