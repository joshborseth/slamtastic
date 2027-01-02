extends Node3D
## Looks out of Foundry from wherever somebody can stand (the list of `ground.tscn -- --what climb --out <file>`, as SPOTS), with a background no wall has, and says where one sees it below the horizon:
## there is nothing there, neither wall nor ground. On the processor: SPOTS=/path/spots.txt MANY=60 INTO=/path godot/tools/shot.sh res://tests/whole/holes.tscn /path/last.png 1 320 180

const NOTHING := Color(1, 0, 1)

var _done := false

func shot_ready() -> bool:
	return _done

func _ready() -> void:
	var place: Node3D = (load("res://maps/foundry/foundry.tscn") as PackedScene).instantiate()
	add_child(place)
	var air := Environment.new()
	air.background_mode = Environment.BG_COLOR
	air.background_color = NOTHING
	air.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	air.ambient_light_color = Color.WHITE
	air.ambient_light_energy = 0.3
	(place.get_node("Air") as WorldEnvironment).environment = air
	var eye := Camera3D.new()
	add_child(eye)
	eye.fov = 75.0
	# As near as the game's own camera sees.
	eye.near = 0.05
	eye.make_current()
	var spots: Array[Vector4] = []
	for l in FileAccess.get_file_as_string(OS.get_environment("SPOTS")).split("\n", false):
		var n := l.split_floats(" ")
		spots.append(Vector4(n[0], n[1], n[2], n[3]))
	# The highest first, and those at the rim: from there one sees farthest.
	spots.sort_custom(func(a: Vector4, b: Vector4) -> bool: return a.y * 3.0 + maxf(absf(a.x) / 33.0, absf(a.z) / 20.0) > b.y * 3.0 + maxf(absf(b.x) / 33.0, absf(b.z) / 20.0))
	var many := int(OS.get_environment("MANY"))
	var taken: Array[Vector4] = []
	# Half of them from the top, the others all over the map, and none close to another.
	for part in 2:
		for s in spots:
			if taken.size() >= many * (part + 1) / 2:
				break
			if taken.all(func(t: Vector4) -> bool: return Vector3(t.x - s.x, t.y - s.y, t.z - s.z).length() > 2.5):
				taken.append(s)
		spots.shuffle()
	var holes := 0
	for s in taken:
		for d in 5:
			eye.position = Vector3(s.x, s.y + s.w - 0.18, s.z)
			eye.rotation = Vector3(-1.2 if d == 4 else -0.1, d * TAU / 4.0 + 0.4, 0.0)
			for i in 2:
				await get_tree().process_frame
			await RenderingServer.frame_post_draw
			var img := get_viewport().get_texture().get_image()
			var n := 0
			var first := Vector3.ZERO
			for y in range(0, img.get_height(), 2):
				for x in range(0, img.get_width(), 2):
					var c := img.get_pixel(x, y)
					if c.r > 0.9 and c.b > 0.9 and c.g < 0.1:
						var ray := eye.project_ray_normal(Vector2(x, y))
						if ray.y < -0.01:
							n += 1
							first = ray
			if n > 0:
				holes += 1
				print("HOLE from %s, %d looks into nothing, one toward %s" % [eye.position, n, first])
				img.save_png(OS.get_environment("INTO").path_join("hole_%d.png" % holes))
			elif s == taken[0]:
				img.save_png(OS.get_environment("INTO").path_join("look_%d.png" % d))
	print("LOOKED from %d places in 5 directions, %d pictures with holes" % [taken.size(), holes])
	_done = true
