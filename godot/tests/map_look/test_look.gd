extends SlamTest
## The look of Foundry as far as one can tell without drawing it: nothing missing, nothing solid, and every place has its light.

const SURFACES := ["redbrick", "floor", "corrugated", "painted", "glass", "plaster", "whitewash", "tiles", "slabwall", "concrete", "lamp", "peeling", "asphalt", "cobble", "ore", "shutter", "molten", "worn", "plate", "tread", "timber", "metal", "canvas", "brick", "glow"]

func test_every_surface_has_a_material() -> void:
	for n: String in SURFACES:
		var m := load("res://surfaces/%s.tres" % n) as ShaderMaterial
		ok(m != null and m.shader != null, n)
		if m != null and m.shader != null:
			for p in ["place_light", "place_lean"]:
				ok(m.get_shader_parameter(p) is Texture2D, n + " has " + p)

func test_the_brushes_are_dressed_and_lit() -> void:
	var mesh := load("res://maps/foundry/brushes.res") as ArrayMesh
	eq(mesh.get_surface_count(), 16, "surfaces")
	var need := Mesh.ARRAY_FORMAT_TEX_UV | Mesh.ARRAY_FORMAT_TEX_UV2 | Mesh.ARRAY_FORMAT_COLOR | Mesh.ARRAY_FORMAT_TANGENT | Mesh.ARRAY_FORMAT_CUSTOM0
	for i in mesh.get_surface_count():
		eq(mesh.surface_get_format(i) & need, need, mesh.surface_get_name(i) + " has all its numbers")
		ok(mesh.surface_get_material(i) is ShaderMaterial, mesh.surface_get_name(i) + " has a material")
	ok(mesh.shadow_mesh != null, "a plain shape for shadows")

func test_nothing_in_the_scene_is_solid() -> void:
	var s: Node = load("res://maps/foundry/foundry.tscn").instantiate()
	eq(s.find_children("*", "CollisionObject3D", true, false).size(), 0, "physics bodies")
	eq(s.find_children("*", "DirectionalLight3D", true, false).size(), 1, "suns")
	s.free()

## Walks the tree of planes as Godot does, and looks whether the tetrahedron it ends in really holds the point.
func test_the_probes_are_found() -> void:
	var p: Resource = load("res://maps/foundry/probes.res")
	var planes: PackedFloat32Array = (p.bsp as PackedInt32Array).to_byte_array().to_float32_array()
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var wrong := 0
	var dark := 0
	for i in 3000:
		var at := Vector3(rng.randf_range(-33.9, 33.9), rng.randf_range(0.4, 9.0), rng.randf_range(-20.9, 20.9))
		var node := 0
		while node >= 0:
			var plane := Plane(planes[node * 6], planes[node * 6 + 1], planes[node * 6 + 2], planes[node * 6 + 3])
			var next: int = p.bsp[node * 6 + (4 if plane.is_point_over(at) else 5)]
			if next >= 0 and next <= node:
				wrong += 1
				break
			node = next
		if node >= 0:
			continue
		var t: int = (-node - 1) * 4
		var v: Array[Vector3] = []
		for k in 4:
			v.append(p.points[p.tetrahedra[t + k]])
		var m := Basis(v[1] - v[0], v[2] - v[0], v[3] - v[0]).inverse() * (at - v[0])
		if m.x < -1e-3 or m.y < -1e-3 or m.z < -1e-3 or m.x + m.y + m.z > 1.001:
			wrong += 1
		if (p.sh[p.tetrahedra[t] * 9] as Color).get_luminance() < 0.001:
			dark += 1
	eq(wrong, 0, "points in the wrong tetrahedron")
	ok(dark < 30, "%d of 3000 places without light" % dark)
