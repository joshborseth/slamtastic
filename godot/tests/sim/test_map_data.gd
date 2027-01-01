extends SlamTest
## Foundry as the rules in Godot read it.

func test_foundry_has_everything_a_match_needs() -> void:
	var m := SlamMapData.load_map("foundry")
	eq(m.name, "Foundry", "name")
	eq(m.bounds, Rect2(-34, -21, 68, 42), "bounds")
	eq(m.world.count, 5992, "solids")
	ok(m == SlamMapData.load_map("foundry"), "it is only built once")
	var n := {}
	for s in m.spots:
		n[s.kind] = n.get(s.kind, 0) + 1
	eq(n.get(SlamK.S_HILL), 5, "hills")
	eq(n.get(SlamK.S_SITE), 2, "sites")
	eq(n.get(SlamK.S_CONTROL), 2, "zones of Control")
	ok(not n.has(4) and not n.has(5) and not n.has(7), "nothing of Overload and the range")
	eq(m.zones.size(), 5, "names of the hills")
	eq(Array(m.sites), ["Furnace", "Dock"], "names of the sites")
	eq(m.points.size(), 2, "names of the zones")

func test_everybody_has_room_where_they_come_in() -> void:
	var m := SlamMapData.load_map("foundry")
	for s in m.spots:
		if s.kind in [SlamK.S_SPAWN, SlamK.S_ROUND_SPAWN, SlamK.S_FORWARD_SPAWN]:
			ok(SlamWorld.fits(m.world, s.x, s.y + 0.02, s.z, 1.8), "room at (%.1f, %.1f, %.1f)" % [s.x, s.y, s.z])

func test_what_things_are_made_of() -> void:
	var m := SlamMapData.load_map("foundry")
	ok(m.floor_mat(-31.0, 0.0, -6.0) != "", "somebody at a spawn stands on something")
	eq(m.floor_mat(-31.0, 6.0, -6.0), "", "and nobody stands in the air")
	eq(m.mat_of(SlamWorld.ON_NOTHING), "", "the sky")
	eq(m.mat_of(SlamK.ON_BODY + 3), "", "a body")
	var site := m.spots.filter(func(s: SlamSpot) -> bool: return s.kind == SlamK.S_SITE)[1] as SlamSpot
	eq(m.call_at(site.x, site.y, site.z), "Dock", "the dock is called that")
