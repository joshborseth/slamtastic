extends Node
## A scripted minute of a match, for looking at the sound alone: people walk around the listener, shots near and far, a reload, a grenade, a hill won, a kill.
##   godot --headless --path godot res://audio/demo.tscn -- [log=/abs/file.jsonl] [wav=/abs/file.wav] [from=0] [to=60]
## Writes down every sound that starts (when, name, place, loudness, bus) and, if asked, what comes out at the end as a wav file. Leaves when it is done if it is asked for either.

const ME: int = 0
var view: MatchView
var sound: MatchSound
var t: float = 0.0
var _till: float = 60.0
var _log: FileAccess
## What came out so far. The demo's clock is the sound that was mixed, so that a slow machine cannot pull the two apart.
var _ear: AudioEffectCapture
var _heard_all := PackedVector2Array()
var _wav: String = ""
var _script: Array = []
## By seat: where it is at a time, or nothing for one that stands.
var _ways: Dictionary = {}
var _fell: Dictionary = {}

func _ready() -> void:
	# A demo that sounds different each time cannot be compared.
	seed(7)
	var from := 0.0
	for a in OS.get_cmdline_user_args():
		if a.begins_with("log="):
			_log = FileAccess.open(a.substr(4), FileAccess.WRITE)
		elif a.begins_with("wav="):
			_wav = a.substr(4)
		elif a.begins_with("from="):
			from = float(a.substr(5))
		elif a.begins_with("to="):
			_till = float(a.substr(3))
	view = DemoView.make()
	view.map = SlamMapData.load_map("foundry")
	view.m.phase = 0
	view.m.phase_t = 3.2
	# In the east yard, looking north (-z), with the hall to the left and east to the right.
	view.seats[ME].yaw = 0.0
	_put(ME, 20.0, 0.0, 2.0)
	for i in range(1, SlamK.SEATS):
		_put(i, [0.0, 27.0, 26.0, 14.0, -20.0, -10.0, -26.0, 5.0][i], 0.0, [0.0, -14.0, 14.0, -12.0, 10.0, 15.0, -8.0, -15.0][i])
	sound = (load("res://audio/match_sound.tscn") as PackedScene).instantiate()
	add_child(sound)
	sound.attach(view)
	Sfx.started.connect(_heard)
	_write()
	while from > 0.0 and t < from:
		_step(1.0 / 60.0, false)
	if from > 3.2:
		view.m.phase = 1
	if _wav != "":
		_ear = AudioEffectCapture.new()
		_ear.buffer_length = 4.0
		AudioServer.add_bus_effect(0, _ear)
		Sfx.set_process(false)
		sound.set_process(false)

func _put(i: int, x: float, y: float, z: float) -> void:
	view.seats[i].x = x
	view.seats[i].y = y
	view.seats[i].z = z

func _say(kind: int, a: int, b: int = 0, v: int = 0, at: Vector3 = Vector3.INF, n: Vector3 = Vector3.ZERO) -> void:
	if at == Vector3.INF:
		at = Vector3(view.seats[a].x, view.seats[a].y, view.seats[a].z)
	var e := SlamK.at(kind, a, b, v, at.x, at.y, at.z)
	e.nx = n.x
	e.ny = n.y
	e.nz = n.z
	view.tell(e)

func _at(when: float, what: Callable) -> void:
	_script.append([when, what])

func _shots(when: float, seat: int, gun: int, n: int, past: Vector3) -> void:
	for i in n:
		_at(when + i * SlamGuns.gun(gun).gap, func() -> void:
			var p := view.seats[seat]
			p.slot = 0
			p.main = gun
			p.ammo_a = maxi(0, p.ammo_a - 1)
			var from := p.eye()
			var way := (past - from).normalized()
			var h := SlamWorld.cast(view.map.world, from.x, from.y, from.z, way.x, way.y, way.z, 100.0, SlamK.THIN | SlamK.CLIP)
			_say(SlamK.E_SHOT, seat, gun, h.brush, from + way * h.t, Vector3(h.nx, h.ny, h.nz)))

