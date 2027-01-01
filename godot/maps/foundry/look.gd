extends Node3D
## Looks at Foundry from a few places, for pictures without a person at the screen:
##   PLACE=furnace godot/tools/shot.sh res://maps/foundry/look.tscn /path/out.png 8
##   PLACES=all INTO=/path godot/tools/shot.sh res://maps/foundry/look.tscn /path/last.png 1      (all of them in one go, `a,b,c` for some)
## BALLS=1 puts grey, steel and painted things with ordinary materials about, to see whether the place lights them. QUALITY=0 to 3. WITHOUT=Props hides a part.

## Eye, what it looks at, and how wide, in degrees across, as in the browser game.
const PLACES := {
	"poster": [Vector3(31, 12, 18), Vector3(0, 5, -2), 74.0],
	"west_spawn": [Vector3(-31, 1.65, -6), Vector3(-18, 1.8, -4), 90.0],
	"east_spawn": [Vector3(31, 1.65, -6), Vector3(18, 1.8, -4), 90.0],
	"hill_dock": [Vector3(7.5, 2.95, 16.2), Vector3(-1, 1.9, 17.6), 90.0],
	"hill_alley": [Vector3(8, 1.65, -9.6), Vector3(-0.6, 1.4, -15), 90.0],
	"hill_west": [Vector3(-20.5, 1.65, 7.5), Vector3(-11, 1.5, 11.4), 90.0],
	"hill_east": [Vector3(19.5, 1.65, -7.5), Vector3(11, 1.5, -11.3), 90.0],
	"furnace": [Vector3(-11.5, 1.69, 6.8), Vector3(1, 1.7, 2.5), 90.0],
	"site_a": [Vector3(11.8, 1.69, -2.4), Vector3(4, 1.4, 4.4), 90.0],
	"site_b": [Vector3(-6.5, 1.65, 11.5), Vector3(1.2, 2.3, 17.8), 90.0],
	"bricks": [Vector3(3.2, 2.3, 10.0), Vector3(3.0, 2.2, 8.5), 70.0],
	"gallery": [Vector3(-9.5, 5.1, -6.6), Vector3(3, 2.2, 4), 90.0],
}

var _done := false

func _ready() -> void:
	$Camera.make_current()
	if OS.get_environment("QUALITY") != "":
		$Foundry.set_quality(int(OS.get_environment("QUALITY")))
		Settings._quality(int(OS.get_environment("QUALITY")))
	for part in OS.get_environment("WITHOUT").split(",", false):
		if $Foundry.has_node(part):
			$Foundry.get_node(part).hide()
	if OS.get_environment("BALLS") != "":
		_balls()
	var all := OS.get_environment("PLACES")
	if all == "":
		var one := OS.get_environment("PLACE")
		go(one if PLACES.has(one) else "poster")
		_done = true
		return
	for name: String in PLACES:
		if all == "all" or name in all.split(","):
			go(name)
			for i in 4:
				await get_tree().process_frame
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(OS.get_environment("INTO").path_join(name + ".png"))
			var vp := get_viewport().get_viewport_rid()
			var said := PackedStringArray()
			for kind: Array in [["seen", RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE], ["shadows", RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW]]:
				said.append("%s %d draws %d triangles" % [kind[0], RenderingServer.viewport_get_render_info(vp, kind[1], RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), RenderingServer.viewport_get_render_info(vp, kind[1], RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
			print("place: ", name, ": ", ", ".join(said))
	_done = true

func shot_ready() -> bool:
	return _done

func go(name: String) -> void:
	var p: Array = PLACES[name]
	$Camera.look_at_from_position(p[0], p[1])
	$Camera.fov = rad_to_deg(2.0 * atan(tan(deg_to_rad(p[2]) / 2.0) * 9.0 / 16.0))

func _balls() -> void:
	for at: Vector3 in [Vector3(-26, 1, -5.4), Vector3(26, 1, -5.4), Vector3(3, 2.2, 17), Vector3(4, 1, -15.4), Vector3(-15, 1, 9), Vector3(15, 1, -9), Vector3(-6, 1, 6), Vector3(7, 1, 1.5), Vector3(-3, 1, 13), Vector3(-5, 4.4, -6)]:
		for k in 3:
			var m := MeshInstance3D.new()
			m.mesh = SphereMesh.new() if k < 2 else CapsuleMesh.new()
			if k < 2:
				(m.mesh as SphereMesh).radius = 0.3
				(m.mesh as SphereMesh).height = 0.6
			else:
				(m.mesh as CapsuleMesh).radius = 0.25
				(m.mesh as CapsuleMesh).height = 1.8
			var s := StandardMaterial3D.new()
			s.albedo_color = [Color(0.5, 0.5, 0.5), Color(0.8, 0.8, 0.8), Color("4c5a45")][k]
			s.metallic = 1.0 if k == 1 else 0.0
			s.roughness = [0.8, 0.25, 0.7][k]
			m.material_override = s
			m.position = at + Vector3(0, 0, 0.8 * k - 0.8)
			add_child(m)
