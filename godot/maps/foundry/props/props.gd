@tool
class_name MapProps
extends Node3D
## Everything that stands, hangs and is painted in Foundry and is not a brush. `place.json` says what stands where; tools/godot/props.py wrote it from the
## browser game's map. The nodes are made when the scene is, so nothing has to be kept in step by hand. No physics: the rules have a solid for every prop.
##
## Each prop is a node of its own, also the three hundred weeds: then each takes the light of its own place and turns simple at its own distance,
## and Godot draws those of one shape and one material together all the same.

## What stands where, and what is known about each kind.
@export var place: JSON
## One scene for each kind, named as `place` names them, each with a `near` and perhaps a `far` shape.
@export var shapes: Array[PackedScene]
## Decals, signs, cloths, sparks, steam and smoke (tools/godot/props_flat.ts).
@export var flat: PackedScene
@export var lamp: Material
@export var halo: Material
## The box of light for the air (tools/godot/glow.ts), and the sheet that shows it.
@export var glow: Texture3D
@export var air: Shader

## What tools/godot/glow.ts said of its box, and `air.lamps` of the browser's map.
const GLOW := {"corner": Vector3(-34, 0.35, -21), "apart": Vector3(2, 1.6, 2), "many": Vector3(35, 8, 22), "brightest": 3.586, "power": 0.8}

## Coming back takes a step more than going, or whoever walks up and down one line would see a prop change all the time.
const SLACK := 0.06
## What is as small as this, in metres, throws no shadow from so many metres on. Nobody sees it, and each shadow is drawn up to three times.
const SMALL := 0.9

## What moves on its own: the node, where it stands and how it moves.
var _moving: Array[Dictionary] = []
var _time := 0.0

func _ready() -> void:
	if place == null or get_child_count() > 0: return
	var by := {}
	for s in shapes: by[s.resource_path.get_file().get_basename()] = _meshes(s)
	for p: Dictionary in place.data.props: _stand(p, by[p.name])
	_lamps(place.data.lamps)
	_flat()
	_glow()
	set_process(not _moving.is_empty())

## The near and the far shape of a kind, and the box around both.
static func _meshes(s: PackedScene) -> Dictionary:
	var root := s.instantiate(); var out := {}
	for c in root.get_children():
		if c is MeshInstance3D: out["far" if c.name.begins_with("far") else "near"] = (c as MeshInstance3D).mesh
	root.free()
	var box: AABB = out.near.get_aabb()
	if out.has("far"): box = box.merge(out.far.get_aabb())
	out.box = box
	return out

static func _v(a: Array) -> Vector3: return Vector3(a[0], a[1], a[2])

func _stand(p: Dictionary, m: Dictionary) -> void:
	var gone: float = place.data.kinds[p.name].gone
	var at := Transform3D(Basis.from_euler(_v(p.turn), EULER_ORDER_YXZ).scaled_local(_v(p.size)), _v(p.at))
	for side in ["near", "far"]:
		if not m.has(side): continue
		var o := MeshInstance3D.new()
		o.name = "%s_%s" % [p.name, side]; o.mesh = m[side]; o.transform = at
		if p.has("tint"): o.set_instance_shader_parameter("tint", Color(p.tint as String))
		if p.has("patch"): o.gi_mode = GeometryInstance3D.GI_MODE_DISABLED; o.set_instance_shader_parameter("light_patch", Vector4(p.patch[0], p.patch[1], p.patch[2], p.patch[3]))
		elif p.has("light"):
			o.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
			for i in 3: o.set_instance_shader_parameter(["own_red", "own_green", "own_blue"][i], Vector4(p.light[i * 4], p.light[i * 4 + 1], p.light[i * 4 + 2], p.light[i * 4 + 3]))
			o.set_instance_shader_parameter("own_sky", p.light[12])
		else: o.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		if m.has("far"):
			# Both are measured to the middle of one and the same box, or there would be a step where both show or neither.
			var near: float = p.near
			o.custom_aabb = m.box
			if side == "near": o.visibility_range_end = near; o.visibility_range_end_margin = near * SLACK / 2
			else:
				o.visibility_range_begin = near; o.visibility_range_begin_margin = near * SLACK / 2
				if gone > 0.0: o.visibility_range_end = gone; o.visibility_range_end_margin = gone * SLACK / 2
				if (at.basis * (m.box as AABB).size).length() < SMALL: o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(o, true)
		if p.has("move"): o.set_instance_shader_parameter("moves", true); _moving.append({"node": o, "stand": at, "move": p.move, "turn": _v(p.turn), "size": _v(p.size)})

