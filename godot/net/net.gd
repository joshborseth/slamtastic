extends Node
## The connection to a server, or the server itself and me in it. Autoload `Net`: the menus and the client's side of a match talk to this and to nothing else in `net/`.
##
## The way through: `host`, `practice` or `join` → `lobby_changed` with phase "lobby" → the host calls `start` → `match_loading`: load the map and call `loaded`
## → `match_began` → `snapshot` sixty times a second and `send_commands` back → `match_over` → after 26 s, or as soon as everybody has called `set_ready(true)`,
## either the next `match_loading` of the series or `lobby_changed` with phase "lobby". Somebody who joins while a match is on gets `match_loading` right away.
##
## Teams are always those of the match that is on. In every other game of a series the sides have changed places: then `team` and `seat` of everybody, `series.wins`
## and `team_names` are turned round together. So `team_names[t]` and `wins[t]` always belong to team `t` of the match, whoever that is.

## `lobby` is new.
signal lobby_changed()
## { map, mode, limit, minutes, ff, game, seat, team }: load the map, then call `loaded()`. `game` counts from 0, `minutes` is 0 for modes in rounds.
signal match_loading(info: Dictionary)
## Everybody is in, or I am if I came late: the match can show. Snapshots come from now on.
signal match_began()
signal snapshot(bytes: PackedByteArray)
## { winner, score: [a, b], players: [{ id, seat, team, name, bot, left, kills, deaths, assists, score, damage, obj_a, obj_b }], series: { wins: [a, b], next: mode or -1 } }.
## `winner` is neither 0 nor 1 for a draw. `left` is for those who went before the end; a bot with `left` stood in for somebody until they came. Nobody who came back is in it twice.
signal match_over(result: Dictionary)
## The connection is gone, with a sentence for the player, or "" if they asked for it.
signal left(why: String)
## The match stands still, or goes on again: see `pause`. Nothing comes meanwhile.
signal stood_still(on: bool)
## A line of the chat. `name` is empty when the server says it.
signal said(name: String, text: String)

## { phase: "lobby" | "loading" | "match" | "results", setup: { map, mode, limit, minutes, ff, best, bots, skill }, series: { wins: [a, b], game, modes: [...] },
## people: [ { id, name, team, seat, ready, gun, bot, host, ping } ] by seat, team_names: [a, b] }, or {} when in none. Pings in it change without `lobby_changed`.
var lobby: Dictionary = {}
var my_id: int = 0
var is_host: bool = false
## How long my line takes there and back, in ms. 0 for whoever hosts.
var ping: int = 0
## What a server knows me by when I come back into a match: then I have my place and my numbers again. Nobody else gets to hear it. Without one I am somebody new each time.
var key: String = ""
## When `left` is emitted: I was in and the line broke, so the server may still be there. False if somebody ended it, or nobody answered.
var broken: bool = false

## How long somebody waits for an answer when they join, and after how long without a word the server is gone: in a match or a lobby, and while anybody loads, in ms.
## The server of somebody who hosts says nothing either while their own computer puts the map up.
var join_ms: int = 12000
var silent_ms: int = 10000
var loading_ms: int = 30000

var _server: NetServer
## The line to the server: in this process, or a pipe.
var _local: NetServer.Link
var _pipe: NetPipe
var _greeted: bool = false
var _address: String = ""
var _since: int = 0
var _heard: int = 0
var _name: String = "Player"
var _gun: int = SlamK.RIPSAW
## The match I am in: its number, whether I have its map, and whether it has begun. What comes before that waits.
var _run: int = -1
var _in: bool = false
var _early: Array[PackedByteArray] = []
## Servers that have said goodbye and wait until everybody has heard it.
var _fading: Array[NetServer] = []
var _service: NetService
var _node_name: StringName = &""

func _ready() -> void:
	# A pause menu must not stop the server for everybody else.
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_physics_priority = -100
	_node_name = name
	renamed.connect(_on_renamed)

# ---- In and out ----

## A server in this process, and me in it. Others reach it on this port, by UDP or by WebSocket.
func host(port: int = NetPipe.PORT, name: String = "") -> Error:
	return _open(port, name)

## The same without a network: alone with bots.
func practice(name: String = "") -> Error:
	return _open(0, name)

