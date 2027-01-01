extends MenuPage
## Who plays on which side, what is played, one's class and the chat. The host sets everything up; the others say when they are ready.

var _seats: Array[SeatRow] = []
var _names: Array[Label] = []
var _crests: Array[TextureRect] = []
var _joins: Array[Button] = []
var _bots: Array[Button] = []
var _rows: Dictionary = {}
var _cards: Array[ClassCard] = []
var _games: HBoxContainer
var _log: RichTextLabel
var _write: MenuField
var _go: Button
var _status: Label
var _lines: int = -1
var _shown_games: Array = []
var _host: bool = false

func hints() -> Array:
	return [["accept", "Select"], ["start", "Start match" if app.net.is_host else ("Not ready" if app.me().get("ready", false) else "Ready")], ["cancel", "Leave"]]

func build() -> void:
	_host = app.net.is_host
	picture("foundry.webp", 0.28)
	heading("Practice" if app.alone else "Lobby", _address() if _host and not app.alone else null)
	var all := MenuKit.col(22)
	body(122).add_child(MenuKit.fill(all))
	var top := MenuKit.row(28)
	top.add_child(_team(0))
	top.add_child(_setup())
	top.add_child(_team(1))
	all.add_child(top)
	var low := MenuKit.row(28)
	low.add_child(_classes())
	low.add_child(_chat())
	low.size_flags_vertical = SIZE_EXPAND_FILL
	all.add_child(low)
	var act := MenuKit.row(24)
	_status = MenuKit.words("", "Fine")
	_status.size_flags_horizontal = SIZE_EXPAND_FILL
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	act.add_child(_status)
	_go = MenuKit.button("Start match" if _host else "Ready", _press, "Go")
	_go.custom_minimum_size = Vector2(320, 70)
	act.add_child(_go)
	all.add_child(act)
	foot()
	first = _rows["mode"] if _host and not app.alone else _go

func _address() -> Control:
	var r := MenuKit.row(14)
	r.add_child(MenuKit.caps("Friends join with"))
	var all: PackedStringArray = app.addresses if not app.addresses.is_empty() else own_addresses()
	var mine: String = all[0]
	r.add_child(MenuKit.words(" or ".join(all), "Name"))
	var b := MenuKit.button("Copy", func() -> void: pass)
	b.pressed.connect(func() -> void:
		DisplayServer.clipboard_set(mine)
		b.text = "COPIED")
	r.add_child(b)
	return r

## This computer as the others in the same house reach it, and as friends far away do who share a private network (Tailscale and its like) with it.
static func own_addresses() -> PackedStringArray:
	var near := ""
	var far := ""
	var any := ""
	for a in IP.get_local_addresses():
		if a.contains(":") or a.begins_with("127.") or a.begins_with("169.254."):
			continue
		var parts := a.split(".")
		if parts[0] == "100" and int(parts[1]) in range(64, 128):
			far = a
		elif a.begins_with("192.168.") and not near.begins_with("192.168."):
			near = a
		elif a.begins_with("10.") and near == "":
			near = a
		elif any == "":
			any = a
	if near == "":
		near = any
	var out: PackedStringArray = []
	for a: String in [near, far]:
		if a != "":
			out.append(a)
	return out if not out.is_empty() else PackedStringArray(["127.0.0.1"])

func _team(t: int) -> Control:
	var c := MenuKit.col(8)
	c.custom_minimum_size.x = 400
	var h := MenuKit.row(12)
	var crest := MenuKit.image("vanguard.svg", Vector2(46, 46))
	var n := MenuKit.words("", "Head")
	h.add_child(crest)
	h.add_child(n)
	if t == 1:
		h.move_child(crest, 1)
		h.alignment = BoxContainer.ALIGNMENT_END
	c.add_child(h)
	_crests.append(crest)
	_names.append(n)
	for i in 4:
		var s := SeatRow.make(_pick if _host else Callable())
		s.name = "Seat%d" % (t * 4 + i)
		s.flipped = t == 1
		c.add_child(s)
		_seats.append(s)
	var r := MenuKit.row(8)
	var j := MenuKit.button("Join", func() -> void: app.net.set_team(t))
	j.size_flags_horizontal = SIZE_EXPAND_FILL
	r.add_child(j)
	_joins.append(j)
	var b := MenuKit.button("Add bot", func() -> void: app.net.add_bot(t))
	b.size_flags_horizontal = SIZE_EXPAND_FILL
	b.visible = _host
	r.add_child(b)
	_bots.append(b)
	c.add_child(r)
	return c

