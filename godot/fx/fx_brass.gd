class_name FxBrass
extends RefCounted
## Spent cases: they fall, roll and lie there for a while. And magazines let go of. client/gfx/fx/brass.ts.

const MOST := 40
const STAY := 14.0
const MAGS := 4
const MAG_STAY := 12.0
const GOLD := Color(0.745, 0.332, 0.04)
const DARK := Color(0.01, 0.006, 0.003)
## Drawn as they are turned on a lathe: how far out, and how high.
const RIFLE: PackedVector2Array = [Vector2(0, -0.022), Vector2(0.0058, -0.022), Vector2(0.0058, -0.0205), Vector2(0.0048, -0.02), Vector2(0.0056, -0.019), Vector2(0.0054, 0.011), Vector2(0.0036, 0.015), Vector2(0.0036, 0.0225), Vector2(0.003, 0.0225), Vector2(0.003, 0.012)]
## A pistol's is this much shorter, and next to as wide.
const SHORT := Vector3(0.9, 0.48, 0.9)

var node: MultiMeshInstance3D
var material: ShaderMaterial
## How many cases have been thrown. Tests ask.
var put: int = 0

var _kit: FxKit
var _p: PackedVector3Array
var _v: PackedVector3Array
var _q: Array[Quaternion] = []
var _axis: PackedVector3Array
var _turn: PackedFloat32Array
var _born: PackedFloat32Array
var _size: PackedVector3Array
var _still: PackedByteArray
var _sun: PackedFloat32Array
var _next: int = 0
var _until: float = -1.0
var _mags: Array[MeshInstance3D] = []
var _mag_v: PackedVector3Array
var _mag_born: PackedFloat32Array
var _mag_still: PackedByteArray
var _mag_next: int = 0

func _init(kit: FxKit, under: Node3D) -> void:
	_kit = kit
	_p.resize(MOST)
	_v.resize(MOST)
	_axis.resize(MOST)
	_size.resize(MOST)
	_turn.resize(MOST)
	_born.resize(MOST)
	_born.fill(-99.0)
	_still.resize(MOST)
	_sun.resize(MOST)
	for i in MOST:
		_q.append(Quaternion.IDENTITY)
	material = ShaderMaterial.new()
	material.shader = preload("res://fx/shaders/brass.gdshader")
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = _shell()
	mm.instance_count = MOST
	mm.custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)
	for i in MOST:
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.0001), Vector3.ZERO))
	node = MultiMeshInstance3D.new()
	node.name = "Brass"
	node.multimesh = mm
	node.material_override = material
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	node.ignore_occlusion_culling = true
	node.visible = false
	under.add_child(node)
	for i in MAGS:
		var m := MeshInstance3D.new()
		m.name = "Magazine%d" % i
		m.visible = false
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		under.add_child(m)
		_mags.append(m)
	_mag_v.resize(MAGS)
	_mag_born.resize(MAGS)
	_mag_still.resize(MAGS)

static func _shell() -> ArrayMesh:
	const ROUND := 10
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rows := RIFLE.size()
	for r in rows:
		for i in ROUND + 1:
			var a := TAU * i / ROUND
			st.set_color(DARK if r >= rows - 2 else GOLD)
			st.add_vertex(Vector3(cos(a) * RIFLE[r].x, RIFLE[r].y, sin(a) * RIFLE[r].x))
	for r in rows - 1:
		for i in ROUND:
			var o := r * (ROUND + 1) + i
			for k: int in [o, o + 1, o + ROUND + 1, o + 1, o + ROUND + 2, o + ROUND + 1]:
				st.add_index(k)
	st.generate_normals()
	return st.commit()

## `out` is the way the port throws, `go` how whoever fires moves.
func throw(at: Vector3, out: Vector3, gun: int, go: Vector3) -> void:
	var i := _next
	_next = (i + 1) % MOST
	put += 1
	_p[i] = at
	_v[i] = out * randf_range(2.1, 3.3) + Vector3(FxKit.any(0.35), randf_range(0.5, 1.3), FxKit.any(0.35)) + go
	var along := out.cross(Vector3.UP)
	_q[i] = Quaternion(Vector3.UP, along.normalized()) if along.length_squared() > 0.001 else Quaternion.IDENTITY
	_axis[i] = (FxKit.any3(1.0) + Vector3(0, 0.4, 0.001)).normalized()
	_turn[i] = randf_range(14.0, 34.0)
	_born[i] = _kit.now
	_size[i] = SHORT if gun == SlamK.HORNET or gun == SlamK.SIDEKICK else Vector3.ONE * (1.35 if gun == SlamK.VERDICT else 1.0)
	_still[i] = 0
	_sun[i] = _kit.sun(at)
	_until = maxf(_until, _kit.now + STAY)

