class_name Fx
extends Node3D
## Everything that flashes, flies and stains in a match, and what is marked on the ground. client/gfx/fx.ts, client/match/news.ts, rounds.ts and things.ts.
##
## Add it anywhere in the world and call `attach(view)`; it finds the camera, the hands and the soldiers by itself. What the match tells is kept until the end of the frame:
## by then the eye, the gun in the hands and the soldiers stand where they will be drawn, so a flash is at the muzzle and not where that was a frame ago.
## Nothing here is made while a match runs: every kind of thing has a fixed number of places, and the oldest makes room for the newest.

## Farther than any gun gets through something soft, in metres.
const DEEP := 0.6
const KEPT := 256

var view: MatchView
var kit: FxKit
## With `false` the clock stands still, and only `advance` moves it: for pictures and tests.
var runs := true
## The gun of whoever's eyes the camera has, and everybody else. Found by themselves when they are in the tree; set them to spare the search.
var hands: Node3D
var soldiers: Node3D
var bomb: FxBomb
var nades: FxNades
var hills: Array[FxGround] = []
var nexts: Array[FxGround] = []
var zones: Array[FxGround] = []
var sites: Array[FxGround] = []

var _barrel := FxShots.Barrel.new()
var _news: Array[SlamEvent] = []
var _told: int = 0
var _marked: String = ""
var _ours := Vector3.ONE
var _theirs := Vector3.ONE
var _look_in: float = 0.0
var _searched: int = 0
## Where the last round of each seat met something, and what.
var _met_at: PackedVector3Array = []
var _met_v: PackedInt32Array = []
var _met: PackedByteArray = []
var _burst := Vector3.ZERO
var _burst_when: float = -9.0
var _men: PackedVector4Array = []
var _from := Vector3.ZERO
var _lens: float = 0.0

func _init() -> void:
	process_priority = 100
	kit = FxKit.new(self)
	nades = FxNades.new()
	add_child(nades)
	bomb = FxBomb.new()
	bomb.beeped.connect(_beeped)
	add_child(bomb)
	for i in KEPT:
		_news.append(SlamEvent.new())
	_met_at.resize(SlamK.SEATS)
	_met_v.resize(SlamK.SEATS)
	_met.resize(SlamK.SEATS)
	_men.resize(8)

func _ready() -> void:
	_colours()
	var s := get_node_or_null("/root/Settings")
	if s != null and s.has_signal("changed"):
		s.connect("changed", func(key: String) -> void: if key.begins_with("look/"): _colours())

func attach(to: MatchView) -> void:
	if view != null:
		view.happened.disconnect(_happened)
		view.began.disconnect(_anew)
	view = to
	view.happened.connect(_happened)
	view.began.connect(_anew)
	_anew()

## A new match, or a new map: nothing of the old one stays.
func _anew() -> void:
	_told = 0
	_met.fill(0)
	_barrel.heat = 0.0
	_look_in = 0.0
	_searched = 0
	kit.clear()
	nades.clear()
	bomb.visible = false
	kit.world = view.map.world if view.map != null else null
	_light()
	_mark()

## The sun and the sky the smoke is lit by: those of the map that is shown.
func _light() -> void:
	var probes := "res://maps/%s/probes.res" % view.map.id if view.map != null else ""
	kit.sky(load(probes) if probes != "" and ResourceLoader.exists(probes) else null)
	if is_inside_tree():
		for l: DirectionalLight3D in get_tree().root.find_children("*", "DirectionalLight3D", true, false):
			var c := l.light_color.srgb_to_linear() * l.light_energy
			kit.sunlight(l.global_basis.z, Vector3(c.r, c.g, c.b))
			return

func _colours() -> void:
	_ours = _seen("look/ours", UiKit.OURS)
	_theirs = _seen("look/theirs", UiKit.THEIRS)

func _seen(key: String, or_else: Color) -> Vector3:
	var s := get_node_or_null("/root/Settings")
	var v: Variant = s.call("value", key, or_else) if s != null and s.has_method("value") else or_else
	var c := (v if v is Color else or_else).srgb_to_linear() as Color
	return Vector3(c.r, c.g, c.b)

