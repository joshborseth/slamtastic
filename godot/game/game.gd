class_name ClientGame
extends Node3D
## The scene of a match: holds the map, the camera and everything that shows, sounds and plays it, and hands each of them the one `MatchView` that `ClientMatch` fills.
## The menus' `App` puts it up and calls `begin` with what `Net.match_loading` said. It may be called again on the same scene for the next match of a series: then nothing is
## loaded twice. What was loaded also outlasts the scene, for the menus make a new one for every match.
##
## `pilot` is whoever reads the keys, or null when a robot plays (`--robot`). It plays while the match is on and no menu is open.

const EYES := "res://game/eyes.tscn"
const HANDS := "res://actors/hands/hands.tscn"
## The rest, in the order in which they see a frame. Each has `attach(view)`.
const PARTS: PackedStringArray = ["res://actors/soldiers.tscn", "res://fx/fx.tscn", "res://audio/match_sound.tscn", "res://ui/hud/hud.tscn"]

## What of a map has an `Image` inside it, which Godot 4.7.2 must not load on another thread. There the image goes to the renderer by a queue, which lets go of it while it keeps itself locked,
## and letting go of something with a path asks for the lock of the cache. Whoever loads a texture at that moment has that one and wants the queue: then both wait for ever, and the
## loading screen stands still. Seen once in about 250 matches. Here it is loaded at once, without the queue, in forty milliseconds, and the other thread finds it.
## tests/game/test_loading.gd says when there is another one.
const AT_ONCE: PackedStringArray = ["res://maps/%s/light.res", "res://maps/%s/lean.res"]

## Everything loaded so far, by its path.
static var _loaded: Dictionary[String, PackedScene] = {}
static var _at_once: Dictionary[String, Resource] = {}

var view := MatchView.new()
var client: ClientMatch
var pilot: Pilot
var robot: ClientRobot
## Null where the scene of it does not exist.
var eyes: Camera3D
var hands: Node3D
var soldiers: Node
var fx: Node
var sound: Node
var hud: Node
var map_scene: Node
## { map, mode, limit, minutes, ff, game, seat, team } of the match that is on.
var info: Dictionary = {}
## Between `Net.match_began` and the end.
var running: bool = false

var _map_id: String = ""
var _turn: int = 0
## Since when the match stands still, or below 0, and how long it has in all, in seconds.
var _stood: float = -1.0
var _missed: float = 0.0

func _ready() -> void:
	Net.snapshot.connect(_hear)
	Net.match_began.connect(_began)
	Net.match_over.connect(_over)
	Net.left.connect(_left)
	Net.stood_still.connect(_stand)
	Net.lobby_changed.connect(_who)
	App.menu_changed.connect(_menu)

func _exit_tree() -> void:
	_stop()

## Sets a match up. Whoever calls this waits for it, and then tells the server with `Net.loaded()` that we are ready.
func begin(what: Dictionary) -> void:
	_turn += 1
	var turn := _turn
	_stop()
	info = what
	var map := SlamMapData.load_map(info.map)
	if map == null:
		return
	view.map = map
	view.me = info.seat
	view.eyes = info.seat
	view.time = 0.0
	view.put_right = 0
	view.m.copy_from(SlamMatch.new())
	view.m.mode = info.mode
	view.m.limit = info.limit
	view.m.thing_by = 99
	view.m.worker = 99
	view.m.zone_team = 3
	# As it will begin, so that the first picture, which comes before the first news, has no empty clock.
	view.m.phase_t = 6.0
	view.m.clock = SlamK.ROUND if NetModes.in_rounds(info.mode) else info.minutes * 60.0
	view.m.zone_t = SlamK.HILL
	view.m.lives_a = SlamK.LIVES
	view.m.lives_b = SlamK.LIVES
	for q in view.projs:
		q.on = 0
	_line_up()
	if _map_id != info.map:
		if map_scene != null:
			map_scene.free()
		at_once(info.map)
		map_scene = await _make("res://maps/%s/%s.tscn" % [info.map, info.map], self)
		_map_id = info.map
		# One floor under everything: whoever needs the map's own light finds it there first.
		if map_scene != null:
			move_child(map_scene, 0)
	if eyes == null:
		eyes = await _make(EYES, self)
		if eyes == null:
			eyes = Camera3D.new()
			add_child(eyes)
		hands = await _make(HANDS, eyes)
		var made: Array[Node] = []
		for path in PARTS:
			made.append(await _make(path, self))
		soldiers = made[0]
		fx = made[1]
		sound = made[2]
		hud = made[3]
		if turn != _turn:
			return
		# The camera that looks back at the fallen asks the soldiers where they lie.
		if soldiers != null and "body_of" in eyes:
			eyes.set("body_of", _lies)
		# A step is heard when a foot comes down.
		if soldiers != null and sound != null and soldiers.has_signal("stepped") and sound.has_method("foot"):
			soldiers.connect("stepped", sound.foot)
		for part: Node in [eyes, hands, soldiers, fx, sound, hud]:
			if part != null and part.has_method("attach"):
				part.call("attach", view)
	# The HUD and the soldiers look for whoever holds the picture.
	eyes.make_current()
	# The voice of the match says who is ahead in the series.
	var series: Dictionary = Net.lobby.get("series", {})
	if sound != null and sound.has_method("series") and not series.is_empty():
		sound.call("series", series.wins[0], series.wins[1], series.modes.size())
	view.began.emit()
	if map_scene != null:
		await MatchWarm.run(self, info.map)
	if turn != _turn or not is_inside_tree():
		return
	if ClientRobot.wanted():
		robot = ClientRobot.new(view, map, view.me)
	elif pilot == null:
		pilot = Pilot.new()
		add_child(pilot)
	client = ClientMatch.new(view, map, view.me, robot if robot != null else pilot, Net.send_commands)

