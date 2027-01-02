class_name Soldiers
extends Node3D
## Everybody in the match but the one whose eyes the camera has, in third person, with what they hold.
## Each has one of four outfits, the same four on both sides: which side somebody is on is told by colour alone, and the colours are the viewer's
## (`look/ours` and `look/theirs` in the settings). Names float over teammates and never over enemies.

## A foot of this seat comes down on the ground. The sound of steps goes by it.
signal stepped(seat: int)

## How long somebody lies there, in seconds.
const LIES: float = 4.0
## How high a name stands on the screen, as a share of its height, and how far over the head.
const NAME_HIGH: float = 0.019
const NAME_OVER: float = 0.34
## Shots, hits and falls are told with the picture, not before it. A hit counts for a fall that comes this soon after.
const JUST: float = 0.25
## So far around somebody the picture has to reach for them to count as seen, in metres: their shadow falls into it from there.
const ROUND: float = 3.5

## Draws the three shapes the rules shoot at over everyone: the ball of the head, the trunk, the legs.
@export var shapes: bool = false

var view: MatchView
var list: Array[Soldier] = []

var _names: Array[Label3D] = []
var _shapes: Array[Node3D] = []
var _team: PackedInt32Array = []
var _last_hit: Array = []
var _shot_way: Array[Vector3] = []
## Time that has passed for somebody out of sight since they were last moved.
var _owed := PackedFloat32Array()
var _turn: int = 0
var _ours := UiKit.OURS
var _theirs := UiKit.THEIRS

func _ready() -> void:
	var s := get_node_or_null("/root/Settings")
	if s != null and s.has_signal("changed"):
		s.connect("changed", func(_key: Variant = null, _b: Variant = null) -> void: _colours())
	_colours()
	Soldier._load()

func _colours() -> void:
	var s := get_node_or_null("/root/Settings")
	if s != null and s.has_method("value"):
		_ours = s.call("value", "look/ours", UiKit.OURS)
		_theirs = s.call("value", "look/theirs", UiKit.THEIRS)
	for l in _names:
		if l != null:
			l.modulate = _ours.lerp(Color.WHITE, 0.25)

func attach(to: MatchView) -> void:
	if view != null:
		view.happened.disconnect(_on_event)
		view.began.disconnect(_clear)
	view = to
	view.happened.connect(_on_event)
	view.began.connect(_clear)
	_clear()

func _clear() -> void:
	for l in list:
		if l != null:
			l.queue_free()
	for l in _names:
		if l != null:
			l.queue_free()
	for l in _shapes:
		if l != null:
			l.queue_free()
	list.clear()
	_names.clear()
	_shapes.clear()
	_team.clear()
	_last_hit.clear()
	_shot_way.clear()
	_owed.clear()
	for i in SlamK.SEATS:
		list.append(null)
		_names.append(null)
		_shapes.append(null)
		_team.append(-1)
		_last_hit.append([-9.0, 1])
		_shot_way.append(Vector3.ZERO)
		_owed.append(0.0)

## Where the muzzle of somebody's gun is in the world, as it is drawn. For a seat that is not drawn, a place in front of their eyes.
func muzzle(seat: int) -> Vector3:
	if seat >= 0 and seat < list.size() and list[seat] != null and list[seat].visible:
		return list[seat].muzzle()
	if view == null or seat < 0 or seat >= view.seats.size():
		return Vector3.ZERO
	var p := view.seats[seat]
	return p.eye() + Basis.from_euler(Vector3(p.pitch, p.yaw, 0)) * Vector3(0.12, -0.12, -0.6)

## Where the back of somebody is, for what they carry on it: the joint of the chest, between the shoulder blades, with -z the way the chest faces. The bomb hangs there.
func back(seat: int) -> Transform3D:
	if seat >= 0 and seat < list.size() and list[seat] != null and list[seat].visible:
		return list[seat].back()
	if view == null or seat < 0 or seat >= view.seats.size():
		return Transform3D.IDENTITY
	var p := view.seats[seat]
	return Transform3D(Basis(Vector3.UP, p.yaw), Vector3(p.x, p.y + p.height * 0.72, p.z))