## The hanging lamps, and the glow around every lamp. Their light on walls and floors is in the baked light already: these are only to be seen.
func _lamps(list: Array) -> void:
	var shade := _shade(); var ball := SphereMesh.new(); ball.radius = 0.075; ball.height = 0.15; ball.radial_segments = 12; ball.rings = 6
	var card := QuadMesh.new(); card.size = Vector2(2, 2)
	for l: Dictionary in list:
		var at := _v(l.at) + Vector3(0, l.cord, 0)
		if l.cord > 0.0:
			for mesh: Mesh in [shade, ball]:
				var o := _shown(mesh, lamp, at, "Lamp"); o.extra_cull_margin = 3.0; o.set_instance_shader_parameter("cord", l.cord)
				if mesh == ball: o.set_instance_shader_parameter("shine", _v(l.color) * 1.6)
		var g := _shown(card, halo, _v(l.at), "Halo"); g.extra_cull_margin = 4.0; g.set_instance_shader_parameter("size", l.halo); g.set_instance_shader_parameter("shine", _v(l.shine))

func _shown(mesh: Mesh, mat: Material, at: Vector3, name_: String) -> MeshInstance3D:
	var o := MeshInstance3D.new(); o.name = name_; o.mesh = mesh; o.material_override = mat; o.position = at
	o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; o.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
	add_child(o, true); return o

## A tin shade and its cord, which the shader makes as long as it has to be.
static func _shade() -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for line: Array in [[20, [0.045, 0.2], [0.05, 0.13], [0.13, 0.1], [0.25, 0.03], [0.3, -0.05], [0.285, -0.05], [0.235, 0.015], [0.12, 0.075], [0.03, 0.08]], [5, [0.008, 1.2], [0.008, 0.2]]]:
		var n: int = line[0]
		for i in range(1, line.size() - 1):
			for k in n:
				var q := []
				for c: Array in [[i, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]]: q.append(Vector3(sin(TAU * c[1] / n) * line[c[0]][0], line[c[0]][1], cos(TAU * c[1] / n) * line[c[0]][0]))
				for v: int in [0, 2, 1, 0, 3, 2]: st.add_vertex(q[v])
	st.generate_normals(); return st.commit()

func _flat() -> void:
	var root := flat.instantiate()
	for o: MeshInstance3D in root.get_children():
		root.remove_child(o); o.owner = null
		if o.name.ends_with("_baked"): o.set_instance_shader_parameter("light_patch", Vector4(0, 0, 1, 1)); o.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		else: o.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		var hangs := o.name.begins_with("cloth")
		if not hangs: o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# What the shader moves about reaches out of its box.
		if hangs: o.extra_cull_margin = 0.6
		elif o.name.begins_with("sparks") or o.name.begins_with("steam"): o.extra_cull_margin = 12.0
		elif o.name.begins_with("smoke"): o.extra_cull_margin = 120.0
		add_child(o)
	root.free()

## One sheet over the picture, before everything else one can see through.
func _glow() -> void:
	var sheet := QuadMesh.new(); sheet.size = Vector2(2, 2)
	var m := ShaderMaterial.new(); m.shader = air; m.render_priority = Material.RENDER_PRIORITY_MIN; m.set_shader_parameter("box", glow)
	for k: String in GLOW: m.set_shader_parameter(k, GLOW[k])
	var o := _shown(sheet, m, Vector3.ZERO, "Glow"); o.extra_cull_margin = 16384.0; o.ignore_occlusion_culling = true; o.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	# Mirrors know nothing of depth: they draw all layers but this.
	o.layers = 1 << 19

func _process(dt: float) -> void:
	_time += dt
	for m in _moving:
		var how: Dictionary = m.move; var o: Node3D = m.node; var t: float = _time / how.every + how.get("from", 0.0); var at: Transform3D = m.stand
		match how.kind:
			"swing":
				# It hangs from its origin.
				var lean: float = sin(t * TAU) * how.far
				o.basis = Basis.from_euler((m.turn as Vector3) + Vector3(lean, 0.0, lean * 0.4), EULER_ORDER_YXZ).scaled_local(m.size)
			"spin": o.basis = at.basis * Basis(Vector3.UP, fmod(t, 1.0) * TAU)
			"slide": o.position = at.origin + _v(how.get("along", [1, 0, 0])).normalized() * (0.5 - cos(t * TAU) / 2.0) * how.far
