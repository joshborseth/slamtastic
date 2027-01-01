extends MenuTest
## The menus and the scene of a match together, with nothing made up: into a match, a pause, the next match, and home.

func _wait_for(what: Callable, seconds: float = 60.0) -> bool:
	var end := Time.get_ticks_msec() + seconds * 1000.0
	while not what.call():
		if Time.get_ticks_msec() > end:
			return false
		await _wait(1)
	return true

func test_from_the_menus_into_a_match() -> void:
	await _up()
	App.game_path = App.GAME
	App.start(_host, Net)
	await _wait()
	App.practice()
	ok(await _wait_for(func() -> bool: return App.at == "lobby"), "a lobby")
	for turn in 2:
		Net.start()
		ok(await _wait_for(func() -> bool: return App.at == "match"), "a match")
		var g := App._game as ClientGame
		ok(g != null, "with the real scene")
		if g == null:
			break
		ok(await _wait_for(func() -> bool: return g.client.steps > 30), "we move")
		ok(g.pilot.playing and g.view.mine().alive == 1, "the keys are ours")
		ok(g.hud != null and g.hands != null and g.soldiers != null and g.fx != null and g.sound != null, "everything is there")
		App.pause()
		ok(not g.pilot.playing, "not in the pause")
		App.back()
		ok(g.pilot.playing, "and again after it")
		Net.stop()
		ok(await _wait_for(func() -> bool: return App.at == "lobby"), "back in the lobby")
		await _wait(3)
		ok(not is_instance_valid(g), "the scene is gone")
	App.leave()
	await _wait(3)
	eq(_page(), "Home", "home")
	await _down()
	ok(Net.snapshot.get_connections().is_empty(), "nobody listens any more")
