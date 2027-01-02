extends Node
## Plays one match without the menus: does the steps of the lobby by itself, puts up game.tscn, and leaves when the match is over. For tests, for pictures, and for tools/godot/soak.sh.
##
##   godot --path godot res://game/play_demo.tscn -- [--robot] [--mode hp|snd|ctrl|tdm] [--limit n] [--minutes n] [--skill 0-3] [--gun 0-2]     against bots, in this process
##       [--join address] [--name somebody] [--people n]         at somebody's server: ready once n people are in
##       [--lag ms] [--jitter ms] [--loss percent]               makes the line of this client worse: `lag` there and back together, `jitter` and `loss` each way
##       [--games n] [--far metres]                              leaves after so many games of a series; what counts as put right far
##       [--tell]                                                a word every five seconds on how it goes
##       [--shots dir] [--at 5,10,20] [--hide]                   pictures after so many seconds of the match, without anything drawn in between, then it ends
##       [--on see,friend,fire,dead]                             each of them waits, one after the other, for somebody of theirs or ours to be in the picture, a shot of ours, our fall
##
## At the end it prints one line, CLIENT and what this client knows of the match as JSON, and leaves with 0, or with 1 if it lost the connection.

const GAME := "res://game/game.tscn"

var game: ClientGame
var _args: Dictionary[String, String] = {}
var _line: NetBadLine
var _begun: float = -1.0
var _at: Array = []
var _on: PackedStringArray = []
var _shot_at: float = -9.0
var _busy: bool = false
var _ready_told: bool = false
var _kills: Dictionary[int, int] = {}
var _done: bool = false
var _games: int = 0

func _arg(name: String, other: String = "") -> String:
	return _args.get(name, other)

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() and not all[i + 1].begins_with("--") else ""
	# Nobody looks: sixty pictures a second are enough to play by, and shot.gd only waits for so many of them.
	if _args.has("shots"):
		Engine.max_fps = 15
	elif DisplayServer.get_name() == "headless":
		Engine.max_fps = 60
	ClientRobot.skill = int(_arg("skill", "2"))
	if _args.has("shots"):
		for t in _arg("at", "8").split(","):
			_at.append(float(t))
		_on = _arg("on").split(",", false)
		_draw(false)
	Net.match_loading.connect(_load)
	Net.match_over.connect(_over)
	Net.left.connect(_left)
	Net.lobby_changed.connect(_lobby)
	if _args.has("gun"):
		Net.set_class(int(_arg("gun")))
	_begin.call_deferred()

func _begin() -> void:
	var name := _arg("name", "Robot")
	if _args.has("join"):
		var to := _arg("join")
		if _args.has("lag") or _args.has("loss") or _args.has("jitter"):
			_line = NetBadLine.new(int(to.get_slice(":", 1)))
			_line.delay = float(_arg("lag", "0")) / 2.0
			_line.waver = minf(float(_arg("jitter", "0")), _line.delay)
			_line.loss = float(_arg("loss", "0")) / 100.0
			_line.twice = 0.0
			to = "127.0.0.1:%d" % _line.port
		Net.join(to, name)
		return
	Net.practice(name)

func _lobby() -> void:
	if Net.lobby.get("phase", "") != "lobby" or _ready_told:
		return
	var people: Array = Net.lobby.people
	if _args.has("join"):
		if people.filter(func(p: Dictionary) -> bool: return not p.bot).size() >= int(_arg("people", "1")):
			_ready_told = true
			Net.set_ready(true)
		return
	_ready_told = true
	var setup := { "best": 1, "mode": NetModes.SHORT.get(_arg("mode", "hp"), 0), "skill": ClientRobot.skill }
	for k: String in ["limit", "minutes"]:
		if _args.has(k):
			setup[k] = int(_arg(k))
	Net.set_setup(setup)
	Net.start()

func _load(info: Dictionary) -> void:
	if game == null:
		game = (load(GAME) as PackedScene).instantiate()
		add_child(game)
		game.view.happened.connect(_heard)
		Net.match_began.connect(func() -> void: _begun = game.view.time)
	_kills.clear()
	await game.begin(info)
	if _args.has("far") and game.client != null:
		game.client.far_limit = float(_arg("far"))
	if _args.has("tell") and game.client != null:
		game.client.say_far = true
	# What is drawn for the first time takes longest: better now than in the first fight.
	for i in 2:
		await get_tree().process_frame
	Net.loaded()

func _heard(e: SlamEvent) -> void:
	if e.kind == SlamK.E_SHOT and e.a == game.view.me:
		_shot_at = game.view.time
	if e.kind == SlamK.E_KILL:
		_kills[e.b] = _kills.get(e.b, 0) + 1

func _over(result: Dictionary) -> void:
	# What happened last may still be on its way.
	await get_tree().create_timer(0.7).timeout
	_say(result)
	_games += 1
	if _games >= int(_arg("games", "1")) or result.get("series", {}).get("next", -1) < 0:
		_leave(0)
	else:
		Net.set_ready(true)