## Loads what of a map has to be loaded by this thread, and keeps it.
static func at_once(id: String) -> void:
	for each in AT_ONCE:
		var path := each % id
		if not _at_once.has(path) and ResourceLoader.exists(path):
			_at_once[path] = load(path)

## A scene out of its file, under `parent`, or null if there is none yet. Loads on another thread, so the loading screen goes on.
func _make(path: String, parent: Node) -> Node:
	if not _loaded.has(path):
		if not ResourceLoader.exists(path):
			return null
		ResourceLoader.load_threaded_request(path)
		while ResourceLoader.load_threaded_get_status(path) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			await get_tree().process_frame
		var got := ResourceLoader.load_threaded_get(path) as PackedScene
		if got == null:
			push_error("%s cannot be loaded" % path)
			return null
		_loaded[path] = got
	var made := _loaded[path].instantiate()
	parent.add_child(made)
	return made

## Behind the loading screen everybody stands where they may begin, so that whatever is needed to draw them is there before the first picture somebody sees.
func _line_up() -> void:
	_who()
	var people: Dictionary[int, Dictionary] = {}
	for p: Dictionary in Net.lobby.get("people", []):
		people[p.seat] = p
	var spots: Array = view.map.spots.filter(func(s: SlamSpot) -> bool: return s.kind == (SlamK.S_ROUND_SPAWN if NetModes.in_rounds(info.mode) else SlamK.S_SPAWN))
	for i in SlamK.SEATS:
		var q := view.seats[i]
		q.copy_from(SlamPlayer.new())
		q.team = i / NetRoom.SIDE
		if i == info.seat:
			q.team = info.team
		if not people.has(i) and i != info.seat:
			continue
		q.active = 1
		q.alive = 1
		q.hp = 100.0
		q.height = 1.8
		q.ground = 1
		q.main = people[i].gun if people.has(i) else SlamK.RIPSAW
		q.second = SlamK.SIDEKICK
		q.ammo_a = SlamGuns.gun(q.main).mag
		q.ammo_b = SlamGuns.gun(q.second).mag
		var ours := spots.filter(func(s: SlamSpot) -> bool: return s.team == q.team)
		if not ours.is_empty():
			var s: SlamSpot = ours[i % NetRoom.SIDE % ours.size()]
			q.x = s.x
			q.y = s.y
			q.z = s.z
			q.yaw = s.yaw

## Who sits where, and what both sides are called.
func _who() -> void:
	if info.is_empty() or Net.lobby.is_empty():
		return
	view.team_names = PackedStringArray(Net.lobby.get("team_names", view.team_names))
	view.names.fill("")
	view.bots.fill(0)
	for p: Dictionary in Net.lobby.get("people", []):
		view.names[p.seat] = p.name
		view.bots[p.seat] = 1 if p.bot else 0

## Where the soldier of a seat is drawn, for the camera that looks back at the fallen. Null if nobody is drawn there.
func _lies(seat: int) -> Variant:
	var list: Array = soldiers.get("list")
	if list == null or seat < 0 or seat >= list.size() or list[seat] == null or not list[seat].visible:
		return null
	return (list[seat] as Soldier).lies_at()

## Net writes them into the lobby every second, without a word about it.
func _pings() -> void:
	view.ping = Net.ping
	view.pings.fill(0)
	for p: Dictionary in Net.lobby.get("people", []):
		view.pings[p.seat] = maxi(0, p.ping)

func _began() -> void:
	running = true
	_menu(App.menu_open)

func _menu(open: bool) -> void:
	if pilot != null:
		pilot.playing = running and not open

## The server goes on telling for a while how everybody stands there, and so do we.
func _over(_result: Dictionary) -> void:
	running = false
	_menu(true)

func _left(_why: String) -> void:
	# Also out of a `begin` that is still on its way.
	_turn += 1
	_stop()

func _stop() -> void:
	_stand(false)
	running = false
	_menu(true)
	if client != null:
		client.close()
		client = null
	if robot != null:
		robot.close()
		robot = null

## The match stands still and so does everything in it, or it goes on as if no time had gone by.
func _stand(on: bool) -> void:
	if on == (_stood >= 0.0):
		return
	if on:
		_stood = now()
	else:
		_missed = Time.get_ticks_usec() / 1000000.0 - _stood
		_stood = -1.0
	process_mode = Node.PROCESS_MODE_DISABLED if on else Node.PROCESS_MODE_INHERIT

## The clock of the match, in seconds. It stands while the match does.
func now() -> float:
	return _stood if _stood >= 0.0 else Time.get_ticks_usec() / 1000000.0 - _missed

func _hear(bytes: PackedByteArray) -> void:
	if client != null:
		client.hear(bytes, now())

func _process(dt: float) -> void:
	if client == null or client.last == null:
		return
	_pings()
	if eyes.has_method("choose"):
		view.eyes = eyes.call("choose")
	else:
		view.eyes = view.me if view.mine().alive else -1
	client.frame(now(), dt)
