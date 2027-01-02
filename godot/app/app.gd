extends Node
## The flow between the screens and the match: menu, lobby, loading, match, results. The pages are in ui/menu/pages/, the network is `Net`.
##
## For whoever builds the match:
##   * The match is res://game/game.tscn. Its root has `func begin(info: Dictionary) -> void`, with what `Net.match_loading` said. It may `await`: once it has returned
##     and two frames have been drawn, the app tells the server that we are ready (`Net.loaded()`). The loading screen stays until `Net.match_began`.
##   * While `App.menu_open` is true the keys and the mouse belong to the menus. `App.menu_changed(open)` says when that changes.
##   * Escape, or Menu on a controller, opens the pause menu, and so does losing the window. `App.pause()` does the same. `App.show_page("classes")` opens the choice of a class, `App.show_page("chat")` a line to write.
##   * When the match is over it stays in the tree behind the results, and is freed when the next one is loaded or one goes back to the lobby.

signal menu_changed(open: bool)
## The controller is in use now, or mouse and keys are.
signal hands_changed(pad: bool)

const GAME := "res://game/game.tscn"
const PAGES := "res://ui/menu/pages/%s_page.gd"
const PORT: int = 5290
## How many addresses are remembered.
const MOST: int = 5
## For so many seconds at most the loading screen waits for the first news of the match.
const NEWS: float = 3.0

## Where we are: "off" (nothing was started), "home", "joining", "lobby", "loading", "match", "results".
var at: String = "off"
## A connection, as in net/net.gd, or a stand-in for it.
var net: Node
var pad: bool = false
var menu_open: bool = false
var _paused: bool = false
## What `match_loading` and `match_over` said last.
var info: Dictionary = {}
var result: Dictionary = {}
## How far the loading is, 0 to 1.
var progress: float = 0.0
## Practice: nobody else can join.
var alone: bool = false
## What the lobby tells the friends of a host to join with. Empty: whatever this computer is called on its networks.
var addresses: PackedStringArray = []
## The chat of this lobby: [name, text].
var said: Array = []
## A loading screen that only flashes is worse than none.
var shortest: float = 1.2
## The scene of the match. Tests put a small one here.
var game_path: String = GAME

var _layer: CanvasLayer
var _root: Control
var _stage: Node
var _game: Node
var _pages: Array[MenuPage] = []
var _pads := MenuPads.new()
var _lines: ChatLines
var _turn: int = 0
var _loading: String = ""
var _since: int = 0
var _address: String = ""
## The address of the server we are or were on, for coming back.
var _joined: String = ""
## Another window has the keys now.
var _away: bool = false
## The results have been seen enough: on to the lobby as soon as there is one.
var _seen: bool = false

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_process(false)
	set_process_input(false)
	set_process_unhandled_input(false)
	# Godot gives a controller no button to choose with and none to go back.
	for w: Array in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]:
		var e := InputEventJoypadButton.new()
		e.button_index = w[1]
		e.device = -1
		if not InputMap.action_has_event(w[0], e):
			InputMap.action_add_event(w[0], e)

## Puts up the menus under `host`. `line` may be a stand-in for the network.
func start(host: Node, line: Node = null, page: String = "home") -> void:
	stop()
	_stage = Node.new()
	_stage.name = "Stage"
	host.add_child(_stage)
	_layer = CanvasLayer.new()
	_layer.name = "Menus"
	_layer.layer = 50
	host.add_child(_layer)
	_root = Control.new()
	_root.theme = load(UiKit.THEME)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_layer.add_child(MenuKit.fill(_root))
	_lines = ChatLines.new()
	_lines.hide()
	_root.add_child(_lines)
	net = line if line != null else get_node_or_null("/root/Net")
	if net == null or not net.has_method("host"):
		net = MenuFakeNet.new()
		host.add_child(net)
	for s: Array in _wires():
		net.connect(s[0], s[1])
	Settings.changed.connect(_setting)
	Input.joy_connection_changed.connect(_plugged)
	set_process(true)
	set_process_input(true)
	set_process_unhandled_input(true)
	at = "home"
	_define()
	if page != "":
		go(page)
		MenuKit.music("menu")

## Takes everything down again.
func stop() -> void:
	if at == "off":
		return
	_turn += 1
	_loading = ""
	for s: Array in _wires():
		if is_instance_valid(net) and net.is_connected(s[0], s[1]):
			net.disconnect(s[0], s[1])
	Settings.changed.disconnect(_setting)
	Input.joy_connection_changed.disconnect(_plugged)
	_pages.clear()
	for n: Node in [_layer, _stage]:
		if is_instance_valid(n):
			n.queue_free()
	_game = null
	set_process(false)
	set_process_input(false)
	set_process_unhandled_input(false)
	at = "off"
	_open(false)

