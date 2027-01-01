extends SlamTest
## The props of Foundry: everything is there, stands the right way up, and wears a material that Godot can draw.

var _place: Dictionary = (load("res://maps/foundry/props/place.json") as JSON).data

func test_every_kind_has_a_shape_as_large_as_the_rules_know_it() -> void:
	for name_: String in _place.kinds:
		var kind: Dictionary = _place.kinds[name_]; var m := MapProps._meshes(load("res://props/%s.glb" % name_))
		var box: AABB = m.near.get_aabb()
		for i in 3:
			ok(absf(box.position[i] - kind.min[i]) < 0.03 and absf(box.end[i] - kind.max[i]) < 0.03, "%s: box %s, should be %s to %s" % [name_, box, kind.min, kind.max])
		for side: String in ["near", "far"]:
			if not m.has(side): continue
			for i in (m[side] as Mesh).get_surface_count():
				var mat := (m[side] as Mesh).surface_get_material(i) as ShaderMaterial
				ok(mat != null and mat.shader != null, "%s: surface %d has no material" % [name_, i])
				# A shader that does not compile knows none of its uniforms.
				ok(mat == null or mat.shader.get_shader_uniform_list().size() > 0, "%s: the shader of %s is broken" % [name_, mat.resource_name if mat else ""])

func test_everything_is_placed() -> void:
	var scene: Node3D = (load("res://maps/foundry/props/props.tscn") as PackedScene).instantiate()

	(scene as MapProps)._ready()
	var near := 0
	for c in scene.get_children(): if c is MeshInstance3D and c.name.contains("_near"): near += 1
	ok(near == 591, "%d props stand, not 591" % near)
	ok(scene.find_children("*", "CollisionObject3D", true, false).is_empty(), "nothing here may be solid")
	# A ladle and two fans, and four chains with a far shape each.
	ok((scene as MapProps)._moving.size() == 11, "%d things move" % (scene as MapProps)._moving.size())
	scene.free()

func test_what_hangs_in_the_air_can_be_drawn() -> void:
	for n: String in ["flat_dirt", "flat_paint_baked", "flat_pools_baked", "flat_cloth", "flat_steam", "flat_smoke"]:
		ok(((load("res://props/m/%s.tres" % n) as ShaderMaterial).shader).get_shader_uniform_list().size() > 0, "the shader of %s is broken" % n)