func _side(i: int) -> Color:
	# Whoever only watches has team 0 as theirs, as everywhere else.
	return _ours if (view.friend(i) if view.me >= 0 else view.seats[i].team == 0) else _theirs

## Outfits go by the place within a team, so that the same four stand on both sides.
func _make(i: int) -> void:
	var n := 0
	for j in i:
		if view.seats[j].active != 0 and view.seats[j].team == view.seats[i].team:
			n += 1
	if list[i] != null:
		list[i].queue_free()
	list[i] = Soldier.new(n, i + (i >> 2))
	list[i].name = "Seat%d" % i
	list[i].visible = false
	add_child(list[i])
	if _names[i] == null:
		_names[i] = tag()
		_names[i].modulate = _ours.lerp(Color.WHITE, 0.25)
		_names[i].visible = false
		add_child(_names[i])
	_names[i].text = view.names[i]
	list[i].stand_in(view.map.world if view.map != null else null)
	_team[i] = view.seats[i].team

func _process(dt: float) -> void:
	if view == null:
		return
	var cam := get_viewport().get_camera_3d()
	var eye := cam.global_position if cam != null else Vector3.ZERO
	var zoom := tan(deg_to_rad(30.0)) / tan(deg_to_rad(cam.fov * 0.5)) if cam != null else 1.0
	var sight: Array[Plane] = []
	if cam != null:
		sight = cam.get_frustum()
	_turn += 1
	for i in view.seats.size():
		var p := view.seats[i]
		if p.active == 0:
			if list[i] != null:
				list[i].visible = false
			_name(i, false, zoom)
			_shape(i, false)
			continue
		if list[i] == null or _team[i] != p.team:
			_make(i)
		var s := list[i]
		if s.fallen >= 0.0 and (s.fallen > LIES or p.alive != 0 and s.fallen > 0.6):
			s.reset()
			s.visible = false
		var lies := s.fallen >= 0.0 or s._falls_next
		var here := lies or p.alive != 0 and i != view.eyes
		if not here:
			if s.visible:
				s.visible = false
				s.reset()
			_name(i, false, zoom)
			_shape(i, false)
			continue
		s.side = _side(i)
		var steps := s.brace.feet.steps
		# Whoever is behind our back is moved in every other picture, and for both of them at once.
		var past := dt + _owed[i]
		if not lies and (_turn + i) & 1 != 0 and not s._fresh and _unseen(sight, Vector3(p.x, p.y + 1.0, p.z)):
			_owed[i] = past
			_shape(i, shapes)
			continue
		_owed[i] = 0.0
		s.follow(p, view.m.attack, past)
		if s.brace.feet.steps != steps and not lies:
			stepped.emit(i)
		# Whoever cannot be hurt yet blinks. And nobody looks out of somebody else's head.
		var flat := Vector2(eye.x - s.position.x, eye.z - s.position.z).length()
		s.visible = (lies or p.safe_t <= 0.0 or sin(view.time * 40.0) > -0.4) and not (not lies and flat < 0.4 and eye.y > p.y and eye.y < p.y + p.height + 0.1)
		s.seen_from(eye.distance_to(s.position + Vector3.UP), zoom)
		_name(i, not lies and view.friend(i), zoom)
		_shape(i, shapes and not lies)

## Whether all around a place lies outside the picture. The planes of a camera look outwards.
static func _unseen(sight: Array[Plane], at: Vector3) -> bool:
	for p in sight:
		if p.distance_to(at) > ROUND:
			return true
	return false

## A name over a head, as yet without one.
static func tag() -> Label3D:
	var l := Label3D.new()
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.fixed_size = true
	l.shaded = false
	l.double_sided = false
	l.font_size = 48
	# It is made larger and smaller by its scale: Godot makes all its letters anew, on the card as well, whenever this changes, and it did in every frame in which somebody took aim.
	l.pixel_size = NAME_HIGH * 2.0 * tan(deg_to_rad(30.0)) / 48.0 * 1.4
	l.outline_size = 14
	l.outline_modulate = Color(0.0, 0.0, 0.0, 0.85)
	l.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if ResourceLoader.exists(UiKit.FONT_TEXT):
		l.font = load(UiKit.FONT_TEXT)
	return l