func _wires() -> Array:
	return [["lobby_changed", _lobby_changed], ["match_loading", _match_loading], ["match_began", _match_began], ["match_over", _match_over], ["left", _left], ["said", _said]]

# ---- Pages ----

func page() -> MenuPage:
	return _pages.back() if not _pages.is_empty() else null

## Only this page, and nothing under it.
func go(name: String, args: Dictionary = {}) -> MenuPage:
	_drop()
	return show_page(name, args)

## This page on top of what there is.
func show_page(name: String, args: Dictionary = {}) -> MenuPage:
	var p: MenuPage = load(PAGES % name).new()
	p.name = name.to_pascal_case()
	p.app = self
	p.args = args
	MenuKit.fill(p)
	var under := page()
	if under != null:
		var f := _root.get_viewport().gui_get_focus_owner()
		under.last = f if f != null and under.is_ancestor_of(f) else null
	_pages.append(p)
	_root.add_child(p)
	p.build()
	p.refresh()
	if under != null:
		under.cover(true, not p.over)
	p.take_focus()
	_open(true)
	return p

## Away with the page on top. Under the last one is the match, or nothing.
func back() -> void:
	if _pages.is_empty() or (_pages.size() == 1 and at != "match"):
		return
	var p: MenuPage = _pages.pop_back()
	_root.remove_child(p)
	p.queue_free()
	MenuKit.sound("back")
	if _pages.is_empty():
		_open(false)
		return
	page().cover(false, true)
	page().refresh()
	page().take_focus()

func _drop() -> void:
	for p in _pages:
		_root.remove_child(p)
		p.queue_free()
	_pages.clear()

func _open(on: bool) -> void:
	# Whoever plays alone finds the match where they left it: net/net.gd `pause`. The settings and the classes lie on top of the pause menu.
	var away := at == "match" and _pages.any(func(p: MenuPage) -> bool: return p.name == "Pause")
	if away != _paused:
		_paused = away
		if is_instance_valid(net) and net.has_method("pause"):
			net.pause(away)
	Settings.in_menu = at != "match" and at != "off"
	if is_instance_valid(_lines):
		_lines.writing = on and page() != null and page().name == "Chat"
		_lines.visible = at == "match" and (not on or _lines.writing)
	if on:
		_mouse()
	if on != menu_open:
		menu_open = on
		menu_changed.emit(on)

func _mouse() -> void:
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_HIDDEN if pad else Input.MOUSE_MODE_VISIBLE

## A question, or only something to be told: `choices` are [what stands on the button, what it does].
func ask(title: String, text: String, choices: Array = []) -> void:
	show_page("ask", { "title": title, "text": text, "choices": choices })

# ---- What one can do ----

func host_match() -> void:
	alone = false
	_begin(func() -> Error: return net.host(PORT, _name()), "Cannot host a match. Another program uses port %d, or a match is already hosted on this computer." % PORT)

func practice() -> void:
	alone = true
	_begin(func() -> Error: return net.practice(_name()), "Cannot start the practice match.")

func join(address: String) -> void:
	address = address.strip_edges()
	if address == "":
		MenuKit.sound("nope")
		return
	_address = address
	alone = false
	_begin(func() -> Error: return net.join(address, _name()), "“%s” is not an address. It looks like 192.168.1.20 or play.example.com." % address)
	# The answer may already be there when it comes from this very process.
	if at == "joining":
		show_page("wait", { "address": address })

func _begin(how: Callable, sorry: String) -> void:
	said.clear()
	at = "joining"
	_joined = ""
	net.key = my_key()
	net.set_class(int(Settings.value("gun")))
	var err: Error = how.call()
	if err != OK:
		at = "home"
		_address = ""
		MenuKit.sound("nope")
		ask("That did not work", sorry)

## What a server knows us by when the line broke and we come back: made once, by chance, and told to nobody but the servers we join.
func my_key() -> String:
	if Settings.value("net/key") == "":
		Settings.put("net/key", Crypto.new().generate_random_bytes(16).hex_encode())
	return Settings.value("net/key")

func _name() -> String:
	return str(Settings.value("name"))

## Back to the first page, out of whatever there is.
func leave() -> void:
	at = "home"
	_turn += 1
	_loading = ""
	_address = ""
	_unstage()
	net.leave()
	go("home")
	MenuKit.music("menu")

