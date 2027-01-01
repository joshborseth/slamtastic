extends Node3D
## The look of Foundry: brushes, props, sun, sky, air and film. There are no physics bodies in it; the rules have their own walls.
##
## LIGHT FOR THINGS THAT MOVE (soldiers, guns in the hand, grenades, whatever has no patch in the light map)
##   There is nothing to do and no shader to include. Use any material, StandardMaterial3D for one. The node PlaceLight is a LightmapGI that holds
##   the probes the browser game baked, every two metres, and Godot gives each mesh the light of the place where its middle is, sky and lamps and all.
##   The sun and its shadows come on top in real time and reach everybody.
##   It works for meshes whose `gi_mode` is GI_MODE_DYNAMIC. Godot's own default is GI_MODE_STATIC, so this scene sets it on every mesh that
##   enters the tree, unless the mesh has a patch in the light map (`light_patch`, see shaders/place_light.gdshaderinc) or is GI_MODE_DISABLED.
##   A mesh takes one light for the whole of it. Cut things that are longer than a few metres, or give each part its own mesh.
##   Do not light the map with lamps of your own: the lamps are in the baked light already. Short flashes (muzzles, blasts) are fine.
##
## The exposure never changes. Dark places are raised in the baked light instead (RAISE in tools/godot/look.ts), so a fight through a door is seen from both sides.

const PROPS := "res://maps/foundry/props/props.tscn"
const Probes := preload("res://maps/foundry/probes.gd")

## From 0, the fastest, to 3: size of the sun's shadows in pixels, how many steps they get finer in toward the eye, how soft their edge is, corners that are dark, glow.
const QUALITY := [
	{"shadow": 2048, "splits": DirectionalLight3D.SHADOW_ORTHOGONAL, "soft": RenderingServer.SHADOW_QUALITY_HARD, "corners": false, "glow": false},
	{"shadow": 2048, "splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "soft": RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW, "corners": false, "glow": true},
	{"shadow": 4096, "splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "soft": RenderingServer.SHADOW_QUALITY_SOFT_LOW, "corners": true, "glow": true},
	{"shadow": 4096, "splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "soft": RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, "corners": true, "glow": true},
]

@onready var _sun: DirectionalLight3D = $Sun
@onready var _air: Environment = $Air.environment

func _enter_tree() -> void:
	if not get_tree().node_added.is_connected(_adopt):
		get_tree().node_added.connect(_adopt)

func _exit_tree() -> void:
	get_tree().node_added.disconnect(_adopt)

func _ready() -> void:
	$PlaceLight.light_data = (load("res://maps/foundry/probes.res") as Probes).data()
	# The node Hall is one small mirror of the hall, drawn once (its size is in project.godot), so that steel in there does not show an open sky. The brushes are on layer 11 and know that by themselves.
	get_viewport().use_occlusion_culling = true
	$Brushes.set_instance_shader_parameter("light_patch", Vector4(0, 0, 1, 1))
	# TODO: a plain child of the scene once the props have landed.
	if not has_node("Props") and ResourceLoader.exists(PROPS):
		var props: Node = load(PROPS).instantiate()
		props.name = "Props"
		add_child(props)
	for n in get_tree().root.find_children("*", "GeometryInstance3D", true, false):
		_adopt(n)
	var settings := get_node_or_null("/root/Settings")
	if settings != null:
		if settings.has_signal("changed"):
			settings.connect("changed", _settings_changed)
		if settings.has_method("value"):
			set_quality(int(settings.call("value", "video/quality", 2)))
			return
	set_quality(2)

func _settings_changed(key: String = "") -> void:
	if key != "" and key != "video/quality":
		return
	var settings := get_node("/root/Settings")
	if settings.has_method("value"):
		set_quality(int(settings.call("value", "video/quality", 2)))

## 0 to 3, see QUALITY.
func set_quality(level: int) -> void:
	var q: Dictionary = QUALITY[clampi(level, 0, 3)]
	RenderingServer.directional_shadow_atlas_set_size(q.shadow, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(q.soft)
	_sun.directional_shadow_mode = q.splits
	_air.ssao_enabled = q.corners
	_air.glow_enabled = q.glow
	RenderingServer.environment_set_ssao_quality(RenderingServer.ENV_SSAO_QUALITY_MEDIUM if level > 2 else RenderingServer.ENV_SSAO_QUALITY_LOW, true, 0.5, 2, 30.0, 60.0)

## Gives a mesh the light of the place it is in.
func _adopt(n: Node) -> void:
	var g := n as GeometryInstance3D
	if g == null or g.gi_mode != GeometryInstance3D.GI_MODE_STATIC:
		return
	var patch: Variant = g.get_instance_shader_parameter("light_patch")
	if patch is Vector4 and (patch as Vector4).z > 0.0:
		return
	g.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
