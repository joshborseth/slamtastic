extends MenuTest
## The same way with the real network: a server in this process, its lobby, a match, and somebody who is not there.

func _frames(until: Callable, most: int = 400) -> void:
	for i in most:
		if until.call():
			return
		await _wait(1)

func test_practice_with_the_real_server() -> void:
	await _up()
	App.start(_host, Net)
	await _wait()
	App.practice()
	await _frames(func() -> bool: return App.at == "lobby")
	eq(_page(), "Lobby", "a lobby of its own")
	eq(App.me().get("name", ""), "Tester", "under my name")
	ok(Net.is_host, "which is mine")
	var row: MenuRow = App.page()._rows.mode
	row.grab_focus()
	await _press(KEY_RIGHT)
	await _frames(func() -> bool: return Net.lobby.setup.mode == 1)
	eq(App.page()._rows.limit.value, 6, "the server knows the mode, and the page its limit")
	App.choose_gun(2)
	await _frames(func() -> bool: return App.me().get("gun", 0) == 2)
	eq(App.me().gun, 2, "the sniper")
	await _press(KEY_F5)
	await _frames(func() -> bool: return App.at == "match")
	eq(App.at, "match", "a match")
	eq(App.info.mode, 1, "in that mode")
	eq(Net.lobby.people.size(), 8, "with bots on every other seat")
	App.pause()
	eq(_page(), "Pause", "paused")
	Net.stop()
	await _frames(func() -> bool: return App.at == "lobby")
	eq(_page(), "Lobby", "the host ends it")
	App.leave()
	await _wait(3)
	eq(_page(), "Home", "home, without a word about it")
	ok(Net.lobby.is_empty(), "out of the lobby")
	await _down()

func test_nobody_there() -> void:
	await _up()
	var was := Net.join_ms
	Net.join_ms = 300
	App.start(_host, Net)
	await _wait()
	App.join("127.0.0.1:5999")
	await _wait()
	eq(_page(), "Wait", "asks")
	await _frames(func() -> bool: return App.at == "home", 2000)
	eq(_page(), "Ask", "and says that nobody answered")
	App.back()
	App.join("")
	App.join("not an address")
	await _frames(func() -> bool: return App.at == "home", 2000)
	eq(App.at, "home", "nonsense leads nowhere")
	Net.join_ms = was
	await _down()
