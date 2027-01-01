extends MenuTest
## Every screen walked with the keyboard alone: whatever can be chosen can be reached.

## Everything on the page that can be chosen.
func _targets(n: Node, out: Array[Control]) -> void:
	for c in n.get_children():
		if c is Control and c.focus_mode == Control.FOCUS_ALL and c.is_visible_in_tree():
			out.append(c)
		_targets(c, out)

func test_every_screen_with_the_keyboard_alone() -> void:
	for screen in MenuScreens.ALL:
		await _up()
		MenuScreens.open(_host, screen)
		await _wait(8)
		var page := App.page()
		ok(page != null or screen == "stand-in", screen + " opens")
		if page != null and not page.name in ["Loading", "Bind", "Chat"]:
			var all: Array[Control] = []
			_targets(page, all)
			var start: Control = _tree().root.gui_get_focus_owner()
			ok(start != null and page.is_ancestor_of(start), screen + ": something has the focus")
			ok(not all.is_empty(), screen + ": there is something to choose")
			var seen: Dictionary = {}
			var open: Array[Control] = [start]
			while not open.is_empty():
				var at: Control = open.pop_back()
				if at == null or seen.has(at):
					continue
				seen[at] = true
				for key: Array in [[KEY_DOWN, false], [KEY_UP, false], [KEY_LEFT, false], [KEY_RIGHT, false], [KEY_TAB, false], [KEY_TAB, true]]:
					# On a row left and right change it.
					if at is MenuRow and key[0] in [KEY_LEFT, KEY_RIGHT]:
						continue
					at.grab_focus()
					_tree().root.push_input(_key(key[0], key[1]))
					var to := _tree().root.gui_get_focus_owner()
					if to != null and not seen.has(to):
						open.append(to)
			for c in all:
				ok(seen.has(c), "%s: %s cannot be reached" % [screen, c.get_path()])
			ok(seen.keys().all(func(c: Control) -> bool: return page == c or page.is_ancestor_of(c)), screen + ": the focus never leaves the page")
		await _down()

func _key(k: Key, shift: bool) -> InputEventKey:
	var e := InputEventKey.new()
	e.keycode = k
	e.physical_keycode = k
	e.shift_pressed = shift
	e.pressed = true
	return e
