extends SlamTest
## The quick rules against the slow ones they were made from (slow_rules.gd), in situations out of brawls on Foundry and in such as no match would bring about.
## More of them:  SAME_STEPS=6000 SAME_SEED=3 godot/tools/test.sh same_as_before

const K := preload("res://sim/k.gd")
var _steps := 600
var _seed := 1
var _asked := 0
var _shut := 0
var _w: SlamWorld

func _init() -> void:
	if OS.get_environment("SAME_STEPS") != "":
		_steps = int(OS.get_environment("SAME_STEPS"))
	if OS.get_environment("SAME_SEED") != "":
		_seed = int(OS.get_environment("SAME_SEED"))

func _places(m: SlamMatch, ps: Array[SlamPlayer], spots: Array[SlamSpot], w: SlamWorld, i: int, said: String) -> void:
	_asked += 1
	eq(SlamTeam.behind(m, ps, spots, w, i), SlamSlowRules.behind(m, ps, spots, w, i), "%s: behind, seat %d" % [said, i])
	var want := SlamSlowRules.come_back(m, ps, spots, w, i)
	eq(SlamSpawns.come_back(m, ps, spots, w, i), want, "%s: come_back, seat %d" % [said, i])
	var got := SlamSpawns.come_back(m, ps, spots, w, i, true)
	eq(got[1], want[1], "%s: whether all is shut, seat %d" % [said, i])
	if want[1]:
		_shut += 1
	else:
		eq(got[0], want[0], "%s: come_back for one who can wait, seat %d" % [said, i])

func _brawl(mode: int) -> void:
	var g := SlamFoundryBrawl.new(mode, _seed)
	for n in _steps:
		g.plan()
		g.step()
		# One seat after the other, every few steps.
		if n % 10 == 0:
			_places(g.m, g.ps, g.map.spots, g.w, n / 10 % K.SEATS, "mode %d, step %d" % [mode, n])
	print("      %d situations, %d with every place shut" % [_asked, _shut])

func test_places_in_hardpoint() -> void:
	_brawl(K.M_ZONE)

func test_places_in_control() -> void:
	_brawl(K.M_CTRL)

func test_places_in_team_deathmatch() -> void:
	_brawl(K.M_TEAM)

## Everybody anywhere, some of them right at the places to come back at, so that often all of these are shut.
func test_places_with_everybody_anywhere() -> void:
	var map := SlamMapData.load_map("foundry")
	var dice := RandomNumberGenerator.new()
	dice.seed = _seed
	SlamSight.prepare(map.world)
	for n in _steps / 5:
		var m := SlamMatch.new()
		m.mode = [K.M_ZONE, K.M_CTRL][n % 2]
		m.seed = dice.randi() % 1000
		m.tick = dice.randi() % 100000
		m.zone = dice.randi() % 5
		m.zone_team = dice.randi() % 4
		m.attack = dice.randi() % 2
		var ps: Array[SlamPlayer] = []
		for i in K.SEATS:
			var p := SlamPlayer.new()
			p.active = 1 if dice.randf() < 0.95 else 0
			p.alive = 1 if dice.randf() < 0.85 else 0
			p.team = i % 2
			p.height = 1.8 if dice.randf() < 0.8 else 1.12
			p.yaw = dice.randf_range(-3.0, 3.0)
			p.vx = dice.randf_range(-8.0, 8.0)
			p.vz = dice.randf_range(-8.0, 8.0)
			p.regen_t = 3.0 if dice.randf() < 0.2 else 0.0
			var q: SlamSpot = map.spots[dice.randi() % map.spots.size()]
			p.x = q.x + dice.randf_range(-4.0, 4.0)
			p.y = q.y + (1.0 if dice.randf() < 0.1 else 0.0)
			p.z = q.z + dice.randf_range(-4.0, 4.0)
			ps.append(p)
		_places(m, ps, map.spots, map.world, n % K.SEATS, "made up, %d" % n)
	print("      %d situations, %d with every place shut" % [_asked, _shut])

## Rays between any two points, also out of walls, out of the map and straight along the axes.
func test_sees() -> void:
	var w := SlamMapData.load_map("foundry").world
	SlamSight.prepare(w)
	var dice := RandomNumberGenerator.new()
	dice.seed = _seed
	var clear := 0
	var last := SlamSight.CLEAR
	for n in _steps * 10:
		var a := Vector3(dice.randf_range(-36.0, 36.0), dice.randf_range(0.0, 5.0), dice.randf_range(-23.0, 23.0))
		var far := 40.0 if n % 2 == 0 else 6.0
		var b := a + Vector3(dice.randf_range(-far, far), dice.randf_range(-2.0, 2.0), dice.randf_range(-far, far))
		if n % 7 == 0:
			b.x = a.x
		if n % 11 == 0:
			b.y = a.y
		var want := SlamWorld.sees(w, a.x, a.y, a.z, b.x, b.y, b.z)
		clear += 1 if want else 0
		var got := SlamSight.blocker(w, a.x, a.y, a.z, b.x, b.y, b.z, last, n % w.count if n % 3 == 0 else SlamSight.CLEAR)
		last = got
		eq(got == SlamSight.CLEAR, want, "from %s to %s" % [a, b])
	print("      %d rays, %d of them clear" % [_steps * 10, clear])
