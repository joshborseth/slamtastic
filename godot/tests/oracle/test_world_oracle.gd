extends SlamTest
## The world of the rules against the original's: the same squares with the same solids in the same order, and the same answers to thousands of rays and bodies.
## tools/godot/oracle.ts wrote down what the original says.

func test_foundry() -> void:
	_same(SlamMapData.load_map("foundry"), "foundry")

func test_stormbreak_with_ground_and_water() -> void:
	_same(SlamMapData.read("res://tests/oracle/stormbreak.sim.json.gz"), "stormbreak")

func _same(map: SlamMapData, id: String) -> void:
	var w := map.world
	var bytes := FileAccess.get_file_as_bytes("res://tests/oracle/world_%s.bin.gz" % id).decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var at := bytes.find(10)
	var head: Dictionary = JSON.parse_string(bytes.slice(0, at).get_string_from_utf8())
	at += 1
	var squares := int(head.squares)
	var lists: Array[PackedInt32Array] = []
	for k in 4:
		lists.append(bytes.slice(at, at + squares * 4).to_int32_array())
		at += squares * 4
	var items := bytes.slice(at, at + int(head.items) * 4).to_int32_array()
	at += items.size() * 4
	eq(w.nx, int(head.nx), "nx")
	eq(w.nz, int(head.nz), "nz")
	near(w.x0, head.x0, 0.0, "x0")
	near(w.z0, head.z0, 0.0, "z0")
	near(w.size, head.size, 0.0, "size")
	near(w.bottom, head.bottom, 0.00001, "bottom")
	ok(w._from == lists[0], "where the lists begin")
	ok(w._inside == lists[1], "where what is in a square ends")
	ok(w._end == lists[2], "where the lists end")
	ok(w._bodies == lists[3], "where what stops bodies begins")
	ok(w._items == items, "what is in the lists, and in which order")

	var ray := int(head.ray)
	var rays := bytes.slice(at, at + int(head.rays) * ray * 4).to_float32_array()
	at += rays.size() * 4
	var met := 0
	var land := 0
	var ties := 0
	for n in int(head.rays):
		var o := n * ray
		var h := SlamWorld.cast(w, rays[o], rays[o + 1], rays[o + 2], rays[o + 3], rays[o + 4], rays[o + 5], rays[o + 6], int(rays[o + 7]))
		var said := "ray %d from (%.3f, %.3f, %.3f) along (%.3f, %.3f, %.3f): got t %.5f solid %d n (%.3f, %.3f, %.3f), want t %.5f solid %d n (%.3f, %.3f, %.3f)" % [n,
			rays[o], rays[o + 1], rays[o + 2], rays[o + 3], rays[o + 4], rays[o + 5], h.t, h.brush, h.nx, h.ny, h.nz, rays[o + 8], int(rays[o + 12]), rays[o + 9], rays[o + 10], rays[o + 11]]
		var hits := h.hit == int(rays[o + 13]) and absf(h.t - rays[o + 8]) < 0.0005
		var alike := h.brush == int(rays[o + 12]) and absf(h.nx - rays[o + 9]) < 0.0005 and absf(h.ny - rays[o + 10]) < 0.0005 and absf(h.nz - rays[o + 11]) < 0.0005
		# Where two faces lie in one plane, or a ray goes down right on the line between two triangles, the last bit says which of the two it was.
		if hits and not alike:
			ties += 1
		ok(hits and (alike or ties <= 2), said)
		met += h.hit
		if h.brush == SlamWorld.ON_GROUND:
			land += 1
			var x := rays[o] + rays[o + 3] * h.t
			var z := rays[o + 2] + rays[o + 5] * h.t
			near(w.land_at(x, z), rays[o + 1] + rays[o + 4] * h.t, 0.02, "the ground where ray %d met it" % n)
	ok(met > head.rays / 2, "most rays meet something")
	eq(land > 100, w.gnx > 0, "rays meet the ground where there is one")

	var body := int(head.body)
	var bodies := bytes.slice(at, at + int(head.bodies) * body * 4).to_float32_array()
	var free := 0
	for n in int(head.bodies):
		var o := n * body
		var fits := SlamWorld.fits(w, bodies[o], bodies[o + 1], bodies[o + 2], bodies[o + 3])
		ok(fits == (bodies[o + 4] == 1.0), "body %d at (%.4f, %.4f, %.4f), %.2f tall: got %s" % [n, bodies[o], bodies[o + 1], bodies[o + 2], bodies[o + 3], fits])
		free += 1 if fits else 0
	ok(free > 500 and free < head.bodies - 500, "some fit and some do not")