func quit() -> void:
	if is_instance_valid(net):
		net.leave()
	get_tree().quit()

func choose_gun(gun: int) -> void:
	Settings.put("gun", gun)
	net.set_class(gun)

func pause() -> void:
	if at == "match" and _pages.is_empty():
		show_page("pause")
		MenuKit.sound("open")

func resume() -> void:
	if at == "match":
		_drop()
		_open(false)

## From the results back to the lobby, or as soon as the server has one.
func to_lobby() -> void:
	_seen = true
	if net.lobby.get("phase", "") == "lobby":
		at = "lobby"
		_unstage()
		go("lobby")
		MenuKit.music("menu")
	else:
		net.set_ready(true)

func recent() -> Array:
	return Settings.value("net/recent", [])

func _remember(address: String) -> void:
	var all := recent().duplicate()
	all.erase(address)
	all.push_front(address)
	Settings.put("net/recent", all.slice(0, MOST))

## Me, as the lobby has me, or {}.
func me() -> Dictionary:
	for p: Dictionary in net.lobby.get("people", []):
		if p.id == net.my_id:
			return p
	return {}

# ---- What the network says ----

func _lobby_changed() -> void:
	var phase: String = net.lobby.get("phase", "")
	if phase == "":
		return
	if at == "joining" and _address != "":
		_remember(_address)
		_joined = _address
		_address = ""
	if phase == "lobby" and at in ["joining", "loading", "match"]:
		at = "lobby"
		_turn += 1
		_loading = ""
		_unstage()
		go("lobby")
		MenuKit.music("menu")
		return
	if phase == "lobby" and at == "results" and _seen:
		to_lobby()
		return
	refresh()

func _match_loading(i: Dictionary) -> void:
	info = i
	result = {}
	at = "loading"
	progress = 0.0
	_since = Time.get_ticks_msec()
	_unstage()
	MenuKit.music("")
	_lines.clear()
	go("loading")
	_turn += 1
	if not ResourceLoader.exists(game_path):
		_put_up(load("res://app/stand_in.gd").new(), _turn)
		return
	_loading = game_path
	ResourceLoader.load_threaded_request(game_path)

func _put_up(game: Node, turn: int) -> void:
	progress = 0.95
	# One frame for the screen that says so, before the long one.
	await get_tree().process_frame
	if turn != _turn:
		game.free()
		return
	_game = game
	_stage.add_child(game)
	if game.has_method("begin"):
		await game.call("begin", info)
	# What is drawn for the first time takes longest: better now than in the first fight.
	for i in 2:
		await get_tree().process_frame
	if turn != _turn:
		return
	progress = 1.0
	net.loaded()

func _match_began() -> void:
	if at != "loading":
		return
	var turn := _turn
	var rest := shortest - (Time.get_ticks_msec() - _since) / 1000.0
	if rest > 0.0:
		await get_tree().create_timer(rest).timeout
	# Which side we are on, the clock and what we carry come with the first news: until then the picture would be a guess. But nobody waits for ever.
	var till := Time.get_ticks_msec() + int(NEWS * 1000.0)
	while turn == _turn and not _news() and Time.get_ticks_msec() < till:
		await get_tree().process_frame
	if turn != _turn or at != "loading":
		return
	at = "match"
	_drop()
	_open(false)
	# Whoever went to another window while it loaded keeps their mouse there.
	if _away:
		pause()

## Whether the match has heard from the server. A stand-in for the match never does, and need not.
func _news() -> bool:
	var view: Variant = _game.get("view") if is_instance_valid(_game) else null
	return not view is MatchView or view.time > 0.0

func _match_over(r: Dictionary) -> void:
	# Whoever was still loading has missed it, and sees how it went all the same.
	result = r
	at = "results"
	_seen = false
	# The world stays behind the results, but not the HUD.
	if is_instance_valid(_game):
		for c in _game.find_children("*", "CanvasLayer", true, false):
			c.hide()
	_turn += 1
	_loading = ""
	go("results")
	MenuKit.music("menu")

func _left(why: String) -> void:
	if at == "home" or at == "off":
		return
	if at == "joining" and why.begins_with("Could not reach"):
		why += " Ask the host whether their lobby is open, and whether port %d (UDP) is let through to their computer." % PORT
	var was := at
	at = "home"
	_turn += 1
	_loading = ""
	_address = ""
	_unstage()
	go("home")
	MenuKit.music("menu")
	if why == "":
		return
	if not net.broken or _joined == "":
		ask("Disconnected", why)
		return
	if was == "match":
		why += " If you are back before this game ends, you go on with your score."
	ask("Disconnected", why, [["Rejoin", join.bind(_joined)], ["To the menu", back]])

