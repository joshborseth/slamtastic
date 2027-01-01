extends MenuPage
## Joining by address: one line to write in, and the last ones to press.

var _field: MenuField

func build() -> void:
	picture("foundry.webp", 0.4)
	heading("Join a match")
	var c := MenuKit.col(18)
	add_child(MenuKit.at(c, MenuKit.GAP, 150, Vector2(760, 0)))
	var p := MenuKit.slate()
	var v := MenuKit.col(14)
	v.add_child(MenuKit.caps("Address", UiKit.INK))
	var r := MenuKit.row(12)
	_field = MenuField.make(app, "Address", str(args.get("address", "")), "192.168.1.20", 80, app.join, "address")
	_field.size_flags_horizontal = SIZE_EXPAND_FILL
	_field.custom_minimum_size.y = 64
	r.add_child(_field)
	var go := MenuKit.button("Join", func() -> void: app.join(_field.text), "Go")
	go.custom_minimum_size.x = 170
	r.add_child(go)
	v.add_child(r)
	v.add_child(MenuKit.prose("The host reads their address in the lobby, at the top. Without a port behind a colon it is %d." % app.PORT, 700))
	p.add_child(v)
	c.add_child(p)
	var all: Array = app.recent()
	if not all.is_empty():
		var q := MenuKit.slate()
		var w := MenuKit.col(8)
		w.add_child(MenuKit.caps("Join again", UiKit.INK))
		for a: String in all:
			var b := MenuKit.button("", app.join.bind(a))
			b.text = a
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			w.add_child(b)
			if first == null:
				first = b
		q.add_child(w)
		c.add_child(q)
	if first == null:
		first = _field
	foot()

func take_focus() -> void:
	super()
	if _field.has_focus() and not app.pad:
		_field.edit()
