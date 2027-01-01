extends Node
## Everything one hears goes through here. Sounds are asked for by name (`Sfx.play("step_wood", {...})`); how loud they are, how far they carry and what the room makes of them
## is decided here and by SoundMix. client/audio.ts. What a match sounds like is audio/match_sound.gd, which drives this.
##
##   Sfx.ui("hover")           hover, select, back, toggle, nope, open
##   Sfx.music("menu")         the theme, or "" for silence
##   Sfx.say("hill_ours", 2)   the announcer, as pressing as 0 to 5
##
## The buses, from the ear back:
##   Master     volume, and a ceiling nothing gets over
##   Interface  what only the player hears: hits, points, menus. Goes round the ceiling of the mix, which would push it down with the shot it belongs to
##   Mix        the ceiling of the mix
##   Voice, Music
##   Effects    the world, held together gently, and dull after a blast
##   World, Back, Bed    what one listens for, what steps back when an enemy is heard, and what goes on all round
##   Hall*      the four kinds of room, each twice: for what comes straight and for what is dull already
##   Ear*       one for each placed sound: how dull it is, above or below, in front or behind, and what each ear hears of it
##
## The mix gets there through `strips` that are used again and again, as in the original: ROUND of them with a delay for each ear, the rest only between left and right.

## The announcer has begun a line: its words, and for how many seconds he speaks.
signal line(words: String, secs: float)
## Something of an enemy can be heard: "step", "shot" or "move", the way to it (a yaw), and how loud it is here, 0 to 1.
signal cue(what: String, yaw: float, loud: float)
## A sound has begun: for tests and the log of the demo.
signal started(what: Dictionary)

## No more than this many sounds at once, and how many of them get both ears' delays. A flat one is only left or right.
const MOST: int = 40
const ROUND: int = 14
const FLAT: int = 14
## The last few places of the better kind are kept for what one listens for.
const KEPT: int = 5
## Sound goes this far in a second.
const AIR: float = 343.0
## What is quieter than this at our ears is lost in a match.
const HEARD: float = -44.0
const NEVER: float = -1.0e9
## A sound is put in its place again after this long, for our head turns. Every frame would be most of what all this costs and nobody would hear it.
const TURNS: float = 0.032
## How long a line is worth saying, by how pressing it is.
const LASTS: PackedFloat32Array = [0.6, 1.4, 2.2, 3.0, 4.5, 6.0]
## The reverbs: size, damping (Godot's goes the other way round: less is darker), the wait before it in ms, and how much of it in dB. Fitted to the four recorded rooms of the
## original (`space_*` in game.pack), which it folds with the sound: how fast they die away and how strong they are in four bands. Godot cannot make one as short as the room.
const HALLS: Array = [[0.0, 0.6, 1.0, -15.5], [0.65, 0.5, 20.0, -12.7], [0.1, 0.1, 20.0, -10.0], [0.8, 0.0, 90.0, -10.0]]
## Duller than this goes into the dull half of a room.
const DULL: float = 3500.0

## A sound on its way.
class Voice:
	var name: String
	var group: String
	var level: SoundMix.Level
	var side: int
	var loud: float
	## How loud the player plays it, in dB, before it swells or fades.
	var much: float
	var starts: float
	var ends: float
	var going: bool = false
	var player: AudioStreamPlayer
	## The same again for the room, and a second sound from the same place.
	var room: AudioStreamPlayer
	var also: AudioStreamPlayer
	var room_db: float
	var also_db: float
	## -1 for what has no place.
	var strip: int = -1
	var at: Vector3
	## Where it is now, for what goes along with somebody.
	var with: Callable
	var lost: float = 0.0
	var swells: bool = false
	## Fading out since, and how fast.
	var fades: float = -1.0
	var tau: float = 0.0
	## A slow way down: from when to when, by how many dB.
	var sinks_from: float = 1e9
	var sinks_to: float = 1e9
	var sinks: float = 0.0
	## When it was last put in its place.
	var put: float = NEVER
	func alive(now: float) -> bool:
		return ends > now and fades < 0.0

