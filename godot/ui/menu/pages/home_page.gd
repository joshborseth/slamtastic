extends MenuPage
## The first page: host, join or practice on the left, and on the right who one is and where one played last.

var _name: MenuField
var _again: VBoxContainer
var _was: Array = ["not yet"]

func hints() -> Array:
	return [["accept", "Select"]]

func build() -> void:
	picture("front.webp")
	add_child(_word())
	var s := MenuKit.backdrop("soldier.webp")
	add_child(s)
	add_child(MenuKit.shade(Vector2(0, 0), Vector2(1, 0), 0.9, 0.4))
	add_child(MenuKit.shade(Vector2(1, 0), Vector2(0, 0), 0.7, 0.34))
	add_child(MenuKit.shade(Vector2(0, 1), Vector2(0, 0), 0.9, 0.22))
	var mark := MenuKit.image("wordmark.svg", Vector2(236, 37))
	add_child(MenuKit.at(mark, MenuKit.GAP, 32, Vector2(236, 37)))
	rule(100)

	var list := MenuKit.col(8)
	add_child(MenuKit.at(list, MenuKit.GAP, 136, Vector2(624, 0)))
	first = MenuPick.make("Host a match", "4v4 on Foundry. Friends join by your address", "mode-0.webp", app.host_match, 142, 0.33, "Open lobby")
	list.add_child(first)
	list.add_child(MenuPick.make("Join a match", "By the address of whoever hosts", "foundry.webp", func() -> void: app.show_page("join"), 84, 0.45))
	list.add_child(MenuPick.make("Practice", "You and seven bots, no network", "mode-5.webp", app.practice, 84, 0.27))
	var gap := Control.new()
	gap.custom_minimum_size.y = 6
	list.add_child(gap)
	list.add_child(MenuPick.make("Settings", "", "", func() -> void: app.show_page("settings"), 58))
	list.add_child(MenuPick.make("Credits", "", "", func() -> void: app.show_page("credits"), 58))
	list.add_child(MenuPick.make("Quit", "", "", app.quit, 58))

	var side := MenuKit.col(16)
	add_child(MenuKit.at(side, MenuKit.GAP, 136, Vector2(440, 0), true))
	var you := MenuKit.slate()
	var v := MenuKit.col(12)
	v.add_child(MenuKit.caps("Your name", UiKit.INK))
	_name = MenuField.make(app, "Your name", str(MenuKit.setting("name", "")), "Name", 16, func(t: String) -> void: Settings.put("name", t))
	# Also without Enter: whoever writes a name and goes on means it.
	_name.focus_exited.connect(func() -> void: Settings.put("name", _name.text))
	v.add_child(_name)
	you.add_child(v)
	side.add_child(you)
	var again := MenuKit.slate()
	_again = MenuKit.col(8)
	again.add_child(_again)
	side.add_child(again)
	side.add_child(_played())
	foot()
	var made := MenuKit.words("Slamtastic %s" % ProjectSettings.get_setting("application/config/version", ""), "Mono")
	add_child(MenuKit.at(made, MenuKit.GAP, 36, Vector2(0, 0), true, true))

## What one is about to play, very large, behind the soldier.
func _word() -> Control:
	var l := MenuKit.words("4V4", "Giant", Color(UiKit.MINT, 0.34))
	l.add_theme_font_size_override("font_size", 420)
	l.add_theme_color_override("font_outline_color", Color(1, 1, 1, 0.85))
	l.add_theme_constant_override("outline_size", 0)
	l.set_anchors_and_offsets_preset(PRESET_CENTER)
	l.grow_horizontal = GROW_DIRECTION_BOTH
	l.grow_vertical = GROW_DIRECTION_BOTH
	l.offset_left += 70
	l.offset_right += 70
	l.offset_top -= 80
	l.offset_bottom -= 80
	return l

func _played() -> Control:
	var p := MenuKit.slate()
	var v := MenuKit.col(10)
	v.add_child(MenuKit.caps("Modes", UiKit.INK))
	for m in MenuText.MODE_ORDER:
		var r := MenuKit.row(14)
		r.add_child(MenuKit.image("mark-%d.svg" % m, Vector2(26, 28)))
		r.add_child(MenuKit.words(MenuText.mode(m).name, "Name"))
		v.add_child(r)
	p.add_child(v)
	return p

func refresh() -> void:
	if not _name.is_editing():
		_name.text = str(MenuKit.setting("name", ""))
	var all: Array = app.recent()
	if all == _was:
		return
	_was = all.duplicate()
	MenuKit.clear(_again)
	_again.add_child(MenuKit.caps("Join again", UiKit.INK))
	if all.is_empty():
		_again.add_child(MenuKit.prose("The matches you join are kept here, one press away.", 390))
	for a: String in all.slice(0, 3):
		var b := MenuKit.button("", app.join.bind(a))
		b.text = a
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.clip_text = true
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		_again.add_child(b)

func back() -> void:
	if app.pad:
		return
	app.ask("Quit Slamtastic?", "", [["Quit", app.quit], ["Stay", app.back]])
