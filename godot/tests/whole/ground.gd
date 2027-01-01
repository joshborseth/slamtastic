extends Node
## Foundry under the feet: climbs everywhere one can climb and says from where nobody gets away, what lies outside, where somebody stands in something; throws grenades everywhere, drops the bomb everywhere, and looks where one faces on coming back.
##   godot --headless --path godot res://tests/whole/ground.tscn -- --what climb|nades|bomb|spawns|all [--minutes 8] [--first 0]

const CELL: float = 0.5
const WAYS: int = 12
## What the hands do at step t. Every one of them goes on forward.
const STYLES: PackedStringArray = ["jump", "slide", "walk", "duck"]

var _args: Dictionary[String, String] = {}
var map: SlamMapData
var g: BotGround
var w: SlamWorld
var _log := SlamLog.new()
var _nobody: Array[SlamPose] = []
var dice := RandomNumberGenerator.new()
## Where somebody has stood in the climb: cell -> [where, how tall, from where, style]
var perch: Dictionary[Vector3i, Array] = {}

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() and not all[i + 1].begins_with("--") else ""
	_go.call_deferred()

func _go() -> void:
	map = SlamMapData.load_map("foundry")
	g = BotGround.of(map)
	w = map.world
	dice.seed = 5 + int(_args.get("first", "0"))
	var what: String = _args.get("what", "all")
	if what in ["climb", "all"]:
		climb(float(_args.get("minutes", "8")))
	if what in ["nades", "all"]:
		nades()
	# What was climbed before, so that the bomb knows where people get to.
	if _args.has("spots"):
		for l in FileAccess.get_file_as_string(_args.spots).split("\n", false):
			var n := l.split_floats(" ")
			var at := Vector3(n[0], n[1], n[2])
			perch[_cell(at)] = [at, n[3], at, 0]
	if what in ["bomb", "all"]:
		bomb()
	if what in ["spawns", "all"]:
		spawns()
	get_tree().quit(0)

static func _keys(style: int, t: int) -> int:
	match style:
		0: return SlamK.SPRINT | (SlamK.JUMP if t >= 6 and t % 12 < 8 else 0)
		1: return SlamK.SPRINT if t < 20 else SlamK.CROUCH | SlamK.SPRINT if t < 34 else SlamK.SPRINT | (SlamK.JUMP if t % 12 < 8 else 0)
		2: return 0
	return SlamK.CROUCH

func body(at: Vector3, tall: float) -> SlamPlayer:
	var p := SlamPlayer.new()
	p.x = at.x
	p.y = at.y
	p.z = at.z
	p.height = tall
	p.hp = 100.0
	p.alive = 1
	p.active = 1
	p.ground = 1
	return p

func _move(p: SlamPlayer, c: SlamCmd, yaw: float, keys: int) -> void:
	c.seq += 1
	c.yaw = yaw
	c.my = 1.0
	c.keys = keys
	_log.clear()
	Slam.predict(p, w, c, 0, 0, _nobody, _log)

static func _cell(p: Vector3) -> Vector3i:
	return Vector3i(floori(p.x / CELL), floori(p.y / 0.4 + 0.01), floori(p.z / CELL))

func _known(p: Vector3) -> bool:
	var k := g.near(p)
	if k < 0:
		return false
	var q := g._place(k)
	return Vector2(q.x - p.x, q.z - p.z).length() < 0.75 and absf(q.y - p.y) < 0.55

func _outside(p: Vector3) -> bool:
	return p.x < map.bounds.position.x or p.z < map.bounds.position.y or p.x > map.bounds.end.x or p.z > map.bounds.end.y

