class_name MenuFakeNet
extends Node
## Looks like `Net` (net/net.gd) from outside and has no network: for the tests of the menus, for pictures of them, and until the real one is there.
## `told` is everything that was asked of it. `finish` ends the match that is on.

signal lobby_changed()
signal match_loading(info: Dictionary)
signal match_began()
signal match_over(result: Dictionary)
signal left(why: String)
signal said(name: String, text: String)

const BOTS: PackedStringArray = ["Marrow", "Teller", "Bishop", "Okafor", "Lind", "Vasquez", "Pike", "Sable"]

var lobby: Dictionary = {}
var my_id: int = 0
var is_host: bool = false
var ping: int = 0
var key: String = ""
var broken: bool = false
var told: Array[String] = []
## What `host`, `practice` and `join` answer with.
var answer: Error = OK

var _gun: int = 0
var _next: int = 1

func host(port: int = 5290, name: String = "") -> Error:
	told.append("host")
	return _open(name, 5, true)

func practice(name: String = "") -> Error:
	told.append("practice")
	return _open(name, 1, true)

func join(address: String, name: String = "") -> Error:
	told.append("join " + address)
	return _open(name, 5, false)

func _open(name: String, best: int, mine: bool) -> Error:
	if answer != OK:
		return answer
	lobby = { "phase": "lobby", "setup": { "map": "foundry", "mode": 0, "limit": 250, "minutes": 5, "ff": true, "best": best, "bots": true, "skill": 1 }, "series": { "wins": [0, 0], "game": 0, "modes": [] }, "people": [], "team_names": ["Vanguard", "Redline"] }
	_plan()
	if not mine:
		sit("Somebody else", 0, 0, { "host": true })
	my_id = sit(name if name != "" else "Player", 0, _gun, { "host": mine })
	is_host = mine
	lobby_changed.emit.call_deferred()
	return OK

## Puts somebody on a side and returns who they are.
func sit(name: String, team: int, gun: int, more: Dictionary = {}) -> int:
	var taken: Array = lobby.people.map(func(p: Dictionary) -> int: return p.seat)
	for seat in range(team * 4, team * 4 + 4):
		if not taken.has(seat):
			var p := { "id": _next, "name": name, "team": team, "seat": seat, "ready": false, "gun": gun, "bot": false, "host": false, "ping": 18 }
			p.merge(more, true)
			lobby.people.append(p)
			_next += 1
			return p.id
	return -1

func _plan() -> void:
	var first: int = lobby.setup.mode
	var order := [0, 1, 5]
	lobby.series.modes = range(lobby.setup.best).map(func(i: int) -> int: return first if i == 0 else order[(maxi(0, order.find(first)) + i) % 3])

func _who(id: int) -> Dictionary:
	for p: Dictionary in lobby.get("people", []):
		if p.id == id:
			return p
	return {}

func leave() -> void:
	told.append("leave")
	if lobby.is_empty():
		return
	gone("")

## I have left, or was sent away, or with `broke` the line is cut.
func gone(why: String, broke: bool = false) -> void:
	broken = broke
	lobby = {}
	is_host = false
	my_id = 0
	lobby_changed.emit()
	left.emit(why)

func set_team(team: int) -> void:
	told.append("team %d" % team)
	move(my_id, team)

func set_ready(on: bool) -> void:
	told.append("ready %s" % on)
	if not lobby.is_empty():
		_who(my_id).ready = on
		lobby_changed.emit()
		if lobby.phase == "results" and on:
			after()

func set_class(gun: int) -> void:
	told.append("gun %d" % gun)
	_gun = gun
	if not lobby.is_empty():
		_who(my_id).gun = gun
		lobby_changed.emit()

@warning_ignore("native_method_override")
func set_name(name: StringName) -> void:
	if lobby.is_empty():
		super.set_name(name)
		return
	told.append("name %s" % name)
	_who(my_id).name = str(name)
	lobby_changed.emit()

func set_setup(changes: Dictionary) -> void:
	told.append("setup %s" % changes)
	if changes.has("mode") and changes.mode != lobby.setup.mode:
		lobby.setup.merge({ "limit": MenuText.mode(changes.mode).limit, "minutes": MenuText.mode(changes.mode).minutes }, true)
	lobby.setup.merge(changes, true)
	_plan()
	lobby_changed.emit()