## The places this mode is about.
func _mark() -> void:
	for list: Array[FxGround] in [hills, nexts, zones, sites]:
		for g in list:
			g.queue_free()
		list.clear()
	_marked = _which()
	if view.map == null:
		return
	for s in view.map.spots:
		var at := Vector3(s.x, s.y, s.z)
		var size := Vector3(s.sx, s.sy, s.sz)
		if s.kind == 2 and view.m.mode == SlamK.M_ZONE:
			hills.append(_place(FxGround.make(kit, FxGround.HILL, at, size)))
			nexts.append(_place(FxGround.make(kit, FxGround.NEXT, at, size)))
		elif s.kind == 3 and view.m.mode == SlamK.M_FUSE:
			sites.append(_place(FxGround.make(kit, FxGround.SITE, at, size, sites.size() + 1)))
		elif s.kind == 9 and view.m.mode == SlamK.M_CTRL:
			zones.append(_place(FxGround.make(kit, FxGround.ZONE, at, size)))

func _place(g: FxGround) -> FxGround:
	add_child(g)
	return g

func _which() -> String:
	return "%s %d" % [view.map.id if view.map != null else "", view.m.mode]

# ---- Every frame ----

func _process(dt: float) -> void:
	if runs:
		advance(dt)

## Goes on by `dt` and shows it.
func advance(dt: float) -> void:
	if view == null:
		return
	# Mode and map of a match that is joined come with its first news.
	if Engine.get_process_frames() % 30 == 0 and _marked != _which():
		_anew()
	_find(dt)
	kit.step(dt)
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam != null:
		kit.eye = cam.global_position
	var me := _own()
	for i in _told:
		_tell(_news[i])
	_told = 0
	nades.put(kit, dt, view.projs)
	bomb.put(kit, view, soldiers if is_instance_valid(soldiers) else null)
	_ground(dt)
	for i in view.seats.size():
		var p := view.seats[i]
		if p.stun_t > 0.0 and p.active == 1 and p.alive == 1 and i != view.eyes:
			FxGear.dazed(kit, Vector3(p.x, p.y, p.z), p.height, dt)
	if cam != null and me != null:
		var held := Transform3D(cam.global_basis.orthonormalized(), _muzzle(view.eyes))
		_barrel.update(kit, dt, held.basis.inverse() * Vector3.UP, me.ads, _gun_seen())
		_hold(held)
	kit.show()

func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and kit != null:
		kit.end()

func _own() -> SlamPlayer:
	var i := view.eyes
	return view.seats[i] if i >= 0 and i < view.seats.size() and view.seats[i].alive == 1 else null

## What burns at the end of our own gun goes where that goes, through the same longer lens.
func _hold(at: Transform3D) -> void:
	kit.near_smoke.node.global_transform = at
	kit.near_glow.node.global_transform = at
	var lens := 1.0
	if _has_hands() and hands.has_method("seems"):
		lens = ((hands.call("seems", Vector3(1, 0, -1)) as Vector3) - (hands.call("seems", Vector3(0, 0, -1)) as Vector3)).length()
	if absf(lens - _lens) > 0.001:
		_lens = lens
		kit.near_smoke.material.set_shader_parameter("lens", lens)
		kit.near_glow.material.set_shader_parameter("lens", lens)

## Looks for the hands and the soldiers now and then, until they are there.
func _find(dt: float) -> void:
	_look_in -= dt
	if _look_in > 0.0 or not is_inside_tree():
		return
	_look_in = 0.5
	if not is_instance_valid(hands):
		hands = null
		var cam := get_viewport().get_camera_3d()
		if cam != null:
			for n in cam.get_children():
				if n.has_method("muzzle") and n.has_method("eject"):
					hands = n
					if n.has_signal("case_out"):
						n.connect("case_out", _case)
					if n.has_signal("magazine_out"):
						n.connect("magazine_out", kit.brass.drop)
					break
	if not is_instance_valid(soldiers) and _searched < 6:
		soldiers = null
		_searched += 1
		for n in get_tree().root.find_children("*", "Node3D", true, false):
			var s: Script = n.get_script()
			if s != null and s.get_global_name() == &"Soldiers":
				soldiers = n
				break

func _has_hands() -> bool:
	return is_instance_valid(hands) and hands.is_inside_tree()

## Not when the eye is behind the lens of a scope: then the gun is out of the picture.
func _gun_seen() -> bool:
	if not _has_hands():
		return true
	return hands.visible and hands.get("scoped") != true

# ---- Where the guns are ----

