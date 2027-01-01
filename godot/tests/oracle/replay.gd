class_name SlamReplay
extends RefCounted
## Plays back what tools/godot/oracle.ts has recorded of the original: for every call of the rules it loads the state the original had before it, makes the same call here,
## and compares everything afterwards, field by field. Then it goes on from the original's state, so a mistake shows where it is made and nowhere else.

## The numbers of the original have 32 bits, ours 64. What is farther apart than this, or than a millionth of itself, is a mistake.
const CLOSE: float = 0.0002
## Where a bullet ends up to a hundred metres away, and the damage that goes with the distance, can be a little farther off.
const CLOSE_FAR: float = 0.003
const PLAYERS := SlamK.SEATS

var calls: int = 0
## Calls in which anything was wrong.
var bad: int = 0
## What was wrong: "drive/vx" -> [how often, the first time in words].
var wrong: Dictionary = {}
var spots: Array[SlamSpot] = []
var mode: int = 0
## Time in the rules, in microseconds, how often, and the longest: by kind of call. A tick in which somebody comes back has its own line.
var spent: Dictionary = {}

var _w: SlamWorld
var _m := SlamMatch.new()
var _ps: Array[SlamPlayer] = []
var _pr: Array[SlamProj] = []
var _past: Array[SlamPose] = []
## The state as the original has it, one number for each word.
var _want: Array = []
var _names: Dictionary = {}
var _floats: Dictionary = {}
var _b: PackedByteArray
var _at: int = 0
var _tick: int = 0

func _init(w: SlamWorld) -> void:
	_w = w

static func open(path: String) -> PackedByteArray:
	return FileAccess.get_file_as_bytes(path).decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)

## Plays all of it, or only every `of`th piece from piece `part` on: each piece begins with the whole state.
func play(path: String, part: int = 0, of: int = 1) -> void:
	_b = open(path)
	_at = _b.find(10)
	var head: Dictionary = JSON.parse_string(_b.slice(0, _at).get_string_from_utf8())
	_at += 1
	mode = int(head.mode)
	var ours := { "match": SlamMatch.FIELDS, "player": SlamPlayer.FIELDS, "proj": SlamProj.FIELDS, "pose": SlamPose.FIELDS, "cmd": SlamCmd.FIELDS, "event": SlamEvent.FIELDS }
	for what: String in ours:
		var names: Array[StringName] = []
		var floats: Array[bool] = []
		for f: String in head[what]:
			var n := f.trim_suffix(":i")
			# A field the port has left out has no name here.
			names.append(StringName(n if n in ours[what] else ""))
			floats.append(not f.ends_with(":i"))
		_names[what] = names
		_floats[what] = floats
	for s: Array in head.spots:
		var spot := SlamSpot.new()
		for i in SlamSpot.FIELDS.size():
			spot.set(SlamSpot.FIELDS[i], int(s[i]) if i < 2 else s[i])
		spots.append(spot)
	for i: int in head.pieces.size():
		var end := _at + int(head.pieces[i])
		if i % of == part:
			while _at < end:
				_one()
		_at = end

func _u8() -> int:
	_at += 1
	return _b[_at - 1]

func _u16() -> int:
	_at += 2
	return _b.decode_u16(_at - 2)

func _word(float_: bool) -> Variant:
	_at += 4
	return _b.decode_float(_at - 4) if float_ else _b.decode_u32(_at - 4)

func _clear() -> void:
	_m = SlamMatch.new()
	_ps.clear()
	_pr.clear()
	_past.clear()
	for i in PLAYERS:
		_ps.append(SlamPlayer.new())
	for i in SlamK.NADES:
		_pr.append(SlamProj.new())
	for i in SlamK.PAST * SlamK.SEATS:
		_past.append(SlamPose.new())
	_want.clear()
	for what: Array in [["match", 1], ["player", PLAYERS], ["proj", SlamK.NADES], ["pose", _past.size()]]:
		for i in int(what[1]):
			for f: bool in _floats[what[0]]:
				_want.append(0.0 if f else 0)

