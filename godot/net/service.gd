class_name NetService
extends RefCounted
## A server without a window, started from the command line:
##
##   godot --headless --path godot -- --server [--port 5290] [--mode hp|snd|ctrl|tdm] [--best 1|3|5] [--bots 0-8] [--skill 0-3]
##         [--limit n] [--minutes n] [--ready one|all] [--auto]
##
## The first who joins is its host and can change all of that. It begins as soon as somebody is ready, or with `--ready all` once everybody is.
## With `--auto` bots play by themselves, as fast as the machine can, and the program leaves with 0 when the match (or the series) is over, and with 1 if it never ends.

const HELP: String = "--server [--port 5290] [--mode hp|snd|ctrl|tdm] [--best 1|3|5] [--bots 0-8] [--skill 0-3] [--limit n] [--minutes n] [--ready one|all] [--auto]"
## The longest game there can be, in steps: more than an hour.
const ENDLESS: int = 60 * 60 * 75

var server := NetServer.new()
var auto: bool = false
var _tree: SceneTree
var _steps: int = 0

func _init(tree: SceneTree) -> void:
	_tree = tree

static func wanted() -> bool:
	return OS.get_cmdline_user_args().has("--server")

## What the command line asks for: { port, auto, bots, starts, setup, wrong }. `wrong` is a sentence about the first thing that makes no sense, or "".
static func read(args: PackedStringArray) -> Dictionary:
	var out := { "port": 0, "auto": args.has("--auto"), "bots": -1, "starts": "one", "setup": {}, "wrong": "" }
	var i := 0
	while i < args.size():
		var a := args[i]
		i += 1
		if a == "--server" or a == "--auto":
			continue
		var value := args[i] if i < args.size() else ""
		if a.contains("="):
			value = a.get_slice("=", 1)
			a = a.get_slice("=", 0)
		else:
			i += 1
		var n := int(value) if value.is_valid_int() else -1
		var good := true
		match a:
			"--port":
				good = n > 0 and n < 65536
				out.port = n
			"--mode":
				good = NetModes.SHORT.has(value)
				out.setup.mode = NetModes.SHORT.get(value, 0)
			"--best":
				good = NetModes.SERIES.has(n)
				out.setup.best = n
			"--bots":
				good = n >= 0 and n <= SlamK.SEATS
				out.bots = n
				out.setup.bots = n > 0
			"--skill":
				good = n >= 0 and n < NetModes.SKILLS.size()
				out.setup.skill = n
			"--limit":
				good = n > 0 and n <= 500
				out.setup.limit = n
			"--minutes":
				good = n > 0 and n <= 60
				out.setup.minutes = n
			"--ready":
				good = value == "one" or value == "all"
				out.starts = value
			_:
				good = false
		if not good:
			out.wrong = "I do not understand %s %s" % [a, value]
			break
	return out

func begin() -> void:
	var asked := read(OS.get_cmdline_user_args())
	if asked.wrong != "":
		printerr("%s\n%s" % [asked.wrong, HELP])
		_tree.quit(2)
		return
	auto = asked.auto
	server.open_house = true
	server.starts = "auto" if auto else asked.starts
	if asked.bots >= 0:
		server.most_bots = asked.bots
	server.room.setup = NetModes.tidy(NetModes.usual(1 if auto else 5), asked.setup)
	server.room.plan()
	NetServer.prepare()
	server.noted.connect(func(line: String) -> void: print(line))
	# Bots among themselves need no port, unless one is asked for.
	if not auto or asked.port > 0:
		var port: int = asked.port if asked.port > 0 else NetPipe.PORT
		if server.listen(port) != OK:
			printerr("Port %d is taken." % port)
			_tree.quit(1)
			return
		print("Slamtastic server on port %d, UDP and WebSocket." % port)
	if not auto:
		# Often enough that packets do not lie about, without keeping a core busy.
		Engine.max_fps = 240

func step() -> void:
	if not auto:
		server.step()
		return
	# As fast as it goes, but the rest of the program gets its turn.
	var began := Time.get_ticks_msec()
	while Time.get_ticks_msec() - began < 50:
		server.step()
		_steps += 1
		if server.phase == NetServer.RESULTS and server.room.next() < 0:
			print("RESULT ", JSON.stringify(server.last_result))
			_over(0)
			return
		if _steps > ENDLESS * server.room.modes.size():
			printerr("The match never ended: %s, step %d." % [NetModes.NAMES[server.room.mode()], _steps])
			_over(1)
			return

func _over(code: int) -> void:
	auto = false
	server.shut("The match is over.")
	server.close()
	server = NetServer.new()
	_tree.quit(code)
