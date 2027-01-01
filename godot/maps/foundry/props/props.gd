@tool
class_name MapProps
extends Node3D
## Everything that stands, hangs and is painted in a map and is not a brush. `place.json` says what stands where; tools/godot/props.py wrote it from the
## browser game's map. The nodes are made when the scene is, so nothing here has to be kept in step by hand. No physics: the rules have a solid for every prop.

## What stands where, and what is known about each kind.
@export var place: JSON
## One scene for each kind, named as `place` names them, each with a `near` and perhaps a `far` shape.
@export var shapes: Array[PackedScene]

## From how many copies on a kind is drawn in bunches, a bunch for every so many metres of the map, each with a distance of its own at which it turns simple.
const MANY := 20
const BUNCH := 11.0
## Coming back takes a step more than going, or whoever walks up and down one line would see a prop change all the time.
const SLACK := 0.06

## What moves on its own: the node, where it stands and how it moves.
var _moving: Array[Dictionary] = []
var _time := 0.0

func _ready() -> void:
	if place == null or _moving.size() > 0: return
	var by := {}
	for s in shapes: by[s.resource_path.get_file().get_basename()] = _meshes(s)
	var kinds := {}
	for p: Dictionary in place.data.props:
		if not kinds.has(p.name): kinds[p.name] = []
		kinds[p.name].append(p)
	for name_: String in kinds:
		var list: Array = kinds[name_]
		if list.size() >= MANY: _bunches(name_, list, by[name_])
		else: for p: Dictionary in list: _one(p, by[name_])
	set_process(not _moving.is_empty())

## The near and the far shape of a kind, and the box around both.
func _meshes(s: PackedScene) -> Dictionary:
	var root := s.instantiate(); var out := {}
	for c in root.get_children():
		if c is MeshInstance3D: out["far" if c.name.begins_with("far") else "near"] = (c as MeshInstance3D).mesh
	root.free()
	var box: AABB = out.near.get_aabb()
	if out.has("far"): box = box.merge(out.far.get_aabb())
	out.box = box
	return out

static func _v(a: Array) -> Vector3: return Vector3(a[0], a[1], a[2])
static func _stand(p: Dictionary) -> Transform3D: return Transform3D(Basis.from_euler(_v(p.turn), EULER_ORDER_YXZ).scaled_local(_v(p.size)), _v(p.at))

## Shows `o` only from so many metres on and up to so many, measured to the middle of a box that its near and far shape share.
static func _range(o: GeometryInstance3D, from: float, to: float, box: AABB) -> void:
	o.custom_aabb = box
	o.visibility_range_begin = from; o.visibility_range_end = to
	o.visibility_range_begin_margin = from * SLACK / 2; o.visibility_range_end_margin = to * SLACK / 2

func _one(p: Dictionary, m: Dictionary) -> void:
	var gone: float = place.data.kinds[p.name].gone
	for side in ["near", "far"]:
		if not m.has(side): continue
		var o := MeshInstance3D.new()
		o.name = "%s_%s" % [p.name, side]; o.mesh = m[side]; o.transform = _stand(p)
		if p.has("tint"): o.set_instance_shader_parameter("tint", _v(p.tint))
		if p.has("patch"): o.set_instance_shader_parameter("patch", Vector4(p.patch[0], p.patch[1], p.patch[2], p.patch[3]))
		if m.has("far"): _range(o, 0.0 if side == "near" else float(p.near), p.near if side == "near" else gone, m.box)
		add_child(o, true)
		if p.has("move"): _moving.append({"node": o, "stand": o.transform, "move": p.move, "turn": _v(p.turn), "size": _v(p.size)})

func _bunches(name_: String, list: Array, m: Dictionary) -> void:
	var gone: float = place.data.kinds[name_].gone
	var cells := {}
	for p: Dictionary in list:
		var c := Vector2i(floori(p.at[0] / BUNCH), floori(p.at[2] / BUNCH))
		if not cells.has(c): cells[c] = []
		cells[c].append(p)
	for c: Vector2i in cells:
		var box := AABB(); var mid := Vector3.ZERO
		for p: Dictionary in cells[c]: mid += _v(p.at) / cells[c].size()
		var at := Transform3D(Basis(), mid)
		var stands: Array[Transform3D] = []; var near := 0.0
		for p: Dictionary in cells[c]:
			var t := at.affine_inverse() * _stand(p); var b: AABB = t * m.box
			box = b if stands.is_empty() else box.merge(b); stands.append(t); near = maxf(near, p.get("near", 0.0))
		for side in ["near", "far"]:
			if not m.has(side): continue
			var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = m[side]; mm.instance_count = stands.size()
			for i in stands.size(): mm.set_instance_transform(i, stands[i])
			var o := MultiMeshInstance3D.new(); o.name = "%s_%s" % [name_, side]; o.multimesh = mm; o.transform = at
			if m.has("far"): _range(o, 0.0 if side == "near" else near + BUNCH / 2, near + BUNCH / 2 if side == "near" else gone, box)
			add_child(o, true)

func _process(dt: float) -> void:
	_time += dt
	for m in _moving:
		var how: Dictionary = m.move; var o: Node3D = m.node; var t: float = _time / how.every + how.get("from", 0.0); var turn: Vector3 = m.turn; var at: Transform3D = m.stand
		match how.kind:
			"swing":
				# It hangs from its origin.
				var lean: float = sin(t * TAU) * how.far
				o.basis = Basis.from_euler(turn + Vector3(lean, 0.0, lean * 0.4), EULER_ORDER_YXZ).scaled_local(m.size)
			"spin": o.basis = at.basis * Basis(Vector3.UP, fmod(t, 1.0) * TAU)
			"slide": o.position = at.origin + _v(how.get("along", [1, 0, 0])).normalized() * (0.5 - cos(t * TAU) / 2.0) * how.far
