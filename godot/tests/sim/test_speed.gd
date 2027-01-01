extends SlamTest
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
