class_name MenuTest
extends SlamTest
## What the tests of the menus share: the flow with a stand-in for the network and settings of their own, and somebody who presses keys.

const KEPT := "user://test_flow.cfg"

var _was: Dictionary
var _path: String
var _host: Node
var _net: MenuFakeNet

func _tree() -> SceneTree:
	return Engine.get_main_loop()

func _wait(frames: int = 2) -> void:
	for i in frames:
		await _tree().process_frame

func _up() -> void:
	# The first test begins while the tree is still being set up.
	await _wait(1)
	_was = Settings._kept.duplicate(true)
	_path = Settings.path
	Settings.path = KEPT
	Settings._kept = { "name": "Tester" }
	_host = Node.new()
	_tree().root.add_child(_host)
	_net = MenuFakeNet.new()
	_host.add_child(_net)
	App.shortest = 0.0
	App.game_path = "res://nothing/there.tscn"

func _down() -> void:
	App.stop()
	App.game_path = App.GAME
	App.shortest = 1.2
	App.alone = false
	_host.queue_free()
	await _wait()
	Settings._kept = _was
	Settings._dirty = -1.0
	Settings.path = _path
	if FileAccess.file_exists(KEPT):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(KEPT))

func _press(key: Key, shift: bool = false) -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.keycode = key
		e.physical_keycode = key
		e.shift_pressed = shift
		e.pressed = down
		_tree().root.push_input(e)
	await _wait(1)

func _button(b: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = b
		e.pressed = down
		_tree().root.push_input(e)
	await _wait(1)

func _page() -> String:
	return str(App.page().name) if App.page() != null else ""

func _until(where: String) -> void:
	for i in 60:
		if App.at == where:
			return
		await _wait(1)
