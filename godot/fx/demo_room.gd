class_name FxRoom
extends RefCounted
## A yard with a wall of every surface, for looking at effects and for testing them: a floor, a long wall of panels at z = -8, a wall at x = -9, and a thin board to shoot through.

## What the panels are of, from left to right, each three metres wide from x = -9 on.
const PANELS: Array[String] = ["concrete", "redbrick", "painted", "container", "planks", "glass"]
const COLOURS := {"concrete": Color(0.5, 0.49, 0.47), "redbrick": Color(0.42, 0.2, 0.15), "painted": Color(0.62, 0.6, 0.55), "container": Color(0.16, 0.27, 0.4), "planks": Color(0.45, 0.33, 0.2), "glass": Color(0.3, 0.4, 0.42)}
## The board stands here: x from 3 to 5, and as thick as a plank.
const BOARD := Vector3(4.0, 0.0, -3.0)

static func map() -> SlamMapData:
	var solids: Array = [[-12.0, -0.5, -12.0, 12.0, 0.0, 12.0, 0, 0, 0.0, 0, 0xFFFFFF]]
	for i in PANELS.size():
		solids.append([-9.0 + 3.0 * i, 0.0, -8.5, -6.0 + 3.0 * i, 4.0, -8.0, 0, 0, 0.0, i, 0xFFFFFF])
	solids.append([-9.5, 0.0, -8.0, -9.0, 4.0, 12.0, 0, 0, 0.0, 0, 0xFFFFFF])
	solids.append([3.0, 0.0, -3.05, 5.0, 2.2, -3.0, 0, 0, 0.0, 4, 0xFFFFFF])
	var spots: Array = [
		{"kind": 2, "team": 0, "at": [-1.0, 0.0, -2.0], "yaw": 0.0, "size": [3.0, 2.5, 2.2]}, {"kind": 2, "team": 0, "at": [6.0, 0.0, 1.0], "yaw": 0.0, "size": [2.5, 2.5, 2.5]},
		{"kind": 3, "team": 0, "at": [-1.0, 0.0, -2.0], "yaw": 0.0, "size": [2.6, 2.5, 1.9]}, {"kind": 3, "team": 1, "at": [6.0, 0.0, 1.0], "yaw": 0.0, "size": [2.6, 2.5, 1.9]},
		{"kind": 9, "team": 0, "at": [-1.0, 0.0, -2.0], "yaw": 0.0, "size": [2.6, 2.5, 2.4]}, {"kind": 9, "team": 1, "at": [6.0, 0.0, 1.0], "yaw": 0.0, "size": [2.6, 2.5, 2.4]}]
	return SlamMapData.new()._fill({"id": "yard", "name": "Yard", "bounds": [-12.0, -12.0, 12.0, 12.0], "water": null, "ground": null, "zones": ["A", "B"], "sites": ["A", "B"], "points": ["A", "B"], "mats": PANELS, "spots": spots, "calls": [], "solids": solids})

## What is to be seen of it, with the sun and the air of Foundry.
static func look() -> Node3D:
	var root := Node3D.new()
	root.name = "Yard"
	_box(root, Vector3(-12, -0.5, -12), Vector3(12, 0, 12), COLOURS.concrete)
	for i in PANELS.size():
		_box(root, Vector3(-9 + 3 * i, 0, -8.5), Vector3(-6 + 3 * i, 4, -8), COLOURS[PANELS[i]])
	_box(root, Vector3(-9.5, 0, -8), Vector3(-9, 4, 12), COLOURS.concrete)
	_box(root, Vector3(3, 0, -3.05), Vector3(5, 2.2, -3), COLOURS.planks)
	var sun := DirectionalLight3D.new()
	sun.light_color = Color(1, 0.9354, 0.8389)
	sun.light_energy = 2.0372
	sun.shadow_enabled = true
	sun.basis = Basis.looking_at(Vector3(-0.58, -0.67, -0.47))
	root.add_child(sun)
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.55, 0.68, 0.85)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.75, 0.82, 0.92)
	e.ambient_light_energy = 0.7
	e.tonemap_mode = Environment.TONE_MAPPER_REINHARDT
	e.tonemap_exposure = 0.9
	e.tonemap_white = 16.0
	e.glow_enabled = true
	e.glow_intensity = 0.12
	e.glow_hdr_threshold = 2.0
	e.glow_hdr_scale = 1.0
	e.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	var air := WorldEnvironment.new()
	air.environment = e
	root.add_child(air)
	return root

static func _box(under: Node3D, a: Vector3, b: Vector3, c: Color) -> void:
	var m := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = b - a
	m.mesh = box
	m.position = (a + b) / 2.0
	var look_ := StandardMaterial3D.new()
	look_.albedo_color = c
	look_.roughness = 0.85
	m.material_override = look_
	under.add_child(m)

## Somebody, drawn as a plain shape, where the soldiers are not there to stand for them.
static func man(under: Node3D, p: SlamPlayer, c: Color) -> void:
	var m := MeshInstance3D.new()
	var s := CapsuleMesh.new()
	s.radius = 0.26
	s.height = p.height
	m.mesh = s
	m.position = Vector3(p.x, p.y + p.height / 2.0, p.z)
	var look_ := StandardMaterial3D.new()
	look_.albedo_color = c
	m.material_override = look_
	under.add_child(m)
	# The gun, so one sees where the flash belongs.
	var g := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = Vector3(0.05, 0.08, 0.6)
	g.mesh = b
	var turn := Basis(Vector3.UP, p.yaw) * Basis(Vector3.RIGHT, p.pitch)
	g.transform = Transform3D(turn, p.eye() + turn * Vector3(0.12, -0.16, -0.4))
	g.material_override = look_
	under.add_child(g)
