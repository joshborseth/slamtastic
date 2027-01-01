extends Node3D
## Shows one effect at one moment:
##   godot/tools/shot.sh res://fx/demo.tscn /abs/out.png 4 1280 720 <effect> [seconds after it began] [yard|foundry]
## Effects: see `_begin`. Many pictures in one go, next to out.png as out-frag-0.1.png and so on: <effect>@<seconds>,<effect>@<seconds>,...
## Without a picture to take it goes on by itself, one effect after the other.

const ALL: Array[String] = ["hip", "sights", "hornet", "sidekick", "verdict", "foes", "through", "wall0", "wall1", "wall2", "wall3", "wall4", "wall5", "blood", "head", "kill", "frag", "stun", "boom", "smoke", "nades", "brass", "dazed", "planted", "ground_bomb", "carried", "hill", "fought", "control", "sites", "land", "slide"]
const FRAME := 1.0 / 60.0

var what: String = "hip"
var fx: Fx
var view: MatchView
var cam: Camera3D
var _walks := false
var _spent: float = 0.0
var _at := Vector3(0, 0, 4)
var _base := Vector3.ZERO
var _foundry := false
var _men: Node3D
var _hands: Node3D
var _soldiers: Node3D
var _t: float = 0.0

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	what = a[5] if a.size() > 5 else "hip"
	_foundry = a.has("foundry")
	seed(7)
	add_child(load("res://maps/foundry/foundry.tscn").instantiate() if _foundry else FxRoom.look())
	if a.size() <= 5:
		_build()
		_walks = true
	elif what.contains("@"):
		_many(what.split(","), a[1].get_basename())
	else:
		await _show(what, float(a[6]) if a.size() > 6 else 0.0)
		_done = true

var _done := false

func shot_ready() -> bool:
	return _done

func _show(effect: String, moment: float) -> void:
	what = effect
	if fx != null:
		for n: Node in [_men, cam, fx]:
			n.free()
	_t = 0.0
	_build()
	_begin()
	# A soldier's bones are put in order once in every real frame, and his muzzle is where that left it.
	if is_instance_valid(_soldiers):
		for i in 6:
			_soldiers.call("_process", 0.1)
			await get_tree().process_frame
	_run(moment)

func _many(list: PackedStringArray, to: String) -> void:
	for one in list:
		var w := one.split("@")
		await _show(w[0], float(w[1]))
		for i in 3:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s-%s-%s.png" % [to, w[0], w[1]])
	_done = true

func _build() -> void:
	view = DemoView.make({"planted": 1, "ground_bomb": 1, "carried": 1, "sites": 1, "boom": 1, "control": 5}.get(what, 0))
	view.map = SlamMapData.load_map("foundry") if _foundry else FxRoom.map()
	# In Foundry everything happens in the free lane west of the furnace.
	_base = Vector3(-3.5, 0.04, 2.0) if _foundry else Vector3.ZERO
	if _foundry:
		view.m.zone = 4
	view.m.zone_t = 40.0
	for i in SlamK.SEATS:
		view.seats[i].active = 0
	_stand(0, Vector3(0, 0, 4), 0.0)
	view.seats[0].active = 1
	cam = Camera3D.new()
	cam.near = 0.06
	cam.fov = 67.7
	add_child(cam)
	cam.make_current()
	_men = Node3D.new()
	add_child(_men)
	fx = (load("res://fx/fx.tscn") as PackedScene).instantiate()
	add_child(fx)
	fx.runs = false
	fx.attach(view)

## The real hands and gun, where they are there to be had.
func _arm(gun: int, ads: float = 0.0) -> void:
	const HANDS := "res://actors/hands/hands.tscn"
	var p := view.seats[0]
	p.main = gun
	p.slot = 0
	if gun == SlamK.SIDEKICK:
		p.second = gun
		p.slot = 1
	p.ads = ads
	_first_person()
	if not ResourceLoader.exists(HANDS):
		return
	_hands = (load(HANDS) as PackedScene).instantiate()
	cam.add_child(_hands)
	_hands.set_process(false)
	_hands.call("attach", view)
	for i in 50:
		_hands.call("_process", FRAME)

func _stand(i: int, at: Vector3, yaw: float, pitch: float = 0.0) -> SlamPlayer:
	var p := view.seats[i]
	p.active = 1
	p.x = _base.x + at.x
	p.y = _base.y + at.y
	p.z = _base.z + at.z
	p.yaw = yaw
	p.pitch = pitch
	return p