## Reads what has changed. With `ours` that is put into our state as well: the host did it, not the rules.
func _changes(ours: bool) -> void:
	var nm: int = _names.match.size()
	var np: int = _names.player.size()
	var nq: int = _names.proj.size()
	var no: int = _names.pose.size()
	for n in _u16():
		var i := _u16()
		var k := i
		var what := "match"
		var o: RefCounted = _m
		if i >= nm + np * PLAYERS + nq * _pr.size():
			k = i - nm - np * PLAYERS - nq * _pr.size()
			what = "pose"
			o = _past[k / no]
			k %= no
		elif i >= nm + np * PLAYERS:
			k = i - nm - np * PLAYERS
			what = "proj"
			o = _pr[k / nq]
			k %= nq
		elif i >= nm:
			k = i - nm
			what = "player"
			o = _ps[k / np]
			k %= np
		var v: Variant = _word(_floats[what][k])
		_want[i] = v
		if ours and _names[what][k] != &"":
			o.set(_names[what][k], v)

func _events() -> Array[SlamEvent]:
	var l: Array[SlamEvent] = []
	for n in _u8():
		var e := SlamEvent.new()
		for i in SlamEvent.FIELDS.size():
			e.set(_names.event[i], _word(_floats.event[i]))
		l.append(e)
	return l

func _is(got: Variant, want: Variant, close: float = CLOSE) -> bool:
	return got == want or got is float and absf(got - want) < close + absf(want) * 0.000001

## Of these events `v` is a measure cut to a whole number: how hard a landing, a wound, a bounce was. Right at a whole number the last bit decides which.
const CUT: Array[int] = [SlamK.E_HIT, SlamK.E_LAND, SlamK.E_BOUNCE]

var _last_bad: int = -1

func _bad(key: String, text: String) -> void:
	if _last_bad != calls:
		_last_bad = calls
		bad += 1
	if wrong.has(key):
		wrong[key][0] += 1
	else:
		wrong[key] = [1, text]

## Compares one record with its place in the row, and takes over the original's numbers.
func _held(call: String, where: String, o: RefCounted, what: String, from: int) -> void:
	var names: Array[StringName] = _names[what]
	for k in names.size():
		if names[k] == &"":
			continue
		var got: Variant = o.get(names[k])
		var want: Variant = _want[from + k]
		if got != want:
			if not _is(got, want, CLOSE_FAR if names[k] == &"hp" else CLOSE):
				_bad("%s/%s" % [call, names[k]], "%s.%s is %s and not %s" % [where, names[k], got, want])
			o.set(names[k], want)

func _told(call: String, where: String, got: Array[SlamEvent], want: Array[SlamEvent]) -> void:
	var kinds := func(l: Array[SlamEvent]) -> String: return str(l.map(func(e: SlamEvent) -> int: return e.kind))
	if got.size() != want.size():
		_bad(call + "/events", "%s told %s and not %s" % [where, kinds.call(got), kinds.call(want)])
		return
	for i in got.size():
		for f in SlamEvent.FIELDS:
			if not _is(got[i].get(f), want[i].get(f), CLOSE_FAR) and not (f == "v" and want[i].kind in CUT and got[i].kind == want[i].kind and absi(got[i].v - want[i].v) == 1):
				_bad("%s/event %d.%s" % [call, want[i].kind, f], "%s: event %d is %s and not %s" % [where, want[i].kind, got[i].get(f), want[i].get(f)])