class Strip:
	var bus: int
	var name: StringName
	var round_: bool
	var dull: AudioEffectLowPassFilter
	var body: AudioEffectLowShelfFilter
	var air: AudioEffectHighShelfFilter
	var ears: AudioEffectDelay
	var pan: AudioEffectPanner
	var back: bool = false
	## What the panner takes too much or too little of, in dB.
	var even: float = 0.0

## A part of the mix that steps back for a moment.
class Dip:
	var dB: float = 0.0
	var until: float = NEVER
	var back: float = 0.25
	var gain: float = 1.0
	var bus: int

class Word:
	var name: String
	var about: String
	var rank: int
	var from: float
	var until: float

var bank: SoundBank
var space := SoundSpace.new()
var score: SoundScore
var ear := Vector3.ZERO
var look := Vector3.FORWARD
## Nothing of the match is heard, as while it is only tried behind the loading screen.
var quiet: bool = false
## Seconds, by the frames that were drawn. Everything here goes by it.
var now: float = 0.0
## Whether each ear hears only its own side.
var phones: bool = true

var _live: Array[Voice] = []
var _strips: Array[Strip] = []
var _round: Array[int] = []
var _flat: Array[int] = []
var _idle: Array[AudioStreamPlayer] = []
var _dips: Dictionary = {}
var _halls: Array = []
var _last: Dictionary = {}
var _top: float = -60.0
var _top_at: float = 0.0
var _felt: float = NEVER
var _later: Array = []
var _ears := SoundEars.new()
var _settled: float = NEVER
var _volume: Dictionary = {}
var _effects: int
var _low: AudioEffectLowPassFilter
var _mono: AudioEffectStereoEnhance
## The dullness after a blast: how low, until when it stays there, when it is gone.
var _low_hz: float = 20000.0
var _low_from: float = 20000.0
var _low_hold: float = NEVER
var _low_over: float = NEVER
var _ring: Voice
var _stun_until: float = NEVER
var _stun_half: float = NEVER
var _stun_tau: float = 0.1
var _stun_gain: float = 1.0
var _words: Array[Word] = []
var _saying: float = NEVER
var _spoken: AudioStreamPlayer
var _steps: float = NEVER
var _warned: bool = false

static func times(dB: float) -> float:
	return pow(10.0, dB / 20.0)

static func in_dB(k: float) -> float:
	return 20.0 * log(maxf(1e-5, k)) / 2.302585092994046

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	# Before everybody else, so that the clock is the same for all in a frame.
	process_priority = -100
	bank = SoundBank.new()
	_buses()
	score = SoundScore.new()
	score.bank = bank
	add_child(score)
	_spoken = AudioStreamPlayer.new()
	_spoken.bus = &"Voice"
	add_child(_spoken)
	_settle()
	if not bank.here:
		_warned = true
		push_warning("There are no sounds: run tools/godot/sounds.sh and import the project again. The game goes on in silence.")

func _exit_tree() -> void:
	clear()
	score.hush()
	for p: AudioStreamPlayer in _idle:
		p.stream = null
	_spoken.stream = null
	bank.close()

# ---- The way to the ear ----

func _bus(name: StringName, to: StringName, fx: Array = []) -> int:
	AudioServer.add_bus()
	var i := AudioServer.bus_count - 1
	AudioServer.set_bus_name(i, name)
	AudioServer.set_bus_send(i, to)
	for e: AudioEffect in fx:
		AudioServer.add_bus_effect(i, e)
	return i

static func _press(threshold: float, ratio: float, attack_ms: float, release_ms: float) -> AudioEffectCompressor:
	var c := AudioEffectCompressor.new()
	c.threshold = threshold
	c.ratio = ratio
	c.attack_us = attack_ms * 1000.0
	c.release_ms = release_ms
	return c

static func _filter(f: AudioEffectFilter, hz: float, resonance: float) -> AudioEffectFilter:
	f.cutoff_hz = hz
	f.resonance = resonance
	return f