func _open(port: int, name: String) -> Error:
	_end()
	for s in _fading:
		s.close()
	_fading.clear()
	var s := NetServer.new()
	if port > 0:
		var err := s.listen(port)
		if err != OK:
			s.close()
			return err
	else:
		s.room.setup = NetModes.usual(1)
		s.room.plan()
	_server = s
	_local = s.local()
	NetServer.prepare(true)
	_hello(name)
	return OK

## "192.168.1.5", "host:5290", "ws://host:5290" or "wss://...". ERR_INVALID_PARAMETER is for what is no address, ERR_CANT_CONNECT for one that leads nowhere.
## With OK either `lobby_changed` or `left` tells how it went.
func join(address: String, name: String = "") -> Error:
	_end()
	if NetPipe.read_address(address).is_empty():
		return ERR_INVALID_PARAMETER
	var p := NetPipe.reach(address)
	if p == null:
		return ERR_CANT_CONNECT
	# Somebody who was about to host and joins instead: the map is still being read for the match they will not have.
	NetServer.prepared()
	_pipe = p
	_address = address.strip_edges()
	_since = Time.get_ticks_msec()
	_heard = _since
	if name != "":
		_name = name
	p.came.connect(func(_id: int) -> void: _hello(""))
	p.got.connect(func(_id: int, bytes: PackedByteArray) -> void: _hear(bytes))
	p.gone.connect(func(_id: int) -> void:
		if _pipe == p:
			_cut())
	return OK

func leave() -> void:
	if not _connected():
		return
	_end()
	broken = false
	lobby_changed.emit()
	left.emit("")

func _connected() -> bool:
	return _pipe != null or _server != null