func _foe(i: int, at: Vector3, yaw: float) -> SlamPlayer:
	var p := _stand(i, at, yaw)
	const SOLDIERS := "res://actors/soldiers.tscn"
	if not ResourceLoader.exists(SOLDIERS):
		FxRoom.man(_men, p, Color(0.35, 0.3, 0.28))
	elif not is_instance_valid(_soldiers):
		_soldiers = (load(SOLDIERS) as PackedScene).instantiate()
		_men.add_child(_soldiers)
		_soldiers.set_process(false)
		_soldiers.call("attach", view)
		fx.soldiers = _soldiers
	return p

func _others(dt: float) -> void:
	if is_instance_valid(_hands):
		_hands.call("_process", dt)
	if is_instance_valid(_soldiers):
		_soldiers.call("_process", dt)

func _look_at(from: Vector3, to: Vector3) -> void:
	view.eyes = -1
	cam.look_at_from_position(_base + from, _base + to)

func _first_person() -> void:
	var p := view.seats[0]
	cam.transform = Transform3D(Basis(Vector3.UP, p.yaw) * Basis(Vector3.RIGHT, p.pitch), p.eye())

func say(kind: int, a: int, b: int, v: int, at: Vector3, n := Vector3.ZERO) -> void:
	if kind != SlamK.E_SHOT:
		at += _base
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

## Seat `i` shoots the way it looks, or at `to`.
func shoot(i: int, gun: int, to: Variant = null) -> void:
	var p := view.seats[i]
	var eye := p.eye()
	var way := ((to as Vector3) - eye).normalized() if to != null else p.looks()
	var h := SlamWorld.cast(view.map.world, eye.x, eye.y, eye.z, way.x, way.y, way.z, 90.0, SlamK.THIN | SlamK.CLIP)
	say(SlamK.E_SHOT, i, gun, h.brush if h.hit == 1 else SlamWorld.ON_NOTHING, eye + way * (h.t if h.hit == 1 else 90.0), Vector3(h.nx, h.ny, h.nz) if h.hit == 1 else Vector3.ZERO)

func _run(seconds: float) -> void:
	var n := roundi(seconds / FRAME)
	for i in n:
		_during(_t)
		_t += FRAME
		_others(FRAME)
		fx.advance(FRAME)
	# What has just been told is shown at once.
	fx.advance(0.0001)

func _process(dt: float) -> void:
	if not _walks:
		return
	if _spent <= 0.0:
		_spent = 3.0
		what = ALL[(ALL.find(what) + 1) % ALL.size()]
		_men.queue_free()
		cam.queue_free()
		fx.queue_free()
		_build()
		_t = 0.0
		_begin()
	_spent -= dt
	_during(_t)
	_t += dt
	_others(dt)
	fx.advance(dt)

var _throw := Vector3.ZERO

