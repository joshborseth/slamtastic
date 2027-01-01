class_name FxBomb
extends Node3D
## The bomb of Search and Destroy: on somebody's back, on the ground, and set, with its clock running, its lamp blinking and a beam that shows everybody where it stands.
## client/gfx/things/bomb.ts, and `fuse` of client/match/things.ts.

const RED := Vector3(1, 0.1, 0.03)

## Where the pack ends, seen from the joint of the chest (Soldiers.back).
const PACK := Vector3(0.0, -0.13, 0.2)

static var _wave := FxBit.make({"life": 0.7, "a": 0.4, "how": FxBit.FLAT, "pic": FxKit.RING, "c": Vector3(5.0, 0.5, 0.12), "k": 0.7})

## It beeps now. The place flares up with it.
signal beeped()

var _body := ShaderMaterial.new()
var _face := ShaderMaterial.new()
var _beam := ShaderMaterial.new()
var _column: MeshInstance3D
var _next: float = -99.0
var _gap: float = 1.0
var _was: int = 0

func _init() -> void:
	name = "Bomb"
	visible = false
	_body.shader = preload("res://fx/shaders/bomb.gdshader")
	_face.shader = preload("res://fx/shaders/bomb_face.gdshader")
	_beam.shader = preload("res://fx/shaders/beacon.gdshader")
	_beam.render_priority = 3
	var model: Node3D = (load("res://fx/things/bomb.glb") as PackedScene).instantiate()
	for m: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		m.material_override = _body
		m.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
	add_child(model)
	var face := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(0.225, 0.15)
	face.mesh = plane
	face.material_override = _face
	face.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	face.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	face.transform = Transform3D(Basis(Vector3.BACK, -0.22) * Basis(Vector3.UP, PI / 2.0), Vector3(0.149, 0.2165, 0))
	add_child(face)
	var pipe := CylinderMesh.new()
	pipe.top_radius = 0.26
	pipe.bottom_radius = 0.09
	pipe.height = 30.0
	pipe.radial_segments = 24
	pipe.rings = 1
	pipe.cap_top = false
	pipe.cap_bottom = false
	_column = MeshInstance3D.new()
	_column.mesh = pipe
	_column.material_override = _beam
	_column.position.y = 15.2
	_column.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_column.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_column.ignore_occlusion_culling = true
	_column.visible = false
	add_child(_column)

## Every frame. `friendly` is not asked: both sides know where it is once it stands.
func put(k: FxKit, view: MatchView, soldiers: Node3D = null) -> void:
	var m := view.m
	if m.mode != SlamK.M_FUSE or m.thing < 1 or m.thing > 3:
		visible = false
		_was = 0
		return
	var fresh := m.thing != _was
	_was = m.thing
	if m.thing == 1:
		_carried(view, m.thing_by, soldiers)
		_light(k, -1.0, 0.0)
		return
	visible = true
	var set_ := m.thing == 3
	var at := Vector3(m.thing_x, m.thing_y - (0.12 if set_ else 0.1), m.thing_z)
	transform = Transform3D(Basis.IDENTITY, at if fresh or position.distance_to(at) > 3.0 else position.lerp(at, 0.5))
	if not set_ or m.phase > 1:
		_light(k, -1.0, 0.0)
		return
	var left := maxf(0.0, m.thing_t)
	if fresh or k.now >= _next or _next - k.now > 1.1:
		_gap = 1.0 if left > 10.0 else 0.5 if left > 4.0 else 0.22
		_next = k.now + _gap
		_wave.b = 4.0 if left > 10.0 else 6.0
		k.glow.add(position + Vector3(0, 0.03, 0), Vector3.UP, _wave)
		beeped.emit()
	var beat := exp(-(_gap - (_next - k.now)) * 7.0)
	k.flares.add(position + Vector3(0, 0.5, 0), Vector3(14.0 * beat + 1.0, beat + 0.08, 0.3 * beat), 5.0)
	_light(k, left, clampf(beat, 0.0, 1.0))

func _light(k: FxKit, left: float, beat: float) -> void:
	_body.set_shader_parameter("lamp", RED * (1.2 + beat * 14.0 if left >= 0.0 else 1.1))
	_face.set_shader_parameter("now", k.now)
	_face.set_shader_parameter("left", left)
	_face.set_shader_parameter("beat", beat)
	_column.visible = left >= 0.0
	if _column.visible:
		_beam.set_shader_parameter("now", k.now)
		_beam.set_shader_parameter("beat", beat)

## On top of the pack on the back of whoever has it, its clock outward: everybody sees whom to stop. Whoever carries it does not see their own back.
func _carried(view: MatchView, by: int, soldiers: Node3D) -> void:
	visible = false
	if by < 0 or by >= view.seats.size() or by == view.eyes:
		return
	var p := view.seats[by]
	if p.active == 0 or p.alive == 0:
		return
	visible = true
	# Its top looks away from the back, its long side goes up it. It hangs on the chest, and so goes wherever that is bent and turned.
	var flat := Basis(Vector3.UP, Vector3.BACK, Vector3.RIGHT).scaled(Vector3.ONE * 0.72)
	var back := Transform3D(Basis(Vector3.UP, p.yaw), Vector3(p.x, p.y + p.height * 0.72, p.z))
	if is_instance_valid(soldiers):
		back = soldiers.call("back", by)
	transform = back * Transform3D(flat, PACK)
