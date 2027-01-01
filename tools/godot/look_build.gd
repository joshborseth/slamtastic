extends SceneTree
## The second half of look.ts: makes Godot's own files out of the numbers it has written. Run by it, never by hand.

var raw: String
var look: Dictionary

func _init() -> void:
	var a := OS.get_cmdline_user_args()
	raw = a[0]
	look = JSON.parse_string(FileAccess.get_file_as_string(raw + "look.json"))
	if a[1] == "light":
		_light()
		_film()
		_probes()
		_walls()
	else:
		_mesh()
	quit()

func _keep(r: Resource, name: String) -> void:
	var to: String = "res://maps/%s/%s.res" % [look.id, name]
	r.take_over_path(to)
	var err := ResourceSaver.save(r, to, ResourceSaver.FLAG_COMPRESS)
	assert(err == OK, name)
	print("look: ", to, " ", FileAccess.open(to, FileAccess.READ).get_length() / 1024, " KB")

func _light() -> void:
	var w := int(look.light[0])
	var h := int(look.light[1])
	_keep(ImageTexture.create_from_image(Image.create_from_data(w, h, false, Image.FORMAT_RGBE9995, FileAccess.get_file_as_bytes(raw + "light.bin"))), "light")
	_keep(ImageTexture.create_from_image(Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, FileAccess.get_file_as_bytes(raw + "lean.bin"))), "lean")

## A strip of slices, which Godot's importer makes a 3D texture of.
func _film() -> void:
	var n := int(look.film)
	var all := FileAccess.get_file_as_bytes(raw + "film.bin")
	var strip := Image.create_empty(n * n, n, false, Image.FORMAT_RGBA8)
	for z in n:
		strip.blit_rect(Image.create_from_data(n, n, false, Image.FORMAT_RGBA8, all.slice(z * n * n * 4, (z + 1) * n * n * 4)), Rect2i(0, 0, n, n), Vector2i(z * n, 0))
	strip.convert(Image.FORMAT_RGB8)
	strip.save_png("res://maps/%s/film.png" % look.id)

## Boxes that hide what is behind them.
func _walls() -> void:
	var v := PackedVector3Array()
	var idx := PackedInt32Array()
	for b: Array in look.hides:
		var at := v.size()
		for i in 8:
			v.append(Vector3(b[3 if i & 1 else 0], b[4 if i & 2 else 1], b[5 if i & 4 else 2]))
		for i: int in [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6]:
			idx.append(at + i)
	var o := ArrayOccluder3D.new()
	o.set_arrays(v, idx)
	print("look: ", look.hides.size(), " boxes that hide")
	_keep(o, "walls")

## The grid of probes in the form Godot's own baker uses, so that everything that moves gets its light without a line of shader.
## Each cell of the grid is cut into six tetrahedra, and a tree of planes finds the one a thing is in.
func _probes() -> void:
	var g: Dictionary = look.grid
	var n := Vector3i(g.n[0], g.n[1], g.n[2])
	var o := Vector3(g.o[0], g.o[1], g.o[2])
	var step := Vector3(g.step[0], g.step[1], g.step[2])
	var from := FileAccess.get_file_as_bytes(raw + "probes.bin").to_float32_array()
	var points := PackedVector3Array()
	var sh := PackedColorArray()
	for z in n.z:
		for y in n.y:
			for x in n.x:
				var i := ((z * n.y + y) * n.x + x) * 12
				points.append(o + Vector3(x, y, z) * step)
				# Godot: 0.886227 * sh[0] + 1.023327 * (sh[1] * y + sh[2] * z + sh[3] * x). Ours: mean + 2 * dot(slope, normal).
				sh.append(Color(from[i], from[i + 4], from[i + 8]) / 0.886227)
				for axis: int in [2, 3, 1]:
					sh.append(Color(from[i + axis], from[i + 4 + axis], from[i + 8 + axis]) * (2.0 / 1.023327))
				for k in 5:
					sh.append(Color(0, 0, 0, 0))
	var tetra := PackedInt32Array()
	var tree: Array = []
	_split(tree, tetra, Vector3i.ZERO, n - Vector3i.ONE, n, o, step)
	var bsp := PackedByteArray()
	bsp.resize(tree.size() * 24)
	for i in tree.size():
		var p: Plane = tree[i][0]
		for k in 4:
			bsp.encode_float(i * 24 + k * 4, [p.x, p.y, p.z, p.d][k])
		bsp.encode_s32(i * 24 + 16, tree[i][1])
		bsp.encode_s32(i * 24 + 20, tree[i][2])
	var d: Resource = load("res://maps/foundry/probes.gd").new()
	d.bounds = AABB(o - step * 4.0, Vector3(n - Vector3i.ONE) * step + step * 8.0)
	d.points = points
	d.sh = sh
	d.tetrahedra = tetra
	d.bsp = bsp.to_int32_array()
	print("look: ", points.size(), " probes, ", tetra.size() / 4, " tetrahedra, ", tree.size(), " planes")
	_keep(d, "probes")