func _name(i: int, on: bool, zoom: float) -> void:
	var l := _names[i]
	if not on:
		if l != null:
			l.visible = false
		return
	if l.text != view.names[i]:
		l.text = view.names[i]
	# The same height on the screen from everywhere, through a scope as well.
	l.scale = Vector3.ONE / zoom
	l.position = list[i].position + Vector3(0, view.seats[i].height + NAME_OVER - 0.1, 0)
	l.visible = true

## The shapes of `ray_body` in sim/fight.gd, with the same numbers.
func _shape(i: int, on: bool) -> void:
	if not on:
		if _shapes[i] != null:
			_shapes[i].visible = false
		return
	if _shapes[i] == null:
		_shapes[i] = _shape_of()
		add_child(_shapes[i])
	var n := _shapes[i]
	n.visible = true
	var b := SlamFight.pose(view.seats[i])
	n.position = Vector3(b.x, b.y, b.z)
	(n.get_child(0) as Node3D).position = Vector3(0, b.h - 0.2, 0)
	var low := b.h * 0.44
	var top := b.h - 0.38
	(n.get_child(1) as Node3D).transform = Transform3D(Basis.from_scale(Vector3(0.33, top - low, 0.33)), Vector3(0, (top + low) * 0.5, 0))
	# Squeezed along the stride the legs are round, so drawn out they are an oval.
	var l := Vector2(b.lx, b.lz)
	var far := l.length()
	var turn := Basis(Vector3.UP, atan2(b.lx, b.lz)) if far > 0.01 else Basis()
	(n.get_child(2) as Node3D).transform = Transform3D(turn * Basis.from_scale(Vector3(SlamFight.LEGS, low, SlamFight.LEGS + far * 0.5)), Vector3(b.lx * 0.5, low * 0.5, b.lz * 0.5))

static func _shape_of() -> Node3D:
	var n := Node3D.new()
	var ball := SphereMesh.new()
	ball.radius = 0.25
	ball.height = 0.5
	var post := CylinderMesh.new()
	post.top_radius = 1.0
	post.bottom_radius = 1.0
	post.height = 1.0
	for k: Array in [[ball, Color(1, 0.9, 0.1, 0.33)], [post, Color(0.2, 1, 0.4, 0.25)], [post, Color(1, 0.3, 0.9, 0.25)]]:
		var m := MeshInstance3D.new()
		m.mesh = k[0]
		var c := StandardMaterial3D.new()
		c.albedo_color = k[1]
		c.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		c.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		c.no_depth_test = true
		m.material_override = c
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		n.add_child(m)
	return n

func _on_event(e: SlamEvent) -> void:
	match e.kind:
		SlamK.E_SHOT:
			if _has(e.a):
				list[e.a].shot()
		SlamK.E_HIT:
			if _has(e.b):
				var way := _way(e.a, e.b)
				_last_hit[e.b] = [view.time, int(e.nx)]
				list[e.b].flinch(way, int(e.nx), clampf(e.v / 40.0, 0.4, 1.3))
		SlamK.E_KILL:
			if e.b >= 0 and e.b < view.seats.size() and view.seats[e.b].active != 0:
				if list[e.b] == null:
					_make(e.b)
				var hit: Array = _last_hit[e.b]
				list[e.b].fall(view.seats[e.b], _way(e.a, e.b), e.v, hit[1] == 2 and view.time - hit[0] < JUST and e.v < SlamK.HOW_BLOW, view.map.world if view.map != null else null)
		SlamK.E_SPAWN:
			if _has(e.a):
				list[e.a].reset()

func _has(i: int) -> bool:
	return i >= 0 and i < list.size() and list[i] != null

## From one seat to another, flat. Nothing for whoever did it to themselves.
func _way(a: int, b: int) -> Vector3:
	if a == b or a < 0 or a >= view.seats.size():
		return Vector3.ZERO
	var p := view.seats[a]
	var q := view.seats[b]
	return Vector3(q.x - p.x, 0, q.z - p.z).normalized()
