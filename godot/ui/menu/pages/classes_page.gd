extends MenuPage
## Another class during a match. One has it from the next life on.

var _cards: Array[ClassCard] = []

func _init() -> void:
	over = true

func hints() -> Array:
	return [["accept", "Choose"], ["cancel", "Back"]]

func build() -> void:
	dim(0.72)
	var c := MenuKit.col(16)
	c.set_anchors_and_offsets_preset(PRESET_HCENTER_WIDE)
	c.grow_vertical = GROW_DIRECTION_BOTH
	c.offset_left = 240
	c.offset_right = -240
	var t := MenuKit.words("CHOOSE YOUR CLASS", "Title")
	c.add_child(t)
	c.add_child(MenuKit.words("You have it from your next life on. Every class has the %s." % MenuText.ALSO, "Fine"))
	var r := MenuKit.row(14)
	for g in MenuText.GUNS:
		var k := ClassCard.make(g, _choose)
		k.custom_minimum_size.y = 190
		r.add_child(k)
		_cards.append(k)
	c.add_child(r)
	add_child(c)
	foot()
	first = _cards[clampi(int(app.me().get("gun", 0)), 0, 2)]

func refresh() -> void:
	for k in _cards:
		k.show_as(int(app.me().get("gun", MenuKit.setting("gun", 0))) == k.gun, MenuPeople.taken(app, k.gun))

func _choose(gun: int) -> void:
	app.choose_gun(gun)
	if app.at == "match":
		app.resume()
	else:
		app.back()