func _one() -> void:
	var kind := _u8()
	if kind == 0:
		_clear()
		return
	calls += 1
	var who := _u8()
	_changes(true)
	var log := SlamLog.new()
	var call: String = ["", "drive", "tick", "start", "join"][kind]
	var where := "%s, step %d" % [call, _m.tick]
	var began := 0
	var told := 0
	var nm: int = _names.match.size()
	var np: int = _names.player.size()
	var nq: int = _names.proj.size()
	match kind:
		1:
			var c := SlamCmd.new()
			for i in SlamCmd.FIELDS.size():
				c.set(_names.cmd[i], _word(_floats.cmd[i]))
			var p := _ps[who]
			where += ", seat %d at (%.3f, %.3f, %.3f) with keys %d%s" % [who, p.x, p.y, p.z, c.keys, ", guessed" if c.guess == 1 else ""]
			if _u8() == 1:
				_ahead(where, who, c)
			began = Time.get_ticks_usec()
			Slam.drive(_m, _ps, _past, _pr, _w, c, who, log)
		2:
			var keys: PackedInt32Array = []
			for i in PLAYERS:
				keys.append(_word(false))
			# What the moves of this step have told: the match reads that as well.
			log.list = _events()
			told = log.n()
			began = Time.get_ticks_usec()
			Slam.tick(_m, _ps, _past, _pr, keys, spots, _w, log)
		3:
			began = Time.get_ticks_usec()
			Slam.start(_m, _ps, _pr, spots, _w, log)
		4:
			began = Time.get_ticks_usec()
			Slam.join(_m, _ps, spots, _w, who, log)
	var lasted := Time.get_ticks_usec() - began
	var back := kind == 2 and log.list.any(func(e: SlamEvent) -> bool: return e.kind == SlamK.E_SPAWN)
	var took: Array = spent.get_or_add(call + " with a spawn" if back else call, [0, 0, 0])
	took[0] += lasted
	took[1] += 1
	took[2] = maxi(took[2], lasted)
	_changes(false)
	_told(call, where, log.list.slice(told), _events())
	_held(call, where + ": match", _m, "match", 0)
	for i in PLAYERS:
		_held(call, "%s: player %d" % [where, i], _ps[i], "player", nm + np * i)
	for i in _pr.size():
		if kind != 1 or _pr[i].on != 0 or _want[nm + np * PLAYERS + nq * i] != 0:
			_held(call, "%s: thing %d" % [where, i], _pr[i], "proj", nm + np * PLAYERS + nq * i)
	# A step writes one row of the past, and nothing else ever does.
	if kind == 2:
		var row := (_m.tick % SlamK.PAST) * SlamK.SEATS
		for i in range(row, row + SlamK.SEATS):
			_held(call, "%s: past %d" % [where, i], _past[i], "pose", nm + np * PLAYERS + nq * _pr.size() + int(_names.pose.size()) * i)

## The same command as the page of that player would play it ahead, on a copy.
func _ahead(where: String, who: int, c: SlamCmd) -> void:
	var still := _u8()
	var them: Array[SlamPose] = []
	for j in PLAYERS:
		var o := SlamPose.new()
		for i in SlamPose.FIELDS.size():
			o.set(_names.pose[i], _word(_floats.pose[i]))
		them.append(o)
	var mine := _ps[who].clone()
	var want: Dictionary = {}
	for n in _u16():
		var k := _u16()
		want[k] = _word(_floats.player[k])
	var log := SlamLog.new()
	var was := mine.clone()
	Slam.predict(mine, _w, c, who, still, them, log)
	_told("predict", "predict for " + where, log.list, _events())
	for k: int in _names.player.size():
		var f: StringName = _names.player[k]
		if f != &"" and not _is(mine.get(f), want.get(k, was.get(f))):
			_bad("predict/%s" % f, "predict for %s: %s is %s and not %s" % [where, f, mine.get(f), want.get(k, was.get(f))])

## What was wrong, one line for each kind of mistake, the most frequent first.
func report() -> Array[String]:
	var keys := wrong.keys()
	keys.sort_custom(func(a: String, b: String) -> bool: return wrong[a][0] > wrong[b][0])
	var out: Array[String] = []
	for k: String in keys:
		out.append("%s, %d times in %d calls: %s" % [k, wrong[k][0], calls, wrong[k][1]])
	return out
