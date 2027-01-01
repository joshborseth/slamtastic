extends CanvasLayer
## Stands where the match will be, until res://game/game.tscn is there: says what it was told, and a button to leave.

func begin(info: Dictionary) -> void:
	layer = 1
	var root := Control.new()
	root.theme = load(UiKit.THEME)
	add_child(MenuKit.fill(root))
	root.add_child(MenuKit.backdrop("foundry.webp", 0.8))
	var p := MenuKit.slate()
	var v := MenuKit.col(12)
	v.add_child(MenuKit.words("THE MATCH GOES HERE", "Head"))
	for k: String in info:
		v.add_child(MenuKit.words("%s: %s" % [k, info[k]], "Mono"))
	v.add_child(MenuKit.button("Leave", func() -> void: App.leave()))
	p.add_child(v)
	root.add_child(MenuKit.at(p, MenuKit.GAP, 64))
