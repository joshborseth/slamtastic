class_name SoundScore
extends Node
## The music. The menu has its theme. A match has one piece in four layers, which come in one after another as it gets hot, and short pieces for how it ends.
## client/sound/score.ts. The four layers are one AudioStreamSynchronized, so they never run apart.

const WAR: PackedStringArray = ["war_low", "war_run", "war_hit", "war_call"]
## Between which heats each of them comes in.
const FROM: PackedFloat32Array = [0.02, 0.2, 0.42, 0.72]
const TO: PackedFloat32Array = [0.2, 0.42, 0.7, 1.0]
## How loud the four are together (as they lie there unpacked), and how long one bar of them is.
const TOGETHER: float = -14.5 - 4.2
const BAR: float = 2.0
const SILENT: float = -60.0

var bank: SoundBank
var _wanted: String = ""
var _hot: float = 0.0
var _theme: AudioStreamPlayer
var _once: AudioStreamPlayer
var _war: AudioStreamPlayer
var _layers: AudioStreamSynchronized
## For the theme and the war piece how loud they are, for each layer how much of it there is and how much is wanted, all 0 to 1.
var _theme_k: float = 0.0
var _war_k: float = 0.0
var _now: PackedFloat32Array = [0.0, 0.0, 0.0, 0.0]
var _want: PackedFloat32Array = [0.0, 0.0, 0.0, 0.0]
var _time: float = 0.0
var _began: float = 0.0
var _single_from: float = -99.0
var _single_secs: float = 0.0

func _player() -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.bus = &"Music"
	p.volume_db = SILENT
	add_child(p)
	return p

func _ready() -> void:
	_theme = _player()
	_once = _player()
	_war = _player()

## 0 is silence, 1 the last seconds of a close match.
func heat(k: float) -> void:
	_hot = k

## `theme` or nothing: what goes on all the time. With `once` a piece that plays to its end over it: `win`, `lose`, `round_won`, `round_lost`.
func play(name: String, once: bool = false) -> void:
	if not once:
		_wanted = name
		return
	var t := bank.next(name)
	if t == null:
		return
	_once.stream = t.stream
	_once.volume_db = SoundMix.level(name).loud - t.loud
	_once.play()
	_single_from = _time
	_single_secs = t.secs

func playing() -> String:
	if _single_from + _single_secs > _time:
		return "once"
	return "war" if _war.playing else "theme" if _theme.playing else ""

func _process(dt: float) -> void:
	_time += dt
	# The theme waits until what plays over it is nearly done.
	var on := _wanted == "theme" and _time > _single_from + _single_secs - 2.0
	if on and not _theme.playing:
		var t := bank.next("theme")
		if t != null:
			(t.stream as AudioStreamOggVorbis).loop = true
			_theme.stream = t.stream
			_theme.play()
	_theme_k += ((1.0 if on else 0.0) - _theme_k) * (1.0 - exp(-dt / (0.8 if on else 0.67)))
	if _theme.playing:
		_theme.volume_db = SoundMix.level("theme").loud - bank.takes("theme")[0].loud + linear_to_db(maxf(0.0001, _theme_k))
		if not on and _theme_k < 0.003:
			_theme.stop()
	_battle(dt)

func _battle(dt: float) -> void:
	if _hot > 0.0 and not _war.playing:
		if _layers == null:
			if not bank.has("war_low"):
				return
			_layers = AudioStreamSynchronized.new()
			_layers.stream_count = WAR.size()
			for i in WAR.size():
				var t := bank.next(WAR[i])
				(t.stream as AudioStreamOggVorbis).loop = true
				_layers.set_sync_stream(i, t.stream)
				_layers.set_sync_stream_volume(i, SILENT)
			_war.stream = _layers
		_now.fill(0.0)
		_want.fill(0.0)
		_war_k = 1.0
		_began = _time
		_war.volume_db = SoundMix.level("war").loud - TOGETHER
		_war.play()
	if not _war.playing:
		return
	if _hot <= 0.0:
		_war_k *= exp(-dt / 0.6)
		_war.volume_db = SoundMix.level("war").loud - TOGETHER + linear_to_db(maxf(0.0001, _war_k))
		if _war_k < 0.003:
			_war.stop()
		return
	_war_k = 1.0
	_war.volume_db = SoundMix.level("war").loud - TOGETHER
	# A layer comes in with the next bar, and leaves when it likes.
	var bar := int((_time - _began) / BAR) != int((_time - _began - dt) / BAR) or _time == _began
	for i in WAR.size():
		var k := pow(clampf((_hot - FROM[i]) / (TO[i] - FROM[i]), 0.0, 1.0), 0.6)
		if k < _want[i] or bar:
			_want[i] = k
		_now[i] += (_want[i] - _now[i]) * (1.0 - exp(-dt / (0.06 if _want[i] > _now[i] else 0.5)))
		_layers.set_sync_stream_volume(i, maxf(SILENT, linear_to_db(maxf(0.0001, _now[i]))))

## Silence at once, for the end.
func hush() -> void:
	for p: AudioStreamPlayer in [_theme, _once, _war]:
		p.stop()
		p.stream = null
	_layers = null