func _buses() -> void:
	# The browser's last word is a soft edge at full scale.
	var edge := AudioEffectHardLimiter.new()
	edge.ceiling_db = -0.2
	edge.release = 0.05
	_mono = AudioEffectStereoEnhance.new()
	_mono.pan_pullout = 1.0
	AudioServer.add_bus_effect(0, _mono)
	AudioServer.set_bus_effect_enabled(0, 0, false)
	AudioServer.add_bus_effect(0, edge)
	_bus(&"Interface", &"Master")
	# The two compressors of the original: -15 dB, 2.2 to 1 with a knee of 10 dB, and -4 dB, 20 to 1 with one of 4. Godot's have no knee and press 2.08 times as hard as their ratio
	# says (measured), so these are the same curves in its numbers.
	_bus(&"Mix", &"Master", [_press(-2.8, 1.84, 1.0, 80.0)])
	_bus(&"Voice", &"Mix")
	_bus(&"Music", &"Mix")
	_low = _filter(AudioEffectLowPassFilter.new(), 20000.0, 1.0)
	_effects = _bus(&"Effects", &"Mix", [_low, _press(-10.0, 1.355, 6.0, 140.0)])
	AudioServer.set_bus_effect_enabled(_effects, 0, false)
	for b: StringName in [&"World", &"Back", &"Bed"]:
		_bus(b, &"Effects")
	for b: StringName in [&"World", &"Back", &"Bed", &"Voice", &"Music"]:
		var d := Dip.new()
		d.bus = AudioServer.get_bus_index(b)
		_dips[b] = d
	for i in 4:
		var h: Array = HALLS[i]
		var v := AudioEffectReverb.new()
		v.room_size = h[0]
		v.damping = h[1]
		v.predelay_msec = h[2]
		v.predelay_feedback = 0.0
		v.dry = 0.0
		v.wet = times(h[3])
		var n := "Hall_" + SoundSpace.PLACES[i]
		_bus(n, &"World", [v])
		_bus(n + "_dull", n, [_filter(AudioEffectLowPassFilter.new(), 1800.0, 0.7)])
		_halls.append([StringName(n), StringName(n + "_dull")])
	for i in ROUND + FLAT:
		var s := Strip.new()
		s.round_ = i < ROUND
		s.name = StringName("Ear_%d" % i)
		s.dull = _filter(AudioEffectLowPassFilter.new(), 20000.0, 1.0)
		s.body = _filter(AudioEffectLowShelfFilter.new(), 450.0, 0.7)
		s.air = _filter(AudioEffectHighShelfFilter.new(), 3200.0, 0.7)
		var fx: Array = [s.dull, s.body, s.air]
		if s.round_:
			s.ears = AudioEffectDelay.new()
			s.ears.dry = 0.0
			s.ears.tap1_pan = -1.0
			s.ears.tap2_pan = 1.0
			fx.append(s.ears)
			_round.append(i)
		else:
			s.pan = AudioEffectPanner.new()
			fx.append(s.pan)
			_flat.append(i)
		s.bus = _bus(s.name, &"World", fx)
		_strips.append(s)
		_works(i, false)

## Reads the settings. They have no one moment at which they are all known, so they are looked at a few times a second.
func _settle() -> void:
	_settled = now
	var s := get_node_or_null("/root/Settings")
	var get_ := func(key: String, first: Variant) -> Variant:
		return s.call("value", key, first) if s != null and s.has_method("value") else first
	# The original's own defaults, for what has no line in the settings.
	_volume = {
		&"Master": get_.call("audio/master", 0.8), &"Interface": get_.call("audio/interface", 1.0), &"Effects": get_.call("audio/effects", 1.0),
		&"Voice": get_.call("audio/voice", 0.9), &"Music": get_.call("audio/music", 0.45), &"Bed": get_.call("audio/ambience", 1.0),
	}
	phones = get_.call("audio/headphones", true)
	SoundMix.competitive = get_.call("audio/competitive", true)
	AudioServer.set_bus_volume_db(0, in_dB(_volume[&"Master"]))
	AudioServer.set_bus_mute(0, _volume[&"Master"] <= 0.0)
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index(&"Interface"), in_dB(_volume[&"Interface"]) + 3.5)
	# The glue gives back nothing of what it takes, and then all of it is 3.5 dB up, against the ceiling.
	AudioServer.set_bus_volume_db(_effects, in_dB(_volume[&"Effects"]) + 3.5)
	var mono: bool = get_.call("audio/mono", false)
	_mono.pan_pullout = 0.0 if mono else 1.0
	AudioServer.set_bus_effect_enabled(0, 0, mono)

