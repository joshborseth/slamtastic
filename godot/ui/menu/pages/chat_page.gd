extends MenuPage
## A line to write to everybody during a match.

func _init() -> void:
	over = true

func build() -> void:
	var f := MenuField.make(app, "Chat", "", "Say something to everybody", 120, _say)
	f.custom_minimum_size = Vector2(620, 56)
	f.add_theme_stylebox_override("normal", _dark())
	first = f
	add_child(MenuKit.at(f, MenuKit.GAP, 210, Vector2(620, 56), false, true))
	# Escape while one writes only ends the writing. Here it is the end of the page as well.
	f.editing_toggled.connect(func(on: bool) -> void:
		if not on and app.page() == self:
			app.back.call_deferred())

func _dark() -> StyleBoxFlat:
	var b := MenuKit.box(Color(UiKit.NIGHT, 0.88), UiKit.EDGE, 1)
	b.content_margin_left = 18
	b.content_margin_right = 18
	return b

func take_focus() -> void:
	super()
	if first.has_focus() and not app.pad:
		(first as LineEdit).edit()

func _say(t: String) -> void:
	if t.strip_edges() != "":
		app.net.chat(t.strip_edges())
	if app.page() == self:
		app.resume()