func _write() -> void:
	# The match begins.
	_at(3.2, func() -> void:
		view.m.phase = 1
		_say(SlamK.E_LIVE, 0))
	# 4 to 12: an enemy runs once around us, six metres away.
	_ways[1] = [4.0, 12.0, func(s: float) -> Vector3: return Vector3(20.0 + 6.0 * sin(s * TAU / 8.0), 0.0, 2.0 - 6.0 * cos(s * TAU / 8.0))]
	# 13 to 17: a friend does the same, closer.
	_ways[2] = [13.0, 17.0, func(s: float) -> Vector3: return Vector3(20.0 + 3.5 * sin(s * TAU / 4.0), 0.0, 2.0 - 3.5 * cos(s * TAU / 4.0))]
	# 18 to 21: our own feet.
	_ways[ME] = [18.0, 21.0, func(s: float) -> Vector3: return Vector3(20.0, 0.0, 2.0 + 2.5 * sin(s * TAU / 3.0))]
	# Shots: ours, an enemy's near by past our ear, an enemy's far off, a friend's.
	_shots(22.0, ME, SlamK.RIPSAW, 8, Vector3(21.0, 1.5, -20.0))
	_shots(24.5, 1, SlamK.HORNET, 8, Vector3(19.2, 1.7, 2.0))
	_shots(26.5, 3, SlamK.RIPSAW, 6, Vector3(20.5, 1.5, 2.0))
	_shots(28.5, 2, SlamK.RIPSAW, 6, Vector3(0.0, 1.5, -20.0))
	_shots(30.0, 5, SlamK.VERDICT, 1, Vector3(-10.0, 1.5, -20.0))
	# We load a dry gun.
	_at(31.5, func() -> void:
		view.seats[ME].ammo_a = 0
		view.seats[ME].reload_t = SlamGuns.gun(SlamK.RIPSAW).reload)
	# An enemy by the wall loads too.
	_at(34.0, func() -> void:
		view.seats[1].reload_t = SlamGuns.gun(SlamK.HORNET).reload
		_say(SlamK.E_RELOAD, 1, SlamK.HORNET, 0, Vector3.INF, Vector3(1.0, 0.0, 0.0)))
	# A frag of theirs: thrown, bounces twice, goes off eight metres away.
	_at(36.0, func() -> void:
		_say(SlamK.E_THROW, 3, 0, SlamK.T_FRAG)
		var q := view.projs[0]
		q.on = 1
		q.by = 3
		q.kind = SlamK.T_FRAG
		q.x = 14.0
		q.y = 1.5
		q.z = -3.0)
	_at(36.7, func() -> void: _say(SlamK.E_BOUNCE, 0, SlamK.T_FRAG, 8, Vector3(14.0, 0.05, -3.0)))
	_at(37.2, func() -> void: _say(SlamK.E_BOUNCE, 0, SlamK.T_FRAG, 4, Vector3(14.3, 0.05, -3.5)))
	_at(38.0, func() -> void:
		view.projs[0].on = 0
		_say(SlamK.E_BLAST, 3, SlamK.T_FRAG, 0, Vector3(14.5, 0.1, -4.0)))
	# We take the hill.
	_at(41.0, func() -> void:
		view.m.zone_team = 0
		_say(SlamK.E_HOLD, 0, 0, 1))
	# A stun next to us.
	_at(44.0, func() -> void:
		_say(SlamK.E_POP, 3, SlamK.T_STUN, 0, Vector3(21.0, 0.1, 0.0))
		_say(SlamK.E_DAZE, 3, ME, 200))
	# We are hit, and get better.
	_at(48.0, func() -> void:
		view.seats[ME].hp = 36.0
		_say(SlamK.E_HIT, 1, ME, 32, Vector3(20.0, 1.2, 2.0), Vector3(1.0, 0.0, 0.0)))
	_at(51.0, func() -> void: view.seats[ME].hp = 70.0)
	# An enemy slides, jumps, lands and is hit three times and dies.
	_at(52.0, func() -> void:
		view.seats[1].slide_t = SlamK.SLIDE
		_say(SlamK.E_SLIDE, 1))
	_at(53.0, func() -> void: _say(SlamK.E_JUMP, 1))
	_at(53.6, func() -> void: _say(SlamK.E_LAND, 1, 0, 60))
	for i in 3:
		_at(54.5 + i * 0.16, func() -> void:
			view.seats[ME].ammo_a = 20
			_say(SlamK.E_SHOT, ME, SlamK.RIPSAW, SlamK.ON_BODY + 1, Vector3(20.0, 1.3, -4.0))
			_say(SlamK.E_HIT, ME, 1, 34, Vector3(20.0, 1.3, -4.0), Vector3(1.0, 1.0 if i == 2 else 0.0, 0.0))
			if i == 2:
				view.seats[1].alive = 0
				_say(SlamK.E_KILL, ME, 1, SlamK.RIPSAW, Vector3(19.9, 0.0, -4.0)))
	# And it is over.
	_at(57.0, func() -> void:
		view.m.phase = 3
		_say(SlamK.E_OVER, 0))
	_script.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])