## Steps a part of the mix back by some dB for a moment.
func dip(bus: StringName, dB: float, hold: float, back: float = 0.25) -> void:
	if quiet:
		return
	var d: Dip = _dips[bus]
	if now < d.until and dB < d.dB:
		return
	d.dB = dB
	d.until = now + hold
	d.back = back

## Shots fall close by: what only fills the silence makes way.
func fight(hold: float = 0.5) -> void:
	dip(&"Bed", 9.0, hold, 0.9)
	dip(&"Music", 8.0, hold, 0.9)
	dip(&"Voice", 3.0, hold, 0.4)

func _buses_frame(dt: float) -> void:
	for b: StringName in _dips:
		var d: Dip = _dips[b]
		var on := now < d.until
		d.gain += ((times(-d.dB) if on else 1.0) - d.gain) * (1.0 - exp(-dt / (0.012 if on else maxf(0.01, d.back))))
		var g := d.gain
		if b == &"Bed":
			g *= _volume[b] * (times(SoundMix.BEDS) if SoundMix.competitive else 1.0)
		elif b == &"Voice" or b == &"Music":
			g *= _volume[b] * times(3.5)
		elif b == &"World":
			var held := now < _stun_half
			_stun_gain += ((times(-7.0) if held else 1.0) - _stun_gain) * (1.0 - exp(-dt / (0.015 if held else _stun_tau)))
			g *= _stun_gain
		AudioServer.set_bus_volume_db(d.bus, in_dB(g))
	if _low_over > NEVER:
		if now >= _low_over:
			_low_over = NEVER
			_low_hz = 20000.0
			AudioServer.set_bus_effect_enabled(_effects, 0, false)
		elif now < _low_hold:
			_low_hz += (_low_from - _low_hz) * (1.0 - exp(-dt / 0.015))
		else:
			_low_hz = _low_from * pow(20000.0 / _low_from, (now - _low_hold) / maxf(0.001, _low_over - _low_hold))
		_low.cutoff_hz = _low_hz

func _muffle(hz: float, hold: float, over: float) -> void:
	_low_from = hz
	_low_hold = now + hold
	_low_over = now + over
	AudioServer.set_bus_effect_enabled(_effects, 0, true)

## A blast next to the ears, 0 to 1: everything goes dull, and they ring. Never undoes a stun that is still going on.
func daze(k: float) -> void:
	if quiet:
		return
	k = minf(1.0, k)
	if now >= _stun_until:
		_muffle(20000.0 - 19300.0 * k, 0.05, 0.5 + k * 2.0)
		if k > 0.25:
			play("ears", { "gain": k })

## A stun went off next to us: for `secs` the world is dull and far, and two tones stand in the ears. It comes back slowly at first. 0 ends it.
func stun(secs: float) -> void:
	if quiet:
		return
	if _ring != null:
		_hush(_ring, 0.1)
		_ring = null
	if secs <= 0.0:
		if now < _stun_until:
			_low_over = now + 0.25
			_low_hold = now
			_low_from = _low_hz
		_stun_until = NEVER
		_stun_half = NEVER
		_stun_tau = 0.08
		return
	_stun_until = now + secs
	_stun_half = now + secs * 0.5
	_stun_tau = secs * 0.16
	_muffle(480.0, secs * 0.45, secs)
	_ring = play("ringing", { "loop": secs })
	if _ring != null:
		_ring.sinks_from = now + secs * 0.35
		_ring.sinks_to = now + secs
		_ring.sinks = 34.0

## Whether our ears are still stunned.
func stunned() -> bool:
	return now < _stun_until

# ---- Playing ----