func _setup() -> Control:
	var p := MenuKit.slate()
	p.size_flags_horizontal = SIZE_EXPAND_FILL
	var v := MenuKit.col(6)
	var modes: Array = []
	for m in MenuText.MODE_ORDER:
		modes.append([MenuText.mode(m).name, m])
	_row(v, "mode", { "label": "Mode", "kind": "pick", "options": modes })
	_row(v, "best", { "label": "Series", "kind": "pick", "options": [["One match", 1], ["Best of 3", 3], ["Best of 5", 5]] })
	_row(v, "limit", { "label": "Play to", "kind": "number", "from": 1, "to": 500, "step": 1, "as": "%d" })
	_row(v, "minutes", { "label": "Time", "kind": "number", "from": 2, "to": 20, "step": 1, "as": "%d min" })
	_row(v, "ff", { "label": "Friendly fire", "kind": "flag" })
	_row(v, "bots", { "label": "Bots fill empty seats", "kind": "flag" })
	_row(v, "skill", { "label": "Bots are", "kind": "pick", "options": [["Recruits", 0], ["Regulars", 1], ["Hardened", 2], ["Veterans", 3]] })
	_games = MenuKit.row(6)
	_games.custom_minimum_size.y = 54
	v.add_child(_games)
	p.add_child(v)
	return p

func _row(v: Container, key_: String, spec: Dictionary) -> void:
	var now: Variant = app.net.lobby.get("setup", {}).get(key_, 0)
	var r := MenuRow.make(spec, now, func(to: Variant) -> void: app.net.set_setup({ key_: int(to) if to is float else to }))
	r.name = "Set_" + key_
	r.fixed = not _host
	r.custom_minimum_size.y = 48
	v.add_child(r)
	_rows[key_] = r

func _classes() -> Control:
	var v := MenuKit.col(10)
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	var h := MenuKit.row(14)
	h.add_child(MenuKit.caps("Your class", UiKit.INK))
	var also := MenuKit.words("All have: %s" % MenuText.ALSO, "Small")
	h.add_child(also)
	v.add_child(h)
	var r := MenuKit.row(10)
	for g in MenuText.GUNS:
		var c := ClassCard.make(g, app.choose_gun)
		r.add_child(c)
		_cards.append(c)
	v.add_child(r)
	return v

func _chat() -> Control:
	var p := MenuKit.slate()
	p.custom_minimum_size.x = 560
	var v := MenuKit.col(8)
	p.add_child(v)
	v.add_child(MenuKit.caps("Chat", UiKit.INK))
	_log = RichTextLabel.new()
	_log.bbcode_enabled = false
	_log.scroll_following = true
	_log.focus_mode = FOCUS_NONE
	_log.size_flags_vertical = SIZE_EXPAND_FILL
	_log.custom_minimum_size.y = 90
	_log.add_theme_font_size_override("normal_font_size", 18)
	_log.add_theme_font_size_override("bold_font_size", 18)
	v.add_child(_log)
	_write = MenuField.make(app, "Chat", "", "Say something", 120, _say)
	_write.keep_editing_on_text_submit = true
	_write.add_theme_font_size_override("font_size", 19)
	v.add_child(_write)
	return p

func _say(t: String) -> void:
	_write.text = ""
	if t.strip_edges() != "":
		app.net.chat(t.strip_edges())

