extends MenuPage
## Over the match: go on, settings, another class, or leave. The match goes on meanwhile, unless one plays alone.

func _init() -> void:
	over = true

func hints() -> Array:
	return [["accept", "Select"], ["cancel", "Resume"]]

func build() -> void:
	# A click into the picture takes the mouse back.
	dim(0.66).gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
			app.resume())
	add_child(MenuKit.shade(Vector2(0, 0), Vector2(1, 0), 0.9, 0.5))
	var c := MenuKit.col(8)
	c.add_child(MenuKit.caps("%s on %s" % [MenuText.mode(int(app.info.get("mode", 0))).name, MenuText.MAP_NAME], UiKit.DIM))
	var t := MenuKit.words("PAUSED", "Title")
	c.add_child(t)
	var gap := Control.new()
	gap.custom_minimum_size.y = 10
	c.add_child(gap)
	first = MenuPick.make("Resume", "", "", app.resume, 76)
	c.add_child(first)
	c.add_child(MenuPick.make("Class", "", "", func() -> void: app.show_page("classes"), 76))
	c.add_child(MenuPick.make("Settings", "", "", func() -> void: app.show_page("settings"), 76))
	if app.net.is_host and app.net.has_method("stop"):
		c.add_child(MenuPick.make("End match", "", "", _end, 76))
	c.add_child(MenuPick.make("Leave", "", "", _leave, 76))
	c.set_anchors_and_offsets_preset(PRESET_CENTER_LEFT)
	c.grow_vertical = GROW_DIRECTION_BOTH
	c.offset_left = MenuKit.GAP
	c.custom_minimum_size.x = 460
	add_child(c)
	foot()

func _end() -> void:
	app.ask("End this match?", "Everybody goes back to the lobby.", [["End match", app.net.stop], ["Keep playing", app.back]])

func _leave() -> void:
	var text: String = "You host this match. It ends for everybody when you leave." if app.net.is_host and app.net.lobby.get("people", []).any(func(p: Dictionary) -> bool: return not p.bot and p.id != app.net.my_id) else "You go back to the menu. A bot takes your place."
	app.ask("Leave the match?", text, [["Leave", app.leave], ["Keep playing", app.back]])

func back() -> void:
	app.resume()