func listen(at: Vector3, way: Vector3) -> void:
	ear = at
	look = way
	if now - _felt > 0.2:
		# After a jump, as at a spawn, what was felt before counts for nothing.
		space.feel(ear, 0.4 if now - _felt < 1.0 else 1.0)
		_felt = now

func away(at: Vector3) -> float:
	return ear.distance_to(at)

func has(name: String) -> bool:
	return bank.has(name)

## Starts a sound, unless nobody would hear it or something more important needs the room. What `o` may have:
##   at: Vector3      where it is. Without it, it is our own
##   with: Callable   where it is from now on, asked every frame
##   side: int        SoundMix.FOE, OURS, MINE or NOBODY
##   as: String       whose line of the mix it follows, if not its own
##   gain, rate: float
##   delay: float     so many seconds from now
##   and: [name, dB]  a second sound from the same place, so many dB beside the first. It must be over before that one is
##   swell: bool      holds back for a tenth of a second
##   loop: float      goes round and round for so many seconds
func play(name: String, o: Dictionary = {}) -> Voice:
	if quiet or not bank.here or not bank.has(name):
		return null
	var delay: float = o.get("delay", 0.0)
	# What is a while off is decided when it is due.
	if delay > 0.1:
		o.delay = 0.0
		_later.append([now + delay, name, o])
		return null
	var with: Callable = o.get("with", Callable())
	var placed := o.has("at") or with.is_valid()
	var at: Vector3 = with.call() if with.is_valid() else o.get("at", ear)
	var side: int = o.get("side", SoundMix.NOBODY if placed else SoundMix.MINE)
	var as_: String = o.get("as", name)
	var l := SoundMix.level(as_, side)
	var d := ear.distance_to(at) if placed else 0.0
	var gone := SoundMix.lost(l, d) if placed else 0.0
	var loud: float = l.loud + in_dB(o.get("gain", 1.0)) + gone
	if loud < -58.0:
		return null
	var key := "%s %d %d" % [name, roundi(at.x), roundi(at.z)] if placed else name
	if now - _last.get(key, NEVER) < 0.018:
		return null
	var wall := space.behind(ear, at, now) if placed and d > 1.5 and not l.told else 0.0
	loud -= wall * l.wall
	_top = maxf(-60.0, _top - (now - _top_at) * 28.0)
	_top_at = now
	if l.rank < 4 and placed and loud < _top - 38.0:
		return null
	var group := (str(o.as) if o.has("as") else name.get_slice("_", 0) if l.rank < 2 else name) + str(side)
	if not _room(group, l, loud):
		return null
	var v := Voice.new()
	if placed and not l.told:
		v.strip = _strip(l, loud)
		if v.strip < 0:
			return null
	var take := bank.next(name)
	if take == null:
		if v.strip >= 0:
			_give(v.strip)
		return null
	_last[key] = now
	if _last.size() > 400:
		_last.clear()
	if placed and loud > HEARD:
		var what := "shot" if as_ == "gun_near" or as_ == "gun_far" else "" if side != SoundMix.FOE else "step" if l.feet else "move"
		if what != "":
			cue.emit(what, atan2(ear.x - at.x, ear.z - at.z), minf(1.0, (loud - HEARD) / 26.0))
	if delay == 0.0:
		_top = maxf(_top, loud)
	var rate: float = o.get("rate", 1.0) * (1.0 + randf_range(-1.0, 1.0) * l.vary)
	v.name = name
	v.group = group
	v.level = l
	v.side = side
	v.loud = loud
	v.at = at
	v.with = with
	v.lost = gone
	v.much = loud - take.loud
	# Sound takes its time to get here.
	v.starts = now + delay + (minf(0.35, d / AIR) if d > 6.0 else 0.0)
	v.ends = v.starts + (float(o.loop) if o.has("loop") else take.secs / rate)
	v.swells = o.get("swell", false)
	v.player = _player(take, &"Interface" if l.told else &"Back" if l.back else &"World", rate)
	if v.strip >= 0:
		var s := _strips[v.strip]
		_works(v.strip, true)
		v.player.bus = s.name
		if s.back != l.back:
			s.back = l.back
			AudioServer.set_bus_send(s.bus, &"Back" if l.back else &"World")
		# Air takes the edge off far things, walls take much more.
		var hz := maxf(500.0, minf(20000.0, 24000.0 * l.bright * exp(-d / 85.0)) * (1.0 - 0.95 * pow(wall, 0.6)))
		s.dull.cutoff_hz = hz
		_point(v)
		_wet(v, take, rate, hz, l.wet + clampf(8.0 * in_dB(maxf(1.0, d / l.near)) / 20.0, 0.0, 8.0) + wall * 5.0)
		if o.has("and"):
			var two := bank.next(o.and[0])
			if two != null:
				v.also = _player(two, s.name, rate)
				v.also_db = loud - two.loud + o.and[1] - v.much
	elif not l.told:
		_wet(v, take, rate, 20000.0, l.wet)
		if o.has("and"):
			var two := bank.next(o.and[0])
			if two != null:
				v.also = _player(two, v.player.bus, rate)
				v.also_db = loud - two.loud + o.and[1] - v.much
	if l.cue and loud > HEARD:
		var till := v.starts - now
		dip(&"Back", 6.0, 0.16 + till, 0.2)
		if l.feet:
			dip(&"Voice", 7.0, 0.12 + till, 0.15)
			dip(&"Music", 9.0, 0.3 + till, 0.5)
			_steps = now
	_live.append(v)
	if v.starts <= now:
		_go(v)
	started.emit({ "name": name, "as": as_, "side": side, "placed": placed, "at": at, "far": d, "loud": loud, "volume": v.much, "bus": str(v.player.bus), "send": "Interface" if l.told else "Back" if l.back else "World", "wall": wall, "secs": take.secs, "starts": v.starts })
	return v