func _muzzle(i: int) -> Vector3:
	var p := view.seats[i]
	var out := Vector3.ZERO
	if i == view.eyes:
		if _has_hands():
			out = hands.call("muzzle")
		else:
			var b := _view_of(p)
			out = p.eye() + b * Vector3(0.11 * (1.0 - p.ads), -0.1 + 0.05 * p.ads, -0.75)
	elif is_instance_valid(soldiers):
		out = soldiers.call("muzzle", i)
	# Somebody who is not drawn has no gun either.
	if out == Vector3.ZERO or not out.is_finite() or out.distance_squared_to(p.eye()) > 9.0:
		out = p.eye() + _view_of(p) * Vector3(0.12, -0.14, -0.7)
	return out

static func _view_of(p: SlamPlayer) -> Basis:
	return Basis(Vector3.UP, p.yaw + p.kick_y) * Basis(Vector3.RIGHT, p.pitch + p.kick_p)

func _foe(i: int) -> bool:
	return not view.friend(i) if view.me >= 0 else view.seats[i].team == 1

func _side(team: int) -> Vector3:
	return _ours if team == (view.seats[view.me].team if view.me >= 0 else 0) else _theirs

# ---- What happened ----

func _happened(e: SlamEvent) -> void:
	# More than that in one frame is news that piled up: the newest count.
	if _told < KEPT:
		_news[_told].copy_from(e)
		_told += 1

func _under(at: Vector3) -> String:
	return view.map.floor_mat(at.x, at.y, at.z) if view.map != null else ""

func _tell(e: SlamEvent) -> void:
	var at := Vector3(e.x, e.y, e.z)
	match e.kind:
		SlamK.E_SHOT: _shot(e, at, true)
		SlamK.E_PELLET: _shot(e, at, false)
		SlamK.E_HIT: _hit(e, at)
		SlamK.E_KILL: kit.later(1.1, FxBodies.pool.bind(kit, at))
		SlamK.E_BLAST:
			_burst = at
			_burst_when = kit.now
			FxBlasts.explosion(kit, at, 1.0, _under(at))
		SlamK.E_POP:
			if e.b == SlamK.T_STUN:
				FxGear.stun(kit, at)
			elif e.b == SlamK.T_SMOKE:
				FxGear.hiss(kit, at)
		SlamK.E_BOOM:
			_burst = at
			_burst_when = kit.now
			FxBlasts.boom(kit, at, _under(at))
		SlamK.E_LAND: FxBodies.land(kit, at, _under(at), clampf(e.v / 110.0, 0.0, 1.0))
		SlamK.E_CANCEL: FxBodies.land(kit, at, _under(at), 0.6 if e.v == 2 else 0.3)
		SlamK.E_SLIDE:
			var p := view.seats[e.a] if e.a < view.seats.size() else null
			FxBodies.slid(kit, at, Vector3(p.vx, 0, p.vz) if p != null else Vector3.ZERO, _under(at))
		SlamK.E_PLANT, SlamK.E_DEFUSE:
			if e.b < sites.size():
				sites[e.b].flare()

## A round: `first` is the shot itself. After it comes what the same bullet meets behind something it went through.
func _shot(e: SlamEvent, at: Vector3, first: bool) -> void:
	var who := e.a
	if who >= view.seats.size():
		return
	var p := view.seats[who]
	var gun := e.b
	var mine := who == view.eyes
	if first:
		_from = _muzzle(who)
		# The barrel points where the round went. Somebody right in front of it turns nothing around.
		var far := _from.distance_to(at)
		var dir := (at - _from) / far if far > 1.5 else _view_of(p) * Vector3.FORWARD
		var seen := _gun_seen() if mine else true
		FxShots.flash(kit, _from, dir, gun, mine, p.ads, seen)
		if mine:
			_barrel.shot(kit.now)
			if not (_has_hands() and hands.has_signal("case_out")):
				_case(gun)
	# Only what lies straight on from there: news of a shot can be late when that of its end is not.
	var on := false
	var from := _from if first else _muzzle(who)
	if not first and _met[who] == 1:
		var last := _met_at[who]
		var a := at - last
		var b := last - from
		on = a.length_squared() > 0.0001 and b.length_squared() > 0.0001 and a.angle_to(b) < 0.4
		if on:
			from = last
	var l := from.distance_to(at)
	var way := (at - from) / l if l > 0.001 else _view_of(p) * Vector3.FORWARD
	if on:
		_out(_met_v[who], from, way, l, gun)
	_met[who] = 1
	_met_at[who] = at
	_met_v[who] = e.v
	var foe := _foe(who)
	FxShots.tracer(kit, from, at, gun, foe, mine)
	var n := Vector3(e.nx, e.ny, e.nz)
	var mat := view.map.mat_of(e.v) if view.map != null else ""
	if mat != "" and n.length_squared() > 0.5:
		FxImpacts.impact(kit, at, n.normalized(), mat, way, view.map.tint_of(e.v), gun)
	if mine or not foe or not (first or on):
		return
	var along := clampf((kit.eye - from).dot(way), 0.0, l)
	var near := from + way * along
	if along > (0.3 if on else 2.0) and near.distance_to(kit.eye) < 1.8:
		FxShots.whip(kit, near, way)