## From every place somebody has stood, every way, and on from wherever that ends.
func climb(minutes: float) -> void:
	var began := Time.get_ticks_msec()
	var next: Array[Vector3i] = []
	for s in map.spots:
		if s.kind == SlamK.S_SPAWN:
			var at := Vector3(s.x, s.y, s.z)
			perch[_cell(at)] = [at, 1.8, at, -1]
			next.append(_cell(at))
	var i := 0
	var c := SlamCmd.new()
	var inside := 0
	var low := 0.0
	var wide := Rect2(0, 0, 0, 0)
	var steps := 0
	while i < next.size() and Time.get_ticks_msec() - began < minutes * 60000.0:
		# In any order: otherwise the time runs out on one side of the map.
		var pick := dice.randi_range(i, mini(next.size() - 1, i + 400))
		var here := next[pick]
		next[pick] = next[i]
		next[i] = here
		i += 1
		var from: Array = perch[here]
		var first := dice.randf() * TAU
		for d in WAYS:
			for style in STYLES.size():
				if style >= 2 and d % 3 != 0:
					continue
				var p := body(from[0], from[1])
				var yaw := first + d * TAU / WAYS
				for t in 100:
					_move(p, c, yaw + (0.0 if t < 50 else 0.6 * (d % 3 - 1)), _keys(style, t))
					steps += 1
					var at := Vector3(p.x, p.y, p.z)
					low = minf(low, p.y)
					wide = wide.expand(Vector2(p.x, p.z))
					if not SlamWorld.fits(w, p.x, p.y + 0.003, p.z, p.height - SlamMove.BRUSHED - 0.01):
						inside += 1
						if inside <= 20:
							print("IN SOMETHING %s tall %.2f from %s %s step %d" % [at, p.height, from[0], STYLES[style], t])
						break
					if p.ground == 1 and not perch.has(_cell(at)):
						perch[_cell(at)] = [at, p.height, from[0], style]
						next.append(_cell(at))
	print("CLIMB %d of %d places looked from, %d steps, %d s; feet at %.2f at the lowest, body within %s..%s of %s..%s, in something %d times" % [i, next.size(), steps, (Time.get_ticks_msec() - began) / 1000, low, wide.position, wide.end, map.bounds.position, map.bounds.end, inside])
	var odd: Array[Array] = []
	var heights: Dictionary[int, int] = {}
	for k in next:
		var at: Vector3 = perch[k][0]
		heights[floori(at.y)] = heights.get(floori(at.y), 0) + 1
		if _outside(at):
			print("OUTSIDE %s from %s %d" % [at, perch[k][2], perch[k][3]])
		if not _known(at):
			odd.append([at.y, perch[k]])
	odd.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	print("HEIGHTS ", heights, "; places no bot knows: ", odd.size())
	for o in odd.slice(0, 25):
		print("  HIGH %s tall %.2f from %s %s" % [o[1][0], o[1][1], o[1][2], STYLES[o[1][3]]])
	if _args.has("out"):
		var to := FileAccess.open(_args.out, FileAccess.WRITE)
		for k in next:
			to.store_line("%.3f %.3f %.3f %.2f" % [perch[k][0].x, perch[k][0].y, perch[k][0].z, perch[k][1]])
		to.close()
	# Who gets away again? From everywhere, above all from where no bot goes.
	var kept := 0
	var asked := 0
	for k in next:
		var from: Array = perch[k]
		var at: Vector3 = from[0]
		var away := 0.0
		for d in 16:
			for style: int in [0, 2, 3]:
				var p := body(at, from[1])
				for t in 80:
					_move(p, c, d * TAU / 16.0, _keys(style, t))
				away = maxf(away, Vector2(p.x - at.x, p.z - at.z).length())
				if away > 1.5:
					break
			if away > 1.5:
				break
		asked += 1
		if away <= 1.5:
			kept += 1
			print("KEPT at %s: %.2f m away at most, tall %.2f, came from %s by %s" % [at, away, from[1], from[2], STYLES[maxi(from[3], 0)]])
	print("KEPT %d of %d" % [kept, asked])

## The box a thing lies in, or "": lids only stop people, and of what is not a plain box we do not speak.
func _in(p: Vector3) -> String:
	for i in w.near(p.x, p.z):
		var b := w.solid(i)
		if b.kind == 0 and b.flags & SlamK.CLIP == 0 and p.x > b.x0 + 0.01 and p.x < b.x1 - 0.01 and p.z > b.z0 + 0.01 and p.z < b.z1 - 0.01 and p.y > b.y0 + 0.01 and p.y < b.y1 - 0.01:
			return "%d %s (%.2f %.2f %.2f)..(%.2f %.2f %.2f)" % [i, map.mat_of(i), b.x0, b.y0, b.z0, b.x1, b.y1, b.z1]
	return ""

## Thrown from everywhere at everything near: where do they end up?
func nades() -> void:
	var n := 0
	var bad := 0
	var low := 0.0
	for k in range(0, g.many, int(_args.get("every", "12"))):
		if g._open[k] != 3:
			continue
		var at := g._place(k)
		for d in 8:
			# Level, up, and at one's own feet, standing right against what is there.
			for pitch: float in [-1.5, -0.7, 0.0, 0.6, 1.4]:
				var p := body(at, 1.8 if d % 2 else 1.1)
				p.yaw = d * TAU / 8.0
				p.pitch = pitch
				var ps: Array[SlamPlayer] = [p]
				var pr: Array[SlamProj] = [SlamProj.new()]
				SlamFight.lob(ps, pr, 0, 3, 3.0, _log)
				var q := pr[0]
				while q.t > 0.0:
					SlamFight.roll(q, w)
					low = minf(low, q.y)
				_log.clear()
				n += 1
				# Something below it within a body's height and a bit, and the middle of it in nothing.
				var under := SlamWorld.cast(w, q.x, q.y + 0.02, q.z, 0.0, -1.0, 0.0, 30.0, SlamK.CLIP)
				var out := _outside(Vector3(q.x, q.y, q.z))
				if under.hit == 0 or q.y < -0.01 or out or _in(Vector3(q.x, q.y, q.z)) != "":
					bad += 1
					if bad <= 60:
						print("LOST grenade from %s yaw %.2f pitch %.1f: (%.2f, %.2f, %.2f)%s%s%s" % [at, p.yaw, pitch, q.x, q.y, q.z, " outside" if out else "", ", nothing below" if under.hit == 0 else "", " in " + _in(Vector3(q.x, q.y, q.z))])
	print("NADES %d thrown, lowest %.2f, %d ended somewhere they should not" % [n, low, bad])