func _player(take: SoundBank.Take, bus: StringName, rate: float) -> AudioStreamPlayer:
	var p: AudioStreamPlayer
	if _idle.is_empty():
		p = AudioStreamPlayer.new()
		add_child(p)
	else:
		p = _idle.pop_back()
	p.stream = take.stream
	p.bus = bus
	p.pitch_scale = maxf(0.05, rate)
	return p

## Sends some of a sound into the room we are in.
func _wet(v: Voice, take: SoundBank.Take, rate: float, hz: float, wet: float) -> void:
	var i := space.most()
	wet += in_dB(pow(space.is_[i], 0.7))
	if v.level.wet < -60.0 or v.loud + wet < -62.0:
		return
	v.room = _player(take, _halls[i][1 if hz < DULL else 0], rate)
	v.room_db = wet

## Puts a sound where it comes from, and bends its colour the way that place does.
func _point(v: Voice) -> void:
	var s := _strips[v.strip]
	_ears.hear(ear, look, v.at, v.level.feet, phones and s.round_)
	s.body.gain = pow(10.0, _ears.body / 40.0)
	s.air.gain = pow(10.0, _ears.air / 40.0)
	s.even = 0.0
	if s.round_:
		s.ears.tap1_level_db = _ears.left
		s.ears.tap2_level_db = _ears.right
		# A delay that changes in the middle of a sound clicks, and few last long enough to go elsewhere.
		if not v.going:
			s.ears.tap1_delay_ms = _ears.left_ms
			s.ears.tap2_delay_ms = _ears.right_ms
	else:
		var near := maxf(_ears.left, _ears.right)
		var r := times(minf(_ears.left, _ears.right) - near)
		var p := (1.0 - r) / (1.0 + r)
		s.pan.pan = p if _ears.side > 0.0 else -p
		s.even = near - in_dB(1.0 + p)

func _go(v: Voice) -> void:
	v.going = true
	_loudness(v)
	# One right after the other, and the room last, so that it never answers before it was asked. `AudioServer.lock` would put them into the same piece of the mix for certain,
	# but whoever asks for it waits until the piece that is being mixed is done: a picture that stood still for 20 to 60 ms with every other shot on a busy processor.
	# Without it the second sound comes a piece later, some ten milliseconds, once in a few hundred times.
	v.player.play()
	if v.also != null:
		v.also.play()
	if v.room != null:
		v.room.play()

