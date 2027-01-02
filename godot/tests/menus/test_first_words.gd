extends MenuTest
## What the HUD says first must be what the server has said: whose turn it is to attack, and the clock. Until then it says nothing.

func test_the_first_banner_knows_who_attacks() -> void:
	for side in 2:
		await _up()
		App.game_path = App.GAME
		App.start(_host, Net)
		await _wait()
		App.practice()
		await _until_true(func() -> bool: return App.at == "lobby")
		Net.set_setup({ "mode": 1 })
		await _until_true(func() -> bool: return Net.lobby.setup.mode == 1)
		Net.start()
		await _until_true(func() -> bool: return App.at == "loading")
		Net._server.room.first = side
		await _until_true(func() -> bool: return App.at == "match")
		var g := App._game as ClientGame
		ok(g.view.time > 0.0, "the picture comes after the first news")
		eq(g.view.m.attack, side, "so it knows who attacks")
		ok(g.view.m.clock > 60.0, "the clock is right from the first picture on: %s" % g.view.m.clock)
		await _until_true(func() -> bool: return g.view.time > 0.2)
		var t: HudTicker = g.hud.ticker
		eq(t.under, "You attack" if g.view.m.attack == int(App.info.team) else "You defend", "attackers are team %d, I am in %d" % [g.view.m.attack, App.info.team])
		ok(t._left > 3.0, "and stands there through the countdown: %.1f s left" % t._left)
		App.leave()
		await _down()

func _until_true(what: Callable) -> void:
	var end := Time.get_ticks_msec() + 60000
	while not what.call() and Time.get_ticks_msec() < end:
		await _wait(1)
