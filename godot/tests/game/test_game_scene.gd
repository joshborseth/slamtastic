extends SlamTest
## The scene of a match as the menus use it: with the game's own lobby, and matches that follow each other.

var _began: int = 0

func _until(what: Callable, seconds: float = 60.0) -> bool:
	var end := Time.get_ticks_msec() + seconds * 1000.0
	while not what.call():
		if Time.get_ticks_msec() > end:
			return false
		await NetStage.tree().process_frame
	return true

## Puts up the scene the way play_demo.gd and the menus do, and waits for the match.
func _play(g: ClientGame) -> bool:
	_began = 0
	var load_it := func(info: Dictionary) -> void:
		await g.begin(info)
		Net.loaded()
	var count := func() -> void: _began += 1
	Net.match_loading.connect(load_it, CONNECT_ONE_SHOT)
	Net.match_began.connect(count, CONNECT_ONE_SHOT)
	Net.start()
	return await _until(func() -> bool: return _began > 0 and g.client != null and g.client.steps > 20)

func test_a_match_and_the_next_one() -> void:
	var g: ClientGame = (load("res://game/game.tscn") as PackedScene).instantiate()
	# Not while the tree is still being put up.
	await NetStage.tree().process_frame
	NetStage.tree().root.add_child(g)
	eq(Net.practice("Ada"), OK, "a practice match")
	ok(await _until(func() -> bool: return Net.lobby.get("phase") == "lobby"), "the lobby is there")
	Net.set_setup({ "mode": SlamK.M_TEAM, "best": 1, "minutes": 5 })
	ok(await _play(g), "the match begins")
	ok(g.eyes.is_current(), "the camera is the one that shows")
	eq(g.view.names[g.view.me], "Ada", "we have our name")
	eq(g.view.map.id, "foundry", "and the map")
	ok(g.view.mine().alive == 1 and g.view.m.mode == SlamK.M_TEAM, "and we are in it")
	ok(g.pilot != null and g.pilot.playing, "the keys are ours")
	if g.eyes.has_method("choose"):
		var p := g.view.mine()
		var eye := g.eyes.global_position - Vector3(p.x, p.y, p.z)
		ok(eye.y > 1.3 and eye.y < 1.85 and Vector2(eye.x, eye.z).length() < 0.4, "the eyes are in the head: %s" % eye)
	# The menus over it take the keys away, and give them back.
	App.menu_changed.emit(true)
	ok(not g.pilot.playing, "not with a menu over it")
	App.menu_changed.emit(false)
	ok(g.pilot.playing, "and again without")

	var world := g.map_scene
	var eyes := g.eyes
	var old := g.client
	Net.stop()
	ok(await _until(func() -> bool: return Net.lobby.get("phase") == "lobby"), "back in the lobby")
	Net.set_setup({ "mode": NetModes.SHORT["hp"] })
	ok(await _play(g), "the next match begins")
	ok(g.map_scene == world and g.eyes == eyes, "with what there was")
	ok(g.client != old and g.view.m.mode == NetModes.SHORT["hp"], "and everything else is new")
	Net.leave()
	await NetStage.tree().process_frame
	# Whoever leaves by themselves is not told that they left: the menus take the scene down.
	g.free()
	await NetStage.tree().process_frame
	ok(Net.snapshot.get_connections().is_empty(), "nobody listens any more")