func refresh() -> void:
	var l: Dictionary = app.net.lobby
	if l.is_empty():
		return
	# Whoever becomes the host gets everything a host has.
	if app.net.is_host != _host:
		app.go.call_deferred("lobby")
		return
	var my := MenuPeople.my_team(app)
	var by_seat: Dictionary = {}
	for p: Dictionary in l.people:
		by_seat[int(p.seat)] = p
	for t in 2:
		_names[t].text = MenuPeople.team_name(app, t).to_upper()
		_crests[t].texture = MenuKit.pic(MenuPeople.crest(app, t))
		_crests[t].modulate = MenuPeople.colour(app, t)
		var full := true
		for i in 4:
			var s := _seats[t * 4 + i]
			var p: Dictionary = by_seat.get(t * 4 + i, {})
			if p.is_empty() or p.get("bot", false):
				full = full and not p.is_empty()
			s.empty = "A bot fills this seat" if l.setup.get("bots", false) else "Open"
			s.show_person(p, int(p.get("id", -1)) == app.net.my_id, MenuPeople.colour(app, t))
			if _host:
				s.focus_mode = FOCUS_NONE if p.is_empty() else FOCUS_ALL
		var folk := MenuPeople.on_team(app, t).filter(func(p: Dictionary) -> bool: return not p.get("bot", false)).size()
		_joins[t].text = "YOUR TEAM" if t == my else "JOIN %s" % MenuPeople.team_name(app, t).to_upper()
		MenuKit.able(_joins[t], t != my and folk < 4)
		MenuKit.able(_bots[t], not full)
	var mode := int(l.setup.mode)
	var m := MenuText.mode(mode)
	_rows.limit.spec.merge({ "from": m.from, "to": m.to, "step": m.step, "default": m.limit, "words": func(v: float) -> String: return MenuText.limit(mode, int(v)) }, true)
	_rows.limit.spec.label = "Play to" if int(l.setup.best) < 2 else "First match to"
	_rows.minutes.visible = m.minutes > 0
	_rows.minutes.spec.label = "Time" if int(l.setup.best) < 2 else "First match lasts"
	for k: String in _rows:
		_rows[k].show_value(l.setup.get(k, _rows[k].value))
		_rows[k].queue_redraw()
	_rows.skill.visible = l.setup.get("bots", false) or by_seat.values().any(func(p: Dictionary) -> bool: return p.get("bot", false))
	_show_games(l)
	var gun := int(app.me().get("gun", 0))
	for c in _cards:
		c.show_as(c.gun == gun, MenuPeople.taken(app, c.gun))
	if _lines != app.said.size() or app.said.size() >= 60:
		_lines = app.said.size()
		_log.clear()
		if app.said.is_empty():
			_log.push_color(UiKit.FAINT)
			_log.add_text("Nobody has said anything yet.")
			_log.pop()
		for s: Array in app.said:
			if s[0] != "":
				_log.push_bold()
				_log.add_text(s[0] + "  ")
				_log.pop()
				_log.push_color(UiKit.DIM)
			else:
				_log.push_color(UiKit.FAINT)
			_log.add_text(s[1] + "\n")
			_log.pop()
	var wait: Array = []
	for p: Dictionary in l.people:
		if not p.get("bot", false) and not p.get("ready", false) and not p.get("host", false):
			wait.append(str(p.name))
	var ready_: bool = app.me().get("ready", false)
	if _host:
		_status.text = "" if app.alone else ("Alone so far. You can start against bots." if MenuPeople.on_team(app, 0).size() + MenuPeople.on_team(app, 1).size() < 2 else ("Everybody is ready" if wait.is_empty() else "Not ready: %s" % (", ".join(wait) if wait.size() < 4 else "%d players" % wait.size())))
	else:
		_go.text = "NOT READY" if ready_ else "READY"
		_go.theme_type_variation = "" if ready_ else "Go"
		_status.text = "Waiting for the host to start" if ready_ else "Say when you are ready"
	show_hints()

## What is played one after the other, and who has won so far.
func _show_games(l: Dictionary) -> void:
	var modes: Array = l.get("series", {}).get("modes", [l.setup.mode])
	if modes == _shown_games:
		return
	_shown_games = modes.duplicate()
	MenuKit.clear(_games)
	for i in modes.size():
		var p := PanelContainer.new()
		var b := MenuKit.box(Color(1, 1, 1, 0.04), UiKit.EDGE, 1)
		b.content_margin_left = 10
		b.content_margin_right = 10
		p.add_theme_stylebox_override("panel", b)
		p.size_flags_horizontal = SIZE_EXPAND_FILL
		var r := MenuKit.row(10)
		r.alignment = BoxContainer.ALIGNMENT_CENTER
		r.add_child(MenuKit.image("mark-%d.svg" % int(modes[i]), Vector2(24, 26)))
		r.add_child(MenuKit.words(MenuText.mode(int(modes[i])).short if modes.size() > 1 else MenuText.line(int(modes[i]), int(l.setup.limit)), "Name" if modes.size() > 1 else "Small"))
		p.add_child(r)
		_games.add_child(p)

func _pick(s: SeatRow) -> void:
	var p := s.person
	if p.is_empty():
		return
	var id := int(p.id)
	var other := 1 - int(p.team)
	var do: Array = [["To %s" % MenuPeople.team_name(app, other), func() -> void: app.net.move(id, other)]]
	if p.get("bot", false):
		do.append(["Remove", func() -> void: app.net.remove_bot(int(p.seat))])
	elif id != app.net.my_id:
		do.append(["Kick", func() -> void: app.net.kick(id)])
	do.append(["Cancel", app.back])
	app.ask(str(p.name), "", do)

func _press() -> void:
	if _host:
		app.net.start()
	else:
		app.net.set_ready(not app.me().get("ready", false))

func key(e: InputEvent) -> bool:
	if (e is InputEventKey and e.keycode == KEY_F5 and not e.echo) or (e is InputEventJoypadButton and e.button_index == JOY_BUTTON_START):
		MenuKit.sound("select")
		_press()
		return true
	return false

func back() -> void:
	if app.alone:
		app.leave()
		return
	var others: bool = app.net.lobby.get("people", []).any(func(p: Dictionary) -> bool: return not p.get("bot", false) and p.id != app.net.my_id)
	if not (_host and others):
		app.leave()
		return
	app.ask("Close the lobby?", "You are the host, so everybody has to leave with you.", [["Close", app.leave], ["Stay", app.back]])