## The far side of a board has a hole too, and its dust flies on with the bullet: whoever stands behind it sees where they are shot from.
func _out(v: int, at: Vector3, way: Vector3, far: float, gun: int) -> void:
	var mat := view.map.mat_of(v) if view.map != null else ""
	if mat == "":
		return
	var deep := minf(DEEP, far - 0.01)
	if deep <= 0.01:
		return
	var t := kit.cast(at + way * deep, -way, deep)
	if t >= deep - 0.004:
		return
	# As if it had come from out there and bounced: what flies off a hit goes the way of the bounce.
	var n := kit.n
	FxImpacts.impact(kit, at + way * (deep - t), n, mat, way - n * 2.0 * way.dot(n), view.map.tint_of(v), gun)

func _hit(e: SlamEvent, at: Vector3) -> void:
	var dead := e.ny == 1.0
	# What hits ourselves the HUD says. Blood before our own eyes would only hide who did it.
	if e.b == view.eyes and not dead:
		return
	var from := at
	if kit.now - _burst_when < 0.1 and at.distance_to(_burst) < 7.5:
		from = _burst
	elif e.a < view.seats.size() and e.a != e.b:
		from = view.seats[e.a].eye()
	var way := at - from
	way = way.normalized() if way.length_squared() > 0.01 else Vector3(FxKit.any(1.0), 0.3, FxKit.any(1.0)).normalized()
	var head := e.nx == 2.0
	FxBodies.blood(kit, at, way, e.v, head, dead)
	if not head and e.b != view.eyes:
		FxBodies.vest(kit, at, way, e.v, dead)

## A case leaves our gun.
func _case(gun: int) -> void:
	var p := _own()
	if p == null:
		return
	var b := _view_of(p)
	var at: Vector3 = hands.call("eject") if _has_hands() else p.eye() + b * Vector3(0.12, -0.12, -0.35)
	kit.brass.throw(at, b * Vector3(0.95, 0.25, 0.15), gun, Vector3(p.vx, p.vy, p.vz))

# ---- The places ----

func _beeped() -> void:
	if view.m.site < sites.size():
		sites[view.m.site].flare(0.45)

func _ground(dt: float) -> void:
	var m := view.m
	for i in 8:
		var p := view.seats[i] if i < view.seats.size() else null
		_men[i] = Vector4(p.x, p.y, p.z, 1.0) if p != null and p.active == 1 and p.alive == 1 and i != view.eyes else Vector4.ZERO
	for i in hills.size():
		var on := i == m.zone
		var soon := i == (m.zone + 1) % hills.size() and hills.size() > 1 and m.zone_t <= 10.0 and m.phase == 1
		hills[i].visible = on
		nexts[i].visible = soon
		if on:
			hills[i].tint(FxGround.NOBODY if m.zone_team == 3 else FxGround.FOUGHT if m.zone_team == 2 else _side(m.zone_team), dt)
			hills[i].put(kit.now, dt, kit.eye, _men)
		if soon:
			nexts[i].put(kit.now, dt, kit.eye, _men)
	for i in zones.size():
		zones[i].visible = true
		zones[i].taken(m.cap_b if i else m.cap_a, _side(1 - m.attack), _side(m.attack), (m.at_b if i else m.at_a) == 2, dt)
		zones[i].put(kit.now, dt, kit.eye, _men)
	# Once the bomb stands, only its own place counts.
	var set_ := m.thing == 3
	var it := Vector4(bomb.position.x, bomb.position.y, bomb.position.z, 1.0) if bomb.visible and m.thing != 1 else Vector4.ZERO
	for i in sites.size():
		var s := sites[i]
		s.visible = not set_ or m.site == i
		if s.visible:
			var busy := set_ or (m.worker < SlamK.SEATS and Vector2(m.thing_x - s.position.x, m.thing_z - s.position.z).length() < 5.0)
			s.tint(FxGround.FOUGHT if busy else FxGround.NOBODY, dt)
			s.put(kit.now, dt, kit.eye, _men, it)
