extends MenuPage
## A question over whatever there is, or a plain sentence when something went wrong. args: title, text, choices [[words, what it does]].

func _init() -> void:
	over = true

func build() -> void:
	dim(0.72)
	var p := MenuKit.slate("Solid")
	p.set_anchors_and_offsets_preset(PRESET_CENTER)
	p.grow_horizontal = GROW_DIRECTION_BOTH
	p.grow_vertical = GROW_DIRECTION_BOTH
	var v := MenuKit.col(16)
	var title := MenuKit.words(str(args.title).to_upper(), "Head")
	title.custom_minimum_size.x = 560
	v.add_child(title)
	if str(args.text) != "":
		v.add_child(MenuKit.prose(args.text, 560))
	var choices: Array = args.get("choices", [])
	if choices.is_empty():
		choices = [["OK", app.back]]
	var r := MenuKit.row(12)
	for c: Array in choices:
		var b := MenuKit.button(c[0], _choose.bind(c[1]))
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_child(b)
		if first == null:
			first = b
	v.add_child(r)
	p.add_child(v)
	add_child(p)
	foot()

func _choose(what: Callable) -> void:
	# The question is gone before what was chosen happens: that may open a page of its own.
	if what != app.back:
		app.back()
	what.call()
