extends MenuPage
## How the match went, how the series stands, and what comes next.

## More lines than this on a side do not fit: then those who stood in share one.
const LINES: int = 8

var _go: Button
var _status: Label

func hints() -> Array:
	return [["accept", "Select"], ["cancel", "Leave"]]

func build() -> void:
	over = true
	var r: Dictionary = app.result
	var mine := int(app.info.get("team", MenuPeople.my_team(app)))
	var mode := int(app.info.get("mode", app.net.lobby.get("setup", {}).get("mode", 0)))
	var s: Dictionary = r.get("series", {})
	var wins: Array = s.get("wins", [0, 0])
	var next := int(s.get("next", -1)) if s.get("next") != null else -1
	var best := int(app.net.lobby.get("setup", {}).get("best", 1))
	var winner := int(r.get("winner", -1)) if r.get("winner") != null else -1
	var last := next < 0 and best > 1
	dim(0.84)

	var all := MenuKit.col(20)
	all.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	all.offset_left = MenuKit.GAP
	all.offset_right = -MenuKit.GAP
	all.offset_top = 44
	all.offset_bottom = -92
	add_child(all)
	var head := MenuKit.row(30)
	var won := winner == mine
	var draw := winner != 0 and winner != 1
	var words := MenuKit.col(0)
	words.size_flags_horizontal = SIZE_EXPAND_FILL
	words.add_child(MenuKit.caps("%s on %s%s" % [MenuText.mode(mode).name, MenuText.MAP_NAME, "" if best < 2 else ", best of %d" % best]))
	var big: String = "DRAW" if draw else ("VICTORY" if won else "DEFEAT")
	if last and not draw:
		big = "SERIES WON" if won else "SERIES LOST"
	var title := MenuKit.words(big, "Giant", UiKit.INK if draw else (UiKit.MINT if won else MenuKit.side(1)))
	title.add_theme_font_size_override("font_size", 132)
	words.add_child(title)
	head.add_child(words)
	var score: Array = r.get("score", [0, 0])
	head.add_child(_tally("Score", score[mine], score[1 - mine]))
	if best > 1:
		head.add_child(_tally("Series", wins[mine], wins[1 - mine]))
	all.add_child(head)

	var tables := MenuKit.row(24)
	for k in 2:
		tables.add_child(_table(mine if k == 0 else 1 - mine, k, mode, r.get("players", [])))
	all.add_child(tables)
	all.add_child(MenuKit.space())

	var act := MenuKit.row(20)
	if next >= 0:
		var n := MenuKit.slate()
		var h := MenuKit.row(16)
		h.add_child(MenuKit.image("mark-%d.svg" % next, Vector2(44, 46)))
		var v := MenuKit.col(0)
		v.add_child(MenuKit.caps("Next: match %d of %d" % [int(wins[0]) + int(wins[1]) + 1, best]))
		v.add_child(MenuKit.words(MenuText.mode(next).name.to_upper(), "Head"))
		h.add_child(v)
		n.add_child(h)
		act.add_child(n)
	_status = MenuKit.words("", "Fine")
	_status.size_flags_horizontal = SIZE_EXPAND_FILL
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	act.add_child(_status)
	act.add_child(MenuKit.button("Leave", back))
	_go = MenuKit.button("Ready" if next >= 0 else "To the lobby", _press, "Go")
	_go.custom_minimum_size = Vector2(300, 76)
	act.add_child(_go)
	for c: Control in act.get_children():
		c.size_flags_vertical = SIZE_SHRINK_END
	all.add_child(act)
	foot()
	first = _go

func _tally(what: String, ours: Variant, theirs: Variant) -> Control:
	var p := MenuKit.slate()
	p.size_flags_vertical = SIZE_SHRINK_END
	var v := MenuKit.col(0)
	var c := MenuKit.caps(what)
	c.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(c)
	var r := MenuKit.row(18)
	r.alignment = BoxContainer.ALIGNMENT_CENTER
	for k in 2:
		var d := MenuKit.words(str(int(ours if k == 0 else theirs)), "Digits", MenuKit.side(k))
		d.add_theme_font_size_override("font_size", 64)
		r.add_child(d)
		if k == 0:
			var l := ColorRect.new()
			l.color = Color(1, 1, 1, 0.25)
			l.custom_minimum_size = Vector2(2, 40)
			l.size_flags_vertical = SIZE_SHRINK_CENTER
			r.add_child(l)
	v.add_child(r)
	p.add_child(v)
	p.custom_minimum_size.x = 230
	return p

