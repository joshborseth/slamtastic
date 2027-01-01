class_name SoundBank
extends RefCounted
## The unpacked sounds by name, as audio/index.json lists them. tools/godot/sounds.sh makes the files; without them every name is unknown and the game stays silent.

## One recording: how loud it is in LUFS, how long in seconds, and which of its takes it is.
class Take:
	var stream: AudioStream
	var loud: float
	var secs: float
	var loops: bool
	var n: int
	var path: String

const INDEX := "res://audio/index.json"
const PACKS := "res://audio/packs/"
## What every match needs at once.
const MATCH: PackedStringArray = ["guns", "moves", "game", "gear", "van"]

static var _index: Dictionary = {}

## Whether the files are there at all.
var here: bool = false
var _takes: Dictionary = {}
var _bags: Dictionary = {}
var _lock := Mutex.new()
## Read off to the side and not yet asked for.
var _read: Dictionary = {}
var _job: Thread
var _enough: bool = false

static func index() -> Dictionary:
	if _index.is_empty():
		var all: JSON = load(INDEX)
		if all != null:
			_index = all.data
	return _index

static func path_of(name: String, n: int = 0) -> String:
	var e: Dictionary = index()[name]
	return PACKS + (e.pack + "/" + name + ".ogg" if e.has("long") else "%s/%s.%d.wav" % [e.pack, name, n])

func _init() -> void:
	here = index().has("hit") and ResourceLoader.exists(path_of("hit")) and ResourceLoader.exists(path_of("theme"))

func has(name: String) -> bool:
	return here and index().has(name)

func takes(name: String) -> Array:
	if not has(name):
		return []
	var l: Array = _takes.get(name, [])
	if l.is_empty():
		var e: Dictionary = index()[name]
		var rows: Array = [e.long] if e.has("long") else e.takes
		for n in rows.size():
			var t := Take.new()
			t.loud = rows[n][0]
			t.secs = rows[n][1]
			t.loops = rows[n].size() > 2 and rows[n][2]
			t.n = n
			t.path = path_of(name, n)
			l.append(t)
		_takes[name] = l
	return l

func _open(t: Take) -> bool:
	if t.stream != null:
		return true
	_lock.lock()
	t.stream = _read.get(t.path)
	_read.erase(t.path)
	_lock.unlock()
	if t.stream == null:
		t.stream = load(t.path)
	if t.loops and t.stream is AudioStreamWAV:
		t.stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
		t.stream.loop_begin = 0
		t.stream.loop_end = roundi(t.secs * t.stream.mix_rate)
	return t.stream != null

## The next take of a sound, or null. All of them come round before one is heard again, and never the same one twice in a row.
func next(name: String) -> Take:
	var l := takes(name)
	if l.is_empty():
		return null
	var t: Take = l[0]
	if l.size() > 1:
		var bag: Array = _bags.get(name, [-1])
		if bag.size() < 2:
			var order := range(l.size())
			order.shuffle()
			if order[0] == bag[0]:
				order.append(order.pop_front())
			bag = [bag[0]] + order
		bag.pop_front()
		_bags[name] = bag
		t = l[bag[0]]
	return t if _open(t) else null

## Reads whole packs beforehand, off to the side, so that nothing waits for the disk in the middle of a fight.
func warm(packs: PackedStringArray) -> void:
	if not here or _job != null:
		return
	var all: PackedStringArray = []
	for name: String in index():
		if index()[name].pack in packs:
			for t: Take in takes(name):
				all.append(t.path)
	# Not a task of the WorkerThreadPool: every `load` in one of those leaves something behind (Godot 4.7.2).
	_job = Thread.new()
	_job.start(_fetch.bind(all), Thread.PRIORITY_LOW)

## On another thread, which therefore only sees names and files.
func _fetch(all: PackedStringArray) -> void:
	for path in all:
		if _enough:
			return
		var s: AudioStream = load(path)
		_lock.lock()
		_read[path] = s
		_lock.unlock()

## Whether all that `warm` was asked for is there.
func warmed() -> bool:
	return _job == null or not _job.is_alive()

func close() -> void:
	_enough = true
	if _job != null:
		_job.wait_to_finish()
		_job = null
	_takes.clear()
	_read.clear()
