extends MoveTest
## How long the two things the rules do most take on Foundry. It fails only when they have become several times slower than they were.

func _each(what: String, n: int, began: int, most: float) -> void:
	var one := float(Time.get_ticks_usec() - began) / n
	print("      %s: %.1f us" % [what, one])
	ok(one < most, "%s takes %.1f us" % [what, one])

func test_cast_and_fits() -> void:
	var w := SlamMapData.load_map("foundry").world
	var from: PackedVector3Array = []
	var way: PackedVector3Array = []
	var dice := RandomNumberGenerator.new()
	dice.seed = 7
	while from.size() < 1000:
		var p := Vector3(dice.randf_range(-32, 32), 0.01, dice.randf_range(-19, 19))
		if SlamWorld.fits(w, p.x, p.y, p.z, 1.8):
			from.append(p + Vector3(0, 1.65, 0))
			way.append(Vector3.FORWARD.rotated(Vector3.UP, dice.randf() * TAU).rotated(Vector3.RIGHT, dice.randf_range(-0.1, 0.1)))
	var began := Time.get_ticks_usec()
	for n in 10000:
		var o := from[n % 1000]
		var d := way[n % 1000]
		SlamWorld.cast(w, o.x, o.y, o.z, d.x, d.y, d.z, 100.0, SlamK.THIN | SlamK.CLIP)
	_each("cast", 10000, began, 200.0)
	began = Time.get_ticks_usec()
	for n in 10000:
		var o := from[n % 1000]
		SlamWorld.fits(w, o.x, 0.01, o.z, 1.8)
	_each("fits", 10000, began, 50.0)

func test_move_body() -> void:
	var w := SlamMapData.load_map("foundry").world
	var spots := SlamMapData.load_map("foundry").spots
	var log := SlamLog.new()
	var p := nobody()
	var began := Time.get_ticks_usec()
	for n in 10000:
		# Across the whole map, a run of three seconds from every place.
		if n % 180 == 0:
			var s := spots[n / 180 % spots.size()]
			p = at_place(s.x, s.y, s.z)
			p.yaw = s.yaw
		var keys := SlamK.SPRINT | (SlamK.JUMP if n % 50 == 0 else 0) | (SlamK.CROUCH if n % 90 < 15 else 0)
		log.clear()
		p.yaw += 0.004
		SlamMove.move_body(p, cmd(keys, 1.0, p.yaw), w, 0, log)
		p.held = keys
	_each("move_body", 10000, began, 500.0)
