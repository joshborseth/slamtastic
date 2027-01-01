extends SlamTest
## What tools/godot/sounds.sh unpacked is what audio/index.json says, and every name the code can ask for is in it.

func test_files_are_the_index() -> void:
	if not ResourceLoader.exists(SoundBank.path_of("hit")):
		print("skip  no sounds here: run tools/godot/sounds.sh")
		return
	var want := {}
	for name: String in SoundBank.index():
		var e: Dictionary = SoundBank.index()[name]
		var rows: Array = [e.long] if e.has("long") else e.takes
		for n in rows.size():
			var path := SoundBank.path_of(name, n)
			want[path] = true
			var s: AudioStream = load(path) if ResourceLoader.exists(path) else null
			ok(s != null, path + " is missing")
			if s != null:
				near(s.get_length(), float(rows[n][1]), 0.002, path + " seconds")
			ok(rows[n][0] < 0.0 and rows[n][0] > -60.0, path + " loudness")
			if e.has("words"):
				ok(e.words[n] != "", path + " has no words")
	for d in DirAccess.get_directories_at(SoundBank.PACKS):
		for f in DirAccess.get_files_at(SoundBank.PACKS + d):
			if f.ends_with(".import"):
				ok(want.has(SoundBank.PACKS + d + "/" + f.trim_suffix(".import")), "%s/%s is in no index" % [d, f])

## Names written out in a script, as the first thing some call is given. One that ends in _ is put together and is looked at below.
func _written(call_: String) -> Array:
	var out := []
	var compared := RegEx.create_from_string("(==|\\[)\\s*\"[^\"]*\"")
	var calls := RegEx.create_from_string("(?<!func )\\b" + call_ + "\\(([^{}]*)")
	var words := RegEx.create_from_string("\"([a-z0-9_]+)\"")
	for f in DirAccess.get_files_at("res://audio"):
		if not f.ends_with(".gd"):
			continue
		for line in FileAccess.get_file_as_string("res://audio/" + f).split("\n"):
			if line.strip_edges().begins_with("#"):
				continue
			for m in calls.search_all(line):
				for w in words.search_all(compared.sub(m.get_string(1), "", true)):
					if not w.get_string(1).begins_with("_") and not w.get_string(1).ends_with("_"):
						out.append(w.get_string(1))
	return out

func test_names_exist() -> void:
	var all := _written("Sfx\\.play")
	ok(all.size() > 50, "only %d names found in the scripts" % all.size())
	all.append_array(Sfx.UI.keys())
	all.append_array(["ears", "ringing", "theme", "win", "lose", "round_won", "round_lost", "medal1", "medal2", "medal3", "mag_hard", "mag_soft", "cancel"])
	all.append_array(SoundScore.WAR)
	for line: String in ["walk", "soft", "gun", "gun_near", "gun_far", "mate_near", "mate_far", "tail_far"]:
		ok(SoundMix.lines().has(line), "the mix has no line '%s'" % line)
	for what: String in ["hurt", "die", "effort"]:
		all.append(what + "_m")
	for gun: int in SoundMix.GUN_SOUND:
		for end: String in ["", "_near", "_far"]:
			all.append(SoundMix.GUN_SOUND[gun] + end)
		for place in SoundSpace.PLACES:
			all.append("tail_%s_%s" % [SoundMix.SIZE[gun], place])
		for how: String in SoundHands.MOVES[gun]:
			for beat: Array in SoundHands.MOVES[gun][how]:
				all.append(beat[1])
	for beat: Array in SoundHands.OFF + SoundHands.FRAG + SoundHands.STUN + SoundHands.COOK:
		all.append(beat[1])
	var floors: Array = (load("res://tests/audio/mix.json") as JSON).data.floors.values()
	for on: String in floors:
		all.append_array(["step_" + on, "land_" + on, "slide_" + SoundMix.SLIDES[on], "bodyfall_" + SoundMix.FALLS[on], "brass_" + SoundMix.BRASS[on]])
	var place: Dictionary = (load("res://audio/foundry.json") as JSON).data
	for x: Dictionary in place.hums + place.strays:
		all.append(x.name)
	for bed: Array in place.out + place["in"]:
		all.append(bed[0])
	# What is played `as` something else.
	var follows := { "hurt_m": "cry_hurt", "die_m": "cry_die", "effort_m": "cry_effort", "step_": "walk" }
	for gun: int in SoundMix.GUN_SOUND:
		follows[SoundMix.GUN_SOUND[gun]] = "gun"
	# It only ever goes along with a step.
	ok(SoundBank.index().has("rattle"), "no sound 'rattle'")
	for name: String in all:
		ok(SoundBank.index().has(name), "no sound '%s'" % name)
		var line := name
		for other: String in follows:
			if other in name:
				line = follows[other]
		ok(SoundMix.lines().has(line) or SoundMix.lines().has(line.get_slice("_", 0)), "'%s' has no line in the mix" % line)

func test_announcer_has_every_line() -> void:
	var all := _written("say")
	ok(all.size() > 30, "only %d lines found in the scripts" % all.size())
	all = all.filter(func(n: String) -> bool: return n != "ours" and n != "theirs")
	all.append_array(SoundCaller.NAMES.values())
	all.append_array(["match_ours", "match_theirs", "final"])
	for what: String in SoundCaller.OWN:
		if SoundCaller.OWN[what][0] >= 0:
			all.append(what)
	for name: String in _written("_of_side"):
		all.append_array([name + "_ours", name + "_theirs"])
	for name: String in _written("_only"):
		all.append(name)
	for name: String in all:
		ok(Sfx.line_of(name) != "", "the announcer has no '%s'" % name)

## Without the files the game goes on, and nothing is asked of the sound card.
func test_silent_without_files() -> void:
	var was := Sfx.bank.here
	var heard := [0]
	var count := func(_w: Dictionary) -> void: heard[0] += 1
	Sfx.started.connect(count)
	Sfx.bank.here = false
	var view := DemoView.make()
	view.map = SlamMapData.load_map("foundry")
	var m: MatchSound = (load("res://audio/match_sound.tscn") as PackedScene).instantiate()
	Sfx.add_child(m)
	m.attach(view)
	for kind in range(0, 40):
		view.tell(SlamK.at(kind, 1, 0, 1, 1.0, 0.0, 1.0))
	for name: String in Sfx.UI:
		Sfx.ui(name)
	Sfx.music("menu")
	Sfx.music("win", true)
	Sfx.say("go", 5)
	for i in 30:
		m._process(0.1)
		Sfx._process(0.1)
		Sfx.score._process(0.1)
	eq(heard[0], 0, "sounds begun without files")
	eq(Sfx.score.playing(), "", "music without files")
	Sfx.music("")
	m.free()
	Sfx.started.disconnect(count)
	Sfx.bank.here = was
