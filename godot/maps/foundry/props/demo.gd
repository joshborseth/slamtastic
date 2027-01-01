extends Node3D
## The props of Foundry to look at, from named places. Pictures of all of them in one go, without the graphics card:
##   godot/tools/shot.sh res://maps/foundry/props/demo.tscn /abs/out.png 3 1280 720 all            (out_<place>.png each, and the numbers of what was drawn)
##   godot/tools/shot.sh res://maps/foundry/props/demo.tscn /abs/out.png 3 1280 720 yard,furnace
## When map-look's foundry.tscn is there it is shown with everything in it. Until then there are only a sun, a sky, and a ground.

## Where the camera stands, what it looks at, and its field of view from top to bottom.
const PLACES := {
	"card": [Vector3(31, 12, 18), Vector3(0, 5, -2), 74.0],
	"above": [Vector3(-30, 15, 20), Vector3(-3, 3, 0), 55.0],
	"west_yard": [Vector3(-30, 1.7, 8), Vector3(-14, 2.5, -2), 60.0],
	"west_gate": [Vector3(-19, 1.7, 2), Vector3(-32, 3.5, -1), 65.0],
	"furnace": [Vector3(-9, 1.7, 7), Vector3(1, 2.2, 0), 65.0],
	"hall_roof": [Vector3(11, 1.7, -2), Vector3(-6, 7, 2), 70.0],
	"alley": [Vector3(-20, 1.7, -17), Vector3(4, 1.5, -17), 60.0],
	"dock": [Vector3(-10, 3.0, 15), Vector3(4, 2.0, 18), 65.0],
	"boxes": [Vector3(-28, 1.7, -4), Vector3(-21, 1.8, -12), 60.0],
	"east_yard": [Vector3(29, 1.7, -7), Vector3(16, 2.5, 3), 60.0],
	"pipes": [Vector3(20, 1.7, -3), Vector3(8, 2, -12), 65.0],
	"sky": [Vector3(0, 9.5, 19), Vector3(0, 22, -40), 65.0],
}
## The way from the sun, as map.sun says.
const SUN := Vector3(0.52, 0.6, 0.42)
@onready var eye: Camera3D = $Eye
var _done := true

func _ready() -> void:
	($Sun as Node3D).look_at_from_position(SUN, Vector3.ZERO)
	if OS.get_environment("QUICK") != "":
		# The processor takes minutes to get ready for fine edges and slanted pictures. To see whether things stand right nobody needs them.
		var v := get_viewport(); v.msaa_3d = Viewport.MSAA_DISABLED; v.anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED
	var a := OS.get_cmdline_user_args(); var want := a[5] if a.size() > 5 else "above"
	if ResourceLoader.exists("res://maps/foundry/foundry.tscn"):
		add_child((load("res://maps/foundry/foundry.tscn") as PackedScene).instantiate())
		for n in ["Sun", "Sky", "Props"]: get_node(n).queue_free()
	else: _brushes()
	var list: Array = PLACES.keys() if want == "all" else Array(want.split(","))
	look(list[0])
	if list.size() > 1:
		_done = false
		_all(list, a[1].get_basename())

func look(name_: String) -> void:
	var p: Array = PLACES[name_]
	eye.look_at_from_position(p[0], p[1]); eye.fov = p[2]

func _all(list: Array, to: String) -> void:
	for n: String in list:
		look(n)
		for i in 3: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var v := get_viewport().get_viewport_rid(); var said := []
		for kind in [RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW]:
			said.append("%d things, %d draws, %d triangles" % [0, 1, 2].map(func(i): return RenderingServer.viewport_get_render_info(v, kind, [RenderingServer.VIEWPORT_RENDER_INFO_OBJECTS_IN_FRAME, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME][i])))
		print("%-10s seen: %s; shadows: %s" % [n, said[0], said[1]])
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [to, n])
	_done = true

func shot_ready() -> bool: return _done

## The bare brushes, from a file outside the repository, for whoever works on props before the map is there.
func _brushes() -> void:
	var path := OS.get_environment("HOME") + "/.cache/slamtastic-godot/map-props/foundry.glb"
	if not FileAccess.file_exists(path): return
	var doc := GLTFDocument.new(); var state := GLTFState.new()
	if doc.append_from_file(path, state) != OK: return
	var o := doc.generate_scene(state); add_child(o)
	for m: MeshInstance3D in o.find_children("*", "MeshInstance3D", true, false):
		var grey := StandardMaterial3D.new(); grey.albedo_color = Color(0.5, 0.48, 0.46); grey.vertex_color_use_as_albedo = true; m.material_override = grey
