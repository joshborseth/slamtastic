class_name MenuScreens
extends RefCounted
## Every screen on its own with a made-up lobby, for pictures and for whoever changes one:
##   godot --path godot -- --screen=lobby
##   godot/tools/shot.sh res://app/main.tscn /abs/out.png 30 1280 720 --screen=lobby

const ALL: PackedStringArray = ["home", "home-first", "join", "wait", "failed", "broken", "lobby", "lobby-guest", "practice", "loading", "loading-control", "classes", "pause", "chat", "results", "results-lost", "results-series", "results-stood-in", "results-stood-in-many", "stand-in", "typer", "bind", "ask",
	"settings", "settings-controller", "settings-keys", "settings-video", "settings-sound", "settings-game", "credits", "credits-godot"]

static func open(host: Node, name: String) -> void:
	var net := MenuFakeNet.new()
	host.add_child(net)
	Settings.path = "user://made_up.cfg"
	Settings._kept = { "name": "Halloran", "net/recent": ["192.168.1.20", "play.example.com:5290", "10.0.0.7"] if name != "home-first" else [] }
	App.addresses = ["192.168.1.20"]
	App.start(host, net, "home")
	if name in ["bind", "settings-keys"]:
		_keys()
	var on := name.get_slice("-", 0)
	match on:
		"home": pass
		"join": App.show_page("join")
		"wait": App.show_page("wait", { "address": "play.example.com" })
		"broken":
			App._joined = "192.168.1.20"
			App.at = "match"
			net.gone("The connection to the server was lost.", true)
		"failed": App.ask("Disconnected", "Could not reach 192.168.1.20. Ask the host whether the lobby is open, and whether port 5290 (UDP) is let through to their computer.")
		"settings":
			App.show_page("settings", { "section": name.get_slice("-", 1).capitalize() if name.contains("-") else "Mouse" })
		"credits":
			App.show_page("credits")
			if name == "credits-godot":
				App.page()._tabs.back().grab_focus()
		"bind":
			App.show_page("settings", { "section": "Keys" })
			App.show_page("bind", { "action": "jump", "slot": 0, "done": func() -> void: pass })
		"typer": App.show_page("typer", { "title": "Your name", "text": "Hallor", "most": 16, "kind": "", "done": func(_t: String) -> void: pass })
		_:
			_lobby(net, name)
			await host.get_tree().process_frame
			_match(net, name)

static func _lobby(net: MenuFakeNet, name: String) -> void:
	App.alone = name == "practice"
	App.at = "joining"
	if name == "practice":
		net.practice("Halloran")
	elif name == "lobby-guest":
		net.join("play.example.com", "Halloran")
	else:
		net.host(5290, "Halloran")
	if name != "practice":
		net.sit("Okafor the Third", 0, 1, { "ready": true })
		net.sit("Lind", 0, 2)
		net.sit("Vasquez", 1, 0, { "ready": true })
		net.sit("Pike", 1, 1, { "ready": true })
		net.sit("Sable", 1, 0, { "bot": true, "ready": true })
		App.said = [["", "Okafor the Third has joined"], ["Okafor the Third", "best of five?"], ["Halloran", "yes, hardpoint first"], ["Vasquez", "ready when you are"]]

static func _match(net: MenuFakeNet, name: String) -> void:
	var on := name.get_slice("-", 0)
	if on == "ask":
		App.page().back()
	if on in ["lobby", "practice", "ask"]:
		return
	net.sit("Marrow", 0, 0, { "bot": true })
	net.sit("Teller", 1, 1, { "bot": true })
	if name == "loading-control":
		net.set_setup({ "mode": 5 })
		net._plan()
	if on == "loading":
		# Stays half way. The lobby says so too: news of a lobby that still waits (its address found late, say) would send the app back there.
		net.lobby.phase = "loading"
		App.game_path = "res://nothing/there.tscn"
		App.info = net.info()
		App.at = "loading"
		App.progress = 0.62
		App.go("loading")
		return
	App.shortest = 0.0
	App.game_path = "res://nothing/there.tscn"
	net.start()
	while App.at != "match":
		await App.get_tree().process_frame
	match on:
		"classes": App.show_page("classes")
		"pause": App.pause()
		"chat": App.show_page("chat")
		"results":
			if name == "results-series":
				net.lobby.series.wins = [2, 1]
				net.lobby.series.game = 3
				App.info.mode = 5
				net.finish(0, [3, 1])
			elif name.begins_with("results-stood-in"):
				# Two sides in which people came and went, in the mode with the most columns.
				App.info.mode = 5
				net.finish(0, [3, 1], [["Bishop", 0], ["Castellan", 1], ["Dace", 1]] + ([["Greer", 1], ["Juno", 1], ["Quill", 0], ["Brandt", 0], ["Ferro", 0], ["Halloran the Bot", 0], ["Ibarra", 0]] if name.ends_with("many") else []))
			else:
				net.finish(1 if name == "results-lost" else 0, [217, 250] if name == "results-lost" else [250, 203])

## Keys to look at while nobody has put any into Godot yet.
static func _keys() -> void:
	if not MenuBinds.actions().is_empty():
		return
	for k: Array in [["forward", KEY_W], ["back", KEY_S], ["left", KEY_A], ["right", KEY_D], ["jump", KEY_SPACE], ["crouch", KEY_C], ["sprint", KEY_SHIFT], ["reload", KEY_R], ["melee", KEY_V], ["lethal", KEY_G], ["tactical", KEY_F], ["use", KEY_E]]:
		var e := InputEventKey.new()
		e.physical_keycode = k[1]
		InputMap.add_action(k[0])
		InputMap.action_add_event(k[0], e)
	var a := InputEventJoypadButton.new()
	a.button_index = JOY_BUTTON_A
	InputMap.action_add_event("jump", a)