func _loudness(v: Voice) -> void:
	var dB := v.much
	if v.swells:
		dB += in_dB(lerpf(1.0, 0.35, exp(-maxf(0.0, now - v.starts - 0.09) / 0.03)))
	if v.fades >= 0.0:
		dB += in_dB(exp(-(now - v.fades) / v.tau))
	if now > v.sinks_from:
		dB -= v.sinks * clampf((now - v.sinks_from) / (v.sinks_to - v.sinks_from), 0.0, 1.0)
	if v.room != null:
		v.room.volume_db = dB + v.room_db
	if v.strip >= 0:
		dB += _strips[v.strip].even
	v.player.volume_db = dB
	if v.also != null:
		v.also.volume_db = dB + v.also_db

## Makes room for one more, or says there is none.
func _room(group: String, l: SoundMix.Level, loud: float) -> bool:
	var same: Voice = null
	var many := 0
	var worst: Voice = null
	var n := 0
	for v in _live:
		if not v.alive(now):
			continue
		n += 1
		if v.group == group:
			many += 1
			if same == null:
				same = v
		if worst == null or v.level.rank * 8 + v.loud < worst.level.rank * 8 + worst.loud:
			worst = v
	if many >= l.most:
		if same.loud > loud + 6.0:
			return false
		_hush(same, 0.04)
		n -= 1
	if n >= MOST:
		if worst.level.rank * 8 + worst.loud >= l.rank * 8 + loud:
			return false
		_hush(worst, 0.012)
	return true

## A strip for a sound that has a place, or -1. If all are taken, the least important one gives way.
func _strip(l: SoundMix.Level, loud: float) -> int:
	if l.rank > 1 and _round.size() > (0 if l.cue else KEPT):
		return _round.pop_front()
	if not _flat.is_empty():
		return _flat.pop_front()
	var worst: Voice = null
	for v in _live:
		if v.strip >= 0 and (worst == null or v.level.rank * 8 + v.loud < worst.level.rank * 8 + worst.loud):
			worst = v
	if worst == null or worst.level.rank * 8 + worst.loud >= l.rank * 8 + loud:
		return _round.pop_front() if not _round.is_empty() else -1
	_end(worst)
	return _round.pop_back() if _flat.is_empty() else _flat.pop_back()

func _give(strip: int) -> void:
	_works(strip, false)
	(_round if _strips[strip].round_ else _flat).append(strip)

## A strip that nobody uses does nothing. Godot would go on with a silent one for two seconds, and its filters die away into numbers so small that a processor takes
## many times as long over them: that was most of the work of the whole mix.
func _works(strip: int, on: bool) -> void:
	AudioServer.set_bus_bypass_effects(_strips[strip].bus, not on)

## Fades one out.
func _hush(v: Voice, tau: float = 0.012) -> void:
	if v == null or v.ends <= now or v.fades >= 0.0:
		return
	v.fades = now
	v.tau = tau
	v.ends = minf(v.ends, now + tau * 6.0)

func hush(v: Voice, tau: float = 0.012) -> void:
	_hush(v, tau)

func _end(v: Voice) -> void:
	_live.erase(v)
	v.ends = NEVER
	for p: AudioStreamPlayer in [v.player, v.also, v.room]:
		if p != null:
			p.stop()
			_idle.append(p)
	if v.strip >= 0:
		_give(v.strip)
		v.strip = -1

func _process(dt: float) -> void:
	now += dt
	if now - _settled > 0.25:
		_settle()
	if not _later.is_empty():
		var due := _later.filter(func(x: Array) -> bool: return x[0] <= now)
		_later = _later.filter(func(x: Array) -> bool: return x[0] > now)
		for x: Array in due:
			play(x[1], x[2])
	for i in range(_live.size() - 1, -1, -1):
		var v := _live[i]
		if v.ends <= now:
			_end(v)
			continue
		var moved := false
		if v.strip >= 0 and now - v.put >= TURNS:
			v.put = now
			moved = true
			if v.with.is_valid():
				v.at = v.with.call()
				var gone := SoundMix.lost(v.level, away(v.at))
				v.much += gone - v.lost
				v.lost = gone
			_point(v)
		if not v.going and v.starts <= now:
			_go(v)
		elif v.going and (moved or v.swells or v.fades >= 0.0 or now > v.sinks_from):
			_loudness(v)
	_buses_frame(dt)
	_speak()