func add_bot(team: int) -> void:
	told.append("bot %d" % team)
	sit(BOTS[lobby.people.size() % BOTS.size()], team, lobby.people.size() % 2, { "bot": true, "ready": true })
	lobby_changed.emit()

func remove_bot(seat: int) -> void:
	told.append("unbot %d" % seat)
	lobby.people = lobby.people.filter(func(p: Dictionary) -> bool: return p.seat != seat)
	lobby_changed.emit()

func move(id: int, team: int) -> void:
	told.append("move %d %d" % [id, team])
	var p := _who(id)
	var taken: Array = lobby.people.map(func(q: Dictionary) -> int: return q.seat)
	for seat in range(team * 4, team * 4 + 4):
		if p.team != team and not taken.has(seat):
			p.team = team
			p.seat = seat
			break
	lobby_changed.emit()

func kick(id: int) -> void:
	told.append("kick %d" % id)
	lobby.people = lobby.people.filter(func(p: Dictionary) -> bool: return p.id != id)
	lobby_changed.emit()

func start() -> void:
	told.append("start")
	lobby.phase = "loading"
	lobby_changed.emit()
	match_loading.emit(info())

func stop() -> void:
	told.append("stop")
	lobby.phase = "lobby"
	lobby_changed.emit()

func info() -> Dictionary:
	var g: int = lobby.series.game
	var mode: int = lobby.series.modes[mini(g, lobby.series.modes.size() - 1)]
	return { "map": "foundry", "mode": mode, "limit": lobby.setup.limit if g == 0 else MenuText.mode(mode).limit, "minutes": lobby.setup.minutes if g == 0 else MenuText.mode(mode).minutes, "ff": lobby.setup.ff, "game": g, "seat": int(_who(my_id).get("seat", 0)), "team": int(_who(my_id).get("team", 0)) }

func loaded() -> void:
	told.append("loaded")
	lobby.phase = "match"
	lobby_changed.emit()
	match_began.emit()

func chat(text: String) -> void:
	told.append("chat " + text)
	said.emit(str(_who(my_id).get("name", "")), text)

## The match that is on ends like this. `stood_in` are bots who are not here any more: [name, team].
func finish(winner: int, score: Array, stood_in: Array = []) -> void:
	lobby.phase = "results"
	if winner >= 0:
		lobby.series.wins[winner] += 1
		lobby.series.game += 1
	var over: bool = lobby.setup.best < 2 or maxi(lobby.series.wins[0], lobby.series.wins[1]) * 2 > lobby.setup.best
	var players: Array = []
	var dice := RandomNumberGenerator.new()
	dice.seed = 4
	var all: Array = lobby.people.duplicate()
	for b: Array in stood_in:
		all.append({ "id": -1, "seat": b[1] * 4, "team": b[1], "name": b[0], "bot": true, "left": true })
	for p: Dictionary in all:
		var k := dice.randi_range(9, 34)
		players.append({ "id": p.id, "seat": p.seat, "team": p.team, "name": p.name, "bot": p.bot, "left": p.get("left", false), "kills": k, "deaths": dice.randi_range(12, 30), "assists": dice.randi_range(1, 12), "score": k * 100 + dice.randi_range(0, 30) * 25, "damage": k * 104 + dice.randi_range(0, 900), "obj_a": dice.randi_range(0, 95), "obj_b": dice.randi_range(0, 4) })
	lobby_changed.emit()
	match_over.emit({ "winner": winner, "score": score, "players": players, "series": { "wins": lobby.series.wins.duplicate(), "next": -1 if over else lobby.series.modes[lobby.series.game] } })

## What the server does once everybody has seen the results: the next match of the series, or the lobby.
func after() -> void:
	var over: bool = lobby.setup.best < 2 or maxi(lobby.series.wins[0], lobby.series.wins[1]) * 2 > lobby.setup.best
	if over:
		lobby.phase = "lobby"
		lobby.series = { "wins": [0, 0], "game": 0, "modes": [] }
		_plan()
		lobby_changed.emit()
	else:
		lobby.phase = "loading"
		lobby_changed.emit()
		match_loading.emit(info())
