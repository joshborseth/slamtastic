class_name HandsLegs
extends Node3D
## Our own legs in a slide, at the lower edge of the picture. client/gfx/hands/shins.ts. They are the soldier's, so trousers, pads and boots are the ones others see on us.

## A leg as the eye sees it: hip, ankle, where the knee points, and where the toes do. The left one is stretched out ahead, from the lower left up to its boot,
## the other one drawn up beside us. We lean back, so the hip is before the eye.
const LEGS := {
	"L": [Vector3(-0.25, -0.42, -0.3), Vector3(-0.52, -0.42, -1.05), Vector3(-0.5, 1, 0), Vector3(-0.1, 0.9, -0.4)],
	"R": [Vector3(0.12, -0.62, 0.02), Vector3(0.3, -0.6, -0.42), Vector3(0.55, 1, -0.5), Vector3(0.3, 0.05, -1)],
}
const AHEAD := Vector3(0, 0, -1)

## The legs of an outfit, cut out of its body once.
static var _cut: Dictionary[String, ArrayMesh] = {}

var _outfit: String = ""
var _body: Node3D
var _bones: Skeleton3D
var _mesh: MeshInstance3D

func _init() -> void:
	visible = false

## Cuts the legs of every outfit behind the loading screen, or the first look through somebody's eyes would stumble over it.
static func prepare() -> void:
	for outfit in Soldier.OUTFITS:
		if not _cut.has(outfit):
			var l := HandsLegs.new()
			l.wear(outfit, Color.WHITE)
			l.free()

## Puts on the trousers of an outfit.
func wear(outfit: String, side: Color) -> void:
	if outfit != _outfit:
		_outfit = outfit
		if _body != null:
			_body.free()
		Soldier._load()
		_body = (Soldier._made[outfit] as PackedScene).instantiate()
		_bones = _body.get_node("Skeleton3D")
		for i in [0, 2]:
			_bones.get_node("lod%d" % i).free()
		_mesh = _bones.get_node("lod1")
		if not _cut.has(outfit):
			_cut[outfit] = _only_legs(_mesh.mesh, _mesh.skin, _bones)
		_mesh.mesh = _cut[outfit]
		_mesh.material_override = Soldier.paint(outfit)
		_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_mesh.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		_mesh.custom_aabb = AABB(Vector3(-2, -2, -2), Vector3(4, 4, 4))
		_mesh.set_instance_shader_parameter("live", 1.0)
		add_child(_body)
	_mesh.set_instance_shader_parameter("side", side)

static func _only_legs(from: Mesh, skin: Skin, bones: Skeleton3D) -> ArrayMesh:
	var a := from.surface_get_arrays(0)
	var leg: PackedByteArray = []
	leg.resize(skin.get_bind_count())
	for i in skin.get_bind_count():
		var n := String(skin.get_bind_name(i))
		if n == "":
			n = bones.get_bone_name(skin.get_bind_bone(i))
		leg[i] = 1 if n.trim_suffix("R").trim_suffix("L") in ["leg", "shin", "foot", "toe"] else 0
	var bone: PackedInt32Array = a[Mesh.ARRAY_BONES]
	var much: PackedFloat32Array = a[Mesh.ARRAY_WEIGHTS]
	var index: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var many := (a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	@warning_ignore("integer_division")
	var per := bone.size() / many
	var own: PackedByteArray = []
	own.resize(many)
	for i in many:
		var sum := 0.0
		for j in per:
			sum += much[i * per + j] * leg[bone[i * per + j]]
		own[i] = 1 if sum > 0.59 else 0
		# The hips stay where they are, and would hold on to the top of the thigh.
		if own[i] == 1:
			for j in per:
				much[i * per + j] = much[i * per + j] * leg[bone[i * per + j]] / sum
	var list: PackedInt32Array = []
	for i in range(0, index.size(), 3):
		if own[index[i]] + own[index[i + 1]] + own[index[i + 2]] == 3:
			list.append_array([index[i], index[i + 1], index[i + 2]])
	a[Mesh.ARRAY_INDEX] = list
	a[Mesh.ARRAY_WEIGHTS] = much
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if per == 8 else 0)
	return out

## `k` is how much they are there, `shiver` how hard the ground shakes them, `t` counts seconds, `wide` how much wider than the camera's their lens draws them.
func pose(k: float, t: float, shiver: float, wide: float) -> void:
	visible = k > 0.02 and _mesh != null
	if not visible:
		return
	scale = Vector3(wide, wide, 1.0)
	for s: String in ["L", "R"]:
		var l: Array = LEGS[s]
		var b: Array[int] = []
		var at: Array[Vector3] = []
		for n: String in ["leg", "shin", "foot", "toe"]:
			b.append(_bones.find_bone(n + s))
			at.append(_bones.get_bone_global_rest(b[-1]).origin)
		var thigh := at[0].distance_to(at[1])
		var shin := at[1].distance_to(at[2])
		var hip: Vector3 = l[0] - Vector3(0, (1.0 - k) * 0.12, 0)
		var ankle: Vector3 = l[1] + Vector3(0, sin(t * (83.0 if s == "L" else 67.0)) * 0.0035 * shiver * k - (1.0 - k) * 0.3, (1.0 - k) * 0.24)
		# The knee lies on the circle that both bones reach.
		var way := (ankle - hip).normalized()
		var far := minf(hip.distance_to(ankle), thigh + shin - 0.004)
		ankle = hip + way * far
		var along := (thigh * thigh - shin * shin + far * far) / (2.0 * far)
		var pole: Vector3 = l[2]
		pole = (pole - way * pole.dot(way)).normalized()
		var knee := hip + way * along + pole * sqrt(maxf(0.0, thigh * thigh - along * along))
		var tip := ankle + (l[3] as Vector3).normalized() * at[2].distance_to(at[3])
		var moves := [_lay(at[0], at[1], AHEAD, hip, knee, pole), _lay(at[1], at[2], AHEAD, knee, ankle, pole), _lay(at[2], at[3], Vector3.UP, ankle, tip, knee - ankle)]
		moves.append(moves[2])
		for i in 4:
			_bones.set_bone_global_pose(b[i], moves[i] * _bones.get_bone_global_rest(b[i]))

## Where something that lies between `from` and `to` in the rest, its front along `front`, goes if it comes to lie between `a` and `b`.
static func _lay(from: Vector3, to: Vector3, front: Vector3, a: Vector3, b: Vector3, ahead: Vector3) -> Transform3D:
	var turn := _basis(a, b, ahead) * _basis(from, to, front).transposed()
	return Transform3D(turn, a - turn * from)

static func _basis(p: Vector3, q: Vector3, f: Vector3) -> Basis:
	var y := (q - p).normalized()
	var x := y.cross(f).normalized()
	return Basis(x, y, x.cross(y))
