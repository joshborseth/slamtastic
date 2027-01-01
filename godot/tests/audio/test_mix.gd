extends SlamTest
## The mix is the browser game's, number for number. tests/audio/mix.json comes from tools/godot/sound_mix.ts.

func test_levels_are_the_originals() -> void:
	var all: Dictionary = (load("res://tests/audio/mix.json") as JSON).data
	var was := SoundMix.competitive
	var said := {}
	for key: String in all.levels:
		var k := key.split(" ")
		SoundMix.competitive = k[2] == "1"
		var l := SoundMix.level(k[0], int(k[1]))
		var got: Array = [l.loud, l.near, l.far, l.fall, l.rank, l.most, l.vary, l.wet, int(l.told), l.wall, l.bright, int(l.cue), int(l.back), int(l.feet), int(l.scenery), SoundMix.lost(l, 2.0), SoundMix.lost(l, 15.0), SoundMix.lost(l, 30.0)]
		for i in got.size():
			near(float(got[i]), float(all.levels[key][i]), 0.001, "%s, number %d" % [key, i])
		said[k[0]] = true
	SoundMix.competitive = was
	eq(said.size(), SoundMix.lines().size(), "sounds compared")

func test_floors_are_the_originals() -> void:
	var all: Dictionary = (load("res://tests/audio/mix.json") as JSON).data
	for mat: String in all.floors:
		eq(SoundMix.surface_of(mat), all.floors[mat], mat)
