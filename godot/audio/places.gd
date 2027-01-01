class_name SoundPlaces
extends Node
## What the Foundry sounds like when nobody shoots: a bed all round us, things that stand somewhere and hum, and things that happen now and then. client/sound/places.ts.
## What is where comes from audio/foundry.json, which tools/godot/sound_places.ts writes out of the map.

## Only the nearest few hum at once.
const MOST: int = 7

class Hum:
	var name: String
	var at: Vector3
	var kind: String = ""
	var every: float = 0.0
	var from: float = 0.0
	var player: AudioStreamPlayer3D
	var loud: float = 0.0
	var gain: float = 0.0
	var wall: float = 0.0
	var looked: float = -9.0

var _hums: Array[Hum] = []
var _strays: Array = []
var _beds: Array = []
var _bed: AudioStreamPlayer
var _sky: float = 0.0
var _next: PackedFloat32Array = []
var _time: float = 0.0
var _looked: float = -9.0
var _gone: float = 0.0
var _near: Array[Hum] = []

static func _at(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])

## Goes to a place: "foundry", or anything else for silence.
func enter(id: String) -> void:
	leave()
	var file := "res://audio/%s.json" % id
	if not Sfx.bank.here or not ResourceLoader.exists(file):
		return
	var all: Dictionary = (load(file) as JSON).data
	_beds = [all.out, all["in"]]
	for h: Dictionary in all.hums:
		if Sfx.has(h.name):
			var x := Hum.new()
			x.name = h.name
			x.at = _at(h.at)
			x.kind = h.get("kind", "")
			x.every = h.get("every", 0.0)
			x.from = h.get("from", 0.0)
			_hums.append(x)
	_strays = all.strays
	for s: Dictionary in _strays:
		_next.append(_time + randf() * float(s.every[1]))

func leave() -> void:
	for h in _hums:
		if h.player != null:
			h.player.queue_free()
	_hums.clear()
	_near.clear()
	_strays = []
	_next.clear()
	_beds = []
	if _bed != null:
		_bed.queue_free()
		_bed = null

func _process(dt: float) -> void:
	if _beds.is_empty() or Sfx.quiet:
		return
	# Scenery has time: thirty times a second is plenty.
	_gone += dt
	if _gone < 0.032:
		return
	dt = _gone
	_gone = 0.0
	_time += dt
	_all_round(dt)
	if _time - _looked > 0.12:
		_looked = _time
		var by := _hums.duplicate()
		by.sort_custom(func(a: Hum, b: Hum) -> bool: return a.at.distance_squared_to(Sfx.ear) < b.at.distance_squared_to(Sfx.ear))
		_near.assign(by.slice(0, MOST))
	for h in _hums:
		if h.player != null or h in _near:
			_hum(h, dt)
	for i in _strays.size():
		if _time >= _next[i]:
			var s: Dictionary = _strays[i]
			_next[i] = _time + randf_range(s.every[0], s.every[1])
			_stray(s)

func _all_round(dt: float) -> void:
	# The Foundry has one bed for outside and inside, only louder under the roof.
	var out: Array = _beds[0][0]
	var in_: Array = _beds[1][0]
	if _bed == null:
		var t := Sfx.bank.next(out[0])
		if t == null:
			return
		(t.stream as AudioStreamOggVorbis).loop = true
		_bed = AudioStreamPlayer.new()
		_bed.stream = t.stream
		_bed.bus = &"Bed"
		_bed.volume_db = -60.0
		add_child(_bed)
		_bed.play(randf() * t.secs)
	var k: float = Sfx.times(out[1]) * (1.0 - 0.7 * Sfx.space.roof) + Sfx.times(in_[1]) * Sfx.space.roof
	_sky += (k - _sky) * (1.0 - exp(-dt / 0.4))
	_bed.volume_db = SoundMix.level(out[0]).loud - Sfx.bank.takes(out[0])[0].loud + sin(_time * 0.23) * 1.2 + Sfx.in_dB(_sky)

func _hum(h: Hum, dt: float) -> void:
	var l := SoundMix.level(h.name)
	var d := Sfx.away(h.at)
	var want := 0.0
	if d < l.far and h in _near:
		want = 1.0
		if h.kind != "":
			var beat := fposmod(_time / h.every + h.from, 1.0) * h.every
			want = (randf_range(0.5, 1.0) if beat < h.every * 0.55 else 0.0) if h.kind == "sparks" else (1.0 if beat < 1.8 else 0.0)
	if h.player == null:
		if want <= 0.0:
			return
		var t := Sfx.bank.next(h.name)
		if t == null:
			return
		# Scenery needs no better than what Godot places by itself.
		h.player = AudioStreamPlayer3D.new()
		h.player.stream = t.stream
		h.player.bus = &"Back" if l.back else &"World"
		h.player.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
		h.player.attenuation_filter_cutoff_hz = 20500.0
		h.player.volume_db = -60.0
		h.loud = t.loud
		add_child(h.player)
		h.player.global_position = h.at
		h.player.play(randf() * t.secs)
	h.gain += (want - h.gain) * (1.0 - exp(-dt / 0.05))
	if want <= 0.0 and h.gain < 0.002 and h not in _near:
		h.player.queue_free()
		h.player = null
		h.gain = 0.0
		return
	if _time - h.looked > 0.3:
		h.looked = _time
		h.wall = Sfx.space.behind(Sfx.ear, h.at, Sfx.now)
	h.player.volume_db = maxf(-80.0, l.loud - h.loud + SoundMix.lost(l, d) - h.wall * l.wall + Sfx.in_dB(h.gain))

func _stray(s: Dictionary) -> void:
	var at: Vector3
	if s.has("on"):
		var b: Array = s.on.pick_random()
		var x := randf_range(-1.0, 1.0) * float(b[3])
		var z := randf_range(-1.0, 1.0) * float(b[4])
		at = Vector3(b[0] + x * cos(b[5]) + z * sin(b[5]), b[1], b[2] + z * cos(b[5]) - x * sin(b[5]))
	else:
		var a := randf() * TAU
		var r := randf_range(s.far[0], s.far[1])
		at = Sfx.ear + Vector3(cos(a) * r, randf_range(s.up[0], s.up[1]) if s.has("up") else 1.0, sin(a) * r)
	Sfx.play(s.name, { "at": at, "gain": randf_range(0.6, 1.1) })
