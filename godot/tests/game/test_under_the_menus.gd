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
		# Alone in the room: the world waits, also under the settings, and nothing leaps when it goes on.
		ok(await _wait_for(func() -> bool: return not g.can_process()), "everything stands still")
		App.show_page("settings")
		await _wait(5)
		var was := [g.client.last.tick, g.client.steps, g.client.fixes]
		var time := g.view.time
		OS.delay_msec(1500)
		await _wait(20)
		eq([g.client.last.tick, g.client.steps, g.client.fixes], was, "no step and no news")
		App.back()
		await _wait(5)
		ok(not g.can_process(), "still, back from the settings")
		var tick := g.client.clock.tick
		App.back()
		ok(g.pilot.playing, "and again after it")
		ok(await _wait_for(func() -> bool: return g.client.steps > was[1] + 30), "it goes on")
		ok(not g.client.stuck() and g.client.far_fixes == 0, "from where it was: put right %d times, %.2f m at most" % [g.client.fixes, g.client.fix_most])
		near(g.client.clock.tick - tick, (g.view.time - time) * 60.0, 8.0, "the picture goes on with the time of the match")
		Net.stop()
		ok(await _wait_for(func() -> bool: return App.at == "lobby"), "back in the lobby")
		await _wait(3)
		ok(not is_instance_valid(g), "the scene is gone")
	App.leave()
	await _wait(3)
	eq(_page(), "Home", "home")
	await _down()
	ok(Net.snapshot.get_connections().is_empty(), "nobody listens any more")
