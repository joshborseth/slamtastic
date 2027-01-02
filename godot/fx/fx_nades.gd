class_name FxNades
extends Node3D
## What was thrown and is still in the air, or lies there and ticks. client/match/things.ts `flying`.
## The models are those the hands hold. A few of each are made once, and each goes to whoever needs it.

const EACH := 8
const SCALE := 1.35
const AT := "res://actors/hands/"

var _frags: Array[Node3D] = []
var _stuns: Array[Node3D] = []
var _model: Array[Node3D] = []
var _kind: PackedInt32Array = []
var _was: PackedVector3Array = []
var _age: PackedFloat32Array = []
var _puffed: PackedFloat32Array = []

func _init() -> void:
	name = "Grenades"
	_model.resize(SlamK.NADES)
	_kind.resize(SlamK.NADES)
	_kind.fill(-1)
	_was.resize(SlamK.NADES)
	_age.resize(SlamK.NADES)
	_puffed.resize(SlamK.NADES)
	for i in EACH:
		_frags.append(_make("frag", Color(0.13, 0.15, 0.09)))
		_stuns.append(_make("stun", Color(0.35, 0.37, 0.4)))

func _make(file: String, plain: Color) -> Node3D:
	var n: Node3D
	if ResourceLoader.exists(AT + file + ".glb"):
		n = (load(AT + file + ".glb") as PackedScene).instantiate()
		var skin := _skin(file)
		for m: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
			m.material_override = _lamp() if m.name.contains("lamp") else skin
	else:
		var m := MeshInstance3D.new()
		var c := CapsuleMesh.new()
		c.radius = 0.032
		c.height = 0.085 if file == "frag" else 0.13
		m.mesh = c
		var look := StandardMaterial3D.new()
		look.albedo_color = plain
		look.roughness = 0.6
		m.material_override = look
		n = m
	n.visible = false
	n.scale = Vector3.ONE * SCALE
	add_child(n)
	return n

static var _skins: Dictionary = {}

static func _skin(file: String) -> Material:
	if not _skins.has(file):
		var m := ShaderMaterial.new()
		m.shader = load(AT + "shaders/gun.gdshader")
		for sheet: String in ["base", "nor", "arm"]:
			m.set_shader_parameter(sheet, load(AT + "%s_%s.webp" % [file, sheet]))
		m.set_shader_parameter("fine", load(AT + "fine.webp"))
		# An ordinary thing of the world: not seen through the lens of the hands.
		m.set_shader_parameter("lens", 0.0)
		_skins[file] = m
	return _skins[file]

static func _lamp() -> Material:
	if not _skins.has("lamp"):
		var m := StandardMaterial3D.new()
		m.albedo_color = Color("220500")
		m.emission_enabled = true
		m.emission = Color(1.0, 0.43, 0.19)
		m.emission_energy_multiplier = 9.0
		_skins.lamp = m
	return _skins.lamp

func _take(kind: int) -> Node3D:
	for n: Node3D in _stuns if kind == SlamK.T_STUN else _frags:
		if not n.visible:
			n.visible = true
			n.rotation = Vector3.ZERO
			return n
	return null

func _leave(i: int) -> void:
	_kind[i] = -1
	if _model[i] != null:
		_model[i].visible = false
		_model[i] = null

func clear() -> void:
	for i in _kind.size():
		_leave(i)

## How many are to be seen. Tests ask.
func alive() -> int:
	var n := 0
	for m in _model:
		if m != null:
			n += 1
	return n

func put(k: FxKit, dt: float, projs: Array[SlamProj]) -> void:
	for i in mini(projs.size(), _kind.size()):
		var q := projs[i]
		if q.on == 0:
			if _kind[i] >= 0:
				_leave(i)
			continue
		var at := Vector3(q.x, q.y, q.z)
		# Another one in the same place of the list.
		if _kind[i] != q.kind or (q.kind != SlamK.T_CLOUD and _was[i].distance_to(at) > 4.0):
			_leave(i)
			_kind[i] = q.kind
			_was[i] = at
			_age[i] = 0.0
			_puffed[i] = 0.0
			if q.kind != SlamK.T_CLOUD:
				_model[i] = _take(q.kind)
		_age[i] += dt
		if q.kind == SlamK.T_CLOUD:
			_puffed[i] -= dt
			if _puffed[i] <= 0.0:
				_puffed[i] = 0.05
				FxGear.cloud(k, at, q.t)
			continue
		FxGear.trail(k, q.kind, _was[i], at, _age[i])
		_was[i] = at
		var n := _model[i]
		if n != null:
			var fast := Vector2(q.vx, q.vz).length()
			n.position = at
			n.rotation.x += dt * fast * 1.4
			n.rotation.z += dt * minf(4.0, fast)
