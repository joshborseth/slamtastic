extends Node
## Somebody at the menus, without a screen: the real `App`, the real scene of a match, and with `--robot` a robot at the keys. tools/godot/trouble.py starts several of them,
## tells them what to do and asks them how they are, to see what happens when people come late, when lines break and when programs die.
##
##   godot --headless --path godot res://tests/net/guest.tscn -- --robot --ear 41000 --name Ada
##
## It listens on that UDP port of this computer and answers every line with how it is, as JSON: "how" asks nothing else, and then there are
## "join <address>", "rejoin" (the first choice of the question that is open), "host <port>", "setup <json>", "ready", "start", "stop", "leave", "quit", "version <text>".

var _ear := PacketPeerUDP.new()
var _name: String = "Guest"
## Every place we have been at, one after the other, and every question or sentence that was shown.
var _way: PackedStringArray = []
var _told: PackedStringArray = []
var _last: MenuPage
var _deaths: int = 0

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	Engine.max_fps = 60
	_name = args[args.find("--name") + 1]
	Settings.put("name", _name)
	App.shortest = 0.0
	App.start(self)
	if _ear.bind(int(args[args.find("--ear") + 1]), "127.0.0.1") != OK:
		printerr("nobody can talk to me")
		get_tree().quit(2)
	print("GUEST is here")

func _process(_dt: float) -> void:
	if _way.is_empty() or _way[-1] != App.at:
		_way.append(App.at)
		print("GUEST %.1f s: %s" % [Time.get_ticks_msec() / 1000.0, App.at])
	var page := App.page()
	if page != _last:
		_last = page
		if page != null and page.args.has("text"):
			_told.append(page.args.text)
			print("GUEST %.1f s is told: %s" % [Time.get_ticks_msec() / 1000.0, page.args.text])
	while _ear.get_available_packet_count() > 0:
		var line := _ear.get_packet().get_string_from_utf8()
		_ear.set_dest_address(_ear.get_packet_ip(), _ear.get_packet_port())
		_do(line.get_slice(" ", 0), line.substr(line.find(" ") + 1))
		_ear.put_packet(JSON.stringify(_how()).to_utf8_buffer())

func _do(what: String, more: String) -> void:
	match what:
		"join":
			App.join(more)
		"rejoin":
			(App.page().first as Button).pressed.emit()
		"host":
			# As App.host_match does it, which always takes the same port.
			App._begin(func() -> Error: return Net.host(int(more), _name), "No.")
		"setup":
			Net.set_setup(JSON.parse_string(more))
		"ready":
			Net.set_ready(true)
		"start":
			Net.start()
		"stop":
			Net.stop()
		"version":
			ProjectSettings.set_setting("application/config/version", more)
		"leave":
			App.leave()
		"quit":
			App.quit()

func _how() -> Dictionary:
	var out := { "at": App.at, "page": str(App.page().name) if App.page() != null else "", "way": _way, "told": _told, "host": Net.is_host, "ping": Net.ping,
		"people": Net.lobby.get("people", []).filter(func(p: Dictionary) -> bool: return not p.bot).map(func(p: Dictionary) -> String: return p.name),
		"seats": Net.lobby.get("people", []).size(), "phase": Net.lobby.get("phase", ""), "mode": App.info.get("mode", -1), "team": App.me().get("team", -1),
		"result": App.result.get("score", []), "players": App.result.get("players", []), "id": Net.my_id, "listeners": Net.snapshot.get_connections().size(), "nodes": get_tree().get_node_count() }
	var g := App._game as ClientGame if is_instance_valid(App._game) else null
	if g != null and g.client != null and g.client.last != null:
		var c := g.client
		out.merge({ "tick": c.last.tick, "steps": c.steps, "ack": c.last.ack, "seat": c.me, "active": c.last.own.active, "mine": MatchHost.COUNTS.map(func(f: StringName) -> int: return c.last.own.get(f)), "score": [c.last.m.score_a, c.last.m.score_b],
			"bodies": c.last.seen.filter(func(p: SlamPlayer) -> bool: return p.active == 1).size(), "stuck": c.stuck(), "names": Array(g.view.names), "far": c.far_fixes })
	return out