func _process(dt: float) -> void:
	if _ear != null:
		var n := _ear.get_frames_available()
		if n == 0:
			return
		_heard_all.append_array(_ear.get_buffer(n))
		dt = n / AudioServer.get_mix_rate()
	_step(dt, true)
	if _ear != null:
		sound._process(dt)
		Sfx._process(dt)
	if t >= _till and (_log != null or _wav != ""):
		if _ear != null:
			_save()
		Sfx.started.disconnect(_heard)
		if _log != null:
			_log.close()
		set_process(false)
		# The mixer lets go of what it plays a moment after it is told to.
		sound.queue_free()
		Sfx.clear()
		Sfx.score.hush()
		await get_tree().create_timer(0.3).timeout
		get_tree().quit()

func _save() -> void:
	var b := PackedByteArray()
	b.resize(_heard_all.size() * 4)
	for i in _heard_all.size():
		b.encode_s16(i * 4, int(clampf(_heard_all[i].x, -1.0, 1.0) * 32767.0))
		b.encode_s16(i * 4 + 2, int(clampf(_heard_all[i].y, -1.0, 1.0) * 32767.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.stereo = true
	w.mix_rate = int(AudioServer.get_mix_rate())
	w.data = b
	w.save_to_wav(_wav)

func _step(dt: float, loud: bool) -> void:
	t += dt
	view.time = t
	view.m.tick = int(t * 60.0)
	view.m.phase_t = maxf(0.0, 3.2 - t)
	view.m.clock = 300.0 - t
	view.m.zone_t = 60.0 - fmod(t, 45.0)
	for p in view.seats:
		p.reload_t = maxf(0.0, p.reload_t - dt)
		p.slide_t = maxf(0.0, p.slide_t - dt)
		if p.reload_t == 0.0 and p.ammo_a == 0:
			p.ammo_a = p.gun().mag
	for i: int in _ways:
		var w: Array = _ways[i]
		var p := view.seats[i]
		if t >= w[0] and t <= w[1]:
			var a: Vector3 = w[2].call(t - w[0])
			var b: Vector3 = w[2].call(t - w[0] + 0.01)
			_put(i, a.x, a.y, a.z)
			p.vx = (b.x - a.x) * 100.0
			p.vz = (b.z - a.z) * 100.0
		else:
			p.vx = 0.0
			p.vz = 0.0
	while not _script.is_empty() and _script[0][0] <= t:
		var s: Array = _script.pop_front()
		if loud:
			s[1].call()

func _heard(w: Dictionary) -> void:
	if _log == null:
		return
	var out := w.duplicate()
	out.t = snappedf(t, 0.001)
	out.at = [snappedf(w.at.x, 0.01), snappedf(w.at.y, 0.01), snappedf(w.at.z, 0.01)]
	for k: String in ["far", "loud", "volume", "wall", "secs"]:
		out[k] = snappedf(w[k], 0.01)
	out.erase("starts")
	out.count = Sfx.count()
	_log.store_line(JSON.stringify(out))