func _left(why: String) -> void:
	if not _done:
		print("CLIENT lost: %s" % why)
		_leave(1)

func _say(result: Dictionary) -> void:
	var c := game.client if game != null else null
	if c == null:
		print("The match was over before this client had loaded it.")
		return
	var fell := 0
	for p: Dictionary in result.get("players", []):
		fell += p.deaths
	var told := 0
	for n: int in _kills.values():
		told += n
	print("CLIENT ", JSON.stringify({ "name": _arg("name", "Robot"), "score": [game.view.m.score_a, game.view.m.score_b], "said": result.get("score", []), "winner": result.get("winner", -1),
		"steps": c.steps, "stood": c.deaf_steps, "fixes": c.fixes, "far_fixes": c.far_fixes, "most": snappedf(c.fix_most, 0.001), "ping": Net.ping, "stale": c.stale,
		"deaths_told": told, "deaths": fell, "kills": game.view.mine().kills, "lost": _line.lost if _line != null else 0 }))

func _leave(code: int) -> void:
	if _done:
		return
	_done = true
	Net.leave()
	# So that the server hears of it.
	for i in 3:
		await get_tree().process_frame
	# Under tools/shot.gd that one leaves.
	if get_tree().current_scene == self:
		get_tree().quit(code)

## tools/shot.gd waits for this.
func shot_ready() -> bool:
	return _done or (_args.has("shots") and _at.is_empty() and not _busy and _begun >= 0.0)

## On the processor a picture takes seconds. What happens to the window has some drawn even while the loop is off, so the world is out of those.
func _draw(on: bool) -> void:
	RenderingServer.render_loop_enabled = on
	get_viewport().disable_3d = not on

var _next_word: int = 0

## Whether what the next picture waits for is there.
func _worth_it() -> bool:
	if _on.is_empty():
		return true
	var v := game.view
	var me := v.mine()
	match _on[0]:
		"dead":
			return me.alive == 0
		"fire":
			return me.alive == 1 and v.time - _shot_at < 0.08
	# Somebody who is stunned sees everything twice.
	if me.alive == 0 or me.stun_t > 0.0:
		return false
	var eye := Vector3(me.x, me.y + me.height - SlamK.EYE, me.z)
	var ahead := Vector3(-sin(me.yaw) * cos(me.pitch), sin(me.pitch), -cos(me.yaw) * cos(me.pitch))
	for i in SlamK.SEATS:
		var q := v.seats[i]
		if i == v.me or q.active == 0 or q.alive == 0 or v.friend(i) != (_on[0] == "friend"):
			continue
		var to := Vector3(q.x, q.y + 1.0, q.z) - eye
		if to.length() > 2.5 and to.length() < 12.0 and ahead.dot(to.normalized()) > 0.93 and SlamFight.shows(v.map.world, eye.x, eye.y, eye.z, SlamFight.pose(q)):
			return true
	return false

func _process(_dt: float) -> void:
	if _args.has("tell") and Time.get_ticks_msec() >= _next_word:
		_next_word = Time.get_ticks_msec() + 5000
		if game != null and game.client != null:
			var m := game.view.m
			print("%d s: tick %d, phase %d, %d:%d, steps %d, fixes %d, at %s" % [Time.get_ticks_msec() / 1000, game.client.last.tick if game.client.last != null else -1, m.phase, m.score_a, m.score_b, game.client.steps, game.client.fixes, Vector3(game.view.mine().x, game.view.mine().y, game.view.mine().z)])
		else:
			print("%d s: %s" % [Time.get_ticks_msec() / 1000, Net.lobby.get("phase", "no lobby")])
	if _begun < 0.0 or _busy or _at.is_empty() or game.view.time - _begun < _at[0] or not _worth_it():
		return
	_busy = true
	var when: float = _at.pop_front()
	_draw(true)
	if _args.has("hide") and game.hud != null:
		game.hud.set("hidden", true)
	# Until it is drawn, seconds later, whoever we saw would be gone: so the match stands still here.
	game.process_mode = Node.PROCESS_MODE_DISABLED
	for i in 2:
		await RenderingServer.frame_post_draw
	var path := "%s/%s_%02d%s.png" % [_arg("shots"), _arg("name", "play"), int(when), "_" + _on[0] if not _on.is_empty() else ""]
	if not _on.is_empty():
		_on.remove_at(0)
	get_viewport().get_texture().get_image().save_png(path)
	var p := game.view.mine()
	print("picture: %s, me at (%.2f, %.2f, %.2f), camera at %s, alive %d, eyes %d" % [path, p.x, p.y, p.z, game.eyes.global_position, p.alive, game.view.eyes])
	_busy = false
	game.process_mode = Node.PROCESS_MODE_INHERIT
	if _at.is_empty():
		if get_tree().current_scene == self:
			_leave(0)
	else:
		_draw(false)
