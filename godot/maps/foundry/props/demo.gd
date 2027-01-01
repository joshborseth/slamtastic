extends Node3D
## Foundry with its props, from places where there is much of them to see:
##   godot/tools/shot.sh res://maps/foundry/props/demo.tscn /abs/out.png 1 1280 720 all            (out_<place>.png each, and what it took to draw them)
##   godot/tools/shot.sh res://maps/foundry/props/demo.tscn /abs/out.png 1 1280 720 hall,dock
## QUICK=1 GALLIVM_PERF=nopt before it leaves out the smooth edges, for which the processor needs minutes to get ready.

## Where the camera stands, what it looks at, and its field of view from top to bottom.
const PLACES := {
	"card": [Vector3(31, 12, 18), Vector3(0, 5, -2), 46.0],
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
## Those of the map's own pictures as well. There the width is given.
const Look := preload("res://maps/foundry/look.gd")
@onready var eye: Camera3D = $Eye
var _done := true

func _ready() -> void:
	if OS.get_environment("QUICK") != "":
		var v := get_viewport(); v.msaa_3d = Viewport.MSAA_DISABLED; v.anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED
		$Foundry.set_quality(0)
	var a := OS.get_cmdline_user_args(); var want := a[5] if a.size() > 5 else "card"
	var list: Array = PLACES.keys() if want == "all" else Array(want.split(","))
	look(list[0]); eye.make_current()
	if list.size() > 1:
		_done = false
		_all(list, a[1].get_basename())

func look(name_: String) -> void:
	var p: Array = PLACES.get(name_, Look.PLACES.get(name_, PLACES.card))
	eye.look_at_from_position(p[0], p[1]); eye.fov = p[2] if PLACES.has(name_) else rad_to_deg(2.0 * atan(tan(deg_to_rad(p[2]) / 2.0) * 9.0 / 16.0))

func _all(list: Array, to: String) -> void:
	for n: String in list:
		look(n)
		for i in 2: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var v := get_viewport().get_viewport_rid(); var said := []
		for kind: RenderingServer.ViewportRenderInfoType in [RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW]:
			said.append("%d draws, %d triangles" % [RenderingServer.viewport_get_render_info(v, kind, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), RenderingServer.viewport_get_render_info(v, kind, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
		print("%-10s seen: %s; shadows: %s" % [n, said[0], said[1]])
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [to, n])
	_done = true

func shot_ready() -> bool: return _done