func _begin() -> void:
	_first_person()
	match what:
		"hip":
			_arm(SlamK.RIPSAW)
			shoot(0, SlamK.RIPSAW)
		"sights":
			_arm(SlamK.RIPSAW, 1.0)
			shoot(0, SlamK.RIPSAW)
		"hornet", "sidekick":
			var gun := SlamK.HORNET if what == "hornet" else SlamK.SIDEKICK
			_arm(gun)
			shoot(0, gun)
		"verdict":
			_arm(SlamK.VERDICT)
			shoot(0, SlamK.VERDICT)
		"brass": _arm(SlamK.RIPSAW)
		"foes":
			_foe(1, Vector3(-3, 0, -4), PI - 0.3)
			_foe(3, Vector3(2, 0, -5), PI + 0.2).main = SlamK.VERDICT
			shoot(1, SlamK.RIPSAW, Vector3(0.9, 1.9, 4))
			shoot(3, SlamK.VERDICT, Vector3(-1.2, 1.4, 4))
		"through":
			_stand(0, Vector3(4, 0, 2), 0.0)
			_look_at(Vector3(6.6, 1.8, -5.6), Vector3(4, 1.3, -3))
			shoot(0, SlamK.RIPSAW, Vector3(4, 1.4, -3))
			say(SlamK.E_PELLET, 0, SlamK.RIPSAW, 5, Vector3(4, 1.1, -8), Vector3.BACK)
		"wall0", "wall1", "wall2", "wall3", "wall4", "wall5":
			var x := -7.5 + 3.0 * int(what[4])
			_stand(0, Vector3(x - 1.5, 0, -4), 0.0)
			_look_at(Vector3(x + 0.7, 1.7, -5.6), Vector3(x, 1.4, -8))
			for k in 3:
				shoot(0, SlamK.RIPSAW, Vector3(x - 0.5 + 0.5 * k, 1.2 + 0.25 * (k % 2), -8))
		"blood", "head", "kill":
			var p := _foe(1, Vector3(-5, 0, -5), PI)
			_look_at(Vector3(-2.2, 1.7, -2.6), Vector3(-5, 1.2, -6))
			_stand(0, Vector3(-5, 0, 3), 0.0)
			var at := Vector3(p.x, 1.6 if what == "head" else 1.2, p.z + 0.2)
			say(SlamK.E_HIT, 0, 1, 90 if what != "blood" else 30, at, Vector3(2 if what == "head" else 1, 0 if what == "blood" else 1, 0))
			if what != "blood":
				say(SlamK.E_KILL, 0, 1, 0, Vector3(p.x, 0, p.z))
				_men.visible = false
				p.alive = 0
		"frag": say(SlamK.E_BLAST, 1, 0, 0, Vector3(-1, 0.1, -3))
		"stun": say(SlamK.E_POP, 1, SlamK.T_STUN, 0, Vector3(-1, 0.1, -3))
		"boom":
			_look_at(Vector3(6, 3.2, 11), Vector3(-2, 2.5, -4))
			say(SlamK.E_BOOM, 0, 0, 0, Vector3(-2, 0.1, -4))
		"smoke":
			say(SlamK.E_POP, 1, SlamK.T_SMOKE, 0, Vector3(-1, 0.1, -3))
			view.projs[0].on = 1
			view.projs[0].kind = SlamK.T_CLOUD
			view.projs[0].t = SlamK.SMOKE_TIME
			view.projs[0].x = -1
			view.projs[0].z = -3
		"nades":
			for i in 2:
				view.projs[i].on = 1
				view.projs[i].kind = [SlamK.T_FRAG, SlamK.T_STUN][i]
		"dazed":
			_foe(1, Vector3(-1, 0, 0), PI).stun_t = 2.0
			_foe(3, Vector3(1.2, 0, -1), PI).stun_t = 2.0
		"planted", "ground_bomb":
			_look_at(Vector3(0.4, 1.5, -0.6), Vector3(-1, 0.1, -2))
			view.m.thing = 3 if what == "planted" else 2
			view.m.thing_x = -1
			view.m.thing_y = 0.12
			view.m.thing_z = -2
			view.m.thing_t = 23.4
		"carried":
			_look_at(Vector3(-1, 1.8, 1.2), Vector3(-1, 1.1, -1))
			_foe(1, Vector3(-1, 0, -1), 0.3)
			view.m.thing = 1
			view.m.thing_by = 1
		"hill", "fought", "sites", "control":
			_look_at(Vector3(-1, 2.6, 4.4), Vector3(0.5, 0, -2))
			_foe(1, Vector3(-3, 0, -2.5), PI)
			view.m.zone_team = 2 if what == "fought" else 0
			view.m.zone_t = 6.0
			view.m.attack = 1
			view.m.cap_a = 0.55
			view.m.at_a = 1
		"land": say(SlamK.E_LAND, 1, 0, 90, Vector3(-1, 0, 0))
		"slide":
			view.seats[1].vz = 7.0
			say(SlamK.E_SLIDE, 1, 0, 0, Vector3(-1, 0, 0))
	if _foundry:
		_at_real_places()

## What is told of a place goes to that of the demo's lane, and the hill and the site are those of the map.
func _at_real_places() -> void:
	_base = Vector3.ZERO
	if what in ["hill", "fought"]:
		_look_at(Vector3(-8.5, 2.0, 7.2), Vector3(-0.5, 0, 4.2))
	elif what in ["planted", "ground_bomb", "sites"]:
		_look_at(Vector3(8.6, 1.7, 6.6), Vector3(5, 0.2, 4.2))
		view.m.thing_x = 5.6
		view.m.thing_y = 0.16
		view.m.thing_z = 4.4

## What goes on while it runs.
func _during(t: float) -> void:
	match what:
		"brass":
			if fmod(t, 0.1) < FRAME and t < 1.0:
				shoot(0, SlamK.RIPSAW)
		"nades":
			for i in 2:
				var q := view.projs[i]
				q.vx = 6.0
				q.vz = -3.0
				q.vy = 5.0 - 11.0 * t
				q.x = _base.x - 4.0 + 6.0 * t
				q.z = _base.z + (1.0 - i * 1.6) - 3.0 * t
				q.y = 1.4 + 5.0 * t - 5.5 * t * t
		"smoke": view.projs[0].t = SlamK.SMOKE_TIME - t
		"planted": view.m.thing_t = 23.4 - t
		"land", "slide", "frag", "stun", "boom": pass
		"hip", "sights":
			if t > 0.0 and fmod(t, 0.0857) < FRAME:
				shoot(0, SlamK.RIPSAW)
