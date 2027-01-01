extends SlamTest
## The levels of quality: they may make the picture cheaper, but not change who sees whom.

func _map() -> Node3D:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var map: Node3D = (load("res://maps/foundry/foundry.tscn") as PackedScene).instantiate()
	tree.root.add_child(map)
	return map

func test_every_level_shows_the_same_things() -> void:
	var map: Node3D = await _map()
	var sun: DirectionalLight3D = map.get_node("Sun")
	var props: MapProps = map.get_node("Props")
	var far := sun.directional_shadow_max_distance
	var first: Array = []
	for level in 4:
		map.set_quality(level)
		ok(sun.shadow_enabled and sun.directional_shadow_max_distance == far, "level %d: the shadows of the sun reach as far as on the others" % level)
		ok(map.get_node("Air").environment.fog_enabled and map.get_node("Air").environment.adjustment_enabled, "level %d: fog and film" % level)
		ok(props.get_node("Glow").visible and int(props._sheet.get_shader_parameter("steps")) >= 5, "level %d: the air of the hall glows" % level)
		var now: Array = []
		for o in props._shapes:
			# Where nothing of a prop is left, and whether anything but a weed throws a shadow. Where the fine shape ends the simple one begins.
			now.append([o.visible, o.transform, 0.0 if o.name.contains("_near") else o.visibility_range_end, o.cast_shadow if not _is_weed(props, o) else 0])
		for a in props._all:
			if a[1] != null: ok(a[0].visibility_range_end == a[1].visibility_range_begin, "level %d: a gap between the two shapes of %s" % [level, a[0].name])
		if level == 0:
			first = now
		else:
			ok(now == first, "level %d shows other things than level 0" % level)
	map.free()

func _is_weed(props: MapProps, o: MeshInstance3D) -> bool:
	return props._all.any(func(a: Array) -> bool: return a[0] == o and a[4])

func test_only_what_nobody_can_see_throws_no_shadow() -> void:
	var place: Dictionary = (load("res://maps/foundry/props/place.json") as JSON).data
	var shade: Array = (load("res://maps/foundry/props/shade.json") as JSON).data
	ok(shade.size() > 200 and shade.size() < 400, "%d props throw no shadow. Were the props changed without tools/godot/props_shade.gd?" % shade.size())
	for i: float in shade:
		ok(int(i) >= 0 and int(i) < place.props.size(), "there is no prop %d" % int(i))

func test_people_are_mirrored_in_the_hall_on_every_level() -> void:
	var map: Node3D = await _map()
	var s := Soldier.new()
	map.get_tree().root.add_child(s)
	var hall: ReflectionProbe = map.get_node("Hall")
	for level in 4:
		map.set_quality(level)
		for m: MeshInstance3D in s.find_children("*", "MeshInstance3D", true, false):
			ok(m.layers & hall.reflection_mask != 0, "level %d: %s shows the hall in its steel" % [level, m.name])
		ok(map.get_node("Brushes").layers & hall.reflection_mask == 0, "level %d: walls do not" % level)
	s.free()
	map.free()