func _said(name: String, text: String) -> void:
	said.append([name, text])
	if said.size() > 60:
		said.pop_front()
	_lines.say(name, text, _colour_of(name))
	refresh()

## The colour of whoever has this name: mine or theirs.
func _colour_of(name: String) -> Color:
	for p: Dictionary in net.lobby.get("people", []):
		if p.name == name:
			return MenuKit.side(0 if p.team == me().get("team", 0) else 1)
	return UiKit.INK

## Whoever reads the keys (input/pilot.gd) puts them into Godot's InputMap, where the screen for setting them finds them.
func _define() -> void:
	if ResourceLoader.exists("res://input/pilot.gd"):
		load("res://input/pilot.gd").define_actions()

func _setting(key: String) -> void:
	if key in ["pad/layout", "pad/flip"]:
		MenuBinds.another_layout(_define)
	elif key.begins_with("pad/") or key == "input/binds":
		_define()
	if key == "name" and at in ["lobby", "match", "results"]:
		net.set_name(_name())
	refresh()

func refresh() -> void:
	for p in _pages:
		p.refresh()

func _unstage() -> void:
	if is_instance_valid(_game):
		_game.queue_free()
	_game = null

# ---- Time and hands ----

func _process(dt: float) -> void:
	if _loading != "":
		var far: Array = []
		match ResourceLoader.load_threaded_get_status(_loading, far):
			ResourceLoader.THREAD_LOAD_IN_PROGRESS:
				progress = far[0] * 0.9
			ResourceLoader.THREAD_LOAD_LOADED:
				var path := _loading
				_loading = ""
				_put_up((ResourceLoader.load_threaded_get(path) as PackedScene).instantiate(), _turn)
			_:
				_loading = ""
				leave()
				ask("The match cannot be loaded", "A file of the game is broken or missing. Install the game again.")
	if menu_open:
		var way := _pads.held(dt)
		if way != "":
			for down: bool in [true, false]:
				var e := InputEventAction.new()
				e.action = way
				e.pressed = down
				Input.parse_input_event(e)

func _input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and e.relative != Vector2.ZERO:
		MenuKit.moved = Time.get_ticks_msec()
	var was := pad
	if MenuPads.of_pad(e) and (e is InputEventJoypadButton or absf(e.axis_value) > 0.5):
		pad = true
	elif e is InputEventKey or e is InputEventMouseButton or (e is InputEventMouseMotion and e.relative.length() > 2.0):
		pad = false
	if pad != was:
		hands_changed.emit(pad)
		if menu_open:
			_mouse()
		for p in _pages:
			p.show_hints()
	var top := page()
	# Somebody who writes wants the letter, not what the page does with it.
	var f := get_viewport().gui_get_focus_owner()
	if top != null and e.is_pressed() and not (f is LineEdit and f.is_editing()) and top.key(e):
		get_viewport().set_input_as_handled()

func _unhandled_input(e: InputEvent) -> void:
	var start_: bool = e is InputEventJoypadButton and e.button_index == JOY_BUTTON_START and e.pressed
	if _pages.is_empty():
		if at == "match" and (e.is_action_pressed("ui_cancel") and not MenuPads.of_pad(e) or start_ or (InputMap.has_action("pause") and e.is_action_pressed("pause"))):
			get_viewport().set_input_as_handled()
			pause()
		elif at == "match" and InputMap.has_action("chat") and e.is_action_pressed("chat"):
			get_viewport().set_input_as_handled()
			show_page("chat")
	elif start_ and at == "match" and not page().name in ["Ask", "Typer"]:
		# The button that opened the menu closes all of it.
		get_viewport().set_input_as_handled()
		MenuKit.sound("back")
		resume()
	elif e.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		page().back()

## A controller came or went. Whoever played with the one that went, or whose battery is empty, gets the menu and their pointer back.
func _plugged(_device: int, there: bool) -> void:
	if not there and pad and Input.get_connected_joypads().is_empty():
		pad = false
		hands_changed.emit(false)
		pause()
		if menu_open:
			_mouse()
	for p in _pages:
		p.show_hints()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_away = true
		pause()
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN:
		_away = false
	elif what == NOTIFICATION_WM_CLOSE_REQUEST and at != "off" and is_instance_valid(net):
		net.leave()
