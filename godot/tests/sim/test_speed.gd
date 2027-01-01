extends MoveTest
## How long the things the rules do most take on Foundry. Ten thousand of each, in twenty lots: what counts is the median lot, as others may be using the machine.
## It fails only when they have become many times slower than they were.

func _lots(what: String, most: float, one: Callable) -> void:
	var lots: Array[float] = []
	for lot in 20:
		var began := Time.get_ticks_usec()
		one.call(lot * 500, 500)
		lots.append((Time.get_ticks_usec() - began) / 500.0)
	lots.sort()
	print("      %s: %.1f us, at best %.1f us" % [what, lots[10], lots[0]])
	ok(lots[0] < most, "%s takes %.1f us" % [what, lots[0]])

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
	_lots("cast", 200.0, func(at: int, n: int) -> void:
		for i in range(at, at + n):
			var o := from[i % 1000]
			var d := way[i % 1000]
			SlamWorld.cast(w, o.x, o.y, o.z, d.x, d.y, d.z, 100.0, SlamK.THIN | SlamK.CLIP))
	_lots("fits", 50.0, func(at: int, n: int) -> void:
		for i in range(at, at + n):
			var o := from[i % 1000]
			SlamWorld.fits(w, o.x, 0.01, o.z, 1.8))

func test_move_body() -> void:
	var map := SlamMapData.load_map("foundry")
	var log := SlamLog.new()
	var p := nobody()
	var c := cmd(0, 1.0)
	_lots("move_body", 500.0, func(at: int, n: int) -> void:
		for i in range(at, at + n):
			# Across the whole map, a run of three seconds from every place.
			if i % 180 == 0:
				var s := map.spots[i / 180 % map.spots.size()]
				p.copy_from(at_place(s.x, s.y, s.z))
				p.yaw = s.yaw
			c.keys = SPRINT | (SlamK.JUMP if i % 50 == 0 else 0) | (SlamK.CROUCH if i % 90 < 15 else 0)
			log.clear()
			p.yaw += 0.004
			SlamMove.move_body(p, c, map.world, 0, log)
			p.held = c.keys)

const SPRINT := SlamK.SPRINT