## Ends everything of a match at once.
func clear() -> void:
	while not _live.is_empty():
		_end(_live[0])
	_later.clear()
	_words.clear()
	_spoken.stop()
	_saying = NEVER
	_last.clear()
	stun(0.0)
	score.heat(0.0)
	space.world = null
	space.clear()

func alive(v: Voice) -> bool:
	return v != null and v.alive(now)

## How many sound right now.
func count() -> int:
	return _live.size()

# ---- Menus, music, the announcer ----

## What a menu does when it is touched: hover, select, back, toggle, nope, open.
const UI: Dictionary = { "hover": 0.5, "select": 0.6, "back": 0.6, "toggle": 0.6, "nope": 1.0, "open": 1.0 }
func ui(name: String) -> void:
	if UI.has(name):
		play(name, { "gain": UI[name] })
	else:
		push_warning("Sfx.ui knows no '%s'" % name)

## "menu" for the theme, "" for silence. With `once` a piece that plays to its end over it: win, lose, round_won, round_lost.
func music(name: String, once: bool = false) -> void:
	score.play("theme" if name == "menu" else name, once)

## Reads what a match needs, off to the side. Worth calling when a match is coming; the first MatchSound does it if nobody has.
func warm() -> void:
	bank.warm(SoundBank.MATCH + PackedStringArray(["forge", "iron", "odds", "score"]))

## The announcer says a line. More pressing news goes first, news takes the place of older news about the same thing, and what is stale is dropped. `rank` goes from 0, nice to know, to 5.
func say(name: String, rank: int = 1) -> void:
	if quiet or not bank.here:
		return
	var w := Word.new()
	w.name = name
	w.about = name.get_slice("_", 0)
	w.rank = rank
	w.from = now
	w.until = now + LASTS[clampi(rank, 0, LASTS.size() - 1)]
	_words = _words.filter(func(x: Word) -> bool: return x.about != w.about and x.until > now)
	var i := 0
	while i < _words.size() and _words[i].rank >= rank:
		i += 1
	_words.insert(i, w)
	_speak()

static func line_of(name: String) -> String:
	for n: String in ["van_" + name, "v_" + name]:
		if SoundBank.index().has(n):
			return n
	return ""

func _speak() -> void:
	if _words.is_empty() or _saying > now:
		return
	_words = _words.filter(func(x: Word) -> bool: return x.until > now and line_of(x.name) != "")
	if _words.is_empty():
		return
	var w := _words[0]
	# Never over the steps of an enemy, unless it cannot wait any longer. What decides a round waits for nobody: a bomb has been planted, or there is nothing left to listen for.
	if w.rank < 4 and now - _steps < 0.45 and now - w.from < (w.until - w.from) * (0.3 if w.rank > 2 else 0.9):
		return
	_words.pop_front()
	var name := line_of(w.name)
	var take := bank.next(name)
	if take == null:
		return
	_spoken.stream = take.stream
	_spoken.volume_db = SoundMix.level("v").loud - take.loud
	_spoken.play()
	_saying = now + take.secs + 0.04
	dip(&"Back", 4.0, take.secs, 0.25)
	dip(&"Bed", 5.0, take.secs, 0.4)
	dip(&"Music", 5.0, take.secs, 0.4)
	var words: Array = SoundBank.index()[name].get("words", [])
	started.emit({ "name": name, "as": "v", "side": SoundMix.NOBODY, "placed": false, "at": ear, "far": 0.0, "loud": SoundMix.level("v").loud, "volume": _spoken.volume_db, "bus": "Voice", "send": "Voice", "wall": 0.0, "secs": take.secs, "starts": now })
	line.emit(words[take.n] if take.n < words.size() else "", take.secs)