## Whether somebody who was where the bomb was dropped, and lives, can pick it up: straight at it, walking, jumping or ducking.
func _gets(from: SlamPlayer, at: Vector3) -> bool:
	var c := SlamCmd.new()
	for style in STYLES.size():
		var p := from.clone()
		for t in 240:
			_move(p, c, atan2(-(at.x - p.x), -(at.z - p.z)), _keys(style, t))
			if Vector2(p.x - at.x, p.z - at.z).length() < 1.1 and absf(p.y + 0.5 - at.y) < 1.4:
				return true
	return false

## Dropped wherever a body can be, in the air too: can somebody who walks up to it take it?
func bomb() -> void:
	var m := SlamMatch.new()
	var n := 0
	var far: Dictionary[Vector3i, Array] = {}
	var rest := 0.0
	var c := SlamCmd.new()
	for k in range(0, g.many, 2):
		if g._open[k] != 3:
			continue
		for d in 6:
			# Somebody runs and jumps that way and falls on the way.
			var p := body(g._place(k), 1.8)
			for t in dice.randi_range(1, 70):
				_move(p, c, d * TAU / 6.0, _keys(0, t))
			m.thing_x = p.x
			m.thing_y = p.y + 0.6
			m.thing_z = p.z
			m.thing_vx = 0.0
			m.thing_vy = 1.0
			m.thing_vz = 0.0
			for t in 240:
				SlamModes.drops(m, map.spots, w)
			n += 1
			rest = maxf(rest, absf(m.thing_vx) + absf(m.thing_vz))
			var at := Vector3(m.thing_x, m.thing_y, m.thing_z)
			# Just as the rules ask: 1.1 m to the side, and no more than 1.4 m up or down from the hips.
			var near := 1e9
			var from := g._square(at.x, at.z)
			for j in range(-3, 4):
				for i in range(-3, 4):
					var s := g._square(at.x + i * 0.5, at.z + j * 0.5)
					for q in range(g._first[s], g._first[s + 1]):
						if g._open[q] == 3 and absf(g._place(q).y + 0.5 - at.y) < 1.4:
							near = minf(near, Vector2(g._place(q).x - at.x, g._place(q).z - at.z).length())
			# Or somebody climbs there, which the climb has found out.
			if near > 1.0:
				for a in range(-3, 4):
					for b in range(-4, 5):
						for e in range(-3, 4):
							var r: Variant = perch.get(_cell(at) + Vector3i(a, b, e))
							if r != null and absf(r[0].y + 0.5 - at.y) < 1.4:
								near = minf(near, Vector2(r[0].x - at.x, r[0].z - at.z).length())
			if near > 1.0 and not _gets(p, at):
				far[_cell(at)] = [at, near, Vector3(p.x, p.y, p.z)]
	# The last word: somebody comes from anywhere within eight metres.
	for k: Vector3i in far.keys():
		var at: Vector3 = far[k][0]
		for r: Array in perch.values():
			if r[0].distance_to(at) < 8.0 and _gets(body(r[0], r[1]), at):
				far.erase(k)
				break
	print("BOMB %d dropped, %d places out of the reach of anybody who walks; fastest still rolling %.2f" % [n, far.size(), rest])
	for k in far:
		print("  FAR %s, the next place to walk %.2f m off, fell with a body at %s" % far[k])

## Where one looks on coming back.
func spawns() -> void:
	var n := 0
	var least := 99.0
	for mode: int in [SlamK.M_ZONE, SlamK.M_FUSE, SlamK.M_CTRL, SlamK.M_TEAM]:
		var h := MatchHost.new(map)
		for zone in 5 if mode == SlamK.M_ZONE else 1:
			h.m.mode = mode
			h.m.zone = zone
			for s in h.spots:
				if s.kind != SlamK.S_SPAWN and s.kind != SlamK.S_ROUND_SPAWN and s.kind != SlamK.S_FORWARD_SPAWN:
					continue
				var yaw := SlamSpawns.face_goal(h.m, h.spots, w, s)
				var hit := SlamWorld.cast(w, s.x, s.y + 1.62, s.z, -sin(yaw), 0.0, -cos(yaw), 40.0, SlamK.CLIP)
				var far := hit.t if hit.hit == 1 else 40.0
				n += 1
				least = minf(least, far)
				if far < 4.0 or not SlamWorld.fits(w, s.x, s.y + 0.003, s.z, 1.79):
					print("  WALL %s zone %d kind %d team %d at (%.1f, %.1f, %.1f) yaw %.2f: %.1f m%s" % [NetModes.NAMES[mode], zone, s.kind, s.team, s.x, s.y, s.z, yaw, far, "" if SlamWorld.fits(w, s.x, s.y + 0.003, s.z, 1.79) else ", and in something"])
	print("SPAWNS looked at: %d, the nearest wall ahead %.1f m away" % [n, least])