static func _extra(mode: int) -> Array:
	match mode:
		0: return [["Hill", func(p: Dictionary) -> String: return "%d:%02d" % [int(p.get("obj_a", 0)) / 60, int(p.get("obj_a", 0)) % 60]]]
		1: return [["Plants", func(p: Dictionary) -> String: return str(int(p.get("obj_a", 0)))], ["Defuses", func(p: Dictionary) -> String: return str(int(p.get("obj_b", 0)))]]
		5: return [["Captures", func(p: Dictionary) -> String: return str(int(p.get("obj_a", 0)))], ["Stops", func(p: Dictionary) -> String: return str(int(p.get("obj_b", 0)))]]
	return []

func _table(t: int, k: int, mode: int, players: Array) -> Control:
	var p := MenuKit.slate()
	p.size_flags_horizontal = SIZE_EXPAND_FILL
	p.custom_minimum_size.x = 600
	var v := MenuKit.col(4)
	var h := MenuKit.row(12)
	h.add_child(MenuKit.image(MenuPeople.crest(app, t), Vector2(38, 38), MenuKit.side(k)))
	h.add_child(MenuKit.words(MenuPeople.team_name(app, t).to_upper(), "Head"))
	v.add_child(h)
	var cols: Array = [["Score", func(q: Dictionary) -> String: return str(int(q.get("score", 0)))], ["Kills", func(q: Dictionary) -> String: return str(int(q.get("kills", 0)))], ["Deaths", func(q: Dictionary) -> String: return str(int(q.get("deaths", 0)))],
		["Assists", func(q: Dictionary) -> String: return str(int(q.get("assists", 0)))], ["Damage", func(q: Dictionary) -> String: return str(int(q.get("damage", 0)))]] + _extra(mode)
	var heads: Array = [""]
	for c: Array in cols:
		heads.append(c[0])
	v.add_child(_line(heads, false, true))
	var list := players.filter(func(q: Dictionary) -> bool: return int(q.get("team", 0)) == t)
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.get("score", 0)) > int(b.get("score", 0)))
	# Bots that kept a seat warm come last, under a word of their own: what they did is part of how the side did, and they are not four more people.
	var stood_in := list.filter(_stood_in)
	list = list.filter(func(q: Dictionary) -> bool: return not _stood_in(q))
	if list.size() + stood_in.size() > LINES:
		stood_in = [_together(stood_in)]
	for q: Dictionary in list + stood_in:
		if not stood_in.is_empty() and is_same(q, stood_in[0]):
			v.add_child(MenuKit.caps("Stood in"))
		var cells: Array = [str(q.get("name", ""))]
		for c: Array in cols:
			cells.append(c[1].call(q))
		v.add_child(_line(cells, int(q.get("id", -2)) == app.net.my_id, false, q.get("left", false)))
	if list.is_empty() and stood_in.is_empty():
		v.add_child(MenuKit.words("Nobody", "Fine"))
	p.add_child(v)
	return p

static func _stood_in(q: Dictionary) -> bool:
	return q.get("bot", false) and q.get("left", false)

static func _together(all: Array) -> Dictionary:
	var sum := { "name": "%d bots" % all.size(), "bot": true, "left": true }
	for q: Dictionary in all:
		for k: String in ["kills", "deaths", "assists", "score", "damage", "obj_a", "obj_b"]:
			sum[k] = int(sum.get(k, 0)) + int(q.get(k, 0))
	return sum

func _line(cells: Array, me: bool, head: bool, gone: bool = false) -> Control:
	var p := PanelContainer.new()
	var b := MenuKit.box(Color(1, 1, 1, 0.13 if me else (0.0 if head else 0.04)))
	b.content_margin_left = 14
	b.content_margin_right = 10
	b.content_margin_top = 2 if head else 9
	b.content_margin_bottom = 2 if head else 9
	p.add_theme_stylebox_override("panel", b)
	var r := MenuKit.row(6)
	for i in cells.size():
		var l := MenuKit.words(cells[i].to_upper() if head else cells[i], "Caps" if head else "Name", null if head else (UiKit.FAINT if gone else (UiKit.INK if i < 2 or me else UiKit.DIM)))
		if head:
			l.add_theme_font_size_override("font_size", 14 if cells.size() < 8 else 13)
		if i == 0:
			MenuKit.cut(l)
		else:
			l.custom_minimum_size.x = 90 if cells.size() < 8 else 84
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		r.add_child(l)
	p.add_child(r)
	return p

func refresh() -> void:
	if app.net.lobby.get("phase", "") == "lobby":
		_go.text = "TO THE LOBBY"
		MenuKit.able(_go, true)
		_status.text = ""

func _press() -> void:
	MenuKit.able(_go, false)
	_status.text = "Waiting for the others"
	take_focus()
	app.to_lobby()

func back() -> void:
	app.ask("Leave?", "You leave the lobby as well.", [["Leave", app.leave], ["Stay", app.back]])
