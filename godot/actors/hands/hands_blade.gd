class_name HandsBlade
extends RefCounted
## The knife in the left hand and the light it leaves in the air. The moves were made for a right hand; here they are seen in a mirror. client/gfx/hands/blade.ts.

const N := 44
const BACK := 7
const WAY := BACK + 3
const BASE := Vector3(0, 0, -0.05)

var root: Node3D
var trail: MeshInstance3D
var wrist := Vector3.ZERO
var turn := Quaternion.IDENTITY
var bend := Quaternion.IDENTITY
var fingers: Array[Quaternion] = []

var _moves: Dictionary = {}
var _from: Vector3
var _tip: Vector3
var _point := Vector3.ZERO
var _blade := Quaternion.IDENTITY
var _r := HandsMove.Row.new()
var _inner: PackedVector3Array = []
var _outer: PackedVector3Array = []
var _band := ArrayMesh.new()
var _places: PackedVector3Array = []
var _uvs: PackedVector2Array = []
var _list: PackedInt32Array = []

func _init(knife: Node3D, data: HandsData) -> void:
	root = knife
	_from = data.knife.from
	_tip = data.knife.tip
	for m: String in data.moves.knife.moves:
		_moves[m] = HandsMove.new(data.moves.knife.moves[m])
	fingers.resize(16)
	_inner.resize(WAY)
	_outer.resize(WAY)
	_places.resize(N * 2)
	for i in N:
		_uvs.append(Vector2(float(i) / (N - 1), 0.0))
		_uvs.append(Vector2(float(i) / (N - 1), 1.0))
		if i > 0:
			_list.append_array([i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2])
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = _places
	a[Mesh.ARRAY_TEX_UV] = _uvs
	a[Mesh.ARRAY_INDEX] = _list
	_band.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_FLAG_USE_DYNAMIC_UPDATE)
	# Its box would be that of nothing at all.
	_band.custom_aabb = AABB(Vector3.ONE * -3.0, Vector3.ONE * 6.0)
	trail = MeshInstance3D.new()
	trail.name = "trail"
	trail.mesh = _band
	trail.visible = false
	root.visible = false

static func _flip(p: Vector3) -> Vector3:
	return Vector3(-p.x, p.y, p.z)

static func _flip_turn(q: Quaternion) -> Quaternion:
	return Quaternion(q.x, -q.y, -q.z, q.w)

## Takes the hand and the knife in it from the moment in `_r`, seen in the mirror.
func _grasp() -> void:
	var r := _r
	_blade = _flip_turn(r.gun_turn)
	_point = _flip(r.gun + _from)
	wrist = _flip(r.gun_turn * r.right + r.gun + _from)
	turn = _flip_turn(r.gun_turn * r.right_turn)
	bend = _flip_turn(r.right_bend)
	for i in 16:
		fingers[i] = _flip_turn(r.digits[i])
	# The knife as the hand has it.
	var q := turn.inverse()
	_point = q * (_point - wrist)
	_blade = q * _blade

## Works out the hand for part `t` of a cut, and draws what the blade leaves behind.
func cut(move: String, t: float, bright: float) -> void:
	var m: HandsMove = _moves[move]
	var f := t * (m.n - 1)
	m.read(f, _r)
	_grasp()
	trail.visible = bright > 0.01
	if not trail.visible:
		return
	# The blade's way through the last frames, rounded between them.
	var first := floori(f) - BACK
	for i in WAY:
		m.read(first + i, _r)
		_inner[i] = _flip(_r.gun_turn * BASE + _r.gun + _from)
		_outer[i] = _flip(_r.gun_turn * _tip + _r.gun + _from)
	for i in N:
		var x := f - first - float(i) / (N - 1) * (BACK - 1)
		_places[i * 2] = _curve(_inner, x)
		_places[i * 2 + 1] = _curve(_outer, x)
	# The places are written over the old ones: a band made anew is heard of by the card in every picture of a cut.
	_band.surface_update_vertex_region(0, 0, _places.to_byte_array())
	trail.set_instance_shader_parameter(&"much", bright)

## Lays the knife into the hand, wherever that has gone.
func held(at: Vector3, way: Quaternion) -> void:
	root.transform = Transform3D(Basis(way * _blade), way * _point + at)

## A smooth line through points, at `x` counted in points.
static func _curve(l: PackedVector3Array, x: float) -> Vector3:
	x = clampf(x, 0.0, l.size() - 1.001)
	var i := floori(x)
	return l[i].cubic_interpolate(l[i + 1], l[maxi(0, i - 1)], l[mini(l.size() - 1, i + 2)], x - i)
