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
## The exposure never changes. Dark places are raised in the baked light (RAISE in tools/godot/look.ts) and, whatever stands in them, in the film (EVEN, there too): soldiers and props as well
## as walls. So a fight through a door is seen from both sides, and nobody hides before dark iron.

const Probes := preload("res://maps/foundry/probes.gd")

## What changes here with the quality, from 0 to 3. See `set_quality` for all of it.
const QUALITY := [
	{"splits": DirectionalLight3D.SHADOW_ORTHOGONAL, "corners": false, "glow": false, "mirrors": MOVES},
	{"splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "corners": false, "glow": true, "mirrors": MOVES},
	{"splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "corners": true, "glow": true, "mirrors": ALL},
	{"splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "corners": true, "glow": true, "mirrors": ALL},
]

## The layer on which everything is that has no patch in the light map: people, guns, what flies. And what the mirror of the hall shows itself in: those alone, or all but the brushes.
const MOVES: int = 1 << 11
const ALL: int = 0xFFBFF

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
	for n in get_tree().root.find_children("*", "GeometryInstance3D", true, false):
		_adopt(n)
	var settings := get_node_or_null("/root/Settings")
	if settings != null:
		if settings.has_signal("changed"):
			settings.connect("changed", _settings_changed)
		if settings.has_method("value"):
			set_quality(int(settings.call("value", "video/quality", 1)))
			return
	set_quality(1)

func _settings_changed(key: String = "") -> void:
	if key != "" and key != "video/quality":
		return
	var settings := get_node("/root/Settings")
	if settings.has_method("value"):
		set_quality(int(settings.call("value", "video/quality", 1)))

## The quality of the picture, 0 to 3. Three places do it: this one, `_quality` in app/settings.gd for what is the same in every scene, and `LEVELS` in props/props.gd.
##
##                                0 Low        1 Medium     2 High       3 Ultra
##   edges                        FXAA         MSAA 2x      MSAA 4x      MSAA 4x
##   the sun's shadow picture     2048         2048         4096         8192
##   drawn in so many steps       1            2            2            4          more steps: sharper near the eye, and everything in them is drawn once more
##   its edge                     hard         soft, low    soft         soft, high
##   corners get darker (SSAO)    no           no           yes          yes        the dearest of them: every shape is drawn once more for it, with the way it faces
##   glow around what is bright   no           yes          yes          yes
##   the mirror of the hall       people, guns people, guns all steel    all steel  in what it is seen. What stands still has the light of its place from the light map, which already
##                                                                                 says what a mirror would show there. People look the same on all of them
##   looks into the lit air       5            6            9            9          of the hall (Props/Glow): coarser, never darker. It may not go: people stand out against dark iron by it
##   textures seen at a slant     2x           4x           8x           16x
##   fine shapes of props up to   half as far  0.7          1            1.5        then the simple shape stands there, in the same place and as large
##   props get coarser, in pixels 4            2            1            0.5        how far an edge may be from where it belongs
##   shadows of weeds             no           no           yes          yes
##
## What no level changes, because it decides who sees whom: how far away things are drawn and which things stand about; how far the sun's shadows reach, and that walls,
## props and people throw them; the shapes of soldiers; smoke, dust, blood and flashes, and how much there is of them; fog, film and the light of every place.
## So the lowest level is a cheaper picture of the same fight and never a better view. Whoever adds something here asks that first.
func set_quality(level: int) -> void:
	level = clampi(level, 0, 3)
	var q: Dictionary = QUALITY[level]
	_sun.directional_shadow_mode = q.splits
	_air.ssao_enabled = q.corners
	_air.glow_enabled = q.glow
	$Hall.reflection_mask = q.mirrors
	($Props as MapProps).set_level(level)

## Gives a mesh the light of the place it is in.
func _adopt(n: Node) -> void:
	var g := n as GeometryInstance3D
	if g == null:
		return
	var patch: Variant = g.get_instance_shader_parameter("light_patch")
	# What stands still has its light from the map: in the light map, or written down for it alone (props.gd).
	if patch is Vector4 and (patch as Vector4).z > 0.0 or g.get_instance_shader_parameter("own_red") != null:
		g.layers &= ~MOVES
		return
	# Also what has been imported without light of its own, as soldiers are.
	g.layers |= MOVES
	if g.gi_mode == GeometryInstance3D.GI_MODE_STATIC:
		g.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