## Something solid is let go of, as an empty magazine.
func drop(mesh: Mesh, look: Material, at: Transform3D, speed: Vector3) -> void:
	var i := _mag_next
	_mag_next = (i + 1) % MAGS
	var m := _mags[i]
	m.mesh = mesh
	m.material_override = look
	m.global_transform = at
	m.visible = true
	_mag_v[i] = speed
	_mag_born[i] = _kit.now
	_mag_still[i] = 0
	_until = maxf(_until, _kit.now + MAG_STAY)

func clear() -> void:
	_born.fill(-99.0)
	_until = -1.0
	node.visible = false
	for m in _mags:
		m.visible = false

func alive() -> int:
	var many := 0
	for b in _born:
		if _kit.now - b < STAY:
			many += 1
	return many

func step(dt: float) -> void:
	if _kit.now >= _until:
		node.visible = false
		for m in _mags:
			m.visible = false
		return
	node.visible = true
	var mm := node.multimesh
	for i in MOST:
		var age := _kit.now - _born[i]
		if age > STAY + 0.2:
			continue
		if _still[i] == 0:
			_fall(i, dt)
		elif age < STAY - 0.5 and _still[i] > 1:
			continue
		if _still[i] == 1:
			_still[i] = 2
		# Near the eye they would fill the picture; far off they would be lost.
		var near := minf(1.3, 0.42 + _p[i].distance_to(_kit.eye) * 0.5) * clampf((STAY - age) * 2.0, 0.0001, 1.0)
		mm.set_instance_transform(i, Transform3D(Basis(_q[i]).scaled_local(_size[i] * near), _p[i]))
		mm.set_instance_custom_data(i, Color(_sun[i], 0, 0))
	for i in MAGS:
		var m := _mags[i]
		if not m.visible:
			continue
		if _kit.now - _mag_born[i] > MAG_STAY:
			m.visible = false
		elif _mag_still[i] == 0:
			_mag_fall(i, dt)

func _fall(i: int, dt: float) -> void:
	_v[i] += Vector3(0, -11.5 * dt, 0)
	var l := _v[i].length()
	var way := _v[i] / maxf(l, 0.0001)
	var half := 0.007
	var t := _kit.cast(_p[i], way, l * dt + half)
	if t < l * dt + half:
		var n := _kit.n
		_p[i] += way * maxf(0.0, t - half)
		_v[i] = (_v[i] - n * _v[i].dot(n) * 1.42) * 0.62
		_turn[i] *= 0.7
		_axis[i] = (FxKit.any3(1.0) + Vector3(0, 0.001, 0)).normalized()
		if n.y > 0.7 and _v[i].length() < 0.45:
			# It comes to lie on its side.
			_still[i] = 1
			var side := _q[i] * Vector3.UP
			var flat := side - n * side.dot(n)
			flat = flat.normalized() if flat.length_squared() > 0.01 else Vector3.RIGHT
			_q[i] = Quaternion(side, flat) * _q[i]
			return
	else:
		_p[i] += _v[i] * dt
		if _p[i].y < -50.0:
			_still[i] = 1
	_q[i] = (Quaternion(_axis[i], _turn[i] * dt) * _q[i]).normalized()

func _mag_fall(i: int, dt: float) -> void:
	var m := _mags[i]
	_mag_v[i] += Vector3(0, -11.5 * dt, 0)
	var v := _mag_v[i]
	var l := v.length()
	var way := v / maxf(l, 0.0001)
	var middle := m.global_transform * m.mesh.get_aabb().get_center()
	var t := _kit.cast(middle, way, l * dt + 0.022)
	var turn := Quaternion.IDENTITY
	if t < l * dt + 0.022:
		var n := _kit.n
		middle += way * maxf(0.0, t - 0.022)
		_mag_v[i] = (v - n * v.dot(n) * 1.42) * 0.62
		if n.y > 0.7 and _mag_v[i].length() < 0.45:
			# It lies on its flat side, which faces x.
			_mag_still[i] = 1
			var side := m.global_basis.x.normalized()
			turn = Quaternion(side, n if side.dot(n) > 0.0 else -n)
	else:
		middle += v * dt
		turn = Quaternion(Vector3(0.8, 0.2, 0.57).normalized(), 3.0 * dt)
	m.global_basis = Basis(turn) * m.global_basis
	m.global_position = middle - m.global_basis * m.mesh.get_aabb().get_center()