func _hello(name: String) -> void:
	if name != "":
		_name = name
	_tell({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version", ""), "name": _name, "gun": _gun, "key": key })

## Out of everything, without a word to anybody here.
func _end() -> void:
	if _pipe != null:
		_tell({ "t": "leave" })
		var p := _pipe
		_pipe = null
		p.close()
	if _server != null:
		_server.shut("The host has left, so the game is over.")
		_fading.append(_server)
		_server = null
	_local = null
	_greeted = false
	lobby = {}
	my_id = 0
	is_host = false
	ping = 0
	_run = -1
	_in = false
	_early.clear()

## Nothing comes over the line any more.
func _cut() -> void:
	var was_in := _greeted
	_lost("The connection to the server was lost." if was_in else "Could not reach %s." % _address, was_in)

func _lost(why: String, broke: bool = false) -> void:
	_end()
	broken = broke
	lobby_changed.emit()
	left.emit(why)

# ---- What I want ----

func set_team(team: int) -> void:
	_tell({ "t": "team", "team": team })

## In the lobby: ready to begin. After a match: seen enough of how it went.
func set_ready(on: bool) -> void:
	_tell({ "t": "ready", "on": on })

## The gun I take along from my next life on. Also works before there is a lobby.
func set_class(gun: int) -> void:
	if NetModes.MAINS.has(gun):
		_gun = gun
		_tell({ "t": "gun", "gun": gun })

## My name. `Net.set_name("Josh")` does the same, but goes through the engine (see `_on_renamed`), which takes . : @ / % and " out of it.
func rename(name: String) -> void:
	_name = name
	_tell({ "t": "name", "name": name })

## Every node has a `set_name` of its own, and a script cannot put another one in its place: `Net.set_name("Josh")` gives this node the name.
## So that is taken for what was meant, and the node has its own name back before anybody can miss it.
func _on_renamed() -> void:
	if name == _node_name:
		return
	var wanted := str(name)
	renamed.disconnect(_on_renamed)
	name = _node_name
	_node_name = name
	renamed.connect(_on_renamed)
	rename(wanted)

## Host only, like everything down to `start`: any of { mode, limit, minutes, ff, best, bots, skill }. `bots` fills empty seats when a match begins and when somebody leaves.
func set_setup(changes: Dictionary) -> void:
	_tell({ "t": "setup", "changes": changes })

func add_bot(team: int) -> void:
	_tell({ "t": "bot", "team": team })

func remove_bot(seat: int) -> void:
	_tell({ "t": "unbot", "seat": seat })

func move(id: int, team: int) -> void:
	_tell({ "t": "move", "id": id, "team": team })

func kick(id: int) -> void:
	_tell({ "t": "kick", "id": id })

func start() -> void:
	_tell({ "t": "start" })

## I look at the pause menu, or not any more. If the server is in this process and I am the only person in it, the match stands still until I am back or somebody else
## comes in, and `stood_still` says so. Otherwise it goes on.
func pause(on: bool) -> void:
	_tell({ "t": "pause", "on": on })

## Breaks the match off and brings everybody back into the lobby: `lobby_changed` with phase "lobby", without a `match_over`.
func stop() -> void:
	_tell({ "t": "stop" })

func loaded() -> void:
	_tell({ "t": "loaded", "run": _run })

func chat(text: String) -> void:
	_tell({ "t": "chat", "text": text })

## What `MatchWire.pack_commands` has written.
func send_commands(bytes: PackedByteArray) -> void:
	if not _in:
		return
	var all := PackedByteArray([NetServer.MOVES, _run & 255])
	all.append_array(bytes)
	_send(all, NetPipe.ANY)

func _tell(m: Dictionary) -> void:
	var bytes := PackedByteArray([NetServer.TALK])
	bytes.append_array(var_to_bytes(m))
	_send(bytes, NetPipe.SURE)

func _send(bytes: PackedByteArray, how: int) -> void:
	if _local != null:
		_local.sent.append(bytes)
	elif _pipe != null:
		_pipe.send(1, bytes, how)
		_pipe.flush()

# ---- What the server says ----

func _hear(bytes: PackedByteArray) -> void:
	_heard = Time.get_ticks_msec()
	if bytes.is_empty():
		return
	match bytes[0]:
		NetServer.PING:
			if bytes.size() == 5:
				bytes[0] = NetServer.PONG
				_send(bytes, NetPipe.ANY)
		NetServer.NEWS:
			if bytes.size() < 3 or bytes[1] != _run & 255:
				return
			if _in:
				snapshot.emit(bytes.slice(2))
			elif _early.size() < 30:
				_early.append(bytes.slice(2))
		NetServer.TALK:
			var m: Variant = bytes_to_var(bytes.slice(1))
			if m is Dictionary and m.get("t") is String:
				_told(m)

func _told(m: Dictionary) -> void:
	match m.t:
		"you":
			my_id = m.id
			_greeted = true
		"lobby":
			lobby = m.lobby
			_find_me()
			lobby_changed.emit()
		"pings":
			for p: Dictionary in lobby.get("people", []):
				p.ping = m.ms.get(p.id, p.ping)
			_find_me()
		"load":
			_run = m.run
			_in = false
			_early.clear()
			m.erase("t")
			m.erase("run")
			match_loading.emit(m)
		"began":
			if m.run == _run and not _in:
				_in = true
				match_began.emit()
				var early := _early
				_early = []
				for bytes in early:
					snapshot.emit(bytes)
		"over":
			match_over.emit(m.result)
		"still":
			stood_still.emit(m.on)
		"said":
			said.emit(m.name, m.text)
		"bye":
			_lost(m.why)

func _find_me() -> void:
	for p: Dictionary in lobby.get("people", []):
		if p.id == my_id:
			is_host = p.host
			ping = p.ping
			_gun = p.gun

# ---- Time ----

func _drain() -> void:
	if _pipe != null:
		_pipe.poll()
	while _local != null and not _local.out.is_empty():
		var out := _local.out
		_local.out = []
		for bytes in out:
			if _local != null:
				_hear(bytes)

func _process(_delta: float) -> void:
	if _server != null:
		_server.poll()
	_drain()

func _physics_process(_delta: float) -> void:
	_drain()
	if _service != null:
		_service.step()
	if _server != null:
		_server.step()
		_drain()
	for s: NetServer in _fading.duplicate():
		s.step()
		if s.quiet():
			s.close()
			_fading.erase(s)
	if _pipe == null:
		return
	var now := Time.get_ticks_msec()
	if not _greeted:
		if now - _since > join_ms:
			_cut()
	elif now - _heard > (loading_ms if lobby.get("phase") == "loading" else silent_ms):
		_cut()

func _exit_tree() -> void:
	_end()
	for s in _fading:
		s.close()
	_fading.clear()

# ---- A server without a window ----

## Whether the command line asks for a server: `godot --headless --path godot -- --server`. Then `app/main.gd` calls `serve()` and shows nothing.
func wants_server() -> bool:
	return NetService.wanted()

func serve() -> void:
	_service = NetService.new(get_tree())
	_service.begin()