## Returns the number of the node: planes from 0 up, tetrahedra as -1 - number.
func _split(tree: Array, tetra: PackedInt32Array, lo: Vector3i, hi: Vector3i, n: Vector3i, o: Vector3, step: Vector3) -> int:
	var size := hi - lo
	var me := tree.size()
	if size == Vector3i.ONE:
		# Which of the six: by the order of how far along x, y and z a point lies in the cell.
		var base := o + Vector3(lo) * step
		var plane := func(a: int, b: int) -> Plane:
			var v := Vector3.ZERO
			v[a] = 1.0 / step[a]
			v[b] = -1.0 / step[b]
			var l := v.length()
			return Plane(v / l, v.dot(base) / l)
		var of := func(a: int, b: int, c: int) -> int:
			var at := lo
			for axis: int in [-1, a, b, c]:
				if axis >= 0:
					at[axis] += 1
				tetra.append((at.z * n.y + at.y) * n.x + at.x)
			return -(tetra.size() / 4)
		for k in 5:
			tree.append(null)
		# x over y: then z is first, between or last.
		tree[me] = [plane.call(0, 1), me + 1, me + 3]
		tree[me + 1] = [plane.call(1, 2), of.call(0, 1, 2), me + 2]
		tree[me + 2] = [plane.call(0, 2), of.call(0, 2, 1), of.call(2, 0, 1)]
		tree[me + 3] = [plane.call(0, 2), of.call(1, 0, 2), me + 4]
		tree[me + 4] = [plane.call(1, 2), of.call(1, 2, 0), of.call(2, 1, 0)]
		return me
	var axis := size.max_axis_index()
	var mid := lo[axis] + size[axis] / 2
	var normal := Vector3.ZERO
	normal[axis] = 1.0
	tree.append(null)
	var far := lo
	far[axis] = mid
	var near := hi
	near[axis] = mid
	var over := _split(tree, tetra, far, hi, n, o, step)
	var under := _split(tree, tetra, lo, near, n, o, step)
	tree[me] = [Plane(normal, o[axis] + mid * step[axis]), over, under]
	return me

func _mesh() -> void:
	var all := FileAccess.get_file_as_bytes(raw + "mesh.bin")
	var floats := func(g: Dictionary, k: String) -> PackedFloat32Array: return all.slice(int(g[k][0]), int(g[k][0] + g[k][1])).to_float32_array()
	var mesh := ArrayMesh.new()
	var shade := ArrayMesh.new()
	for g: Dictionary in look.groups:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		var v2 := func(k: String) -> PackedVector2Array:
			var f: PackedFloat32Array = floats.call(g, k)
			var out := PackedVector2Array()
			for i in range(0, f.size(), 2):
				out.append(Vector2(f[i], f[i + 1]))
			return out
		var v3 := func(k: String) -> PackedVector3Array:
			var f: PackedFloat32Array = floats.call(g, k)
			var out := PackedVector3Array()
			for i in range(0, f.size(), 3):
				out.append(Vector3(f[i], f[i + 1], f[i + 2]))
			return out
		var paint := PackedColorArray()
		var c: PackedFloat32Array = floats.call(g, "col")
		for i in range(0, c.size(), 4):
			paint.append(Color(c[i], c[i + 1], c[i + 2], c[i + 3]))
		arrays[Mesh.ARRAY_VERTEX] = v3.call("pos")
		arrays[Mesh.ARRAY_NORMAL] = v3.call("nor")
		arrays[Mesh.ARRAY_TANGENT] = floats.call(g, "tan")
		arrays[Mesh.ARRAY_TEX_UV] = v2.call("uv")
		arrays[Mesh.ARRAY_TEX_UV2] = v2.call("uv2")
		arrays[Mesh.ARRAY_COLOR] = paint
		arrays[Mesh.ARRAY_CUSTOM0] = floats.call(g, "face")
		var index := all.slice(int(g.idx[0]), int(g.idx[0] + g.idx[1])).to_int32_array()
		arrays[Mesh.ARRAY_INDEX] = index
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		mesh.surface_set_name(mesh.get_surface_count() - 1, g.name)
		mesh.surface_set_material(mesh.get_surface_count() - 1, load("res://surfaces/%s.tres" % g.name))
		# Shadows and depth need no more than the places, each once.
		var first := {}
		var places := PackedVector3Array()
		var thin := PackedInt32Array()
		for i in index:
			var p: Vector3 = arrays[Mesh.ARRAY_VERTEX][i]
			if not first.has(p):
				first[p] = places.size()
				places.append(p)
			thin.append(first[p])
		var bare := []
		bare.resize(Mesh.ARRAY_MAX)
		bare[Mesh.ARRAY_VERTEX] = places
		bare[Mesh.ARRAY_INDEX] = thin
		shade.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, bare)
	mesh.shadow_mesh = shade
	_keep(mesh, "brushes")
