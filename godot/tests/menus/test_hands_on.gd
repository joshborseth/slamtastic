extends MenuTest
## Who has the keys and the mouse: after another window, a button of the controller, a cable that was pulled, and while somebody writes.

func _in_a_match() -> void:
	await _up()
	App.start(_host, _net)
	App.host_match()
	await _wait(3)
	_net.start()
	await _until("match")

func _focus(on: bool) -> void:
	App.notification(Node.NOTIFICATION_APPLICATION_FOCUS_IN if on else Node.NOTIFICATION_APPLICATION_FOCUS_OUT)

func test_another_window() -> void:
	await _in_a_match()
	_focus(false)
	eq(_page(), "Pause", "pauses")
	_focus(true)
	eq(_page(), "Pause", "and stays so until somebody goes on")
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = true
	e.position = Vector2(1500, 500)
	_tree().root.push_input(e, true)
	await _wait()
	eq(_page(), "", "with a click into the picture")
	_focus(false)
	_net.finish(0, [250, 90])
	await _wait()
	await _press(KEY_ENTER)
	await _until("match")
	eq(_page(), "Pause", "a match that begins behind another window does not take the mouse")
	_focus(true)
	await _down()

func test_start_closes_all_of_it() -> void:
	await _in_a_match()
	await _button(JOY_BUTTON_START)
	App.show_page("settings")
	await _wait()
	await _button(JOY_BUTTON_B)
	eq(_page(), "Pause", "B goes back by one")
	App.show_page("settings")
	await _wait()
	await _button(JOY_BUTTON_START)
	eq(_page(), "", "start goes back to the match")
	App.pause()
	App.ask("Leave?", "")
	await _button(JOY_BUTTON_START)
	eq(_page(), "Ask", "but is no answer to a question")
	await _button(JOY_BUTTON_B)
	eq(_page(), "Pause", "B is no")
	await _down()

func test_a_cable_is_pulled() -> void:
	await _in_a_match()
	await _button(JOY_BUTTON_START)
	await _button(JOY_BUTTON_B)
	ok(App.pad, "the controller is in use")
	App._plugged(0, true)
	eq(_page(), "", "another one changes nothing")
	App._plugged(0, false)
	eq(_page(), "Pause", "the last one pauses")
	ok(not App.pad, "and the pointer is back")
	await _down()

func test_the_chat_in_a_match() -> void:
	await _in_a_match()
	_net.sit("Rival", 1, 0)
	_net.said.emit("Rival", "hello")
	_net.said.emit("", "Somebody has joined")
	eq(App._lines.get_child_count(), 2, "two lines")
	ok(App._lines.visible, "over the match")
	eq((App._lines.get_child(0) as RichTextLabel).get_parsed_text(), "Rival  hello", "who and what")
	App._lines._process(20.0)
	near(App._lines.get_child(0).modulate.a, 0.0, 0.001, "gone after a while")
	App.show_page("chat")
	App._lines._process(0.0)
	ok(App._lines.visible and App._lines.get_child(0).modulate.a == 1.0, "back while one writes")
	App.back()
	App.pause()
	ok(not App._lines.visible, "not behind the menu")
	for i in 20:
		_net.said.emit("Rival", "again")
	eq(App._lines.get_child_count(), ChatLines.MOST, "never more than a few")
	await _down()
