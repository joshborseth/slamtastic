extends MenuPage
## While the other side has not answered yet.

var _dots: Label
var _t: float = 0.0

func hints() -> Array:
	return [["cancel", "Cancel"]]

func build() -> void:
	picture("foundry.webp", 0.22)
	var c := MenuKit.col(22)
	c.set_anchors_and_offsets_preset(PRESET_CENTER)
	c.grow_horizontal = GROW_DIRECTION_BOTH
	c.grow_vertical = GROW_DIRECTION_BOTH
	var t := MenuKit.words("CONNECTING", "Title")
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	c.add_child(t)
	_dots = MenuKit.words("", "Fine")
	_dots.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	c.add_child(_dots)
	first = MenuKit.button("Cancel", back)
	first.size_flags_horizontal = SIZE_SHRINK_CENTER
	c.add_child(first)
	add_child(c)
	foot()

func _process(dt: float) -> void:
	_t += dt
	var s := int(_t)
	if app.net.lobby.get("phase", "") == "results":
		_dots.text = "You are in. The last match is just over: the next one, or the lobby, comes in a moment."
		return
	_dots.text = "Asking %s%s" % [args.get("address", "the server"), "" if s < 3 else ", %d seconds" % s]

func back() -> void:
	app.leave()
